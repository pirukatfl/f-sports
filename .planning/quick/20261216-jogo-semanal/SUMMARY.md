# Summary: jogo toda semana e link da presença

Feito conforme o PLAN.md. Verificação: 248 testes, typecheck e build passam; a migration foi aplicada num Postgres
temporário sobre as anteriores (virada, acesso, cancelar, encerrar, desmarcar, chamada antiga, viradas simultâneas,
anon recusado, segunda colagem recusada); sem login, `/times/<id>/jogo` manda para `/login?next=...`.

Não testado: as telas com usuário logado (o app local aponta para o Supabase de produção).

Pendente do usuário: colar `supabase/migrations/20261220000000_jogo_semanal.sql` no SQL Editor.

Além do plano: no time semanal, o aviso de dar nota usa o último jogo encerrado (o próximo já está aberto).

**Ajuste (2026-12-16):** com "Repetir toda semana" marcado, o campo "Dia" vira "Dia da semana" (a data é a próxima nele; `nextOnWeekday` em `src/lib/game.ts`). Sem mudança no banco.
