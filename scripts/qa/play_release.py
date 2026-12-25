"""Inspect production and fetch its Play-signed universal APK. Never commits edits."""
import hashlib
import io
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import zipfile
from urllib.parse import quote

PACKAGE = 'com.pailinabroad.app'
BASE = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/' + PACKAGE
STATE = Path('qa-results/production-release.json')
CACHE = Path(os.environ.get('RUNNER_TEMP', '/private/tmp')) / 'pailin-qa-apk'
ENCRYPTED_CACHE = Path(os.environ.get('RUNNER_TEMP', '/private/tmp')) / 'pailin-qa-apk-cache'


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


def test_artifacts(group):
    """Select Google's developer-provided APKs for our fixed x86_64/XHDPI device."""
    splits = group.get('unprotectedGeneratedSplitApks', [])
    if not splits:
        universal = group.get('generatedUniversalApk')
        if not universal:
            raise ValueError('No supported APK distribution available')
        return [{'filename': 'base.apk', 'downloadId': universal['downloadId']}], 'Play production APK'
    if {s['moduleName'] for s in splits} != {'base'}:
        raise ValueError('Additional app modules require a targeted APK installation plan')
    wanted = {None, 'config.x86_64', 'config.xhdpi', 'config.en', 'config.th'}
    choices = []
    for variant in {s['variantId'] for s in splits}:
        available = [s for s in splits if s['variantId'] == variant]
        ids = {s.get('splitId') for s in available}
        if not {None, 'config.x86_64', 'config.xhdpi'}.issubset(ids):
            continue
        chosen = [s for s in available if s.get('splitId') in wanted]
        if len(chosen) != len({s.get('splitId') for s in chosen}):
            raise ValueError('Ambiguous APK split selection')
        choices.append((variant, sorted([
            {'filename': (s.get('splitId') or 'base') + '.apk',
             'downloadId': s['downloadId'], 'variantId': variant} for s in chosen],
            key=lambda a: a['filename'])))
    if not choices:
        raise ValueError('No developer test APKs for x86_64/XHDPI')
    # Keep every split in the same provider variant. Android's installer enforces
    # SDK compatibility; incompatible future builds fail rather than mixing variants.
    return max(choices, key=lambda choice: choice[0])[1], 'Google Play developer test APKs (automatic protection not tested)'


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
                       if group.get('generatedUniversalApk') or group.get('unprotectedGeneratedSplitApks')]
            if len(options) != 1:
                raise ValueError('Expected one unambiguous Play signing key with a universal APK')
            group = options[0]
            release['certificateSha256Hash'] = group['certificateSha256Hash']
            release['artifacts'], release['artifactType'] = test_artifacts(group)
        finally:
            # No tracks, listings, or binaries are modified; the snapshot is discarded.
            api(client, 'DELETE', '/edits/' + edit)
    STATE.parent.mkdir(exist_ok=True)
    STATE.write_text(json.dumps(release, indent=2))
    generation = hashlib.sha256(os.environ['QA_APK_CACHE_KEY'].encode()).hexdigest()[:12]
    cache_key = f"play-qa-encrypted-v2-{release['versionCode']}-{release['certificateSha256Hash']}-{generation}"
    if os.environ.get('GITHUB_OUTPUT'):
        with open(os.environ['GITHUB_OUTPUT'], 'a') as output:
            output.write('cache_key=' + cache_key + '\n')
    print(f"Production track: build {release['versionCode']} ({release['status']})")


def digest(path):
    with path.open('rb') as data:
        return hashlib.file_digest(data, 'sha256').hexdigest()


def download():
    from cryptography.fernet import Fernet, InvalidToken

    release = json.loads(STATE.read_text())
    CACHE.mkdir(parents=True, exist_ok=True)
    CACHE.chmod(0o700)
    ENCRYPTED_CACHE.mkdir(parents=True, exist_ok=True)
    blob = ENCRYPTED_CACHE / 'apks.fernet'
    cipher = Fernet(os.environ['QA_APK_CACHE_KEY'].strip().encode())
    expected = {key: release[key] for key in ('versionCode', 'certificateSha256Hash', 'artifacts')}
    cached = None
    if blob.exists():
        try:
            payload = cipher.decrypt(blob.read_bytes())
            with zipfile.ZipFile(io.BytesIO(payload)) as archive:
                manifest = json.loads(archive.read('manifest.json'))
                if manifest['release'] != expected:
                    raise ValueError('Cached release differs from production')
                for artifact in release['artifacts']:
                    name = artifact['filename']
                    contents = archive.read(name)
                    if hashlib.sha256(contents).hexdigest() != manifest['sha256'][name]:
                        raise ValueError('Cached APK digest differs')
                    (CACHE / name).write_bytes(contents)
                cached = manifest['sha256']
            print('Reusing matching encrypted APK cache')
        except (InvalidToken, ValueError, KeyError, zipfile.BadZipFile):
            print('Cache unavailable or invalid; downloading from Google Play')
    if cached is None:
        cached = {}
        with session() as client:
            for artifact in release['artifacts']:
                name = artifact['filename']
                temporary = CACHE / (name + '.partial')
                download_id = quote(artifact['downloadId'], safe='')
                try:
                    response = api(client, 'GET', f"/generatedApks/{release['versionCode']}/downloads/{download_id}:download", params={'alt': 'media'}, stream=True)
                    with response, temporary.open('wb') as output:
                        for chunk in response.iter_content(chunk_size=1024 * 1024):
                            output.write(chunk)
                    with zipfile.ZipFile(temporary) as archive:
                        if 'AndroidManifest.xml' not in archive.namelist():
                            raise ValueError('Downloaded file is not an Android APK')
                    temporary.replace(CACHE / name)
                    cached[name] = digest(CACHE / name)
                finally:
                    temporary.unlink(missing_ok=True)
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, 'w', compression=zipfile.ZIP_STORED) as archive:
            archive.writestr('manifest.json', json.dumps({'release': expected, 'sha256': cached}))
            for name in cached:
                archive.write(CACHE / name, name)
        blob.write_bytes(cipher.encrypt(buffer.getvalue()))
        print('Downloaded signed APKs and encrypted the reusable cache')
    release['apkSha256'] = cached
    STATE.write_text(json.dumps(release, indent=2))


def install():
    release = json.loads(STATE.read_text())
    paths = [str(CACHE / a['filename']) for a in release['artifacts']]
    subprocess.run(['adb', 'install-multiple', *paths], check=True, timeout=180)
    verify_installed()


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
        {'discover': discover, 'download': download, 'install': install, 'verify-installed': verify_installed}[sys.argv[1]]()
    except Exception as error:
        print(f'Play release step failed ({type(error).__name__}); no credentials were printed.')
        if isinstance(error, ValueError):
            print(str(error))
        sys.exit(1)
