import unittest
from pathlib import Path
import subprocess
import tempfile
from unittest.mock import patch
from email.message import EmailMessage

import android_qa
from android_qa import confirmation_link, sanitize_diagnostics


class FailureDiagnosticsTests(unittest.TestCase):
    def test_redacts_credentials_urls_and_tokens(self):
        details = 'ERROR secret-password https://example.com/?token=private code=abc'
        result = sanitize_diagnostics(details, {'QA_PASSWORD': 'secret-password'})
        self.assertNotIn('secret-password', result)
        self.assertNotIn('private', result)
        self.assertNotIn('abc', result)

    def test_failed_process_records_exit_code_without_command_credentials(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            env = {'QA_EMAIL': 'qa@example.com', 'QA_PASSWORD': 'private-password',
                   'QA_DISPLAY_NAME': 'QA Tester'}
            error = subprocess.CalledProcessError(137, ['maestro', 'private-password'])
            with patch.object(android_qa, 'RESULTS', root), \
                 patch.object(android_qa.subprocess, 'run', side_effect=error), \
                 patch.object(android_qa, 'capture_failure'):
                with self.assertRaises(subprocess.CalledProcessError):
                    android_qa.maestro(Path('browser-setup.yaml'), root, env)
            details = (root / 'failure-details.txt').read_text()
            self.assertIn('exit code: 137', details)
            self.assertNotIn('private-password', details)


class ConfirmationEmailTests(unittest.TestCase):
    def message(self, recipient='tester+run1@gmail.com', body=None):
        message = EmailMessage()
        message['To'] = recipient
        message.set_content(body or 'Click https://project.supabase.co/auth/v1/verify?token=example&type=magiclink')
        return message

    def link(self, message, internal_ms=2000):
        return confirmation_link(message.as_bytes(), 'tester+run1@gmail.com', 1000,
                                 internal_ms, 'project.supabase.co')

    def test_delivered_link_is_returned_unchanged(self):
        self.assertEqual(self.link(self.message()),
                         'https://project.supabase.co/auth/v1/verify?token=example&type=magiclink')

    def test_html_entities_and_multipart_are_supported(self):
        message = self.message(body='Please confirm your account.')
        message.add_alternative('<a href="https://project.supabase.co/auth/v1/verify?token=example&amp;type=magiclink">Confirm</a>', subtype='html')
        self.assertTrue(self.link(message).endswith('token=example&type=magiclink'))

    def test_other_alias_and_stale_email_are_rejected(self):
        self.assertIsNone(self.link(self.message(recipient='tester+run2@gmail.com')))
        self.assertIsNone(self.link(self.message(), internal_ms=999))

    def test_wrong_host_and_other_links_are_rejected(self):
        for url in ('https://evil.example/auth/v1/verify?token=x',
                    'https://project.supabase.co.evil.example/auth/v1/verify?token=x',
                    'https://project.supabase.co/privacy',
                    'https://user@project.supabase.co/auth/v1/verify?token=x'):
            self.assertIsNone(self.link(self.message(body=url)))

    def test_ambiguous_confirmation_links_are_rejected(self):
        body = ('https://project.supabase.co/auth/v1/verify?token=one\n'
                'https://project.supabase.co/auth/v1/verify?token=two')
        with self.assertRaises(ValueError):
            self.link(self.message(body=body))


if __name__ == '__main__':
    unittest.main()
