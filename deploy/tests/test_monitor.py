import hashlib
import importlib.util
import json
import pathlib
import tempfile
import unittest

spec = importlib.util.spec_from_file_location("monitor", pathlib.Path(__file__).resolve().parents[1] / "monitor.py")
monitor = importlib.util.module_from_spec(spec)
spec.loader.exec_module(monitor)

NOW = 1796751000000
GENESIS = "0x" + "ab" * 32
COMMIT = "bc" * 20
class MonitorTest(unittest.TestCase):
    def setUp(self):
        self.config = dict(genesisHash=GENESIS, venueId="4", site="https://site.invalid/",
                           gateway="https://venue.invalid/healthz", rpc="https://rpc.invalid/",
                           indexer="https://indexer.invalid/graphql", maxLag=12, maxRateLimited=4,
                           minSponsorUnits="9007199254740993", siteCommit=COMMIT)
        self.stats = dict(checkedAt=NOW, rateLimited=2, sponsorUnits="9007199254740994")
        self.results = {}
        self.calls = []
    def read(self,url,data=None,raw=False):
        self.calls.append((url,data))
        if url in self.results: return self.results[url]
        if raw: return b"release document"
        if url.endswith("ipfs-release.json"): return {"source":{"dirty":False,"commit":COMMIT},"files":{"index.html":hashlib.sha256(b"release document").hexdigest()}}
        if url==self.config["gateway"]: return {"fatal":False,"order_entry_open":True,"chain_lag":2}
        if url==self.config["indexer"]: return {"data":{"_metadata":{"genesisHash":GENESIS,"lastProcessedHeight":30,"targetHeight":39}}}
        if data["method"]=="chain_getBlockHash": return {"jsonrpc":"2.0","id":data["id"],"result":GENESIS}
        return {"jsonrpc":"2.0","id":data["id"],"result":{"isSyncing":False,"peers":3,"shouldHavePeers":True}}
    def run_check(self):
        return monitor.snapshot(self.config,self.stats,NOW,self.read)
    def test_healthy_services_and_minimal_public_output(self):
        result=self.run_check()
        self.assertEqual(result,dict(schema=1,genesisHash=GENESIS,venueId="4",checkedAt=NOW,services={
            "site":"up","gateway":"up","rpc":"up","indexer":"up","rateLimits":"up","sponsor":"up"}))
        self.assertIn(("https://site.invalid/ipfs-release.json",None),self.calls)
        self.assertEqual(sorted(d["method"] for u,d in self.calls if u==self.config["rpc"]),["chain_getBlockHash","system_health"])
    def test_upstream_200_with_wrong_identity_or_outage_is_not_healthy(self):
        self.results={self.config["rpc"]:{"jsonrpc":"2.0","id":1,"result":"wrong"},self.config["indexer"]:{"data":{"_metadata":{
            "genesisHash":"wrong","lastProcessedHeight":10,"targetHeight":10}}},
            self.config["gateway"]:{"fatal":False,"order_entry_open":False,"chain_lag":0},
            self.config["site"]+"ipfs-release.json":{"source":{"dirty":False,"commit":"other"}}}
        self.assertEqual([self.run_check()["services"][k] for k in ("site","gateway","rpc","indexer")],["down"]*4)
    def test_site_with_a_valid_stamp_but_the_wrong_homepage_pages_web_operations(self):
        self.results[self.config["site"]] = b"proxy error page"
        self.assertEqual(self.run_check()["services"]["site"],"down")

    def test_lag_integer_float_and_missing_private_samples(self):
        self.stats.update(rateLimited=5,sponsorUnits="9007199254740992")
        self.results[self.config["indexer"]]={"data":{"_metadata":{"genesisHash":GENESIS,"lastProcessedHeight":30,"targetHeight":43}}}
        services=self.run_check()["services"]
        self.assertEqual((services["rateLimits"],services["sponsor"],services["indexer"]),("down","down","down"))
        for stats in [None,{},dict(self.stats,checkedAt=NOW-310000),dict(self.stats,checkedAt=NOW+60000),
                      dict(self.stats,rateLimited=True,sponsorUnits=-1)]:
            self.stats=stats
            services=self.run_check()["services"]
            self.assertEqual((services["rateLimits"],services["sponsor"]),("unknown","unknown"))
    def test_endpoint_failure_isolated_and_private_detail_removed(self):
        def read(url,data=None,raw=False):
            if url==self.config["indexer"]: raise OSError("fixture-private-provider-detail")
            return self.read(url,data,raw)
        result=monitor.snapshot(self.config,self.stats,NOW,read)
        self.assertEqual(result["services"]["indexer"],"down")
        self.assertEqual(result["services"]["gateway"],"up")
        self.assertNotIn("fixture-private-provider-detail",json.dumps(result))
    def test_writes_complete_snapshot_and_maps_incidents_to_owners(self):
        with tempfile.TemporaryDirectory() as temp:
            out=pathlib.Path(temp)/"status.json"
            result=self.run_check()
            monitor.publish(out,result)
            self.assertEqual(json.loads(out.read_text()),result)
            self.assertEqual(monitor.alerts(result),[])
            result["services"].update(rpc="down",sponsor="unknown")
            self.assertEqual(monitor.alerts(result),["rpc down: RPC operations","sponsor unknown: sponsor treasury"])
