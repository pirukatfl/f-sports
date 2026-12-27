-- F-sports · Fase 11: agenda o término das publicações no Instagram (a cada minuto, só quando há alguma aberta).
-- Rodar no SQL Editor do Supabase SÓ depois de: (1) a migration 20270108000000 aplicada e (2) a função
-- `instagram-tick` publicada com o segredo IG_TICK_SECRET. Rodar de novo atualiza o mesmo agendamento.
--
-- Antes, grave no Vault (uma vez), trocando os dois valores. O segredo é o mesmo IG_TICK_SECRET da função; nunca a
-- chave de serviço, porque quem entra no banco vê o que está na fila do pg_net. Não salve este arquivo com os valores.
--   select vault.create_secret('https://SEU-PROJETO.supabase.co/functions/v1/instagram-tick', 'instagram_url');
--   select vault.create_secret('UM-SEGREDO-LONGO-E-ALEATORIO', 'instagram_secret');

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('fsports-instagram', '* * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'instagram_url'),
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-instagram-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'instagram_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  )
  where exists (select 1 from public.instagram_posts where status in ('queued', 'processing', 'publishing'));
$$);

-- Para parar:
--   select cron.unschedule('fsports-instagram');
