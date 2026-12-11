---
phase: 03-habilidades
plan: 01
subsystem: database
status: complete
applied: "2026-12-11: usuário aplicou a migration no SQL Editor e respondeu \"pronto\"; resultados do pré-voo e do 03-verify.sql não foram informados"
tags: [supabase, rls, migration, security-definer, anonimato, escala-40-99]
requires:
  - supabase/migrations/20261209000000_init.sql (skills, self_ratings, peer_ratings, team_skill_averages, is_team_member)
  - supabase/migrations/20261211000000_escalacao.sql (FKs compostas das notas para team_members)
provides:
  - public.sports (futsal) + skills.sport + skills.short + teams.sport
  - notas inteiras 40-99 (self_ratings/peer_ratings) com conversão das antigas
  - peer_ratings anônimas (policy "vejo as notas que dei"), insert/update com autor, time e esporte
  - public.team_skill_stats() security definer + view security_invoker team_skill_averages (mesmas colunas)
  - .planning/phases/03-habilidades/03-verify.sql
affects: [03-02, 03-03, 03-04, fase 4 (admin de esportes/habilidades)]
tech-stack:
  added: []
  patterns:
    - "Agregado anônimo: função security definer (search_path '') que filtra por membresia, atrás de view security_invoker com o nome antigo"
    - "Grant por coluna em teams (update (name)) após revoke da tabela inteira"
key-files:
  created:
    - supabase/migrations/20261212000000_habilidades.sql
    - .planning/phases/03-habilidades/03-verify.sql
  modified:
    - .planning/REQUIREMENTS.md
    - .planning/PROJECT.md
    - docs/DESIGN.md
decisions:
  - "D-00: notas antigas 1-10 são convertidas (40 + round((score - 1) * 59 / 9.0)), não apagadas"
  - "D-01: anonimato via team_skill_stats() security definer filtrada por membresia + view security_invoker team_skill_averages"
  - "T-03-10 aceito: com 1-2 votos a média permite deduzir a nota individual; HAB-06 (mínimo de votos) fica para v2, sem limiar"
  - "self_ratings continua legível por qualquer usuário logado (decisão 2 do orquestrador)"
  - "sports.key e skills.key são chaves estáveis, nunca renomear; sem caminho de escrita no app na fase 3"
metrics:
  duration: "~3 min (tarefas 1-2; tarefa 3 pendente)"
  completed: 2026-12-11
actuals:
  tokens: 6100
  tasks: 2
  commits: 2
plan_head_before: 5d1746f955760b6b6035c1dd71595f9e9a67a9ef
plan_head_after: a3a5b85ac8880f321e3221c4c02406b3cb827100
---

# Phase 3 Plan 01: Regras de notas no banco (esportes, 40-99, anonimato) Summary

Migration única que cria `sports` e torna `skills`/`teams` cientes do esporte, converte as notas para inteiros de 40 a 99, deixa as notas dos colegas anônimas (cada um lê só as que deu; médias só para membros via `team_skill_stats()` security definer atrás da view `security_invoker` `team_skill_averages`) e exige autor, colega do time e habilidade do esporte do time no insert e no update; mais o SQL de conferência e os docs atualizados. **A aplicação no Supabase (Task 3) está pendente de ação humana.**

## Tasks

| Task | Nome | Status | Commit | Arquivos |
|------|------|--------|--------|----------|
| 1 | Migration + SQL de conferência (tracer) | feito | e4f186a | supabase/migrations/20261212000000_habilidades.sql, .planning/phases/03-habilidades/03-verify.sql |
| 2 | Docs na escala nova | feito | a3a5b85 | .planning/REQUIREMENTS.md, .planning/PROJECT.md, docs/DESIGN.md |
| 3 | [BLOCKING] Pré-voo, aplicar migration no SQL Editor, rodar 03-verify.sql | **pendente (ação humana)** | - | - |

## O que foi feito

