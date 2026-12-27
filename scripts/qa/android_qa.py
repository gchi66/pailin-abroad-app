"""Cloud Android QA orchestration. Standard library only; never prints auth URLs."""
import base64
import hashlib
import html
import io
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET
import zipfile
from datetime import datetime, timezone
from email import policy
from email.message import EmailMessage
from email.parser import BytesParser
from email.utils import getaddresses
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

RESULTS = Path('qa-results')
REQUIRED = ('QA_GMAIL_ADDRESS', 'QA_GMAIL_CLIENT_ID', 'QA_GMAIL_CLIENT_SECRET',
            'QA_GMAIL_REFRESH_TOKEN', 'QA_REPORT_TO', 'QA_AUTH_HOST',
            'QA_PLAY_SERVICE_ACCOUNT_JSON', 'QA_APK_CACHE_KEY')


def request_json(url, data=None, token=None, form=False):
    headers = {}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    if data is not None:
        headers['Content-Type'] = ('application/x-www-form-urlencoded' if form
                                   else 'application/json')
        data = (urlencode(data) if form else json.dumps(data)).encode()
    with urlopen(Request(url, data=data, headers=headers), timeout=30) as response:
        return json.load(response)


def gmail_token():
    response = request_json('https://oauth2.googleapis.com/token', {
        'client_id': os.environ['QA_GMAIL_CLIENT_ID'],
        'client_secret': os.environ['QA_GMAIL_CLIENT_SECRET'],
        'refresh_token': os.environ['QA_GMAIL_REFRESH_TOKEN'],
        'grant_type': 'refresh_token',
    }, form=True)
    return response['access_token']


def gmail(path, token, data=None):
    return request_json('https://gmail.googleapis.com/gmail/v1/users/me/' + path,
                        data=data, token=token)


def confirmation_link(raw, recipient, after_ms, internal_ms, auth_host):
    """Only accept fresh mail for this exact alias and the configured Supabase host."""
    if internal_ms < after_ms:
        return None
    message = BytesParser(policy=policy.default).parsebytes(raw)
    addresses = getaddresses(message.get_all('To', []) + message.get_all('Delivered-To', []))
    if recipient.lower() not in {address.lower() for _, address in addresses}:
        return None
    links = set()
    for part in message.walk():
        if part.get_content_type() not in ('text/plain', 'text/html'):
            continue
        body = part.get_content()
        for candidate in re.findall(r'https://[^\s<>"\x27]+', html.unescape(body)):
            parsed = urlsplit(candidate)
            if (parsed.hostname == auth_host and parsed.path == '/auth/v1/verify'
                    and not parsed.username and parsed.port in (None, 443)):
                links.add(candidate)
    if len(links) > 1:
        raise ValueError('Multiple confirmation links; refusing to guess')
    return next(iter(links), None)


def wait_for_email(token, recipient, started):
    deadline = time.monotonic() + 180
    checked = set()
    while time.monotonic() < deadline:
        query = urlencode({'q': f'to:{recipient} after:{int(started)}',
                           'includeSpamTrash': 'true', 'maxResults': 20})
        messages = gmail('messages?' + query, token).get('messages', [])
        for item in messages:
            if item['id'] in checked:
                continue
            message = gmail('messages/' + item['id'] + '?format=raw', token)
            checked.add(item['id'])
            raw = base64.urlsafe_b64decode(message['raw'] + '===')
            link = confirmation_link(raw, recipient, int(started * 1000),
                                     int(message['internalDate']), os.environ['QA_AUTH_HOST'])
            if link:
                return link
        time.sleep(5)
    raise TimeoutError('Confirmation email not received within three minutes')


def preflight():
    missing = [name for name in REQUIRED if not os.environ.get(name)]
    if missing:
        raise ValueError('Missing configuration: ' + ', '.join(missing))
    if not re.fullmatch(r'[a-zA-Z0-9-]+\.supabase\.co', os.environ['QA_AUTH_HOST']):
        raise ValueError('QA_AUTH_HOST must be the Supabase project hostname')
    address = os.environ['QA_GMAIL_ADDRESS']
    if not re.fullmatch(r'[^+\s@]+@gmail\.com', address):
        raise ValueError('Use a dedicated Gmail address without a plus suffix')


