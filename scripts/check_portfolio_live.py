"""Read-only portfolio release verification; never submit a real form."""
import json
import os
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import Request, urlopen, build_opener
from stage_workers import NoRedirect, check, USER_AGENT
from check_club_launch import candidate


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


def verify(origin="https://zanegiordano.com"):
    with urlopen(Request(origin + "/portfolio-version.json", headers={"User-Agent": USER_AGENT}), timeout=20) as r:
        version = json.load(r)
    expected = os.environ.get("EXPECTED_PORTFOLIO_SHA")
    if expected and version["commit"] != expected:
        raise ValueError("The live source revision does not match this release")
    opener = build_opener(NoRedirect())
    homepage = Path(__file__).resolve().parents[1] / "sites/personal/public/index.html"
    verify_homepage(opener, origin, homepage.read_text(encoding="utf-8"))
    for slug in ("roses-of-the-rubble", "cicadas", "neighbors-of-the-past", "social-impact-buildfest",
                 "arrrduino", "moonlight-opera", "presidio", "tedx", "photography"):
        check(opener, origin, f"/{slug}/", 200, marker=b"portfolio-card")
    check(opener, origin, "/__studio/index.html", 404)
    candidate("https://coolstrangersclub.com", origin,
              "https://acl.zanegiordano.com", "https://coachella.zanegiordano.com")
    archive = origin + "/portfolio-media/9f96c4f79909a9009e2e6c827f1efcb02533e2f612d92ef5e4d32618a22470d7.pmtiles"
    with urlopen(Request(archive, headers={"Range": "bytes=0-126", "User-Agent": USER_AGENT}), timeout=20) as r:
        if r.status != 206 or r.headers.get("Content-Range") != "bytes 0-126/37455625" or len(r.read()) != 127:
            raise ValueError("Cicada map byte ranges failed")
    # Every newly published R2 reference must exist. Fail inside the release rollback boundary.
    manifest = json.loads((Path(__file__).resolve().parents[1] / "sites/personal/src/portfolio-media.json").read_text())
    for path, media in manifest.items():
        with urlopen(Request(origin + path, method="HEAD", headers={"User-Agent": USER_AGENT}), timeout=20) as r:
            if r.status != 200 or int(r.headers.get("Content-Length", -1)) != media["size"]:
                raise ValueError("Published cloud media did not pass verification")
    print("Verified deployed commit:", version["commit"])
    print("Owner sign-in, cross-computer access and private edit/upload/deploy flows require the owner acceptance check.")


if __name__ == "__main__":
    verify()
