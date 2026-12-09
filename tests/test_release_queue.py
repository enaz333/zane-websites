from pathlib import Path
import unittest


class ProductionQueueTests(unittest.TestCase):
    def test_all_shared_production_lanes_keep_pending_runs(self):
        workflows = Path(__file__).resolve().parents[1] / ".github/workflows"
        for name in ("deploy.yml", "portfolio-release.yml", "studio-auto-publish.yml"):
            with self.subTest(workflow=name):
                config = (workflows / name).read_text().split("\nconcurrency:\n", 1)[1].split("\n\n", 1)[0]
                self.assertIn("cloudflare-production", config)
                self.assertIn("  queue: max", config.splitlines())
                self.assertIn("  cancel-in-progress: false", config.splitlines())
