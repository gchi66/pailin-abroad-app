import io
from pathlib import Path
import tempfile
import unittest
import zipfile

from android_qa import diagnostic_bundle


class DiagnosticBundleTests(unittest.TestCase):
    def test_includes_reports_and_screenshots_but_excludes_credentials_and_binaries(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for name in ('status.json', 'report.txt', '09-profile-after-login.png',
                         'gmail-authorized.json', 'app.apk', 'maestro.log'):
                (root / name).write_text('test')
            with zipfile.ZipFile(io.BytesIO(diagnostic_bundle(root))) as archive:
                self.assertEqual(set(archive.namelist()),
                                 {'status.json', 'report.txt', '09-profile-after-login.png'})

    def test_does_not_follow_a_diagnostic_name_symlink(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'secret').write_text('secret')
            (root / 'report.txt').symlink_to(root / 'secret')
            with zipfile.ZipFile(io.BytesIO(diagnostic_bundle(root))) as archive:
                self.assertEqual(archive.namelist(), [])
