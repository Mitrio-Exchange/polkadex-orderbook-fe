import pathlib
import unittest

SNIPPET = pathlib.Path(__file__).resolve().parents[1] / "nginx-release-locations.conf"


class StaticSite(unittest.TestCase):
    def test_static_release_preserves_hash_routes_and_rejects_missing_assets(self):
        config = SNIPPET.read_text()
        self.assertIn('return 302 "/#$request_uri";', config)
        self.assertIn("try_files $uri =404;", config)
        self.assertIn("no-store", config)
        self.assertIn("immutable", config)
        self.assertNotIn("proxy_pass", config)
