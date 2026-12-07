import io
import os
import sys
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import check_portfolio_live as live


def response(html, status=200):
    result = io.BytesIO(html.encode())
    result.status = status
    return result


class PortfolioLiveTests(unittest.TestCase):
    def test_equivalent_entities_and_inline_formatting_pass(self):
        expected = '<h2 id="about-heading">Hi, I\'m Zane.</h2>'
        for text in ("Hi, I&#x27;m Zane.", "Hi, I&#39;m Zane.",
                     "Hi, I&apos;m Zane.", "Hi, <strong>I'm</strong> Zane."):
            with self.subTest(text=text):
                opener = Mock()
                opener.open.return_value = response('<h2 id="about-heading">' + text + '</h2>')
                live.verify_homepage(opener, "https://example.invalid", expected)

    def test_current_generated_homepage_passes_the_release_check(self):
        html = (Path(__file__).resolve().parents[1] / "sites/personal/public/index.html").read_text()
        opener = Mock()
        opener.open.return_value = response(html)
        live.verify_homepage(opener, "https://example.invalid", html)

    def test_copy_edits_and_breaks_use_the_current_release_content(self):
        expected = '<h2 id="about-heading">A new\n<strong>heading</strong></h2>'
        actual = '<h2 id="about-heading">A new<br><strong>heading</strong></h2>'
        opener = Mock()
        opener.open.return_value = response(actual)
        live.verify_homepage(opener, "https://example.invalid", expected)

    def test_wrong_empty_missing_duplicate_or_error_pages_fail(self):
        expected = '<h2 id="about-heading">Expected heading</h2>'
        cases = [('<h2 id="about-heading">Wrong heading</h2>', 200),
                 ('<h2 id="about-heading"></h2>', 200),
                 ('<script>Expected heading</script>', 200),
                 (expected + expected, 200), (expected, 404)]
        for html, status in cases:
            with self.subTest(html=html, status=status):
                opener = Mock()
                opener.open.return_value = response(html, status)
                with self.assertRaises(ValueError):
                    live.verify_homepage(opener, "https://example.invalid", expected)

    def test_revision_mismatch_still_stops_before_homepage_checks(self):
        expected = {"commit": "a" * 40, "sourceRevision": "b" * 64}
        with (patch.object(live, "built_release", return_value=expected),
              patch.object(live, "urlopen", side_effect=lambda *a, **k: response('{"commit":"old"}')),
              patch.object(live, "verify_homepage") as homepage):
            with self.assertRaisesRegex(ValueError, "source revision"):
                live.verify("https://example.invalid", version_attempts=2, version_delay=0)
            homepage.assert_not_called()
