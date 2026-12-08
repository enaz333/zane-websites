"""Exercise the entire post-upload verifier on built pages before production."""
import contextlib
import io
import json
import os
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest.mock import Mock, patch
from urllib.error import URLError
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import check_portfolio_live as live

VERSION = {"commit": "a" * 40, "sourceRevision": "b" * 64}
OLD = {"commit": "c" * 40, "sourceRevision": "d" * 64}


def result(version):
    response = io.BytesIO(json.dumps(version).encode())
    response.status = 200
    return response


class RevisionContractTests(unittest.TestCase):
    def test_stale_and_transient_probes_converge_without_accepting_the_old_release(self):
        with (patch.object(live, "urlopen", side_effect=[URLError("temporary"), result(OLD), result(VERSION)]) as fetch,
              patch.object(live.time, "sleep") as sleep):
            self.assertEqual(live.live_release("https://example.invalid", VERSION, attempts=3), VERSION)
        self.assertEqual(sleep.call_count, 2)
        urls = [call.args[0].full_url for call in fetch.call_args_list]
        self.assertEqual(len(set(urls)), 3)
        self.assertTrue(all("release=" + VERSION["commit"] in url for url in urls))
        self.assertTrue(all(call.args[0].get_header("Cache-control") == "no-cache" for call in fetch.call_args_list))

    def test_persistent_wrong_revision_stops_with_expected_and_observed_commits(self):
        with patch.object(live, "urlopen", side_effect=lambda *a, **k: result(OLD)) as fetch:
            with self.assertRaises(ValueError) as error:
                live.live_release("https://example.invalid", VERSION, attempts=3, delay=0)
        self.assertEqual(fetch.call_count, 3)
        self.assertIn(VERSION["commit"], str(error.exception))
        self.assertIn(OLD["commit"], str(error.exception))

    def test_correct_commit_with_wrong_source_fingerprint_still_fails(self):
        with patch.object(live, "urlopen", return_value=result({**VERSION, "sourceRevision": OLD["sourceRevision"]})):
            with self.assertRaisesRegex(ValueError, "fingerprint mismatch"):
                live.live_release("https://example.invalid", VERSION, attempts=1)

    def test_built_stamp_must_match_the_exact_release_before_network_calls(self):
        with tempfile.TemporaryDirectory() as folder:
            directory = Path(folder)
            path = directory / "portfolio-version.json"
            for stamp in (OLD, {**VERSION, "sourceRevision": None}, [], {"commit": VERSION["commit"]}):
                path.write_text(json.dumps(stamp))
                with self.subTest(stamp=stamp), self.assertRaises(ValueError):
                    live.built_release(VERSION["commit"], directory)
            path.write_text(json.dumps(VERSION))
            self.assertEqual(live.built_release(VERSION["commit"], directory), VERSION)
            with self.assertRaises(ValueError):
                live.built_release("local", directory)


class FullReleaseContractTests(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.directory = Path(self.folder.name)
        self.directory.joinpath("portfolio-version.json").write_text(json.dumps(VERSION))
        self.directory.joinpath("index.html").write_bytes(live.PUBLIC.joinpath("index.html").read_bytes())
        self.media = json.loads(live.MANIFEST.read_text())
        self.requests = []
        self.stale_reads = 0
        self.broken = None
        fixture = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_HEAD(self):
                self.do_GET()

            def do_GET(self):
                path = urlsplit(self.path).path
                fixture.requests.append((self.command, path))
                headers, status, body = {}, 200, b""
                if path == "/portfolio-version.json":
                    version = OLD if fixture.stale_reads else VERSION
                    fixture.stale_reads = max(0, fixture.stale_reads - 1)
                    body = json.dumps(version).encode()
                elif path == "/__studio/index.html":
                    status = 404
                elif path in fixture.media:
                    asset = fixture.media[path]
                    if self.headers.get("Range"):
                        body = bytes(127)
                        status = 200 if fixture.broken == "range" else 206
                        headers["Content-Range"] = "bytes 0-126/37455625"
                    else:
                        headers["Content-Length"] = str(asset["size"] + (1 if fixture.broken == "media" else 0))
                else:
                    allowed = ["/", *["/" + slug + "/" for slug in (
                        "roses-of-the-rubble", "cicadas", "neighbors-of-the-past", "social-impact-buildfest",
                        "arrrduino", "moonlight-opera", "presidio", "tedx", "photography")]]
                    if path in allowed:
                        body = live.PUBLIC.joinpath(path.strip("/") or ".", "index.html").read_bytes()
                        if fixture.broken == "heading" and path == "/":
                            body = b'<h2 id="about-heading">Wrong release</h2>'
                    else:
                        status = 404
                self.send_response(status)
                for key, value in headers.items():
                    self.send_header(key, value)
                if "Content-Length" not in headers:
                    self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                if self.command != "HEAD":
                    self.wfile.write(body)

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.origin = "http://127.0.0.1:" + str(self.server.server_port)

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()
        self.folder.cleanup()

    def verify(self):
        with (patch.dict(os.environ, {"EXPECTED_PORTFOLIO_SHA": VERSION["commit"]}),
              contextlib.redirect_stdout(io.StringIO()),
              patch.object(live, "candidate") as legacy):
            # The external legacy service uses its separate route tests; it is never
            # contacted by this synthetic loopback fixture and remains required here.
            live.verify(self.origin, directory=self.directory,
                        version_attempts=3, version_delay=0)
            legacy.assert_called_once()

    def test_entire_verifier_passes_real_built_pages_after_stale_responses(self):
        self.stale_reads = 2
        self.verify()
        self.assertEqual(self.requests.count(("GET", "/portfolio-version.json")), 3)
        self.assertIn(("GET", "/__studio/index.html"), self.requests)
        self.assertIn(("GET", "/photography/"), self.requests)
        for path in self.media:
            self.assertIn(("HEAD", path), self.requests)

    def test_heading_failure_is_detected_by_the_entire_verifier(self):
        self.broken = "heading"
        with self.assertRaisesRegex(ValueError, "heading does not match"):
            self.verify()

    def test_range_and_media_failures_still_fail_after_revision_converges(self):
        for broken, message in (("range", "byte ranges"), ("media", "cloud media")):
            self.stale_reads = 1
            self.broken = broken
            with self.subTest(broken=broken), self.assertRaisesRegex(ValueError, message):
                self.verify()
