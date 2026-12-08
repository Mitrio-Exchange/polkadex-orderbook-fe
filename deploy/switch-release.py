#!/usr/bin/env python3
"""Promote a staged CID or roll back to a retained one on the EC2 host."""
import fcntl
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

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


class Route53:
    """Use an exact DELETE/CREATE batch as a compare-and-swap on a simple TXT RRset."""
    def __init__(self, zone, domain, run=command):
        self.zone = zone
        self.name = "_dnslink." + domain.rstrip(".").lower() + "."
        self.run = run

    def call(self, operation, *args):
        return self.run(["aws", "route53", operation, "--hosted-zone-id", self.zone, "--output", "json", *args])

    def record(self):
        result = json.loads(self.call("list-resource-record-sets", "--start-record-name", self.name,
                                      "--start-record-type", "TXT", "--max-items", "1"))
        records = result["ResourceRecordSets"]
        if not records or records[0]["Name"].lower() != self.name or records[0]["Type"] != "TXT":
            return None, None
        record = records[0]
        values = record.get("ResourceRecords", [])
        if set(record) != {"Name", "Type", "TTL", "ResourceRecords"} or len(values) != 1:
            raise ValueError("Expected one simple DNSLink TXT record")
        match = re.fullmatch(r'"dnslink=/ipfs/(bafybei[a-z2-7]{52})"', values[0]["Value"])
        if not match:
            raise ValueError("Unexpected DNSLink target")
        return record, match.group(1)

    def read(self):
        return self.record()[1]

    def replace(self, old, target):
        record, actual = self.record()
        if actual != old:
            raise ValueError("DNSLink changed while checking the release")
        new = {"Name": self.name, "Type": "TXT", "TTL": record["TTL"] if record else 60,
               "ResourceRecords": [{"Value": '"dnslink=/ipfs/' + target + '"'}]}
        changes = [{"Action": "DELETE", "ResourceRecordSet": record}] if record else []
        changes.append({"Action": "CREATE", "ResourceRecordSet": new})
        result = json.loads(self.call("change-resource-record-sets", "--change-batch", json.dumps({"Changes": changes})))
        self.run(["aws", "route53", "wait", "resource-record-sets-changed", "--id", result["ChangeInfo"]["Id"]])


def staged(root, cid):
    if not isinstance(cid, str) or not CID.fullmatch(cid):
        raise ValueError("Expected a CIDv1 UnixFS directory")
    path = root / "releases" / cid
    if not path.is_dir() or path.resolve() != path:
        raise ValueError("Release directory is missing or is a symlink")
    return path


def switch(root, target, dns, verify):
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
        dns = Route53(os.environ["ROUTE53_ZONE_ID"], os.environ["DNSLINK_DOMAIN"])
        hosts = [os.environ["PIN_HOST_A"], os.environ["PIN_HOST_B"]]
        old = switch(Path(os.environ.get("RELEASE_ROOT", "/var/www/mm")), sys.argv[1], dns,
                     lambda path, cid: verify_candidate(path, cid, hosts))
        print("Serving", sys.argv[1], "previous EC2 release:", old or "(first release)")
    except (OSError, ValueError, KeyError, subprocess.SubprocessError) as error:
        sys.exit(str(error))