def save_status(stage, passed=False, reset=False):
    RESULTS.mkdir(exist_ok=True)
    path = RESULTS / 'status.json'
    previous = json.loads(path.read_text()) if path.exists() and not reset else {}
    completed = previous.get('completed', [])
    if previous.get('stage') and previous['stage'] != stage:
        completed.append(previous['stage'])
    path.write_text(json.dumps({'stage': stage, 'passed': passed, 'completed': completed,
                                'warnings': previous.get('warnings', [])}))
    print('QA stage: ' + stage, flush=True)


def sanitize_diagnostics(text, env):
    text = re.sub(r'\x1b\[[0-9;]*[A-Za-z]', '', text)
    for key, value in env.items():
        if key.startswith('QA_') and value:
            text = text.replace(value, '[' + key + ']')
    text = re.sub(r'https?://\S+', '[URL omitted]', text)
    return re.sub(r'(access_token|refresh_token|token_hash|token|code)=[^\s&]+',
                  r'\1=[redacted]', text)


def handoff_progress(log):
    """Export fixed command names/statuses only; never copy auth log text."""
    progress = {}
    for line in re.sub(r'\x1b\[[0-9;]*[A-Za-z]', '', log).splitlines():
        match = re.search(r'\b(COMPLETED|FAILED|WARNED|SKIPPED|RUNNING)\b\s*$', line)
        if not match:
            continue
        fixed_labels = {'QA_HANDOFF_OPEN_LINK': 'open_delivered_email_link',
                        'QA_HANDOFF_FOCUS_URL': 'focus_browser_address_bar',
                        'QA_HANDOFF_INPUT_URL': 'enter_delivered_email_link',
                        'QA_HANDOFF_VERIFY_URL': 'verify_delivered_url_entry',
                        'QA_HANDOFF_WAIT_CALLBACK': 'wait_for_callback_or_app',
                        'QA_HANDOFF_WAIT_CONFIRMATION': 'wait_for_confirmation_or_app',
                        'QA_HANDOFF_WAIT_NATIVE': 'wait_for_native_takeoff'}
        labeled = next((key for label, key in fixed_labels.items() if label in line), None)
        if labeled:
            key = labeled
        elif 'Open link' in line or re.search(r'Open https?://.* in browser', line):
            key = 'open_delivered_email_link'
        elif 'Tap on' in line and 'เปิดแอป Pailin Abroad' in line:
            key = 'tap_callback_open_app'
        elif 'Tap on' in line and re.search(r'["\x27]Open["\x27]', line):
            key = 'tap_browser_confirmation'
        elif re.search(r'Press key.*enter', line, re.IGNORECASE):
            key = 'submit_browser_navigation'
        elif ('Wait until' in line or 'Assert that' in line) and 'Ready for takeoff' in line:
            key = 'wait_for_handoff_screen'
        else:
            continue
        progress[key] = match.group(1)
    return progress


def handoff_flow(link):
    ready = json.dumps(r'Ready for takeoff\?')
    callback_or_app = json.dumps(r'(เปิดแอป Pailin Abroad|Ready for takeoff\?|Open)', ensure_ascii=False)
    prompt_or_app = json.dumps(r'(Ready for takeoff\?|Open)')
    return ('appId: com.pailinabroad.app\n---\n'
            '- launchApp:\n    appId: com.android.chrome\n    stopApp: false\n'
            '- tapOn:\n    id: "com.android.chrome:id/(url_bar|search_box_text|search_box)"\n'
            '    label: QA_HANDOFF_FOCUS_URL\n'
            '- extendedWaitUntil:\n    visible:\n      id: "com.android.chrome:id/url_bar"\n    timeout: 30000\n'
            '- eraseText: 100\n'
            '- inputText:\n    text: ' + json.dumps(link) + '\n    label: QA_HANDOFF_INPUT_URL\n'
            '- assertVisible:\n    id: "com.android.chrome:id/url_bar"\n'
            '    text: ' + json.dumps('^' + re.escape(link) + '$') + '\n    label: QA_HANDOFF_VERIFY_URL\n'
            '- pressKey: Enter\n'
            '- extendedWaitUntil:\n    visible: ' + callback_or_app + '\n    timeout: 90000\n    label: QA_HANDOFF_WAIT_CALLBACK\n'
            '- runFlow:\n    when:\n      visible: "เปิดแอป Pailin Abroad"\n'
            '    commands:\n      - tapOn: "เปิดแอป Pailin Abroad"\n'
            '- extendedWaitUntil:\n    visible: ' + prompt_or_app + '\n    timeout: 60000\n    label: QA_HANDOFF_WAIT_CONFIRMATION\n'
            '- runFlow:\n    when:\n      visible: "Open"\n'
            '    commands:\n      - tapOn: "Open"\n'
            '- extendedWaitUntil:\n    visible: ' + ready + '\n    timeout: 90000\n    label: QA_HANDOFF_WAIT_NATIVE\n')


