-- Runs the notification job every 15 minutes. Replace the two values in CAPITALS, then run this once in the SQL editor.
create extension if not exists pg_cron; create extension if not exists pg_net;
select vault.create_secret('YOUR_CRON_SECRET', 'turfiq_cron');
select cron.schedule('turfiq-briefing', '*/15 * * * *', $$
  select net.http_post(url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/daily-briefing', headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'turfiq_cron')), body := '{}'::jsonb, timeout_milliseconds := 60000) $$);
