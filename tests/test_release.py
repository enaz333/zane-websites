import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import deploy_workers as release
from projects import load


VERSION = {"commit": "a" * 40, "sourceRevision": "b" * 64}


class ReleaseTests(unittest.TestCase):
    def test_wrong_built_revision_stops_before_cloudflare_or_upload(self):
        with (
            patch.dict(os.environ, {"CLOUDFLARE_ACCOUNT_ID": "a" * 32,
                                    "CLOUDFLARE_API_TOKEN": "synthetic"}, clear=True),
            patch("check_portfolio_live.built_release", side_effect=ValueError("Built portfolio revision mismatch")),
            patch.object(release, "Cloudflare") as api,
            patch.object(release.subprocess, "run") as upload,
        ):
            with self.assertRaisesRegex(ValueError, "Built portfolio revision"):
                release.publish(load(), {"personal"})
            api.assert_not_called()
            upload.assert_not_called()

    def test_failed_live_revision_check_still_rolls_back_after_upload(self):
        versions = {"personal": "prior"}
        operations = []

        def wrangler(command, **kwargs):
            action = command[3]
            versions["personal"] = "candidate" if action == "deploy" else "prior"
            operations.append(action)

        with (
            patch.dict(os.environ, {"CLOUDFLARE_ACCOUNT_ID": "a" * 32,
                                    "CLOUDFLARE_API_TOKEN": "synthetic",
                                    "VERIFY_PORTFOLIO_RELEASE": "true"}, clear=True),
            patch("check_portfolio_live.built_release", return_value=VERSION),
            patch("check_portfolio_live.verify", side_effect=ValueError("Live revision remained wrong")),
            patch.object(release.Cloudflare, "request", return_value={}),
            patch.object(release, "active_version", side_effect=lambda *a, **kw: versions["personal"]),
            patch.object(release, "verify_portfolio_runtime"),
            patch.object(release, "check_project_routes"),
            patch.object(release, "verify_legacy"),
            patch.object(release, "record"),
            patch.object(release.subprocess, "run", side_effect=wrangler),
        ):
            with self.assertRaisesRegex(ValueError, "Live revision remained wrong"):
                release.publish(load(), {"personal"})
        self.assertEqual(operations, ["deploy", "rollback"])
        self.assertEqual(versions["personal"], "prior")

    def test_portfolio_requires_encrypted_core_settings_and_exact_runtime_bindings(self):
        bindings = [{"name": name, "type": "secret_text"} for name in (
            "PORTFOLIO_ACCESS_TEAM_ORIGIN", "PORTFOLIO_ACCESS_AUD",
            "PORTFOLIO_OWNER_EMAIL", "PORTFOLIO_GITHUB_TOKEN")]
        with patch.object(release.Cloudflare, "request", return_value={"bindings": bindings}):
            release.verify_portfolio_runtime(release.Cloudflare("synthetic"), "a" * 32)
            with self.assertRaisesRegex(ValueError, "activation"):
                release.verify_portfolio_runtime(release.Cloudflare("synthetic"), "a" * 32, deployed=True)
        bindings.extend([
            {"name": "PORTFOLIO_STUDIO_ENABLED", "type": "plain_text", "text": "true"},
            {"name": "PORTFOLIO_DATA", "type": "r2_bucket", "bucket_name": "zane-portfolio-private"},
            {"name": "PHOTO_NOTES", "type": "service", "service": "zane-photo-notes"},
        ])
        with patch.object(release.Cloudflare, "request", return_value={"bindings": bindings}):
            release.verify_portfolio_runtime(release.Cloudflare("synthetic"), "a" * 32, deployed=True)
            bindings[0]["type"] = "plain_text"
            with self.assertRaisesRegex(ValueError, "encrypted"):
                release.verify_portfolio_runtime(release.Cloudflare("synthetic"), "a" * 32)
            bindings[0]["type"] = "secret_text"
            bindings[-2]["bucket_name"] = "unintended-bucket"
            with self.assertRaisesRegex(ValueError, "binding"):
                release.verify_portfolio_runtime(release.Cloudflare("synthetic"), "a" * 32, deployed=True)

    def test_missing_portfolio_settings_stop_before_any_worker_upload(self):
        with (
            patch.dict(os.environ, {"CLOUDFLARE_ACCOUNT_ID": "a" * 32,
                                    "CLOUDFLARE_API_TOKEN": "synthetic",
                                    "VERIFY_PORTFOLIO_RELEASE": "true"}, clear=True),
            patch("check_portfolio_live.built_release", return_value=VERSION),
            patch.object(release.Cloudflare, "request", return_value={"bindings": []}),
            patch.object(release.subprocess, "run") as run,
        ):
            with self.assertRaisesRegex(ValueError, "encrypted"):
                release.publish(load(), {"personal"})
            run.assert_not_called()

    def test_portfolio_runtime_failure_restores_the_previous_worker(self):
        versions = {"personal": "prior"}
        operations = []

        def wrangler(command, **kwargs):
            action = command[3]
            versions["personal"] = "candidate" if action == "deploy" else "prior"
            operations.append(action)

        with (
            patch.dict(os.environ, {"CLOUDFLARE_ACCOUNT_ID": "a" * 32,
                                    "CLOUDFLARE_API_TOKEN": "synthetic",
                                    "VERIFY_PORTFOLIO_RELEASE": "true"}, clear=True),
            patch("check_portfolio_live.built_release", return_value=VERSION),
            patch.object(release.Cloudflare, "request", return_value={"bindings": []}),
            patch.object(release, "active_version", side_effect=lambda *a, **kw: versions["personal"]),
            patch.object(release, "verify_portfolio_runtime", side_effect=[None, ValueError("missing binding")]),
            patch.object(release, "check_project_routes"),
            patch.object(release, "record"),
            patch.object(release.subprocess, "run", side_effect=wrangler),
        ):
            with self.assertRaisesRegex(ValueError, "missing binding"):
                release.publish(load(), {"personal"})
        self.assertEqual(operations, ["deploy", "rollback"])
        self.assertEqual(versions["personal"], "prior")

    def test_missing_credentials_stop_before_api_calls(self):
        with patch.dict(os.environ, {}, clear=True), patch.object(release, "Cloudflare") as api:
            with self.assertRaisesRegex(ValueError, "account ID and Worker deploy token"):
                release.publish(load(), {"personal"})
            api.assert_not_called()

    def test_applies_dependencies_and_restores_in_reverse_order(self):
        projects = load()
        selected = {"photo-notes", "personal", "club", "acl", "coachella"}
        versions = dict.fromkeys(selected, "prior")
        operations = []

        def wrangler(command, **kwargs):
            if command[3] == "deploy":
                slug = Path(command[-1]).parent.name
                versions[slug] = "candidate"
            else:
                slug = command[6].removeprefix("zane-")
                versions[slug] = "prior"
            operations.append((command[3], slug))
            self.assertNotIn("CLOUDFLARE_DOMAIN_API_TOKEN", kwargs["env"])

        with (
            patch.dict(os.environ, {"CLOUDFLARE_ACCOUNT_ID": "a" * 32,
                                    "CLOUDFLARE_API_TOKEN": "test",
                                    "CLOUDFLARE_DOMAIN_API_TOKEN": "test-domain"}, clear=True),
            patch("check_portfolio_live.built_release", return_value=VERSION),
            patch("check_portfolio_live.verify"),
            patch.object(release, "verify_portfolio_runtime"),
            patch.object(release, "active_version", side_effect=lambda a, b, slug, **kw: versions[slug]),
            patch.object(release, "check_project_routes"),
            patch.object(release, "check"),
            patch.object(release, "record"),
            patch.object(release, "verify_legacy", side_effect=ValueError("route regression")),
            patch.object(release.subprocess, "run", side_effect=wrangler),
        ):
            with self.assertRaisesRegex(ValueError, "route regression"):
                release.publish(projects, selected)
        deployed = [slug for action, slug in operations if action == "deploy"]
        restored = [slug for action, slug in operations if action == "rollback"]
        self.assertLess(deployed.index("photo-notes"), deployed.index("personal"))
        self.assertLess(deployed.index("personal"), deployed.index("club"))
        self.assertEqual(restored, deployed[::-1])
        self.assertEqual(set(versions.values()), {"prior"})

    def test_invalid_credentials_cannot_be_mistaken_for_a_missing_worker(self):
        with patch.object(release.Cloudflare, "request",
                          side_effect=release.CloudflareError("GET", "/settings", 403, {10000})):
            with self.assertRaises(release.CloudflareError):
                release.active_version(release.Cloudflare("test"), "a" * 32, "example",
                                       allow_missing=True)

    def test_split_traffic_stops_publish(self):
        response = {"deployments": [{"created_on": "2026-11-12", "versions": [
            {"percentage": 90}, {"percentage": 10},
        ]}]}
        with patch.object(release.Cloudflare, "request", side_effect=[{}, response]):
            with self.assertRaisesRegex(ValueError, "split traffic"):
                release.active_version(release.Cloudflare("test"), "a" * 32, "personal")