def maestro(flow, private_dir, env, timeout=600):
    # CLI reports can contain passwords, confirmation URLs, and auth screen captures.
    # Keep ALL diagnostics private; publish only our explicit milestone screenshots.
    invocation = private_dir / 'results' / (flow.stem + '-' + secrets.token_hex(3))
    with (private_dir / 'maestro.log').open('wb') as log:
        try:
            subprocess.run(['maestro', 'test', '-e', 'QA_EMAIL=' + env['QA_EMAIL'],
                            '-e', 'QA_PASSWORD=' + env['QA_PASSWORD'],
                            '-e', 'QA_DISPLAY_NAME=' + env['QA_DISPLAY_NAME'],
                            '--test-output-dir', str(invocation),
                            str(flow)], env=env, stdout=log, stderr=log, check=True, timeout=timeout)
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired) as error:
            log.flush()
            result = (f'Maestro exit code: {error.returncode}'
                      if isinstance(error, subprocess.CalledProcessError)
                      else f'Maestro timed out after {timeout} seconds')
            print(result, flush=True)
            details = sanitize_diagnostics((private_dir / 'maestro.log').read_text(errors='replace')[-6000:], env)
            # Driver logs include full UI hierarchies. Export only error/stack lines,
            # with credentials and URLs removed, from THIS invocation's latest log.
            driver_logs = list(invocation.rglob('maestro.log'))
            if driver_logs and flow.name != 'handoff.yaml':
                latest = max(driver_logs, key=lambda path: path.stat().st_mtime)
                lines = latest.read_text(errors='replace').splitlines()
                errors = [line for line in lines if re.search(
                    r'\b(ERROR|\w*Exception|Caused by|UNAVAILABLE|DEADLINE_EXCEEDED)\b|^\s+at [\w.$]+\(', line)]
                details += '\n\nDriver errors:\n' + sanitize_diagnostics('\n'.join(errors)[-12000:], env)
            if flow.name == 'handoff.yaml':
                details = 'The delivered email link did not complete its browser-to-app handoff. Authentication URL diagnostics are omitted.'
            (RESULTS / 'failure-details.txt').write_text(result + '\n' + details)
            capture_failure(env)
            raise
        finally:
            if flow.name == 'handoff.yaml':
                progress = handoff_progress((private_dir / 'maestro.log').read_text(errors='replace'))
                (RESULTS / 'handoff-progress.json').write_text(json.dumps(progress))
            # Maestro versions nest explicit captures within their artifact bundle.
            # Export ONLY our named checkpoints, never automatic auth diagnostics.
            checkpoints = {'01-opening.png', '02-email-requested.png', '03-email-confirmed.png',
                           '04-avatar.png', '05-free-plan.png', '06-account-ready.png',
                           '07-home.png', '08-profile-after-restart.png', '09-profile-after-login.png'}
            for screenshot in (private_dir / 'results').rglob('*.png'):
                if screenshot.name in checkpoints:
                    shutil.copyfile(screenshot, RESULTS / screenshot.name)


