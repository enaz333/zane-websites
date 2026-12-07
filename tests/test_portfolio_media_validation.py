import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from validate import ROOT, cloud_media_paths


class CloudMediaValidationTests(unittest.TestCase):
    def test_shared_rules_accept_only_bounded_derivative_namespaces(self):
        sha = 'a' * 64
        path = f'site/homepage/assets/import-{sha}.mp4'
        video = {'key': f'draft-video/{sha}.mp4', 'sha256': sha,
                 'type': 'video/mp4', 'size': 1024}
        self.assertEqual(cloud_media_paths({path: video}), {f'/portfolio-media/{sha}.mp4'})
        for changes in ({'key': 'private/originals/secret'}, {'size': 32 * 1024 * 1024 + 1},
                        {'type': 'text/html'}, {'sha256': 'b' * 64}):
            with self.assertRaisesRegex(ValueError, 'Invalid'):
                cloud_media_paths({path: {**video, **changes}})

    def test_full_source_checker_accepts_declared_video_and_poster_but_rejects_unknown_urls(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for directory in ('sites', 'workers', 'docs'):
                shutil.copytree(ROOT / directory, root / directory)
            (root / 'scripts').mkdir()
            for filename in ('validate.py', 'projects.py'):
                shutil.copy(ROOT / 'scripts' / filename, root / 'scripts' / filename)
            shutil.copy(ROOT / 'projects.json', root)
            sha, poster_sha = 'a' * 64, 'b' * 64
            media_path = root / 'sites/personal/src/portfolio/media.json'
            media = json.loads(media_path.read_text())
            media[f'site/homepage/assets/import-{sha}.mp4'] = {
                'key': f'draft-video/{sha}.mp4', 'sha256': sha, 'type': 'video/mp4', 'size': 1024}
            media[f'site/homepage/assets/import-{poster_sha}.jpg'] = {
                'key': f'draft-posters/{poster_sha}.jpg', 'sha256': poster_sha,
                'type': 'image/jpeg', 'size': 1024}
            media_path.write_text(json.dumps(media))
            page = root / 'sites/personal/public/index.html'
            original = page.read_text()
            # Include the actual <video src> and poster attributes in the general link checker.
            html = original.replace('</body>', f'<video src="/portfolio-media/{sha}.mp4" '
                                    f'poster="/portfolio-media/{poster_sha}.jpg"></video></body>')
            page.write_text(html)
            run = lambda: subprocess.run([sys.executable, str(root / 'scripts/validate.py')],
                                         capture_output=True, text=True)
            valid = run()
            self.assertEqual(valid.returncode, 0, valid.stdout + valid.stderr)
            for known, unknown in ((sha + '.mp4', 'c' * 64 + '.mp4'),
                                   (poster_sha + '.jpg', 'c' * 64 + '.jpg')):
                page.write_text(html.replace('/portfolio-media/' + known, '/portfolio-media/' + unknown))
                result = run()
                self.assertNotEqual(result.returncode, 0)
                self.assertIn('Missing/escaped reference', result.stdout)
            page.write_text(html)
            media[f'site/homepage/assets/import-{sha}.mp4']['key'] = 'private/originals/secret'
            media_path.write_text(json.dumps(media))
            self.assertNotEqual(run().returncode, 0)
