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


def gh(*args):
    result = subprocess.run(['gh', *args], text=True, capture_output=True, timeout=60, check=True)
    return result.stdout


def todays_run(runs, now):
    today = now.astimezone(ZoneInfo('Asia/Bangkok')).date()
    candidates = [r for r in runs if
                  datetime.fromisoformat(r['created_at'].replace('Z', '+00:00')).astimezone(ZoneInfo('Asia/Bangkok')).date() == today]
    return max(candidates, key=lambda r: r['created_at']) if candidates else None


def collect():
    RESULTS.mkdir(exist_ok=True)
    run_id = os.environ.get('QA_TEST_RUN_ID')
    if run_id:
        run = json.loads(gh('api', f'repos/{REPO}/actions/runs/{run_id}'))
        run['conclusion'] = os.environ.get('QA_TEST_CONCLUSION') or run.get('conclusion')
    else:
        runs = json.loads(gh('api', f'repos/{REPO}/actions/workflows/{WORKFLOW}/runs?event=schedule&per_page=15'))['workflow_runs']
        run = todays_run(runs, datetime.now(ZoneInfo('Asia/Bangkok')))
    if not run:
        status = {'passed': False, 'stage': 'No overnight QA run found for today; the schedule may have been delayed or skipped'}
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


if __name__ == '__main__':
    try:
        collect()
    except Exception as error:
        # Still send a clear failure report if collection itself fails.
        RESULTS.mkdir(exist_ok=True)
        (RESULTS / 'status.json').write_text(json.dumps({
            'passed': False, 'stage': f'Could not retrieve overnight results ({type(error).__name__})'}))
