"""Inspect production and fetch its Play-signed universal APK. Never commits edits."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import zipfile

PACKAGE = 'com.pailinabroad.app'
BASE = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/' + PACKAGE
STATE = Path('qa-results/production-release.json')
CACHE = Path(os.environ.get('RUNNER_TEMP', '/private/tmp')) / 'pailin-qa-apk'


def choose_release(track):
    candidates = [(int(code), release) for release in track.get('releases', [])
                  if release.get('status') in ('completed', 'inProgress')
                  for code in release.get('versionCodes', [])]
    if not candidates:
        raise ValueError('No active production release')
    code, release = max(candidates, key=lambda candidate: candidate[0])
    return {'versionCode': code, 'releaseName': release.get('name', ''),
            'status': release['status'], 'userFraction': release.get('userFraction'),
            'track': 'production', 'package': PACKAGE}


def session():
    from google.auth.transport.requests import AuthorizedSession
    from google.oauth2 import service_account

    path = os.environ.get('QA_PLAY_KEY_FILE')
    data = json.loads(Path(path).read_text() if path else os.environ['QA_PLAY_SERVICE_ACCOUNT_JSON'])
    credentials = service_account.Credentials.from_service_account_info(
        data, scopes=['https://www.googleapis.com/auth/androidpublisher'])
    return AuthorizedSession(credentials)


def api(client, method, path, **kwargs):
    response = client.request(method, BASE + path, timeout=60, **kwargs)
    response.raise_for_status()
    return response


def discover():
    with session() as client:
        edit = api(client, 'POST', '/edits', json={}).json()['id']
        try:
            track = api(client, 'GET', '/edits/' + edit + '/tracks/production').json()
            release = choose_release(track)
            generated = api(client, 'GET', '/generatedApks/' + str(release['versionCode'])).json()
            options = [group for group in generated.get('generatedApks', [])
                       if group.get('generatedUniversalApk')]
            if len(options) != 1:
                raise ValueError('Expected one unambiguous Play signing key with a universal APK')
            group = options[0]
            release['certificateSha256Hash'] = group['certificateSha256Hash']
            release['downloadId'] = group['generatedUniversalApk']['downloadId']
        finally:
            # No tracks, listings, or binaries are modified; the snapshot is discarded.
            api(client, 'DELETE', '/edits/' + edit)
    STATE.parent.mkdir(exist_ok=True)
    STATE.write_text(json.dumps(release, indent=2))
    cache_key = f"play-android-v1-{release['versionCode']}-{release['certificateSha256Hash']}"
    if os.environ.get('GITHUB_OUTPUT'):
        with open(os.environ['GITHUB_OUTPUT'], 'a') as output:
            output.write('cache_key=' + cache_key + '\n')
    print(f"Production track: build {release['versionCode']} ({release['status']})")


def digest(path):
    with path.open('rb') as data:
        return hashlib.file_digest(data, 'sha256').hexdigest()


def download():
    release = json.loads(STATE.read_text())
    CACHE.mkdir(parents=True, exist_ok=True)
    apk = CACHE / 'app.apk'
    manifest = CACHE / 'manifest.json'
    expected = {key: release[key] for key in ('versionCode', 'certificateSha256Hash', 'downloadId')}
    cached = json.loads(manifest.read_text()) if manifest.exists() else {}
    if apk.exists() and zipfile.is_zipfile(apk) and all(cached.get(k) == v for k, v in expected.items()) and cached.get('sha256') == digest(apk):
        print('Reusing cached production APK')
    else:
        temporary = CACHE / 'app.apk.partial'
        try:
            with session() as client:
                response = api(client, 'GET', f"/generatedApks/{release['versionCode']}/downloads/{release['downloadId']}:download", params={'alt': 'media'}, stream=True)
                with response, temporary.open('wb') as output:
                    for chunk in response.iter_content(chunk_size=1024 * 1024):
                        output.write(chunk)
            with zipfile.ZipFile(temporary) as archive:
                if 'AndroidManifest.xml' not in archive.namelist():
                    raise ValueError('Downloaded file is not an Android APK')
            temporary.replace(apk)
            cached = dict(expected, sha256=digest(apk))
            manifest.write_text(json.dumps(cached))
        finally:
            temporary.unlink(missing_ok=True)
        print('Downloaded current production APK')
    release['apkSha256'] = cached['sha256']
    STATE.write_text(json.dumps(release, indent=2))


def verify_installed():
    release = json.loads(STATE.read_text())
    output = subprocess.check_output(['adb', 'shell', 'dumpsys', 'package', PACKAGE], text=True)
    match = re.search(r'\bversionCode=(\d+)', output)
    if not match or int(match[1]) != release['versionCode']:
        raise ValueError('Installed version does not match the discovered production release')
    name = re.search(r'\bversionName=(\S+)', output)
    release['installedVersionCode'] = int(match[1])
    release['installedVersionName'] = name[1] if name else 'unknown'
    STATE.write_text(json.dumps(release, indent=2))
    print(f"Verified installed build {match[1]}")


if __name__ == '__main__':
    try:
        {'discover': discover, 'download': download, 'verify-installed': verify_installed}[sys.argv[1]]()
    except Exception as error:
        print(f'Play release step failed ({type(error).__name__}); no credentials were printed.')
        if isinstance(error, ValueError):
            print(str(error))
        sys.exit(1)