def capture_failure(env):
    """Capture only our native app; never publish a browser's authentication URL."""
    try:
        activities = subprocess.check_output(['adb', 'shell', 'dumpsys', 'activity', 'activities'], text=True, timeout=15)
        resumed = [line for line in activities.splitlines() if 'mResumedActivity' in line or 'topResumedActivity' in line]
        packages = sorted(set(re.findall(r'\b([a-z][a-z0-9_.]+)/', '\n'.join(resumed))))
        (RESULTS / 'failure-context.txt').write_text('Foreground packages: ' + ', '.join(packages))
        stage = json.loads((RESULTS / 'status.json').read_text()).get('stage', '')
        handoff_outside_app = 'handoff' in stage and 'com.pailinabroad.app' not in packages
        omit_screenshot = not packages or handoff_outside_app or any(p in ('com.android.chrome', 'com.chrome.beta', 'org.mozilla.firefox', 'com.google.android.gms', 'com.google.android.gm') for p in packages)
        if omit_screenshot:
            (RESULTS / 'failure-screen.txt').write_text('Browser screenshot omitted to protect authentication links.')
        else:
            screenshot = subprocess.check_output(['adb', 'exec-out', 'screencap', '-p'], timeout=15)
            (RESULTS / 'failure-native-screen.png').write_bytes(screenshot)
        subprocess.run(['adb', 'shell', 'uiautomator', 'dump', '/sdcard/qa-window.xml'], capture_output=True, timeout=20, check=True)
        tree = subprocess.check_output(['adb', 'exec-out', 'cat', '/sdcard/qa-window.xml'], timeout=15)
        if 'handoff' in stage:
            nodes = list(ET.fromstring(tree).iter('node'))
            # A short fixed classification is safe even when the address bar is not.
            texts = {node.get('text', '') for node in nodes}
            page = ('native_app' if 'com.pailinabroad.app' in packages else
                    'callback_open_app_button' if 'เปิดแอป Pailin Abroad' in texts else
                    'callback_invalid_link' if 'ไม่สามารถเปิดลิงก์นี้ได้' in texts else
                    'chrome_start_page' if 'Discover' in texts else 'other')
            (RESULTS / 'handoff-screen.json').write_text(json.dumps({'screen': page}))
        labels = []
        for node in ET.fromstring(tree).iter('node'):
            if node.get('password') == 'true':
                continue
            for attr in ('text', 'content-desc'):
                value = node.get(attr, '')
                if omit_screenshot and node.get('class', '').endswith('EditText'):
                    continue
                if not value or len(value) > 160 or any(term in value.lower() for term in ('http', 'token=', 'code=', 'token_hash', 'access_token', 'refresh_token')):
                    continue
                value = value.replace(env['QA_PASSWORD'], '[password]').replace(env['QA_EMAIL'], '[QA email]')
                if value not in labels:
                    labels.append(value)
        (RESULTS / 'failure-screen.txt').write_text('\n'.join(labels))
    except Exception:
        pass  # Diagnostic failure must not hide the original test failure.


def run():
    preflight()
    started = time.time()
    local, domain = os.environ['QA_GMAIL_ADDRESS'].split('@')
    run_id = os.environ.get('GITHUB_RUN_ID', str(int(started)))
    attempt = os.environ.get('GITHUB_RUN_ATTEMPT', '1')
    recipient = f'{local}+qa-{run_id}-{attempt}-{secrets.token_hex(3)}@{domain}'
    env = dict(os.environ, QA_EMAIL=recipient, QA_PASSWORD='Qa9!' + secrets.token_hex(16),
               QA_DISPLAY_NAME=f'QA Tester {run_id}-{attempt}-{secrets.token_hex(2)}')
    with tempfile.TemporaryDirectory(prefix='android-qa-') as temporary:
        private = Path(temporary)
        save_status('Gmail access', reset=True)
        token = gmail_token()  # Fail before creating accounts if mailbox access is broken.
        save_status('Android browser first-run setup')
        try:
            maestro(Path('.maestro/flows/browser-setup.yaml'), private, env, timeout=180)
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
            # Only infrastructure setup may retry, before any account is created.
            # Preserve the first failure and flag recovery in the final report.
            shutil.copyfile(RESULTS / 'failure-details.txt', RESULTS / 'browser-setup-first-attempt.txt')
            subprocess.run(['adb', 'shell', 'am', 'force-stop', 'com.android.chrome'],
                           check=True, timeout=20, capture_output=True)
            maestro(Path('.maestro/flows/browser-setup.yaml'), private, env, timeout=180)
            status_path = RESULTS / 'status.json'
            status = json.loads(status_path.read_text())
            status['warnings'].append('Chrome first-run setup failed once and recovered on its single retry.')
            status_path.write_text(json.dumps(status))
            for name in ('failure-details.txt', 'failure-context.txt', 'failure-screen.txt', 'failure-native-screen.png'):
                (RESULTS / name).unlink(missing_ok=True)
        save_status('Opening screens and signup')
        maestro(Path('.maestro/flows/signup.yaml'), private, env)
        save_status('Delivered confirmation email')
        link = wait_for_email(token, recipient, started)
        save_status('Email link browser-to-app handoff')
        # Enter the delivered URL unchanged in Chrome on the SAME emulator and
        # verify the field before submitting. Maestro openLink sometimes left
        # Chrome on its start page despite reporting success. No admin login,
        # token extraction, custom-scheme rewriting, or forced app verification.
        handoff = private / 'handoff.yaml'
        handoff.write_text(handoff_flow(link))
        handoff.chmod(0o600)
        maestro(handoff, private, env)
        save_status('Free-plan onboarding and home')
        maestro(Path('.maestro/flows/onboarding.yaml'), private, env)
        save_status('Restart and saved profile')
        maestro(Path('.maestro/flows/restart.yaml'), private, env)
        save_status('Logout and password login')
        maestro(Path('.maestro/flows/password-login.yaml'), private, env)
        save_status('All configured journeys', passed=True)


