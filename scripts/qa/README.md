# Daily Android signup QA

Uses the free Maestro CLI on a GitHub-hosted Linux runner. No Maestro account,
Maestro Cloud subscription, local computer, or physical phone is needed at runtime.
GitHub minutes and artifact storage consume the repository owner's allowances.
Set an Actions spending limit, a 30-minute job timeout, and short artifact retention.
The daily trigger is commented out until a manual run passes.

## Initial setup

1. Use a dedicated Gmail account for QA. Every run uses a unique plus-address.
2. In Google Cloud, enable the Gmail API and create an OAuth Desktop application.
   Authorize the dedicated Gmail account with offline access for these scopes:
   `https://www.googleapis.com/auth/gmail.readonly` and
   `https://www.googleapis.com/auth/gmail.send`.
   Store the client ID, client secret, and refresh token in GitHub Actions secrets.
   Initial authorization is interactive; subsequent runs refresh access unattended.
   Do not commit tokens or paste them into chat. External OAuth apps left in Testing
   typically have refresh tokens that expire after seven days with these scopes;
   configure the consent application's production status before relying on daily runs.
   Token revocation still requires reauthorization. This is personal use of a dedicated
   inbox; broader distribution may require Google's verification process.
3. Enable the Google Play Android Developer API in the Pailin QA Cloud project.
   Create `pailin-qa-reader`, and invite its service-account email in Play Console
   with **View app information (read-only)** for Pailin Abroad only. Download a JSON
   key outside Git. Store the full JSON as `QA_PLAY_SERVICE_ACCOUNT_JSON` in GitHub
   Actions secrets. This permission has been verified against production build 47.
4. Commit/push this setup to the app repository, then open **Actions → Android signup
   QA → Run workflow**. Confirm the first run and screenshots before enabling cron.

The workflow queries the production track on every run. It creates a temporary edit
snapshot to read the track and immediately discards it; it never commits edits or
publishes anything. It chooses the highest version code marked completed or inProgress,
ignores draft/halted releases, and reports rollout status/fraction. This identifies the
production-track release; review status, country targeting and staged rollouts can mean
not every Play Store user is offered that version. It does not test Play Store installation.

It downloads Google's signed universal APK, caches it by version code and signing
certificate, and validates the cached digest before reuse. Missing/evicted caches are
re-downloaded. A fresh emulator installation is checked against the expected version
code before any account is created. If no unambiguous universal APK is available,
setup fails explicitly: a split-APK installation fallback is not implemented yet.
A production lookup failure never falls back silently to yesterday's APK.

Expo OTA update identification/loading has not been implemented. The report verifies
native build/version and APK digest; it cannot yet certify the exact JS update loaded
if OTA updates are active. That must be resolved before describing this as full
production-version verification.

### GitHub Actions secrets

| Name | Value |
| --- | --- |
| `QA_GMAIL_ADDRESS` | Dedicated Gmail address, no plus suffix |
| `QA_GMAIL_CLIENT_ID` | Google OAuth client ID |
| `QA_GMAIL_CLIENT_SECRET` | Google OAuth client secret |
| `QA_GMAIL_REFRESH_TOKEN` | Offline refresh token with readonly and send scopes |
| `QA_REPORT_TO` | Email address that receives reports |
| `QA_PLAY_SERVICE_ACCOUNT_JSON` | Full JSON key for the read-only Play service account |

### GitHub Actions repository variables

| Name | Value |
| --- | --- |
| `QA_AUTH_HOST` | Actual Supabase project host, e.g. `project.supabase.co` |

Credentials are only used in the GitHub runner; none are added to the app.
The service-account key and Gmail credentials must never be committed.

## What the first journey covers

Fresh install/opening → signup through UI → actual Gmail delivery (including spam)
→ original Supabase confirmation link opened in Android Chrome → normal app handoff
→ takeoff screen → password → name → avatar → free plan → landing → home → restart
→ persisted profile name → logout → password login → persisted profile name.

No account is pre-confirmed. No admin API is used. One account is created per run;
retries use a new address. Tests never buy membership or post community content.
Current flows are English after the initial Thai opening. They must be validated on
the published APK: its labels may differ from the current source.

Only explicit milestone screenshots and a status report are uploaded for three days.
CLI output, automatic diagnostics, passwords, and confirmation URLs stay in temporary
storage and are not uploaded. Screenshots contain only the synthetic account's data.
There is no failure-screen capture during authentication because browser URLs can
contain live credentials. Reports attach selected successful milestones and link to
the full GitHub artifact. A setup failure sends a failure report when Gmail is usable;
if Gmail itself is broken, use the failed Actions run as the fallback notification.

## Before enabling daily execution

- Verify an end-to-end manual run; check browser handoff without forcing Android link
  associations. Confirm restart and password login reach the real profile.
- Check actual billed runtime/available allowance, then uncomment `schedule` in the
  workflow (07:23 Bangkok). GitHub schedules are best effort, and require this file on
  the default branch. This initial version has no independent missed-run alarm.
- Decide account cleanup/retention and analytics exclusions for the dedicated
  `+qa-` recipients. This initial version does not delete accounts or alter analytics;
  created users remain available for investigation. Audit the unique test users rather
  than excluding signup events globally.
- Add independent existing-account checks and lesson completion after validating this
  first journey. Speaking, purchases, iOS, lesson completion, avatar persistence, and
  visual screenshot comparisons are not covered yet. Screenshots are for review.

## Local checks

`python3 -m unittest discover -s scripts/qa -p 'test_*.py'`

Workflow/flow syntax checks do not prove the Android UI journey works. Full validation
requires the configured Gmail credentials, approved APK, and cloud emulator.
