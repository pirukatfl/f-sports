-- F-sports · Fase 16: agenda o carteiro dos avisos (a cada 5 minutos o banco chama a Edge Function `avisos`).
-- Rodar no SQL Editor do Supabase SÓ depois de: (1) a migration 20270117000000 aplicada e (2) a função `avisos`
-- publicada com o segredo AVISOS_SECRET. Rodar de novo atualiza o mesmo agendamento.
--
-- Antes, grave no Vault (uma vez), trocando os dois valores. O segredo é o mesmo AVISOS_SECRET da função; nunca a chave
-- de serviço, porque quem entra no banco vê o que está na fila do pg_net. Não salve este arquivo com os valores.
--   select vault.create_secret('https://SEU-PROJETO.supabase.co/functions/v1/avisos', 'avisos_url');
--   select vault.create_secret('UM-SEGREDO-LONGO-E-ALEATORIO', 'avisos_secret');

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('fsports-avisos', '*/5 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'avisos_url'),
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-avisos-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'avisos_secret')),
    body := '{}'::jsonb,
    -- O padrão do pg_net é de poucos segundos: a primeira chamada (função fria) passa disso e a resposta fica nula.
    timeout_milliseconds := 30000
  );
$$);

-- Para parar:
--   select cron.unschedule('fsports-avisos');
