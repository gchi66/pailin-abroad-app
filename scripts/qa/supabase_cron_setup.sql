-- PREPARED ONLY: requires a separately approved, fine-grained GitHub token.
-- Create qa_github_actions_token in Supabase Vault through its dashboard.
-- Token: gchi66/pailin-abroad-app only, repository Actions read/write.
-- No Gmail/Play credentials move out of GitHub. Do not use the broad gh CLI token.
-- Installs DISABLED jobs; nothing is dispatched by running this setup file.
begin;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create or replace function public.dispatch_android_qa(
  p_kind text, p_only_on date default null
)
returns bigint language plpgsql
set search_path = pg_catalog, public as $$
declare
  github_token text;
  workflow_file text;
  workflow_inputs jsonb;
  local_day date := (clock_timestamp() at time zone 'Asia/Bangkok')::date;
  run_name text;
begin
  if p_only_on is not null and p_only_on <> local_day then
    return null;
  end if;
  run_name := 'daily-monitor-' || local_day::text;
  if p_kind = 'test' then
    workflow_file := 'android-daily-qa.yml';
    workflow_inputs := jsonb_build_object('email_report', false, 'scheduler_probe', run_name);
  elsif p_kind = 'report' then
    workflow_file := 'android-qa-report.yml';
    workflow_inputs := jsonb_build_object('source_run_name', run_name, 'force_resend', false);
  else
    raise exception 'Expected test or report';
  end if;
  select decrypted_secret into github_token from vault.decrypted_secrets
    where name = 'qa_github_actions_token';
  if github_token is null or length(github_token) < 30 then
    raise exception 'Configure qa_github_actions_token in Vault first';
  end if;
  return net.http_post(
    url := 'https://api.github.com/repos/gchi66/pailin-abroad-app/actions/workflows/'
           || workflow_file || '/dispatches',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || github_token,
      'Accept', 'application/vnd.github+json',
      'Content-Type', 'application/json',
      'User-Agent', 'Pailin-QA-Scheduler',
      'X-GitHub-Api-Version', '2026-03-10'
    ),
    body := jsonb_build_object('ref', 'master', 'inputs', workflow_inputs),
    timeout_milliseconds := 15000
  );
end;
$$;
revoke all on function public.dispatch_android_qa(text,date)
  from public, anon, authenticated, service_role;
grant execute on function public.dispatch_android_qa(text,date) to postgres;

-- pg_cron schedules use UTC. These target 03:23 and 09:00 Bangkok.
select cron.schedule('pailin-android-qa-test', '23 20 * * *',
  $job$select public.dispatch_android_qa('test');$job$);
select cron.schedule('pailin-android-qa-report', '0 2 * * *',
  $job$select public.dispatch_android_qa('report');$job$);
select cron.alter_job(job_id := jobid, active := false)
  from cron.job where jobname in ('pailin-android-qa-test','pailin-android-qa-report');
commit;

-- After explicit activation approval, first validate dated one-off cron jobs,
-- then inspect BOTH cron.job_run_details and net._http_response for accepted
-- dispatches. A successful SQL job alone does not prove GitHub accepted HTTP.
-- select public.dispatch_android_qa('test', current_date);
-- select id,status_code,error_msg from net._http_response order by created desc limit 10;
-- Enable daily jobs only after the independent scheduler check succeeds:
-- select cron.alter_job(job_id := jobid, active := true)
-- from cron.job where jobname in ('pailin-android-qa-test','pailin-android-qa-report');
