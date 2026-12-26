# Fase 16: Pelada organizada — Contexto

**Reunido:** 2026-12-25
**Origem:** relatório "F-sports: o que atrai o peladeiro brasileiro" (https://claude.ai/artifact/85JS8fEbEpssidSfAhvwEn).
Decisões [P] foram adotadas pelo planejador e podem ser trocadas pelo responsável antes da execução.
**Status:** Planejada em 5 planos com as respostas abaixo; ver `.planning/MAPA-12-17.md`.
**Depende de:** fase 13. Na ordem, depois da 15: as duas mexem nas mesmas telas (MAPA, seção 4).

## Fronteira
As regras do grupo passam a ser cumpridas pelo app, para o organizador não ser o chato.

## Decisões
- **D-01 Lembrete:** 24 h antes, para quem não respondeu; 3 h antes, para quem vai. No máximo 2 avisos por jogo, sempre com "parar de avisar".
- **D-02 Texto que segura a vaga:** diz a consequência concreta e facilita desistir cedo: "Você está dentro. Se não puder, avise até as 18h: o Beto está na espera."
  Base: num teste com cerca de 10 mil pacientes, dizer o custo da falta baixou as ausências de 11,1% para 8,4% (https://pmc.ncbi.nlm.nih.gov/articles/PMC4569397).
  É de saúde, não de futebol: medir no app antes de dar como certo.
- **D-03 WhatsApp continua sendo o canal principal.** No iPhone, aviso do navegador só chega com o app na tela inicial
  (https://webkit.org/?p=13878). Quem administra recebe um lembrete com o texto pronto para o grupo.
- **D-04 Agendador:** `pg_cron` + `pg_net` chamando uma Edge Function a cada 5 minutos, com segredo no Vault
  (https://supabase.com/docs/guides/functions/schedule-functions). A mesma peça vira o jogo semanal, que hoje só vira quando alguém abre o app.
- **D-05 [P] Prioridade do mensalista:** ligada por time, com prazo. Até lá, avulso e convidado ficam na espera; depois, vale a ordem de chegada.
  Provado no protótipo: a classe fica gravada na resposta. Se a regra só sumisse no prazo, um avulso tiraria a vaga de um mensalista.
- **D-06 [P] Goleiro isento:** opção do time, para mensalidade e jogo. Não aparece como devedor.
- **D-07 Prazo para desistir:** depois dele, "Não vou" ainda funciona, mas conta como desistência tardia.
- **D-08 Chegada:** "Cheguei" abre 1 hora antes, sem pedir GPS. Quem administra também marca. A ordem pode definir os primeiros times da fase 14.
- **D-09 Faltas:** quem tinha vaga e não chegou é marcado por quem administra. Mostra só para a própria pessoa e para quem administra. O app não suspende sozinho.
- **D-10 Admin:** todas as regras e marcações também no `/admin`.

## Respostas do responsável (2026-12-25: "vai pelas recomendações")
1. Prioridade do mensalista até 24 horas antes do jogo, e só se o time ligar a regra.
2. Cada time escolhe se o goleiro paga; a isenção começa desligada.

## Critérios de sucesso
1. Sem ninguém tocar em nada, quem não respondeu recebe o aviso 24 h antes.
2. Ninguém recebe o mesmo aviso duas vezes.
3. Uma desistência promove a espera e avisa quem entrou.

## Requisitos
ORG-01 a ORG-06.
