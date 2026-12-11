#!/usr/bin/env python3
"""Check preservation, local references, JS syntax, form markup and isolation."""
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
from urllib.parse import unquote, urlsplit

from projects import load, public_redirects
import zipfile

ROOT = Path(__file__).resolve().parents[1]
errors = []
checks = 0


def check(condition, message):
    global checks
    checks += 1
    if not condition:
        errors.append(message)


class Markup(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.tags = []
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))


def cloud_media_paths(media=None):
    """Resolve only the same validated immutable allowlist used by the Worker build."""
    if not shutil.which('node'):
        raise ValueError('Node is required to validate portfolio cloud media')
    if media is None:
        media = json.loads((ROOT / 'sites/personal/src/portfolio/media.json').read_text())
    module = (ROOT / 'sites/personal/src/portfolio/lib/source.mjs').as_uri()
    program = ('import {validateCloudMedia, publicMediaURL} from ' + json.dumps(module) + ';'
               'let text=""; for await (const chunk of process.stdin) text+=chunk;'
               'const paths=Object.entries(JSON.parse(text)).map(([p,a])=>{'
               'validateCloudMedia(p,a);return publicMediaURL(a)});'
               'console.log(JSON.stringify(paths));')
    result = subprocess.run(['node', '--input-type=module', '-e', program],
                            input=json.dumps(media), capture_output=True, text=True)
    if result.returncode:
        raise ValueError('Invalid portfolio cloud media allowlist')
    return set(json.loads(result.stdout))


def main():
    try:
        cloud_paths = cloud_media_paths()
    except (ValueError, OSError):
        check(False, 'Portfolio cloud media could not be validated')
        cloud_paths = set()
    short_paths = {path for path, _ in public_redirects(load()).values()}
    manifest = json.loads((ROOT / 'docs/archive-sha256.json').read_text())['files']
    manifest.update(json.loads((ROOT / 'docs/public-asset-sha256.json').read_text()))
    for rel, expected in manifest.items():
        if rel == 'README.md':
            continue
        p = (ROOT / 'docs/netlify-reference/club-redirects.txt'
             if rel == '_redirects' else ROOT / 'sites/club/public' / rel)
        check(p.is_file() and hashlib.sha256(p.read_bytes()).hexdigest() == expected, f'Club baseline changed: {rel}')
    for site in ('acl', 'coachella'):
        for rel, expected in manifest.items():
            if not rel.startswith(site + '/') or rel == 'coachella/index.html':
                continue
            p = ROOT / 'sites' / site / 'public' / rel
            check(p.is_file() and hashlib.sha256(p.read_bytes()).hexdigest() == expected, f'Festival original changed: {rel}')
    p = ROOT / 'sites/photo-notes/public/PhotoNotes/index.html'
    check(hashlib.sha256(p.read_bytes()).hexdigest() == manifest['photo-notes/index.html'], 'Photo Notes content changed')
    for src, dst in [('acl/styles.css', 'base-styles.css'), ('acl/assets/exportify-export-all.jpg', 'assets/exportify-export-all.jpg'), ('acl/assets/select-spotify-playlists.png', 'assets/select-spotify-playlists.png')]:
        p = ROOT / 'sites/coachella/public/coachella' / dst
        check(hashlib.sha256(p.read_bytes()).hexdigest() == manifest[src], f'Vendored dependency mismatch: {dst}')
    for public in sorted((ROOT / 'sites').glob('*/public')):
        for p in public.rglob('*.html'):
            for tag, attrs in Markup(p.read_text()).tags:
                for key in ('src', 'href', 'poster'):
                    url = attrs.get(key, '')
                    parsed = urlsplit(url)
                    if not url or url.startswith(('#', '//')) or parsed.scheme:
                        continue
                    path = unquote(parsed.path)
                    if public.parent.name == 'personal' and (path == "/PhotoNotes" or path in short_paths):
                        continue  # Handled by the personal Worker service binding.
                    if public.parent.name == 'personal' and path in cloud_paths:
                        check(True, f'Approved Worker media: {url}')
                        continue
                    target = public / path.lstrip('/') if path.startswith('/') else p.parent / path
                    if public.parent.name == 'personal' and path.rstrip('/') in {'/studio', '/studio/exploration'}:
                        target = public / '__studio' / ('index.html' if path.rstrip('/') == '/studio' else 'exploration.html')
                    exists = target.is_file() or (target / 'index.html').is_file()
                    check(exists and target.resolve().is_relative_to(public.resolve()), f'Missing/escaped reference: {p.relative_to(ROOT)} -> {url}')
        for p in public.rglob('*.zip'):
            with zipfile.ZipFile(p) as z:
                check(z.testzip() is None, f'Broken ZIP: {p}')
        for p in public.rglob('*.js'):
            if shutil.which('node'):
                result = subprocess.run(['node', '--check', str(p)], capture_output=True, text=True)
                check(result.returncode == 0, result.stderr)
    coachella = (ROOT / 'sites/coachella/public/coachella/index.html').read_text()
    check('../acl/' not in coachella, 'Coachella still borrows ACL assets')
    personal = Markup((ROOT / 'sites/personal/public/index.html').read_text())
    forms = [a for t, a in personal.tags if t == 'form']
    check(not forms, 'Portfolio must not collect subscribers without an approved backend')
    personal_text = (ROOT / 'sites/personal/public/index.html').read_text()
    manifests = (ROOT / 'sites/personal/src/portfolio/projects').glob('*/project.json')
    visible = any(p['status'] == 'ready' and not p.get('hidden') for p in (json.loads(f.read_text()) for f in manifests))
    check(('<portfolio-card ' in personal_text) == visible and 'opening-screen' in personal_text,
          'Build the canonical Portfolio Studio source before validation')
    # Essential applications remain routing contracts; they are no longer the portfolio's directory.
    worker = (ROOT / 'workers/personal.mjs').read_text()
    check('env.PHOTO_NOTES.fetch(request)' in worker and 'projectRedirect(url' in worker,
          'Essential application routing was removed')
    print(f'{checks} checks; {len(errors)} failures')
    for error in errors:
        print('FAIL:', error)
    if not shutil.which('node'):
        print('NOT CHECKED: JavaScript syntax (Node unavailable)')
    print('Source checks only. Cloudflare routing, DNS/TLS and browser interactions require runtime verification.')
    return bool(errors)


if __name__ == '__main__':
    sys.exit(main())
