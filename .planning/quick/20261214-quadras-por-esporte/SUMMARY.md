# Quadras por esporte e script de esportes: resumo

**Status:** código pronto. Migration e script ainda não aplicados no Supabase.

## O que entrou
- `src/lib/courts.ts`: fonte única dos 8 desenhos. Valor desconhecido vira `quadra`.
- Cores e traços só em CSS; contraste medido, mínimo 4.5:1 (vôlei 4.57). Esportes de rede: rede à direita com um time, no meio com dois.
- `/admin`: lista "Desenho da quadra" no esporte e em "Novo esporte".
- `supabase/migrations/20261216100000_quadras.sql` e `supabase/scripts/adicionar-esportes.sql` (8 esportes, pode rodar de novo, não mexe em esporte que já existe).
- Altura do campinho para colunas com 3 ou mais jogadores: com os círculos maiores, o primeiro e o último ficavam cortados. 96 combinações medidas em 360px e 1280px: 28 cortadas antes em 1280px, nenhuma depois.

## Conferido
- Testes, typecheck e build. Migration e script num Postgres 16 local, antes, depois e sem `20261216000000_dois_times.sql`; 13 tipos de dado errado recusados sem gravar nada; time, escalação, notas e sorteio nos 9 esportes.

## Não conferido
- Supabase hospedado e o SQL Editor dele (o script usa função temporária e depende de rodar tudo numa sessão só).
- Páginas reais com login, arrastar nas quadras novas, celular de verdade, Safari e Firefox.
