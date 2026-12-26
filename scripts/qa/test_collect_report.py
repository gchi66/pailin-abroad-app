from datetime import datetime
import unittest

from collect_report import morning_gate, todays_run


class BangkokMorningReportTests(unittest.TestCase):
    def test_completion_fallback_does_not_send_before_morning(self):
        early = datetime.fromisoformat('2026-12-25T20:45:00+00:00')
        self.assertFalse(morning_gate(early, 'workflow_run'))
        self.assertTrue(morning_gate(early, 'workflow_dispatch'))

    def test_late_completion_can_send_without_a_scheduled_trigger(self):
        late = datetime.fromisoformat('2026-12-26T02:00:00+00:00')
        self.assertTrue(morning_gate(late, 'workflow_run'))
        self.assertTrue(morning_gate(late, 'schedule'))

    def test_previous_utc_evening_is_this_mornings_bangkok_run(self):
        run = {'id': 1, 'created_at': '2026-12-25T20:23:00Z'}
        now = datetime.fromisoformat('2026-12-26T09:00:00+07:00')
        self.assertEqual(todays_run([run], now), run)

    def test_yesterdays_success_cannot_hide_a_missing_run_today(self):
        stale = {'id': 1, 'created_at': '2026-12-24T20:23:00Z', 'conclusion': 'success'}
        now = datetime.fromisoformat('2026-12-26T09:00:00+07:00')
        self.assertIsNone(todays_run([stale], now))

    def test_latest_current_day_attempt_is_selected(self):
        runs = [{'id': 2, 'created_at': '2026-12-25T21:00:00Z'},
                {'id': 1, 'created_at': '2026-12-25T20:23:00Z'}]
        now = datetime.fromisoformat('2026-12-26T09:00:00+07:00')
        self.assertEqual(todays_run(runs, now)['id'], 2)


if __name__ == '__main__':
    unittest.main()
