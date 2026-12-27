# Daily Android signup QA

Uses the free Maestro CLI on a GitHub-hosted Linux runner. No Maestro account,
Maestro Cloud subscription, local computer, or physical phone is needed at runtime.
GitHub minutes and artifact storage consume the repository owner's allowances.
Set an Actions spending limit, a 30-minute job timeout, and short artifact retention.
The overnight test is scheduled for 03:23 Bangkok; a separate report job targets 09:00 Bangkok.
Supabase Cron owns these timers after the user enables its installed daily jobs.
GitHub cron was removed after repeated missed/delayed triggers. The user confirmed
the dated Supabase scheduler check and diagnostic email worked on December 26.
See `EXTERNAL_SCHEDULER.md` for setup and activation details.
Repeated attempts inspect Gmail's Sent
mail using a deterministic report key in the header/body, and skip unchanged results
already sent that day. This does not rely on Gmail retaining Message-ID or search indexing.
A completed late result can update an earlier missing/incomplete report. Supabase
dispatch acceptance, GitHub runner queues and Gmail delivery still need monitoring.
The full account journey and diagnostic email were validated on December 25, 2026,
against production build 47 (2.1.8):
[successful run](https://github.com/gchi66/pailin-abroad-app/actions/runs/51746344416).
All nine milestone screenshots were collected, including the saved profile after
restart and password login. Chrome setup passed without using its retry.
Explicit handoff waits were validated with another full passing journey on December 26:
[handoff regression run](https://github.com/gchi66/pailin-abroad-app/actions/runs/51917364603).
That pass confirms the revised flow works; the prior overnight failure's exact cause
remains unproven because its intermediate authentication diagnostics were omitted.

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

When automatic protection is enabled, Google Play supplies signed developer-testing
split APKs through the same publishing API. The runner selects the base, x86_64,
XHDPI and English/Thai files for the fixed Android 14 test device. This tests the
published version's app code with Google's automatic-protection wrapper omitted;
Google Play protection, licensing, and Play Store installation are not validated.
The runner does not modify or remove protection from any APK, and does not change
production settings. If no developer-testing files are needed, the normal universal
APK is supported. Unsupported module/ABI layouts fail explicitly.

Downloaded testing APKs are encrypted with Fernet before GitHub caching; the key is
kept only in Actions secrets. Only the encrypted directory is cached. Clear APKs stay
in the ephemeral runner and are never uploaded as report artifacts. Cache keys include
production version, signing certificate, and encryption-key generation. Digests are
checked before reuse, and installation is checked against the expected version code.
Missing/invalid caches are fetched again. A production lookup failure never falls
back silently to yesterday's APK.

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
| `QA_APK_CACHE_KEY` | Generated Fernet key for the encrypted APK cache |

### GitHub Actions repository variables

| Name | Value |
| --- | --- |
| `QA_AUTH_HOST` | Actual Supabase project host, e.g. `project.supabase.co` |

Credentials are only used in the GitHub runner; none are added to the app.
The service-account key and Gmail credentials must never be committed.

## What the first journey covers

Fresh install/opening → signup through UI → actual Gmail delivery (including spam)
→ original Supabase confirmation URL entered/verified in Android Chrome → normal app handoff
→ takeoff screen → password → name → avatar → free plan → landing → home → restart
→ close the optional placement offer → persisted profile name → logout → password
login → close any normal debut promotion → persisted profile name.

No account is pre-confirmed. No admin API is used. One account is created per run;
retries use a new address. Tests never buy membership or post community content.
Current flows are English after the initial Thai opening. They must be validated on
the published APK: its labels may differ from the current source.
Chrome first-run setup may retry once before signup starts. A recovered attempt is
flagged in the report, with its sanitized failure details retained. Account creation
and app journeys do not retry automatically.
The handoff waits explicitly for the callback button, browser confirmation, or native
takeoff screen before advancing. It never reopens a potentially single-use email link.
The December 27 overnight trace showed Maestro `openLink` completing while Chrome
remained on its start page. Browser entry now uses Chrome's address field, verifies
the complete unchanged delivered URL, and presses Enter before checking the callback.
This covers real email delivery and browser-to-app handoff; launching the link from
an email application's UI/intent is not covered.
The revised entry passed two independent fresh-emulator account journeys on December 27:
[first run](https://github.com/gchi66/pailin-abroad-app/actions/runs/52076791165) and
[repeat](https://github.com/gchi66/pailin-abroad-app/actions/runs/52077657626).
Both recorded complete URL verification, the callback button tap, native takeoff,
onboarding, restart, and password login, with no recorded warnings. This validates
the revised path; it does not establish why Chrome discarded the earlier intent.
`handoff-progress.json` contains only fixed command names/outcomes, and a failed handoff
also records a fixed screen classification. Raw authentication logs/URLs remain private.

Milestone screenshots, a status report, and native-app failure screenshots/labels are uploaded for three days.
Raw CLI output, automatic diagnostics, passwords, and confirmation URLs stay in temporary
storage and are not uploaded. Reports include the failed process exit code, redacted
CLI output, and selected driver exception lines; handoff logs are omitted entirely.
Screenshots contain only the synthetic account's data.
Failure screenshots are captured only when the native app is resumed; browser captures
are omitted because their URLs can contain live credentials. Password fields are
omitted from text diagnostics, and the generated password/email are redacted. Reports attach selected successful milestones plus `qa-diagnostics.zip`, containing
all collected report JSON/text and milestone/failure screenshots. Raw credentials,
APK binaries, and live authentication URLs are excluded. The GitHub run link provides
the infrastructure logs and artifact download as well. A separate reporting job sends a failure report even if the emulator job times out.
If Gmail itself is broken, use the failed Actions run as the fallback notification.

## Before enabling daily execution

- Verify an end-to-end manual run; check browser handoff without forcing Android link
  associations. Confirm restart and password login reach the real profile.
- The overnight test targets 03:23 Bangkok (20:23 UTC the previous day), and the
  separate morning report targets 09:00 Bangkok (02:00 UTC), dispatched by Supabase.
  GitHub runner queues and email delivery can still delay completion.
  The morning report identifies when today's overnight run is missing or unfinished.
  Monitor Supabase cron history, outbound HTTP responses, GitHub workflow results,
  and token expiry. There is no independent missed-report alarm. Both workflow files
  must exist on the default branch. Manual test runs can opt into an immediate email. During calibration this is off
  by default. The morning report workflow can also send a report for a specific run ID.
  Its `force_resend` input explicitly bypasses duplicate suppression.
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