def diagnostic_bundle(directory):
    """Only package our collected, sanitized outputs; never include APKs or credentials."""
    names = {'status.json', 'production-release.json', 'report.txt',
             'failure-details.txt', 'failure-context.txt', 'failure-screen.txt', 'browser-setup-first-attempt.txt',
             'handoff-progress.json', 'handoff-screen.json',
             'scheduler-check.json',
             'failure-native-screen.png', '01-opening.png', '02-email-requested.png',
             '03-email-confirmed.png', '04-avatar.png', '05-free-plan.png',
             '06-account-ready.png', '07-home.png', '08-profile-after-restart.png',
             '09-profile-after-login.png'}
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, 'w', compression=zipfile.ZIP_DEFLATED) as archive:
        for name in sorted(names):
            path = directory / name
            if path.is_file() and not path.is_symlink():
                archive.write(path, name)
    return buffer.getvalue()


def handoff_report_summary(directory):
    """Report only fixed diagnostic labels/outcomes, never arbitrary artifact text."""
    progress_file = directory / 'handoff-progress.json'
    if not progress_file.exists():
        return ''
    steps = {'open_delivered_email_link': 'Open delivered link (legacy intent)',
             'focus_browser_address_bar': 'Focus Chrome address bar',
             'enter_delivered_email_link': 'Enter delivered URL',
             'verify_delivered_url_entry': 'Verify complete URL entry',
             'submit_browser_navigation': 'Submit browser navigation',
             'wait_for_callback_or_app': 'Wait for callback page or app',
             'tap_callback_open_app': 'Tap callback Open app button',
             'wait_for_confirmation_or_app': 'Wait for browser confirmation or app',
             'tap_browser_confirmation': 'Accept browser Open confirmation',
             'wait_for_native_takeoff': 'Wait for native takeoff screen',
             'wait_for_handoff_screen': 'Wait for handoff screen'}
    outcomes = {'COMPLETED', 'FAILED', 'WARNED', 'SKIPPED', 'RUNNING'}
    progress = json.loads(progress_file.read_text())
    lines = ['Handoff checkpoints:']
    if any(key in progress for key in ('focus_browser_address_bar', 'enter_delivered_email_link', 'verify_delivered_url_entry')):
        lines.append('  Browser entry method: Chrome address bar')
    elif 'open_delivered_email_link' in progress:
        lines.append('  Browser entry method: Maestro openLink Android intent')
    for key, label in steps.items():
        if progress.get(key) in outcomes:
            lines.append(f'  {label}: {progress[key]}')
    screen_file = directory / 'handoff-screen.json'
    screens = {'chrome_start_page': 'Chrome start page (callback not displayed)',
               'callback_open_app_button': 'Callback page with Open app button',
               'callback_invalid_link': 'Callback page reporting an invalid/expired link',
               'native_app': 'Native Pailin app', 'other': 'Other screen'}
    if screen_file.exists():
        screen = json.loads(screen_file.read_text()).get('screen')
        if screen in screens:
            lines.append('  Screen at failure: ' + screens[screen])
    return '\n'.join(lines) + '\n'