- **Parte 1 (esportes):** `public.sports` (RLS, só select para `authenticated`, seed futsal, `grant select` explícito); `skills.sport not null references sports` (default removido após preencher), `skills.short` (`^[A-Z]{2,4}$`) com CHU/PAS/DRI/MAR/VEL/FIS/GOL; `teams.sport not null default 'futsal'`; `revoke update on teams` + `grant update (name)`.
- **Parte 2 (escala):** drop dos dois checks de score -> conversão com `9.0` -> novos checks `between 40 and 99` com os mesmos nomes; `peer_ratings_check` (sem autoavaliação) mantido; delete de notas com habilidade de outro esporte (0 esperado).
- **Parte 3 (anonimato):** "notas visíveis ao time" removida; "vejo as notas que dei" (`rater_id = auth.uid()`); "avalia colega do time" e "edita a própria nota" recriadas com o `with check` completo de quatro partes (autor, membro, avaliado membro, habilidade do esporte do time); "apaga a própria nota" intocada; `team_skill_stats()` (security definer, `search_path = ''`, média sem arredondar, execute revogado de public/anon); view `team_skill_averages` recriada com `security_invoker = true`, mesmas colunas.
- `commit;` seguido de `notify pgrst, 'reload schema';` fora da transação.
- `03-verify.sql`: blocos 0a/0b (ids), 1a/1b (pré-voo), 2a-2h (estrutura), 3a-3c (anonimato), 4a-4m (regras); 16 blocos de escrita em `begin ... rollback`.
- Migrations aplicadas intactas (blob hashes conferidos: init ceabea6b..., perfil a7a1c843..., escalacao 2fdfa86f...).

## Verificação

- Task 1 automated chain: exit 0 (fragmentos, grep negativo da policy antiga, checagem de ordem em node, 18 `rollback;` em 03-verify.sql, hashes das migrations aplicadas).
- Tracer gate: verify re-executado de ponta a ponta, passou; o SQL não pode rodar aqui (sem CLI/psql/Docker), a execução real é a Task 3.
- Task 2 automated chain: exit 0.

## Task 3 — aplicada pelo usuário em 2026-12-11 ("pronto"; resultados dos blocos de conferência não informados)

Resultados a registrar aqui quando o usuário responder "aplicado": pré-voo (nomes das constraints e contagem de notas por valor), sucesso da migration, blocos 2a-2h, 3a-3c, 4a-4m, e a página do time carregando.

Esperado: 2a duas notas `>= 40 AND <= 99` + `peer_ratings_check`; 2b `{security_invoker=true}`; 2c `true`, `{search_path=""}`; 2d false, true, false, true, true; 2e 4 políticas, "edita a própria nota" com with check; 2f futsal | Futsal | 7 | CHU,PAS,DRI,MAR,VEL,FIS,GOL; 2g só futsal; 2h só name; 3a 0 e >= 1; 3b 0 e 0; 3c ERRO 42501; 4a/4b/4c/4l ERRO 23514; 4d/4e/4f/4g/4i/4k ERRO 42501; 4h 85; 4j 1 linha; 4m 75.

## Risco aceito (T-03-10)

**Inferência em amostra pequena:** com 1 ou 2 votos numa habilidade, a média permite deduzir a nota individual (com 1 voto o avaliado vê a nota exata; com 2, quem deu uma nota calcula a outra como `2·média − a sua`). Nenhuma consulta devolve `rater_id` + `score` de outra pessoa (D-01 cumprida literalmente), mas o anonimato não resiste à aritmética em amostras pequenas. **Aceito pela decisão 1 do orquestrador:** HAB-06 (ocultar a média até um mínimo de votos) continua em v2 e nenhum limiar foi adicionado. Levar este ponto para a verificação da fase e o UAT.

## Deviations from Plan

None - plan executed exactly as written. Detalhe menor dentro do escopo: os inserts de preparação de 03-verify.sql (3a, 3b, 4g) usam `on conflict ... do update` para não falhar com 23505 se a nota já existir no banco real.

## Known Stubs

Nenhum.

## Self-Check: PASSED

- FOUND: supabase/migrations/20261212000000_habilidades.sql
- FOUND: .planning/phases/03-habilidades/03-verify.sql
- FOUND: e4f186a
- FOUND: a3a5b85
