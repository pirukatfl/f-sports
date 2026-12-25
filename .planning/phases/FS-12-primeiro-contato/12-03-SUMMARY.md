# 12-03: código feito em 2026-12-25; teste com pessoas pendente

- `/senha`, `/auth/confirm` (token_hash) e `/senha/nova`; "Esqueci minha senha" no login; `autocomplete` nos campos.
- Desvio do plano: o limite de envio de e-mail também responde "se existir uma conta…", porque só quem tem conta o atinge.
  Só o limite por aparelho tem texto próprio.
- `/senha/nova` exige o cookie que o link do e-mail cria (15 min). É trava do app: o Supabase aceita a troca por qualquer sessão.
- Fluxo conferido no navegador com o login simulado. Falta em produção: SMTP, modelo do e-mail (`email-senha.html`) e o `12-UAT.md`.
