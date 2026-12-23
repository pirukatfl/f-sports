# 11-01: banco do Instagram (feito em 2026-12-23)

- `supabase/migrations/20270108000000_instagram.sql`, `11-verify.sql`, prova `prova/t-instagram.mjs` (114 conferências em Postgres local com Vault falso).
- Diferenças do plano: desconectar virou função do banco (`disconnect_instagram`), sem Edge Function; `ig_drop_account` virou `ig_expire_account`.
- Não conferido: o Vault de verdade do Supabase. Aplicar no SQL Editor é o primeiro teste.

# 11-02 (parte): lógica de publicação

- `supabase/functions/_shared/{meta,advance}.ts` e `src/lib/instagram.ts`, com `tests/instagram.test.mjs`.
- Falta: as duas Edge Functions (conectar, avançar, agendamento). Antes, reler a página do Unified Login, a versão da Graph API e os códigos de erro (as páginas não abriram).

# 11-03 (parte): páginas públicas

- `/privacidade`, `/termos`, `/exclusao-de-dados`. Falta o nome e o e-mail do responsável em `src/lib/legal.ts` e a revisão dos textos por ele.
