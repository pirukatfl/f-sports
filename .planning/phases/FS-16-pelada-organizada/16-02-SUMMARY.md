# 16-02: o carteiro dos avisos

Feito: `supabase/functions/avisos/index.ts`, `supabase/functions/_shared/notices.ts`, `tests/notices.test.mjs`
(o `agendar-avisos.sql` foi para a main junto com a migration).

- `npm:web-push` assina e envia no Deno (conferido com Deno 2.9: o serviço respondeu 410 a um aparelho inventado).
- Os textos ficaram em `_shared/notices.ts`, não em `src/lib/push-text.ts`: a função não depende do app.
- Falta (responsável): publicar com `--no-verify-jwt`, gravar os segredos e rodar o agendamento.
