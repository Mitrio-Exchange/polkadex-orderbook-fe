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

class CloudflareTest(unittest.TestCase):
    def setUp(self):
        self.record = {"id":"f" * 32, "type":"TXT", "name":"_dnslink.site.example",
                       "ttl":120, "content":'"dnslink=/ipfs/' + A + '"'}
        self.request = Mock(side_effect=self.api)
        self.dns = release.CloudflareDNS("site.example", self.request)

    def api(self, method, suffix, data=None):
        if method == "GET":
            return [self.record] if self.record else []
        if method == "PATCH":
            self.assertEqual(suffix, "/" + self.record["id"])
            self.assertEqual(set(data), {"content"})
            self.record.update(data)
        if method == "POST":
            self.record = {**data, "id":"a" * 32}
        return self.record

    def test_reads_quoted_txt_then_patches_only_content_and_confirms(self):
        self.assertEqual(self.dns.read(), A)
        self.dns.replace(A,B)
        self.assertEqual(self.dns.read(), B)
        self.assertEqual(self.record["ttl"], 120)
        self.request.assert_any_call("PATCH", "/" + self.record["id"], {"content":"dnslink=/ipfs/"+B})

    def test_bootstrap_creates_a_txt_record_at_the_dnslink_name(self):
        self.record = None
        self.dns.replace(None,A)
        self.assertEqual(self.record["name"], "_dnslink.site.example")
        self.assertEqual(self.record["type"], "TXT")
        self.assertEqual(self.dns.read(), A)

    def test_refuses_stale_or_ambiguous_records_before_editing(self):
        with self.assertRaises(ValueError): self.dns.replace(B,A)
        for records in [[self.record,self.record], [{**self.record,"content":"other"}]]:
            self.request.side_effect = lambda *args: records
            with self.assertRaises(ValueError): self.dns.read()
        self.assertTrue(all(c.args[0] == "GET" for c in self.request.call_args_list))

    def test_rejected_or_unconfirmed_writes_fail(self):
        self.request.side_effect = lambda method,*args: [self.record] if method == "GET" else {}
        with self.assertRaises(ValueError):
            self.dns.replace(A,B)

    def test_checks_all_authoritative_answers_and_detects_stale_dns(self):
        expected = '"dnslink=/ipfs/' + A + '"'
        read = Mock(side_effect=[expected,expected])
        release.confirm_dns("site.example", ["ns-a.example","ns-b.example"], A, read, attempts=1)
        self.assertEqual(read.call_count, 2)
        with self.assertRaises(ValueError):
            release.confirm_dns("site.example", ["ns-a.example","ns-b.example"], A,
                                Mock(side_effect=[expected,'"dnslink=/ipfs/' + B + '"']), attempts=1)


if __name__ == "__main__":
    unittest.main()
