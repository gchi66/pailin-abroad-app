import unittest
import base64
import json
from pathlib import Path
import subprocess
import tempfile
from unittest.mock import patch
from email.message import EmailMessage
from datetime import datetime

import android_qa
from android_qa import confirmation_link, sanitize_diagnostics, report_message_id, send_report_message


class HandoffDiagnosticsTests(unittest.TestCase):
    def test_email_summary_explains_failed_checkpoint_without_exporting_arbitrary_values(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            (root / 'handoff-progress.json').write_text(json.dumps({
                'verify_delivered_url_entry': 'COMPLETED',
                'wait_for_callback_or_app': 'FAILED',
                'url': 'https://auth.example/?token=private',
                'tap_callback_open_app': 'https://auth.example/private'}))
            (root / 'handoff-screen.json').write_text(json.dumps({'screen': 'chrome_start_page'}))
            summary = android_qa.handoff_report_summary(root)
            self.assertIn('Wait for callback page or app: FAILED', summary)
            self.assertIn('Chrome start page', summary)
            self.assertNotIn('auth.example', summary)
            self.assertNotIn('token', summary)

    def test_fixed_cli_labels_distinguish_each_wait(self):
        result = android_qa.handoff_progress('QA_HANDOFF_OPEN_LINK... COMPLETED\n'
                                            'QA_HANDOFF_WAIT_CALLBACK... COMPLETED\n'
                                            'QA_HANDOFF_WAIT_CONFIRMATION... FAILED\n')
        self.assertEqual(result, {'open_delivered_email_link': 'COMPLETED',
                                 'wait_for_callback_or_app': 'COMPLETED',
                                 'wait_for_confirmation_or_app': 'FAILED'})

    def test_trace_exports_only_fixed_step_names_and_outcomes(self):
        log = ('Open link "https://auth.example/verify?token=do-not-publish"... COMPLETED\n'
               'Tap on "เปิดแอป Pailin Abroad"... COMPLETED\n'
               'Tap on "Open"... COMPLETED\n'
               'Wait until "Ready for takeoff" is visible... FAILED\n'
               'ERROR access_token=private-session\n')
        result = android_qa.handoff_progress(log)
        self.assertEqual(result, {'open_delivered_email_link': 'COMPLETED',
                                 'tap_callback_open_app': 'COMPLETED',
                                 'tap_browser_confirmation': 'COMPLETED',
                                 'wait_for_handoff_screen': 'FAILED'})
        self.assertNotIn('token', json.dumps(result))
        self.assertNotIn('auth.example', json.dumps(result))

    def test_delivered_url_is_not_rewritten_by_flow_generation(self):
        link = 'https://project.supabase.co/auth/v1/verify?token=example&type=signup&redirect_to=https%3A%2F%2Fexample.com%2Fauth%2Fcallback'
        flow = android_qa.handoff_flow(link)
        encoded_link = next(line.strip()[6:] for line in flow.splitlines() if line.strip().startswith('text: "https://'))
        self.assertEqual(json.loads(encoded_link), link)

    def test_browser_entry_trace_keeps_url_private_and_identifies_failed_verification(self):
        log = ('QA_HANDOFF_FOCUS_URL... COMPLETED\n'
               'QA_HANDOFF_INPUT_URL... COMPLETED\n'
               'QA_HANDOFF_VERIFY_URL... FAILED\n'
               'Actual text: https://auth.example/?token=private-value\n')
        result = android_qa.handoff_progress(log)
        self.assertEqual(result, {'focus_browser_address_bar': 'COMPLETED',
                                 'enter_delivered_email_link': 'COMPLETED',
                                 'verify_delivered_url_entry': 'FAILED'})
        self.assertNotIn('private-value', json.dumps(result))

    def test_verification_requires_complete_literal_url_not_a_prefix_or_regex_match(self):
        link = 'https://project.supabase.co/auth/v1/verify?token=a.b&type=signup'
        flow = android_qa.handoff_flow(link)
        text_values = [json.loads(line.strip()[6:]) for line in flow.splitlines()
                       if line.strip().startswith('text: ')]
        self.assertIn(link, text_values)
        import re
        verification = next(value for value in text_values if value.startswith('^'))
        self.assertIsNotNone(re.fullmatch(verification, link))
        self.assertIsNone(re.fullmatch(verification, link.replace('a.b', 'axb')))
        self.assertIsNone(re.fullmatch(verification, link + '&extra=1'))


class ReportDeliveryTests(unittest.TestCase):
    def message(self):
        message = EmailMessage()
        message['Message-ID'] = '<test@example.com>'
        message['X-Pailin-QA-Report-Key'] = 'test-key'
        message['From'] = 'qa@gmail.com'
        message['To'] = 'owner@gmail.com'
        message['Subject'] = 'Pailin Android QA: FAILED'
        message.set_content('Synthetic QA results')
        return message

    def saved(self, body='Synthetic QA results', key=None):
        headers = [{'name': name, 'value': value} for name, value in self.message().items()
                   if name.lower() not in ('message-id', 'x-pailin-qa-report-key')]
        headers.append({'name': 'Message-ID', 'value': '<rewritten@mail.gmail.com>'})
        if key:
            headers.append({'name': 'X-Pailin-QA-Report-Key', 'value': key})
        return {'internalDate': str(int(datetime.now().timestamp() * 1000)),
                'payload': {'mimeType': 'text/plain', 'headers': headers,
                            'body': {'data': base64.urlsafe_b64encode(body.encode()).decode()}}}

    def test_repeated_result_has_same_id_across_utc_date_boundary(self):
        before = datetime.fromisoformat('2026-12-25T20:30:00+00:00')
        after = datetime.fromisoformat('2026-12-26T02:00:00+00:00')
        identity = ('qa@gmail.com', 'owner@gmail.com', 'run/1', 'failure')
        self.assertEqual(report_message_id(before, *identity), report_message_id(after, *identity))
        self.assertNotEqual(report_message_id(after, *identity),
                            report_message_id(after, *identity[:-1], 'success'))
        self.assertNotEqual(report_message_id(after, *identity),
                            report_message_id(after, *identity, context='scheduler-check'))

    def test_already_sent_result_does_not_send_again(self):
        for saved in (self.saved(key='test-key'),
                      self.saved(body='Synthetic QA results\nReport key: test-key'),
                      self.saved()):
            with self.subTest(saved=saved), patch.object(android_qa, 'gmail', side_effect=[
                    {'messages': [{'id': 'sent'}]}, saved]) as api:
                self.assertFalse(send_report_message(self.message(), 'token', deduplicate=True))
                self.assertEqual(api.call_count, 2)
                self.assertIn('labelIds=SENT', api.call_args_list[0].args[0])

    def test_different_key_or_recipient_does_not_suppress_updated_result(self):
        wrong_recipient = self.saved(key='test-key')
        for header in wrong_recipient['payload']['headers']:
            if header['name'] == 'To':
                header['value'] = 'someone-else@gmail.com'
        for saved in (self.saved(key='different-result'), wrong_recipient):
            with self.subTest(saved=saved), patch.object(android_qa, 'gmail', side_effect=[
                    {'messages': [{'id': 'sent'}]}, saved, {'id': 'new'}]) as api:
                self.assertTrue(send_report_message(self.message(), 'token', deduplicate=True))
                self.assertEqual(api.call_args.args[0], 'messages/send')

    def test_unsent_result_sends_and_query_failure_does_not_send_blindly(self):
        with patch.object(android_qa, 'gmail', side_effect=[{}, {'id': 'new'}]) as api:
            self.assertTrue(send_report_message(self.message(), 'token', deduplicate=True))
            self.assertEqual(api.call_args.args[0], 'messages/send')
        with patch.object(android_qa, 'gmail', side_effect=OSError('unavailable')) as api:
            with self.assertRaises(OSError):
                send_report_message(self.message(), 'token', deduplicate=True)
            self.assertEqual(api.call_count, 1)

    def test_explicit_resend_bypasses_duplicate_query(self):
        with patch.object(android_qa, 'gmail', return_value={'id': 'new'}) as api:
            self.assertTrue(send_report_message(self.message(), 'token', deduplicate=True, force=True))
            self.assertEqual(api.call_count, 1)
            self.assertEqual(api.call_args.args[0], 'messages/send')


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
