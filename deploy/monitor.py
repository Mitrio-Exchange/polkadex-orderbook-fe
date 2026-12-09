#!/usr/bin/env python3
"""One read-only check for the operator's scheduler. Publish only the public snapshot."""
from concurrent.futures import ThreadPoolExecutor
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import tempfile
import time
from urllib.parse import urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, Request

OWNERS = {"site": "web operations", "gateway": "venue operations", "rpc": "RPC operations",
          "indexer": "indexer operations", "rateLimits": "venue operations", "sponsor": "sponsor treasury"}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def read_json(url, data=None, raw=False):
    target = urlsplit(url)
    if target.scheme != "https" or not target.hostname or target.username or target.password or target.fragment or target.query:
        raise ValueError("Expected a public HTTPS endpoint")
    request = Request(url, data=json.dumps(data).encode() if data is not None else None,
                      headers={"Accept":"application/json","Content-Type":"application/json","Cache-Control":"no-cache"})
    with build_opener(NoRedirect()).open(request, timeout=4) as response:
        body = response.read(65537)
        if len(body) > 65536:
            raise ValueError("Oversize probe result")
        return body if raw else json.loads(body)


def natural(value):
    if type(value) is int and value >= 0:
        return value
    if isinstance(value, str) and re.fullmatch(r"(0|[1-9][0-9]{0,39})", value):
        return int(value)
    raise ValueError("Expected unsigned integer")


def snapshot(config, samples, now, read=read_json):
    genesis = config["genesisHash"]
    max_lag = natural(config["maxLag"])

    def site():
        stamp = read(config["site"].rstrip("/") + "/ipfs-release.json")
        return (stamp["source"]["dirty"] is False and stamp["source"]["commit"] == config["siteCommit"]
                and hashlib.sha256(read(config["site"].rstrip("/") + "/", raw=True)).hexdigest() == stamp["files"]["index.html"])

    def gateway():
        status = read(config["gateway"])
        return status["fatal"] is False and status["order_entry_open"] is True and natural(status["chain_lag"]) <= max_lag

    def rpc():
        def call(method, params):
            result = read(config["rpc"], {"jsonrpc":"2.0","method":method,"params":params,"id":1})
            if result["jsonrpc"] != "2.0" or result["id"] != 1 or "error" in result:
                raise ValueError("Invalid RPC reply")
            return result["result"]
        if call("chain_getBlockHash", [0]) != genesis:
            return False
        health = call("system_health", [])
        return health["isSyncing"] is False and (health["shouldHavePeers"] is False or natural(health["peers"]) > 0)

    def indexer():
        data = read(config["indexer"], {"query":"{ _metadata { genesisHash lastProcessedHeight targetHeight } }"})
        meta = data["data"]["_metadata"]
        lag = natural(meta["targetHeight"]) - natural(meta["lastProcessedHeight"])
        return not data.get("errors") and meta["genesisHash"] == genesis and 0 <= lag <= max_lag

    def check(probe):
        try:
            return "up" if probe() else "down"
        except (OSError, ValueError, KeyError, IndexError, TypeError, AttributeError):
            return "down"

    probes = {"site":site,"gateway":gateway,"rpc":rpc,"indexer":indexer}
    with ThreadPoolExecutor(max_workers=len(probes)) as pool:
        services = dict(zip(probes, pool.map(check, probes.values())))
    usages = {"rateLimits":("rateLimited", lambda n: n <= natural(config["maxRateLimited"])),
              "sponsor":("sponsorUnits", lambda n: n >= natural(config["minSponsorUnits"]))}
    for name, (field, healthy) in usages.items():
        services[name] = "unknown"
        try:
            if 0 <= now - natural(samples["checkedAt"]) < 300000:
                services[name] = "up" if healthy(natural(samples[field])) else "down"
        except (ValueError, KeyError, TypeError):
            pass
    return {"schema":1, "genesisHash":genesis, "venueId":config["venueId"], "checkedAt":now, "services":services}


def alerts(result):
    return [name + " " + state + ": " + OWNERS[name] for name,state in result["services"].items() if state != "up"]


def publish(path, result):
    with tempfile.NamedTemporaryFile("w", dir=path.parent, prefix=".status-", delete=False) as temp:
        staged = Path(temp.name)
        try:
            json.dump(result,temp,sort_keys=True)
            temp.write("\n")
            temp.flush()
            os.chmod(staged, 0o644)
            os.replace(staged,path)
        finally:
            staged.unlink(missing_ok=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("config","samples","output"):
        parser.add_argument(name,type=Path)
    args = parser.parse_args()
    try:
        cfg = json.loads(args.config.read_text())
        if not re.fullmatch(r"0x[0-9a-f]{64}", cfg["genesisHash"]) or str(natural(cfg["venueId"])) != cfg["venueId"]:
            raise ValueError("Invalid identity")
        if not re.fullmatch("[0-9a-f]{40}",cfg["siteCommit"]):
            raise ValueError("Invalid release commit")
        for setting in ("maxLag", "maxRateLimited", "minSponsorUnits"):
            natural(cfg[setting])
        try:
            sample = json.loads(args.samples.read_text())
        except (OSError, ValueError):
            sample = None
        result = snapshot(cfg, sample, int(time.time()*1000))
        publish(args.output, result)
        problems = alerts(result)
        if problems:
            print("\n".join(problems))
        raise SystemExit(1 if problems else 0)
    except (ValueError, KeyError, TypeError, OSError):
        raise SystemExit("Monitor configuration or publication failed. Inspect the operator files.")
