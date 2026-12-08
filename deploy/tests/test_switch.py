import importlib.util
import os
import pathlib
import tempfile
import unittest
from unittest.mock import Mock

MODULE = pathlib.Path(__file__).resolve().parents[1] / "switch-release.py"
spec = importlib.util.spec_from_file_location("switch_release", MODULE)
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)

A = "bafybei" + "a" * 52
B = "bafybei" + "b" * 52
C = "bafybei" + "c" * 52


class SwitchTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = pathlib.Path(self.temp.name).resolve()
        for cid in [A, B]:
            (self.root / "releases" / cid).mkdir(parents=True)
        self.current = self.root / "current"
        self.current.symlink_to("releases/" + A)
        self.dns = Mock()
        self.txt = A
        self.dns.read.side_effect = lambda: self.txt
        def replace(old, new):
            self.assertEqual(old, self.txt)
            self.txt = new
        self.dns.replace.side_effect = replace
        self.check = Mock()

    def switch(self, target):
        release.switch(self.root, target, self.dns, self.check)

    def test_switch_retry_and_one_command_rollback(self):
        self.switch(B)
        self.assertEqual((self.txt, self.current.resolve().name), (B, B))
        self.switch(B)
        self.dns.replace.assert_called_once_with(A, B)
        self.switch(A)
        self.assertEqual((self.txt, self.current.resolve().name), (A, A))
        self.check.assert_any_call(self.root / "releases" / A, A)

    def test_bootstrap_creates_only_from_an_empty_site(self):
        self.current.unlink()
        self.txt = None
        self.switch(A)
        self.dns.replace.assert_called_once_with(None, A)
        self.assertEqual(self.current.resolve().name, A)

    def test_rollback_after_dns_only_switch_can_return_to_old_host(self):
        self.txt = B
        self.switch(A)
        self.dns.replace.assert_called_once_with(B, A)
        self.assertEqual(self.current.resolve().name, A)

    def test_checks_target_before_touching_either_pointer(self):
        self.check.side_effect = ValueError("missing pin")
        with self.assertRaises(ValueError): self.switch(B)
        self.assertEqual((self.txt, self.current.resolve().name), (A, A))
        self.dns.replace.assert_not_called()

    def test_dns_rejection_leaves_current_host_untouched(self):
        self.dns.replace.side_effect = RuntimeError("stale DNS")
        with self.assertRaises(RuntimeError): self.switch(B)
        self.assertEqual(self.current.resolve().name, A)

    def test_resume_after_dns_completed_and_refuse_unrelated_drift(self):
        self.txt = C
        with self.assertRaises(ValueError): self.switch(B)
        self.txt = B
        self.switch(B)
        self.dns.replace.assert_not_called()
        self.assertEqual(self.current.resolve().name, B)

    def test_refuses_unstaged_or_escaping_directory(self):
        with self.assertRaises(ValueError): self.switch("../current")
        (self.root / "releases" / C).symlink_to(self.root / "releases" / B)
        with self.assertRaises(ValueError): self.switch(C)
        self.dns.replace.assert_not_called()

    def test_two_recursive_pins_need_different_peer_ids(self):
        command = Mock(side_effect=['{"ID":"peer-a"}', A, '{"ID":"peer-a"}', A])
        with self.assertRaises(ValueError):
            release.check_pins(["pin-a","pin-b"], A, command)
        command = Mock(side_effect=['{"ID":"peer-a"}', A, '{"ID":"peer-b"}', A])
        release.check_pins(["pin-a","pin-b"], A, command)
        self.assertTrue(any("--type=recursive" in args.args[0] for args in command.call_args_list))

class Route53Test(unittest.TestCase):
    def test_compare_and_swap_preserves_record_ttl_and_waits_for_acknowledgement(self):
        import json
        calls = []
        old = {"Name":"_dnslink.site.example.", "Type":"TXT", "TTL":120, "ResourceRecords":[{"Value":'"dnslink=/ipfs/' + A + '"'}]}
        def aws(args):
            calls.append(args)
            if "list-resource-record-sets" in args:
                return json.dumps({"ResourceRecordSets":[old]})
            if "change-resource-record-sets" in args:
                return json.dumps({"ChangeInfo":{"Id":"/change/fixture"}})
            return ""
        dns = release.Route53("zone","site.example",aws)
        self.assertEqual(dns.read(), A)
        dns.replace(A,B)
        change = next(c for c in calls if "change-resource-record-sets" in c)
        edits = json.loads(change[change.index("--change-batch")+1])["Changes"]
        self.assertEqual([e["Action"] for e in edits], ["DELETE","CREATE"])
        self.assertEqual(edits[0]["ResourceRecordSet"],old)
        self.assertEqual(edits[1]["ResourceRecordSet"]["TTL"],120)
        self.assertIn(B, edits[1]["ResourceRecordSet"]["ResourceRecords"][0]["Value"])
        self.assertIn("wait",calls[-1])

    def test_refuses_unrelated_or_multiple_txt_values(self):
        import json
        rr = {"Name":"_dnslink.site.example.", "Type":"TXT", "TTL":60,
              "ResourceRecords":[{"Value":'"dnslink=/ipfs/'+A+'"'},{"Value":'"other"'}]}
        dns = release.Route53("zone","site.example",lambda args:json.dumps({"ResourceRecordSets":[rr]}))
        with self.assertRaises(ValueError): dns.read()


if __name__ == "__main__":
    unittest.main()
