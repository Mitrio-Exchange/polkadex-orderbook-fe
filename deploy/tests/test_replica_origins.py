from contextlib import nullcontext
from pathlib import Path
import unittest
from unittest.mock import patch

import rehearse


class ReplicaOrigins(unittest.TestCase):
    def test_verifies_deployed_site_and_both_imported_replicas_together(self):
        temp = Path("/fixture")
        record = temp / "release.json"
        def serve_fixture(root, workdir, nginx):
            self.assertEqual(workdir, temp)
            self.assertFalse(nginx)
            return nullcontext("https://" + root.name + ".example.org/")
        with patch.object(rehearse, "serve", side_effect=serve_fixture), patch.object(rehearse.subprocess, "run") as run:
            rehearse.verify_replica_origins(record, "https://site.example.org/", temp)
        run.assert_called_once_with([
            "node", str(rehearse.ROOT / "scripts/verify-release-host.mjs"), str(record),
            "https://site.example.org/", "https://copy-pin-a.example.org/", "https://copy-pin-b.example.org/"
        ], check=True)
