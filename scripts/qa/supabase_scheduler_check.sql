-- Run AFTER supabase_cron_setup.sql and adding qa_github_actions_token in Vault.
-- Creates TWO one-off Supabase cron jobs. Daily jobs remain disabled.
-- Targets are roughly 5 and 20 minutes from now, rounded UP to the next minute.
-- Each job removes itself after its first dispatch; the date guard also prevents
-- a future-year dispatch if the job could not execute on the intended date.
-- Review the returned Bangkok target times, then inspect the history queries below.

with targets(kind, job_name, run_at) as (
  values
    ('test', 'pailin-qa-clock-check-test',
      date_trunc('minute', clock_timestamp()) + interval '6 minutes'),
    ('report', 'pailin-qa-clock-check-report',
      date_trunc('minute', clock_timestamp()) + interval '21 minutes')
)
select kind,
       run_at at time zone 'Asia/Bangkok' as target_bangkok,
       cron.schedule(
         job_name,
         concat_ws(' ',
           extract(minute from run_at at time zone 'UTC')::int,
           extract(hour from run_at at time zone 'UTC')::int,
           extract(day from run_at at time zone 'UTC')::int,
           extract(month from run_at at time zone 'UTC')::int,
           '*'),
         format('select public.dispatch_android_qa(%L, %L::date); select cron.unschedule(%L);',
           kind, (run_at at time zone 'Asia/Bangkok')::date::text, job_name)
       ) as job_id
from targets;

-- Run these SELECTs later to verify actual execution; do NOT inspect queue headers.
-- select jobid,status,start_time at time zone 'Asia/Bangkok' as started_bangkok,
--        end_time at time zone 'Asia/Bangkok' as ended_bangkok,return_message
-- from cron.job_run_details
-- where command like '%public.dispatch_android_qa(%'
-- order by start_time desc limit 10;
-- select id,status_code,error_msg,created at time zone 'Asia/Bangkok' as received_bangkok
-- from net._http_response order by created desc limit 10;

-- A successful cron SQL execution means the HTTP call was queued. Confirm a 2xx
-- HTTP response AND the matching GitHub workflow run; a queued call is not success.
