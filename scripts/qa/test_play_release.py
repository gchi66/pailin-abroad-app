import unittest

from play_release import choose_release


class ProductionReleaseTests(unittest.TestCase):
    def test_ignores_newer_draft_and_halted_versions(self):
        track = {'releases': [
            {'status': 'completed', 'name': 'Current', 'versionCodes': ['47']},
            {'status': 'draft', 'versionCodes': ['49']},
            {'status': 'halted', 'versionCodes': ['48']},
        ]}
        self.assertEqual(choose_release(track)['versionCode'], 47)

    def test_staged_rollout_uses_numeric_version_and_reports_fraction(self):
        track = {'releases': [
            {'status': 'completed', 'versionCodes': ['99']},
            {'status': 'inProgress', 'versionCodes': ['100'], 'userFraction': 0.1},
        ]}
        result = choose_release(track)
        self.assertEqual(result['versionCode'], 100)
        self.assertEqual(result['userFraction'], 0.1)
        self.assertEqual(result['status'], 'inProgress')

    def test_missing_active_release_fails_instead_of_using_old_apk(self):
        for track in ({}, {'releases': [{'status': 'draft', 'versionCodes': ['50']}]}):
            with self.assertRaises(ValueError):
                choose_release(track)


if __name__ == '__main__':
    unittest.main()
