import unittest

from play_release import choose_release, test_artifacts


class ProductionReleaseTests(unittest.TestCase):
    def test_developer_artifacts_match_emulator_and_include_both_ui_languages(self):
        group = {'unprotectedGeneratedSplitApks': [
            dict(moduleName='base', variantId=2, downloadId=str(i), **({'splitId': split} if split else {}))
            for i, split in enumerate((None, 'config.x86_64', 'config.arm64_v8a', 'config.xhdpi', 'config.xxhdpi', 'config.en', 'config.th'))]}
        artifacts, kind = test_artifacts(group)
        self.assertEqual({a['filename'] for a in artifacts},
                         {'base.apk', 'config.x86_64.apk', 'config.xhdpi.apk', 'config.en.apk', 'config.th.apk'})
        self.assertIn('automatic protection not tested', kind)

    def test_missing_emulator_architecture_fails_explicitly(self):
        group = {'unprotectedGeneratedSplitApks': [
            {'moduleName': 'base', 'variantId': 2, 'downloadId': 'base'}]}
        with self.assertRaises(ValueError):
            test_artifacts(group)

    def test_universal_apk_remains_supported_when_no_developer_artifacts_exist(self):
        artifacts, kind = test_artifacts({'generatedUniversalApk': {'downloadId': 'universal'}})
        self.assertEqual(artifacts, [{'filename': 'base.apk', 'downloadId': 'universal'}])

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
