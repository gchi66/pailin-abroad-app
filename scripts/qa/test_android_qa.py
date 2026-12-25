import unittest
from email.message import EmailMessage

from android_qa import confirmation_link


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
