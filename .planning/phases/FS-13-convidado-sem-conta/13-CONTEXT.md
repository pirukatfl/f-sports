# Fase 13: Convidado sem conta — Contexto

**Reunido:** 2026-12-25
**Origem:** relatório "F-sports: o que atrai o peladeiro brasileiro" (https://claude.ai/artifact/85JS8fEbEpssidSfAhvwEn).
Decisões [P] foram adotadas pelo planejador e podem ser trocadas pelo responsável antes da execução.
**Status:** Planejada em 4 planos. O plano 02 depende de o responsável aplicar a migration.
**Depende de:** fase 12 (lista para o WhatsApp e prévia dos links).

## Fronteira
Um avulso entra no jogo só com o nome: ocupa vaga, vai para a espera, entra no sorteio e na cobrança. Ele não avalia, não vota no MVP e não vê o time.

## Como o banco está hoje
Tudo do jogo aponta para `team_members`/`profiles`: `team_game_players`, `team_draw_players`, `game_payments` e os votos. `game_queue(game)` devolve
`user_id` e é lida por presença, sorteio, MVP, pagamentos e ranking. Criar perfil falso exigiria conta no Auth, então o convidado tem tabela própria.

## Decisões
- **D-01 Tabela própria:** `team_game_guests` (id, jogo, time, nome, resposta `line`/`goal`, fila, nível opcional, quem adicionou, pago).
  O convidado vale só para aquele jogo; a virada do jogo semanal não o leva junto.
- **D-02 Uma fila só:** a posição usa a mesma sequência de `team_game_players.queue`. A função interna `game_queue_full` calcula a fila com todos;
  `game_queue` mantém a assinatura e devolve só membros **com a posição já contando os convidados**. MVP, ranking e cobrança de membros seguem certos.
- **D-03 [P] Quem adiciona:** quem administra, sempre; e o próprio convidado, pelo link público, se o time ligar "Aceitar convidados pelo link".
  Desligado por padrão. Ordem de chegada, sem prioridade do elenco (a prioridade é a fase 16).
- **D-04 Link público:** `/j/[token]`, um por time, fixo, que sempre mostra o jogo aberto. Token aleatório, que quem administra troca ou desliga.
- **D-05 O que o link mostra a quem não tem conta:** time, esporte, data, local, vagas e espera. **Nunca nomes, fotos, notas, Pix nem dinheiro.**
- **D-06 Desistir:** o aparelho guarda um segredo em cookie `httpOnly`; só ele, ou quem administra, tira o convidado. No banco fica só o hash.
- **D-07 [P] Limites:** 10 convidados por jogo, nome de 2 a 40 caracteres e 3 por aparelho. As travas de verdade são as do banco.
- **D-08 Quem é do time:** o mesmo link, para quem está logado e é do elenco, abre a presença normal. Sem login, a tela oferece "Sou do time" e "Sou convidado".
- **D-09 Sorteio:** convidado entra com nível "Iniciante", "Na média" ou "Joga muito" (55, 70, 85), padrão "Na média". Só quem administra vê e muda.
  Gravado em `team_draw_guests`.
- **D-10 Cobrança:** quem administra marca pago por jogo, como nos outros. Convidado que não pagou aparece com o nome de quem o trouxe, se houver.
- **D-11 Exceção à regra:** as funções `guest_*` são abertas a `anon`, como `invite_preview`. São as únicas; cada uma confere token, jogo aberto e limite.
- **D-12 [P] Depois do jogo:** o convidado vê "Criar minha conta". Juntar o histórico dele à conta nova fica adiado.
- **D-13 Dados:** `/privacidade` passa a citar o nome do convidado. Nomes de convidados são apagados 90 dias depois do jogo, ao ler o time.
- **D-14 Admin:** ver, adicionar e remover convidados na aba Jogo de `/admin/times/[id]`.

## Critérios de sucesso
1. Um convidado confirma pelo celular em até 20 segundos, sem criar conta.
2. Com 9 membros e 1 convidado em 10 vagas, o próximo membro vai para a espera.
3. O convidado aparece no sorteio, no cartaz, na lista do WhatsApp e na cobrança.
4. Quem tem só o link não descobre nenhum nome do elenco.
5. Dois convidados disputando a última vaga ao mesmo tempo: um entra, o outro vai para a espera.

## Requisitos
CON-01 a CON-08.

## Ideias adiadas
Juntar histórico do convidado à conta · convidado fixo · aprovar convidado antes de entrar
