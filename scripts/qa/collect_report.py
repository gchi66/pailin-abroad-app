"""Collect a specific/manual run or today's overnight run, with an explicit fallback."""
from datetime import datetime
import json
import os
from pathlib import Path
import subprocess
import sys
from zoneinfo import ZoneInfo

REPO = os.environ.get('GITHUB_REPOSITORY', 'gchi66/pailin-abroad-app')
WORKFLOW = 'android-daily-qa.yml'
RESULTS = Path('qa-results')


def morning_gate(now, trigger):
    # A late overnight completion is an independent trigger after 09:00.
    # An early completion leaves delivery to the morning schedules.
    return trigger != 'workflow_run' or now.astimezone(ZoneInfo('Asia/Bangkok')).hour >= 9


def gate():
    send = morning_gate(datetime.now(ZoneInfo('Asia/Bangkok')), os.environ.get('QA_REPORT_TRIGGER'))
    with open(os.environ['GITHUB_OUTPUT'], 'a') as output:
        output.write('send=' + str(send).lower() + '\n')
    print('Morning report eligible.' if send else 'Overnight test finished before 09:00 Bangkok; morning schedules will send the report.')


def gh(*args):
    result = subprocess.run(['gh', *args], text=True, capture_output=True, timeout=60, check=True)
    return result.stdout


def todays_run(runs, now):
    today = now.astimezone(ZoneInfo('Asia/Bangkok')).date()
    candidates = [r for r in runs if
                  datetime.fromisoformat(r['created_at'].replace('Z', '+00:00')).astimezone(ZoneInfo('Asia/Bangkok')).date() == today]
    return max(candidates, key=lambda r: r['created_at']) if candidates else None


def matching_runs(runs, name=None):
    return [run for run in runs if not name or run.get('display_title') == name]


def collect():
    RESULTS.mkdir(exist_ok=True)
    run_id = os.environ.get('QA_TEST_RUN_ID')
    if run_id:
        run = json.loads(gh('api', f'repos/{REPO}/actions/runs/{run_id}'))
        run['conclusion'] = os.environ.get('QA_TEST_CONCLUSION') or run.get('conclusion')
    else:
        event = os.environ.get('QA_TEST_EVENT', 'schedule')
        if event not in ('schedule', 'workflow_dispatch'):
            raise ValueError('Unsupported QA test event')
        runs = json.loads(gh('api', f'repos/{REPO}/actions/workflows/{WORKFLOW}/runs?event={event}&per_page=30'))['workflow_runs']
        runs = matching_runs(runs, os.environ.get('QA_TEST_RUN_NAME'))
        run = todays_run(runs, datetime.now(ZoneInfo('Asia/Bangkok')))
    if not run:
        label = 'scheduler check' if os.environ.get('QA_TEST_RUN_NAME') else 'overnight QA'
        status = {'passed': False, 'stage': f'No {label} run found for today; the schedule may have been delayed or skipped'}
    else:
        artifact_name = f"android-qa-{run['id']}-{run['run_attempt']}"
        try:
            gh('run', 'download', str(run['id']), '--repo', REPO, '--name', artifact_name, '--dir', str(RESULTS))
        except subprocess.CalledProcessError:
            pass
        status_file = RESULTS / 'status.json'
        status = json.loads(status_file.read_text()) if status_file.exists() else {
            'passed': False, 'stage': 'No completed test report available (runner setup failed, timed out, or is still running)'}
        if run.get('conclusion') != 'success':
            status['passed'] = False
        with open(os.environ['GITHUB_ENV'], 'a') as output:
            output.write('QA_SOURCE_RUN_URL=' + run['html_url'] + '\n')
            output.write('QA_SOURCE_CONCLUSION=' + (run.get('conclusion') or run.get('status', 'unknown')) + '\n')
    (RESULTS / 'status.json').write_text(json.dumps(status))
    if os.environ.get('QA_SCHEDULER_PROBE_TARGETS'):
        probe = {'targets_utc': json.loads(os.environ['QA_SCHEDULER_PROBE_TARGETS']),
                 'test_run_created_at': run.get('created_at') if run else None,
                 'test_run_status': run.get('status') if run else 'missing',
                 'report_collected_at': datetime.now(ZoneInfo('Asia/Bangkok')).isoformat()}
        (RESULTS / 'scheduler-check.json').write_text(json.dumps(probe, indent=2))


if __name__ == '__main__':
    try:
        if len(sys.argv) > 1 and sys.argv[1] == 'gate':
            gate()
        else:
            collect()
    except Exception as error:
        if len(sys.argv) > 1 and sys.argv[1] == 'gate':
            raise
        # Still send a clear failure report if collection itself fails.
        RESULTS.mkdir(exist_ok=True)
        (RESULTS / 'status.json').write_text(json.dumps({
            'passed': False, 'stage': f'Could not retrieve overnight results ({type(error).__name__})'}))