def report_message_id(now, sender, recipient, source_url, conclusion, context=''):
    day = now.astimezone(ZoneInfo('Asia/Bangkok')).date().isoformat()
    # One message per date/result. A late completed test can still update an
    # earlier missing/incomplete report, without resending unchanged results.
    parts = [sender, recipient, source_url, conclusion]
    if context:
        parts.append(context)
    identity = json.dumps(parts)
    suffix = hashlib.sha256(identity.encode()).hexdigest()[:24]
    return f'<pailin-android-qa.{day}.{suffix}@gmail.com>'


def plain_text_parts(payload):
    if payload.get('mimeType') == 'text/plain' and payload.get('body', {}).get('data'):
        yield base64.urlsafe_b64decode(payload['body']['data'] + '===').decode(errors='replace')
    for part in payload.get('parts', []):
        yield from plain_text_parts(part)


def normalized_report_body(body):
    return '\n'.join(line.rstrip() for line in body.splitlines()
                     if not line.startswith(('Report generated (UTC):', 'Report key:'))).strip()


def report_already_sent(message, token):
    # Gmail may replace Message-ID, and search indexing can lag. List Sent mail
    # directly and check our retained key/body instead of searching Message-ID.
    key = message['X-Pailin-QA-Report-Key']
    today = datetime.now(ZoneInfo('Asia/Bangkok')).date()
    expected_body = normalized_report_body(message.get_body(preferencelist=('plain',)).get_content())
    expected_to = {address.lower() for _, address in getaddresses([message['To']])}
    expected_from = {address.lower() for _, address in getaddresses([message['From']])}
    sent = gmail('messages?' + urlencode({'labelIds': 'SENT', 'maxResults': 100}), token)
    for item in sent.get('messages', []):
        saved = gmail('messages/' + item['id'] + '?format=full', token)
        day = datetime.fromtimestamp(int(saved['internalDate']) / 1000, ZoneInfo('Asia/Bangkok')).date()
        if day != today:
            continue
        payload = saved.get('payload', {})
        headers = {header['name'].lower(): header['value'] for header in payload.get('headers', [])}
        if ({address.lower() for _, address in getaddresses([headers.get('to', '')])} != expected_to
                or {address.lower() for _, address in getaddresses([headers.get('from', '')])} != expected_from
                or headers.get('subject') != message['Subject']):
            continue
        text = '\n'.join(plain_text_parts(payload))
        if headers.get('x-pailin-qa-report-key') == key or f'Report key: {key}' in text:
            return True
        # Migration: recognize today's reports sent before report keys existed.
        # New keyed reports with a different result must not be suppressed.
        if (not headers.get('x-pailin-qa-report-key') and 'Report key:' not in text
                and normalized_report_body(text) == expected_body):
            return True
    return False


def send_report_message(message, token, deduplicate=False, force=False):
    if deduplicate and not force:
        if report_already_sent(message, token):
            print('This daily result was already emailed; skipping duplicate.', flush=True)
            return False
    gmail('messages/send', token, {'raw': base64.urlsafe_b64encode(message.as_bytes()).decode()})
    print('Diagnostic email sent.', flush=True)
    return True


