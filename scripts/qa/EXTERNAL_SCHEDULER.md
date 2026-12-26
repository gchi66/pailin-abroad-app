# Prepared replacement for GitHub cron

Status: user completed the Vault/SQL dashboard setup and confirmed the Supabase
one-off scheduler check and email worked on December 26. Daily activation is the
remaining dashboard SQL step. GitHub cron triggers have been removed, and its
temporary one-off workflow is disabled, to avoid duplicate runs after activation.

On December 26, the 15:03/15:18 Bangkok GitHub cron check had produced no
workflow runs by 15:32. A morning-report cron had only started at 14:59.
Manual workflow dispatches and Gmail delivery were functioning.

Use the existing Supabase project as the clock, with GitHub Actions retaining
the emulator and Gmail/Play credentials. This removes GitHub's cron trigger
from the dispatch path; GitHub runner queues and Gmail can still delay completion.
The notification cron setup already provides the same pg_cron/pg_net/Vault pattern;
QA has separate function/job names and does not change notification jobs.

## Credential needed before deployment

Create a **new fine-grained GitHub token** for **gchi66/pailin-abroad-app only**,
with **Actions: read and write** and an explicit expiration. Store it directly
in Supabase Vault as `qa_github_actions_token`; never paste it into chat or SQL files.
The Actions permission can dispatch/manage this repository's workflows, including
workflows that use its Actions secrets. Do not reuse the broad local gh token.
The user authorized storing this new restricted GitHub credential in Supabase.
pg_net briefly holds the outbound Authorization header in its private SQL queue;
database administrators can access it. The net schema must remain outside the Data API.

## Activation sequence

1. Approve the GitHub-token storage in Supabase and create the restricted token.
2. Publish the report workflow's optional `source_run_name` input.
3. Store the token in Vault and run `supabase_cron_setup.sql`. Daily jobs start disabled.
4. Run `supabase_scheduler_check.sql`. It creates two dated one-off **Supabase cron**
   jobs: a test in about five minutes, a report in about twenty (rounded up to the
   next minute). It returns the exact Bangkok targets. Each job removes itself
   after dispatch; its date guard also prevents future-year dispatches.
5. Inspect actual cron execution times, HTTP dispatch responses, the GitHub test,
   and the email. The report matches only `daily-monitor-YYYY-MM-DD` for the
   current Bangkok date; it cannot substitute a manual calibration or yesterday's pass.
6. Remove the dated check jobs; activate the two daily Supabase jobs, then remove
   GitHub cron entries and the expired GitHub one-off check. Keep manual dispatch.

No deployment, token transfer, or schedule activation has been performed by
preparing these files. Supabase scheduling also needs operational monitoring;
project suspension, token expiry, network errors, runner delays and Gmail failures
must remain visible rather than being presented as a successful app check.
