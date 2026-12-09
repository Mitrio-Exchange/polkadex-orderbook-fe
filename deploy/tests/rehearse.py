"""Offline release drill. Uses independent Kubo repositories; DNS is a local fixture."""
import argparse
from contextlib import contextmanager
import functools
import hashlib
import http.server
import importlib.util
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("switch_release", ROOT / "deploy/switch-release.py")
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)


@contextmanager
def serve(root, temp, nginx):
    if not nginx:
        handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(root))
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield "http://127.0.0.1:%d/" % server.server_port
        finally:
            server.shutdown()
            server.server_close()
        return
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    url = "http://127.0.0.1:%d/" % port
    headers = ROOT / "deploy/security-headers.conf"
    snippet = (ROOT / "deploy/nginx-release-locations.conf").read_text().replace("/etc/nginx/mm-security-headers.conf", str(headers))
    config = temp / "nginx.conf"
    config.write_text(f"""daemon off; error_log stderr; pid "{temp}/nginx.pid";
events {{}}
http {{ include /etc/nginx/mime.types; access_log off;
client_body_temp_path "{temp}/body"; proxy_temp_path "{temp}/proxy";
fastcgi_temp_path "{temp}/fastcgi"; scgi_temp_path "{temp}/scgi"; uwsgi_temp_path "{temp}/uwsgi";
server {{ listen 127.0.0.1:{port}; root "{root}"; include "{headers}"; {snippet} }} }}
""")
    proc = subprocess.Popen(["nginx", "-p", str(temp), "-c", str(config)])
    try:
        for _ in range(100):
            if proc.poll() is not None:
                raise RuntimeError("nginx failed to start")
            try:
                with socket.create_connection(("127.0.0.1", port), timeout=.2): break
            except OSError: time.sleep(.05)
        yield url
    finally:
        proc.terminate()
        proc.wait(timeout=10)


class FixtureDNS:
    def __init__(self, cid):
        self.cid = cid

    def read(self):
        return self.cid

    def replace(self, old, new):
        assert self.cid == old
        self.cid = new


def verify_replica_origins(record, site_url, temp):
    with serve(temp / "copy-pin-a", temp, False) as pin_a, serve(temp / "copy-pin-b", temp, False) as pin_b:
        subprocess.run([
            "node", str(ROOT / "scripts/verify-release-host.mjs"), str(record),
            site_url, pin_a, pin_b
        ], check=True)


def drill(bundle, temp, nginx):
    record = json.loads((bundle / "release.json").read_text())
    target = record["cid"]
    repos = {key: temp / key for key in ("pin-a", "pin-b", "builder")}
    def ipfs(key, args, **kwargs):
        return subprocess.check_output(["ipfs", *args], env={**os.environ, "IPFS_PATH": str(repos[key])},
                                       text=True, **kwargs).strip()
    for node in repos: ipfs(node, ["init", "--empty-repo", "--profile=test"])
    def command(args):
        if args[0] == "ssh":
            start = args.index("ipfs")
            return ipfs(args[start-1], ["--offline", *args[start+1:]])
        return ipfs("builder", args[1:])
    root = temp / "www"
    releases = root / "releases"
    releases.mkdir(parents=True)
    previous = temp / "previous"
    previous.mkdir()
    (previous / "index.html").write_text("previous release drill")
    old = ipfs("builder", ["--offline","add","-Qr","--cid-version=1","--raw-leaves=true",str(previous)])
    old_car = temp / "previous.car"
    with old_car.open("wb") as out:
        subprocess.run(["ipfs","--offline","dag","export",old], env={**os.environ,"IPFS_PATH":str(repos["builder"])},stdout=out,check=True)
    for node in ("pin-a","pin-b"):
        for car in (old_car, bundle / "site.car"):
            ipfs(node, ["--offline","dag","import","--pin-roots=true",str(car)])
        # Read and traverse all blocks without a network or the other node.
        replica = temp / ("copy-" + node)
        ipfs(node, ["--offline","get","-o",str(replica),target])
        assert subprocess.check_output(["node",str(ROOT/"scripts/verify-ipfs.mjs"),str(replica)])
        stamp = (replica / "ipfs-release.json").read_bytes()
        assert hashlib.sha256(stamp).hexdigest() == record["manifestSha256"]
    shutil.copytree(bundle / "site", releases / target)
    shutil.copytree(previous, releases / old)
    (root / "current").symlink_to("releases/" + old)
    dns = FixtureDNS(old)
    verify = lambda path, cid: release.verify_candidate(path,cid,["pin-a","pin-b"],command)
    with serve(root / "current", temp, nginx) as url:
        release.switch(root,target,dns,verify)
        verify_replica_origins(bundle / "release.json", url, temp)
        if nginx:
            with urllib.request.urlopen(url + "wallet/activity?tab=orders") as page:
                assert page.url.endswith("/#/wallet/activity?tab=orders")
                assert page.headers["X-Content-Type-Options"] == "nosniff"
            try: urllib.request.urlopen(url+"assets/missing.js")
            except urllib.error.HTTPError as error: assert error.code == 404
            else: raise AssertionError("nginx sent a document for a missing asset")
        release.switch(root,old,dns,verify)
        assert dns.read() == old and urllib.request.urlopen(url).read() == b"previous release drill"
    return {"tag":record["tag"],"commit":record["commit"],"cid":target,"rollbackFixtureCid":old,
            "kubo":record["kubo"],"offlineRecursivePinPeers":[json.loads(ipfs(n,["--offline","id"]))["ID"] for n in ("pin-a","pin-b")],
            "httpServer":"nginx" if nginx else "local HTTP fixture","dns":"local compare-and-swap fixture",
            "byteChecks":"site and both CAR replicas, each served root, stamp and all assets","rollback":"previous CID restored"}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("bundle", type=Path)
    parser.add_argument("receipt", type=Path)
    parser.add_argument("--nginx", action="store_true")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="orderbook-drill-") as temp:
        receipt = drill(args.bundle.resolve(), Path(temp).resolve(), args.nginx)
    args.receipt.write_text(json.dumps(receipt,indent=2)+"\n")