def report():
    RESULTS.mkdir(exist_ok=True)
    status_file = RESULTS / 'status.json'
    status = json.loads(status_file.read_text()) if status_file.exists() else {
        'passed': False, 'stage': 'Runner setup / APK installation (journey did not start)'}
    outcome = 'PASSED' if status['passed'] else 'FAILED'
    release_file = RESULTS / 'production-release.json'
    release = json.loads(release_file.read_text()) if release_file.exists() else {}
    server = os.environ.get('GITHUB_SERVER_URL', 'https://github.com')
    url = os.environ.get('QA_SOURCE_RUN_URL') or f"{server}/{os.environ.get('GITHUB_REPOSITORY', '')}/actions/runs/{os.environ.get('GITHUB_RUN_ID', '')}"
    if os.environ.get('QA_SOURCE_CONCLUSION') not in (None, 'success'):
        outcome = 'FAILED / INCOMPLETE'
    body = (f"Android signup QA: {outcome}\n\nLast stage: {status['stage']}\n"
            f"Completed stages: {', '.join(status.get('completed', [])) or 'No app-flow stages completed'}\n"
            f"Production version code: {release.get('versionCode', 'unknown')}\n"
            f"Installed version: {release.get('installedVersionName', 'not verified')}\n"
            f"Rollout status: {release.get('status', 'unknown')}\n"
            f"Rollout fraction: {release.get('userFraction')}\n"
            f"Test artifact: {release.get('artifactType', 'unknown')}\n"
            'APK digests are recorded in the run artifact.\n'
            f"Full run and screenshot artifact: {url}\n"
            f"Report generated (UTC): {datetime.now(timezone.utc).isoformat()}\n\n"
            'Native app version is verified; any Expo OTA update loaded is not yet identified.\n'
            'The email application UI itself is not tested; Gmail delivery is checked through its API.\n'
            'Configured checks (later steps are blocked by earlier failures): opening, signup, delivered email, Android link handoff, free-plan '
            'onboarding, restart, saved profile name, password login.\n'
            'Not covered yet: lesson completion, speaking, purchases, iOS.\n'
            'Failed stages block later steps; a runner failure is not proof of an app bug.\n')
    body += ('All collected, sanitized diagnostics are attached in qa-diagnostics.zip.\n'
             'Passwords, OAuth credentials, live authentication URLs, and APK binaries are excluded.\n')
    if status.get('warnings'):
        body += '\nWarnings: ' + '; '.join(status['warnings']) + '\n'
    handoff_summary = handoff_report_summary(RESULTS)
    if handoff_summary:
        body += '\n' + handoff_summary
    probe_file = RESULTS / 'scheduler-check.json'
    if probe_file.exists():
        body += '\nOne-off scheduler check (planned and actual timings):\n' + probe_file.read_text() + '\n'
    (RESULTS / 'report.txt').write_text(body)
    summary = os.environ.get('GITHUB_STEP_SUMMARY')
    if summary:
        with open(summary, 'a') as output:
            output.write(body)
    print(body)
    if os.environ.get('QA_REPORT_TO') and os.environ.get('QA_GMAIL_REFRESH_TOKEN'):
        message = EmailMessage()
        message['From'] = os.environ['QA_GMAIL_ADDRESS']
        message['To'] = os.environ['QA_REPORT_TO']
        message['Subject'] = f'Pailin Android QA: {outcome}'
        message['Message-ID'] = report_message_id(datetime.now(timezone.utc),
            os.environ['QA_GMAIL_ADDRESS'], os.environ['QA_REPORT_TO'],
            os.environ.get('QA_SOURCE_RUN_URL', ''), os.environ.get('QA_SOURCE_CONCLUSION', 'missing'),
            context=os.environ.get('QA_TEST_RUN_NAME', ''))
        message['X-Pailin-QA-Report-Key'] = message['Message-ID'].strip('<>')
        message.set_content(body + '\nReport key: ' + message['X-Pailin-QA-Report-Key'] + '\n')
        bundle = diagnostic_bundle(RESULTS)
        if len(bundle) <= 12_000_000:
            message.add_attachment(bundle, maintype='application', subtype='zip', filename='qa-diagnostics.zip')
        else:
            # Large future bundles remain downloadable from the authenticated run link.
            message.set_content(body.replace('are attached in qa-diagnostics.zip', 'are available at the full run link (email attachment size exceeded)')
                                + '\nReport key: ' + message['X-Pailin-QA-Report-Key'] + '\n')
        # Attach a small selection; all explicit milestones are in the GitHub artifact.
        for name in ('03-email-confirmed.png', '07-home.png', '09-profile-after-login.png', 'failure-native-screen.png'):
            path = RESULTS / name
            if path.exists() and path.stat().st_size < 2_000_000:
                message.add_attachment(path.read_bytes(), maintype='image', subtype='png', filename=name)
        send_report_message(message, gmail_token(),
                            deduplicate=os.environ.get('QA_DEDUPLICATE_REPORTS') == '1',
                            force=os.environ.get('QA_FORCE_REPORT') == 'true')


def main():
    try:
        command = sys.argv[1]
        if command == 'preflight':
            preflight()
        elif command == 'run':
            run()
        elif command == 'report':
            report()
        else:
            raise ValueError('Unknown command')
    except Exception as error:
        # HTTP errors and subprocess arguments can contain credentials. Do not dump them.
        print(f'QA stopped ({type(error).__name__}). Check configuration and the last stage in the report.')
        if sys.argv[1] == 'preflight' and isinstance(error, ValueError):
            print(str(error))
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
