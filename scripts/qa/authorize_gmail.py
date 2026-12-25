"""One-time local consent; keeps credentials out of terminal output and Git."""
import argparse
import json
import os
from pathlib import Path
import sys
import tempfile

from google.auth.transport.requests import AuthorizedSession, Request
from google_auth_oauthlib.flow import InstalledAppFlow

SCOPES = ['https://www.googleapis.com/auth/gmail.readonly',
          'https://www.googleapis.com/auth/gmail.send']


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('client_json', type=Path)
    parser.add_argument('--email', default='pailinqatest@gmail.com')
    parser.add_argument('--reauthorize', action='store_true', help='Replace saved credentials only after successful new consent')
    args = parser.parse_args()
    os.umask(0o077)
    destination = Path(__file__).resolve().parent / '.credentials'
    destination.mkdir(mode=0o700, exist_ok=True)
    token_file = destination / 'gmail-authorized.json'
    if token_file.exists() and not args.reauthorize:
        print('Credentials already exist. Move them aside before authorizing again.')
        return 1
    flow = InstalledAppFlow.from_client_secrets_file(str(args.client_json), SCOPES,
                                                    autogenerate_code_verifier=True)
    credentials = flow.run_local_server(
        host='127.0.0.1', port=0, open_browser=True, timeout_seconds=300,
        authorization_prompt_message='Opening Google consent in your browser. Select the QA Gmail account.',
        success_message='Pailin QA authorization received. You can close this tab.',
        access_type='offline', prompt='consent', login_hint=args.email)
    if not credentials.refresh_token:
        raise ValueError('No offline refresh token was returned')
    granted = set(credentials.granted_scopes or credentials.scopes or [])
    if not set(SCOPES).issubset(granted):
        raise ValueError('Both requested Gmail permissions must be approved')
    credentials.refresh(Request())
    with AuthorizedSession(credentials) as session:
        response = session.get('https://gmail.googleapis.com/gmail/v1/users/me/profile', timeout=30)
        response.raise_for_status()
        account = response.json()['emailAddress']
    if account.lower() != args.email.lower():
        raise ValueError('Authorized account differs from the dedicated QA inbox')
    payload = {'QA_GMAIL_ADDRESS': account, 'QA_GMAIL_CLIENT_ID': credentials.client_id,
               'QA_GMAIL_CLIENT_SECRET': credentials.client_secret,
               'QA_GMAIL_REFRESH_TOKEN': credentials.refresh_token}
    with tempfile.NamedTemporaryFile(mode='w', dir=destination, delete=False) as output:
        json.dump(payload, output)
        pending = Path(output.name)
    pending.chmod(0o600)
    pending.replace(token_file)
    print('Authorized the QA inbox and verified unattended token refresh.')
    print('Credentials saved privately in scripts/qa/.credentials/gmail-authorized.json.')
    print('No messages were read or sent. GitHub secret configuration is the next step.')
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception as error:
        # OAuth exception text may include authorization responses or tokens.
        print(f'Authorization did not complete ({type(error).__name__}). No credentials were printed.')
        sys.exit(1)
