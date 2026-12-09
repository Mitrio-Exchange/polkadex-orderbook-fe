#!/usr/bin/env python3
"""Promote a staged CID or roll back to a retained one on the EC2 host."""
import fcntl
import json
import http.client
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time
from urllib.parse import urlencode

CID = re.compile(r"bafybei[a-z2-7]{52}")


def command(args):
    return subprocess.check_output(args, text=True, timeout=300).strip()


def check_pins(hosts, cid, run=command):
    if len(hosts) != 2 or any(not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]*", host) for host in hosts):
        raise ValueError("Configure two SSH host aliases for the independent pins")
    peers = set()
    for host in hosts:
        ssh = ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=10", host, "ipfs"]
        peer = json.loads(run(ssh + ["id"]))["ID"]
        if not peer or run(ssh + ["pin", "ls", "--type=recursive", "--quiet", cid]) != cid:
            raise ValueError("Missing recursive pin at " + host)
        peers.add(peer)
    if len(peers) != 2:
        raise ValueError("Pin hosts report the same peer ID")


class CloudflareDNS:
    """The EC2 release lock serializes writers. Patch only this TXT value."""
    def __init__(self, domain, request):
        self.name = "_dnslink." + domain.rstrip(".").lower()
        self.request = request

    def record(self):
        query = urlencode({"type": "TXT", "name": self.name, "per_page": 2})
        records = self.request("GET", "?" + query)
        if records == []:
            return None, None
        if len(records) != 1:
            raise ValueError("Expected one DNSLink TXT record")
        record = records[0]
        if record["name"].lower() != self.name or record["type"] != "TXT":
            raise ValueError("Unexpected DNS record")
        content = record["content"]
        if content.startswith('"') and content.endswith('"'):
            content = content[1:-1]
        prefix = "dnslink=/ipfs/"
        if not content.startswith(prefix) or not CID.fullmatch(content[len(prefix):]):
            raise ValueError("Unexpected DNSLink target")
        return record, content[len(prefix):]

    def read(self):
        return self.record()[1]

    def replace(self, old, target):
        record, actual = self.record()
        if actual != old:
            raise ValueError("DNSLink changed while checking the release")
        content = "dnslink=/ipfs/" + target
        if record is None:
            self.request("POST", "", {"type":"TXT", "name":self.name, "ttl":60, "content":content})
        else:
            self.request("PATCH", "/" + record["id"], {"content":content})
        if self.read() != target:
            raise ValueError("Cloudflare did not confirm the target CID; check current state before retrying")


def cloudflare_api(zone, token_file):
    if not re.fullmatch(r"[a-fA-F0-9]{32}", zone):
        raise ValueError("Invalid Cloudflare zone ID")
    token = Path(token_file).read_text().strip()
    if not token:
        raise ValueError("Empty DNS credential file")
    def request(method, suffix, data=None):
        connection = http.client.HTTPSConnection("api.cloudflare.com", timeout=20)
        try:
            connection.request(method, "/client/v4/zones/" + zone + "/dns_records" + suffix,
                               body=json.dumps(data) if data is not None else None,
                               headers={"Authorization":"Bearer " + token, "Content-Type":"application/json"})
            response = connection.getresponse()
            if not 200 <= response.status < 300:
                raise ValueError("Cloudflare DNS returned HTTP " + str(response.status))
            payload = json.load(response)
            if payload.get("success") is not True:
                raise ValueError("Cloudflare DNS declined the operation")
            return payload["result"]
        finally:
            connection.close()
    return request


def confirm_dns(domain, nameservers, target, run=command, attempts=12):
    expected = '"dnslink=/ipfs/' + target + '"'
    for attempt in range(attempts):
        answers = [run(["dig", "+time=3", "+tries=1", "+norecurse", "+short", "@" + ns,
                        "_dnslink." + domain.rstrip(".") + ".", "TXT"]) for ns in nameservers]
        if answers and all(answer == expected for answer in answers):
            return
        if attempt + 1 < attempts:
            time.sleep(5)
    raise ValueError("Authoritative DNS has not converged. Inspect the pointers and retry the intended CID")


def staged(root, cid):
    if not isinstance(cid, str) or not CID.fullmatch(cid):
        raise ValueError("Expected a CIDv1 UnixFS directory")
    path = root / "releases" / cid
    if not path.is_dir() or path.resolve() != path:
        raise ValueError("Release directory is missing or is a symlink")
    return path


def switch(root, target, dns, verify, confirm=None):
    root = root.resolve()
    with (root / ".release.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        candidate = staged(root, target)
        current = root / "current"
        previous = None
        if current.is_symlink():
            previous = current.resolve().name
            if staged(root, previous) != current.resolve():
                raise ValueError("Unexpected current release pointer")
        elif current.exists():
            raise ValueError("Current web root must be a release symlink")
        verify(candidate, target)
        published = dns.read()
        if published not in (previous, target):
            # After a DNS-only promotion the operator may explicitly return to
            # the current host version. An unrelated DNS target is never replaced.
            if previous != target:
                raise ValueError("DNSLink and EC2 disagree; select one of the two releases")
            staged(root, published)
        if published != target:
            dns.replace(published, target)
        if previous != target:
            with tempfile.TemporaryDirectory(dir=root, prefix=".switch-") as temp:
                link = Path(temp) / "next"
                link.symlink_to("releases/" + target)
                os.replace(link, current)
        if confirm:
            confirm(target)
        return previous


def verify_candidate(path, target, hosts, run=command):
    if run(["ipfs", "version", "--number"]) != "0.39.0":
        raise ValueError("Use the release importer, Kubo 0.39.0")
    actual = run(["ipfs", "--offline", "add", "--only-hash", "-Qr", "--cid-version=1", "--hash=sha2-256",
                      "--raw-leaves=true", "--chunker=size-262144", "--hidden", "--preserve-mode=false",
                      "--preserve-mtime=false", str(path)])
    if actual != target:
        raise ValueError("Staged EC2 bytes differ from the release CID")
    check_pins(hosts, target, run)


if __name__ == "__main__":
    try:
        if len(sys.argv) != 2:
            raise ValueError("Usage: python3 deploy/switch-release.py TARGET_CID")
        domain = os.environ["DNSLINK_DOMAIN"]
        nameservers = os.environ["DNSLINK_NAMESERVERS"].split()
        if not nameservers or any(not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9.-]*", ns) for ns in nameservers):
            raise ValueError("Supply the authoritative DNS hostnames")
        dns = CloudflareDNS(domain, cloudflare_api(os.environ["CF_ZONE_ID"], os.environ["CF_DNS_TOKEN_FILE"]))
        hosts = [os.environ["PIN_HOST_A"], os.environ["PIN_HOST_B"]]
        old = switch(Path(os.environ.get("RELEASE_ROOT", "/var/www/mm")), sys.argv[1], dns,
                     lambda path, cid: verify_candidate(path, cid, hosts),
                     lambda cid: confirm_dns(domain, nameservers, cid))
        print("Serving", sys.argv[1], "previous EC2 release:", old or "(first release)")
    except (OSError, ValueError, KeyError, subprocess.SubprocessError) as error:
        sys.exit(str(error))
