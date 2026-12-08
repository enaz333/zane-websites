"""Read-only portfolio release verification; never submit a real form."""
import json
import os
import argparse
import re
import time
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import Request, urlopen, build_opener
from urllib.error import URLError
from stage_workers import NoRedirect, check, USER_AGENT
from check_club_launch import candidate

PUBLIC = Path(__file__).resolve().parents[1] / "sites/personal/public"
MANIFEST = Path(__file__).resolve().parents[1] / "sites/personal/src/portfolio-media.json"
COMMIT = re.compile(r"[a-f0-9]{40}")
SOURCE = re.compile(r"[a-f0-9]{64}")


def built_release(expected=None, directory=PUBLIC):
    expected = expected or os.environ.get("EXPECTED_PORTFOLIO_SHA", "")
    if not COMMIT.fullmatch(expected):
        raise ValueError("Set the exact expected portfolio commit before release verification")
    version = json.loads((directory / "portfolio-version.json").read_text(encoding="utf-8"))
    if (not isinstance(version, dict) or version.get("commit") != expected
            or not isinstance(version.get("sourceRevision"), str)
            or not SOURCE.fullmatch(version["sourceRevision"])):
        raise ValueError("Built portfolio revision does not match the exact release commit")
    return version


def live_release(origin, expected, *, attempts=12, delay=5):
    """Allow bounded deployment propagation without accepting a different release."""
    observed = "unavailable"
    for attempt in range(attempts):
        # Each probe avoids reusing a cached request for the previous deployment.
        url = origin + "/portfolio-version.json?release=" + expected["commit"] + "&probe=" + str(time.time_ns())
        request = Request(url, headers={"User-Agent": USER_AGENT, "Cache-Control": "no-cache"})
        try:
            with urlopen(request, timeout=20) as response:
                if response.status != 200:
                    raise ValueError("Unexpected revision status")
                version = json.load(response)
                if version == expected:
                    return version
                commit = version.get("commit", "") if isinstance(version, dict) else ""
                observed = commit if isinstance(commit, str) and COMMIT.fullmatch(commit) else "invalid revision"
                if commit == expected["commit"]:
                    observed += " (source fingerprint mismatch)"
        except (URLError, TimeoutError, ValueError):
            observed = "unavailable or invalid revision response"
        print(f"Portfolio revision probe {attempt + 1}/{attempts}: expected {expected['commit']}; observed {observed}", flush=True)
        if attempt + 1 < attempts:
            time.sleep(delay)
    raise ValueError(f"The live source revision does not match this release: expected {expected['commit']}; observed {observed}")


class HomepageHeading(HTMLParser):
    """Read the visible biography heading, independently of HTML entity spelling."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.headings = []
        self.current = None

    def handle_starttag(self, tag, attrs):
        if tag == "h2" and dict(attrs).get("id") == "about-heading":
            self.current = []
            self.headings.append(self.current)
        elif tag == "br" and self.current is not None:
            self.current.append(" ")

    def handle_endtag(self, tag):
        if tag == "h2":
            self.current = None

    def handle_data(self, data):
        if self.current is not None:
            self.current.append(data)

    @classmethod
    def read(cls, html):
        parser = cls()
        parser.feed(html)
        headings = [" ".join("".join(parts).split()) for parts in parser.headings]
        if len(headings) != 1 or not headings[0]:
            raise ValueError("Portfolio homepage requires one nonempty biography heading")
        return headings[0]


def verify_homepage(opener, origin, expected_html):
    expected = HomepageHeading.read(expected_html)
    with opener.open(Request(origin + "/", headers={"User-Agent": USER_AGENT}), timeout=20) as response:
        if response.status != 200:
            raise ValueError("The live homepage did not return HTTP 200")
        actual = HomepageHeading.read(response.read().decode("utf-8"))
    if actual != expected:
        raise ValueError("The live homepage heading does not match this release")
    print(f"GET {origin}/ → 200; biography heading matches the release")


def verify(origin="https://zanegiordano.com", *, directory=PUBLIC,
           version_attempts=12, version_delay=5):
    expected = built_release(directory=directory)
    version = live_release(origin, expected, attempts=version_attempts, delay=version_delay)
    opener = build_opener(NoRedirect())
    homepage = directory / "index.html"
    verify_homepage(opener, origin, homepage.read_text(encoding="utf-8"))
    projects = MANIFEST.parent / "portfolio" / "projects"
    for manifest in sorted(projects.glob("*/project.json")):
        project = json.loads(manifest.read_text())
        visible = project["status"] == "ready" and not project.get("hidden", False)
        if visible:
            check(opener, origin, f"/{project['slug']}/", 200, marker=b"portfolio-card")
        else:
            check(opener, origin, f"/{project['slug']}/", 404)
    check(opener, origin, "/__studio/index.html", 404)
    candidate("https://coolstrangersclub.com", origin,
              "https://acl.zanegiordano.com", "https://coachella.zanegiordano.com")
    archive = origin + "/portfolio-media/9f96c4f79909a9009e2e6c827f1efcb02533e2f612d92ef5e4d32618a22470d7.pmtiles"
    with urlopen(Request(archive, headers={"Range": "bytes=0-126", "User-Agent": USER_AGENT}), timeout=20) as r:
        if r.status != 206 or r.headers.get("Content-Range") != "bytes 0-126/37455625" or len(r.read()) != 127:
            raise ValueError("Cicada map byte ranges failed")
    # Every newly published R2 reference must exist. Fail inside the release rollback boundary.
    manifest = json.loads(MANIFEST.read_text())
    for path, media in manifest.items():
        with urlopen(Request(origin + path, method="HEAD", headers={"User-Agent": USER_AGENT}), timeout=20) as r:
            if r.status != 200 or int(r.headers.get("Content-Length", -1)) != media["size"]:
                raise ValueError("Published cloud media did not pass verification")
    print("Verified deployed commit:", version["commit"])
    print("Owner sign-in, cross-computer access and private edit/upload/deploy flows require the owner acceptance check.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--built", action="store_true", help="Verify the built revision without network requests")
    args = parser.parse_args()
    if args.built:
        print("Verified built portfolio revision:", built_release()["commit"])
    else:
        verify()
