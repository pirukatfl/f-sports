# Fase 14: Noite de pelada — Contexto

**Reunido:** 2026-12-25
**Origem:** relatório "F-sports: o que atrai o peladeiro brasileiro" (https://claude.ai/artifact/85JS8fEbEpssidSfAhvwEn).
Decisões [P] foram adotadas pelo planejador e podem ser trocadas pelo responsável antes da execução.
**Status:** Planejada em 5 planos com as respostas padrão abaixo; ver `.planning/MAPA-12-17.md`.
**Depende de:** fase 13.

## Fronteira
O app acompanha a noite inteira: três ou mais times, partidas curtas, quem fica e quem entra. Quem fez os gols é a fase 15.

## Decisões
- **D-01 Times da noite:** de 2 a 8 por jogo, cada um com nome e cor de colete. Com 2, nada muda para quem já usa.
- **D-02 Partidas:** cada jogo tem várias partidas, com dois times, placar, início, fim e motivo (tempo, gols ou manual).
  O placar único de hoje continua valendo para jogos sem partidas.
- **D-03 [P] Regra padrão:** 10 minutos ou 2 gols, vencedor fica, empate tira os dois (com só 3 times, sai quem estava há mais tempo) e sem limite de vitórias.
  Quem administra muda tempo, gols, empate e limite, e o time guarda a escolha.
- **D-04 Fila:** o app sugere o próximo confronto; quem administra confirma ou troca. Nunca começa sozinho.
- **D-05 Modo quadra:** `/times/[id]/quadra`, tela cheia, escura e só com placar, cronômetro, + e − de cada time, "Desfazer" e "Encerrar".
  Alvos de toque de 2 cm nos gols e 1 cm no resto. O escuro vale só aqui; o do app inteiro é assunto da fase 8.
- **D-06 [P] Um celular manda:** quem administra "assume o placar"; os outros acompanham. Outra pessoa pode assumir, com aviso.
- **D-07 Cronômetro:** calculado pela hora de início e pelas pausas, nunca por contagem na tela: bloquear o celular não atrasa o tempo.
  No fim, a tela inteira avisa. O iPhone não vibra pelo navegador (https://caniuse.com/vibration); o som é opcional.
- **D-08 Sem sinal:** toques ficam numa fila no aparelho, com id próprio, e o banco ignora repetidos. A tela diz "3 toques para enviar".
- **D-09 Tela acesa:** Screen Wake Lock quando existir; sem suporte, só um aviso.
- **D-10 Fim da noite:** tabela simples de vitórias por time e o resumo para o grupo.
- **D-12 Tabela própria:** os times da noite ficam presos ao jogo e a `profiles`, não a `team_draws` (um por time, dois lados) nem a `team_members` (sair do time apagaria).
- **D-13 Tudo é evento:** o placar é a soma dos gols não desfeitos; cada evento nasce com id no aparelho.
- **D-14 Janela:** até 48 horas depois do início, por `starts_at`; `game_phase` fecha em 12.
- **D-11 Admin:** ver e corrigir partidas na aba Jogo de `/admin/times/[id]`.

## Perguntas ao responsável (padrão até a resposta: 2 a 8 times; saem os dois; só quem administra)
1. Quantos times costumam aparecer na sua pelada, e quem perde sai mesmo?
2. No empate, saem os dois ou fica quem estava ganhando a sequência?
3. Quem mexe no placar: só quem administra ou qualquer um do elenco?

## Critérios de sucesso
1. 15 confirmados viram 3 times e a noite roda sem papel.
2. Marcar um gol leva um toque; desfazer, também.
3. Em modo avião, três gols marcados chegam certos quando a internet volta.
4. Bloquear a tela por 2 minutos não muda o tempo do cronômetro.

## Requisitos
NOI-01 a NOI-07.
