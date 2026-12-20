# 09-01 — Pagamentos do time: resumo

## Feito
- Migration `supabase/migrations/20261229000000_pagamentos.sql`: tabelas `team_billing`, `team_member_billing`,
  `monthly_payments`, `game_payments` (RLS, policy "conta bloqueada", só leitura direta); funções `set_team_billing`,
  `set_member_plan`, `set_monthly_paid`, `set_game_paid`, `team_game_payments`.
- `src/lib/payments.ts` (dinheiro, regras, textos), `src/lib/payments-write.ts` (leitura e escrita), `Payments.tsx`.
- Tela `/times/[id]/pagamentos` (link na lateral da página do time) e seção na aba Jogo do `/admin/times/[id]`.
- `tests/payments.test.mjs`: 8 testes. `npm test` 302/302, `npm run typecheck` e `npm run build` verdes.

## Falta (precisa de você)
- Aplicar a migration no SQL Editor do Supabase e rodar o bloco de `09-verify.sql` (deve dar TUDO CERTO).
- UAT em `09-UAT.md`.
