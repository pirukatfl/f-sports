# Fase 16: Pelada organizada — Contexto

**Reunido:** 2026-12-25
**Origem:** relatório "F-sports: o que atrai o peladeiro brasileiro" (https://claude.ai/artifact/85JS8fEbEpssidSfAhvwEn).
Decisões [P] foram adotadas pelo planejador e podem ser trocadas pelo responsável antes da execução.
**Status:** Contexto pronto. Precisa de pesquisa sobre o agendador antes dos planos.
**Depende de:** fase 13. Pode andar em paralelo com a 14 e a 15.

## Fronteira
As regras do grupo passam a ser cumpridas pelo app, para o organizador não ser o chato.

## Decisões
- **D-01 Lembrete:** 24 h antes, para quem não respondeu; 3 h antes, para quem vai. No máximo 2 avisos por jogo, sempre com "parar de avisar".
- **D-02 Texto que segura a vaga:** diz a consequência concreta e facilita desistir cedo: "Você está dentro. Se não puder, avise até as 18h: o Beto está na espera."
  Base: num teste com cerca de 10 mil pacientes, dizer o custo da falta baixou as ausências de 11,1% para 8,4% (https://pmc.ncbi.nlm.nih.gov/articles/PMC4569397).
  É de saúde, não de futebol: medir no app antes de dar como certo.
- **D-03 WhatsApp continua sendo o canal principal.** No iPhone, aviso do navegador só chega com o app na tela inicial
  (https://webkit.org/?p=13878). Quem administra recebe um lembrete com o texto pronto para o grupo.
- **D-04 Agendador (pesquisar):** hoje não há nenhum. Caminho a avaliar primeiro: `pg_cron` chamando uma Edge Function, para não usar service role no Next.
- **D-05 [P] Prioridade do mensalista:** ligada por time, com prazo. Até lá, avulso e convidado ficam na espera; depois, vale a ordem de chegada.
- **D-06 [P] Goleiro isento:** opção do time, para mensalidade e jogo. Não aparece como devedor.
- **D-07 Prazo para desistir:** depois dele, "Não vou" ainda funciona, mas conta como desistência tardia.
- **D-08 Chegada:** "Cheguei" abre 1 hora antes, sem pedir GPS. Quem administra também marca. A ordem pode definir os primeiros times da fase 14.
- **D-09 Faltas:** quem tinha vaga e não chegou é marcado por quem administra. Mostra só para a própria pessoa e para quem administra. O app não suspende sozinho.
- **D-10 Admin:** todas as regras e marcações também no `/admin`.

## Perguntas ao responsável
1. Na sua pelada, mensalista tem prioridade até quando?
2. Goleiro paga?

## Critérios de sucesso
1. Sem ninguém tocar em nada, quem não respondeu recebe o aviso 24 h antes.
2. Ninguém recebe o mesmo aviso duas vezes.
3. Uma desistência promove a espera e avisa quem entrou.

## Requisitos
ORG-01 a ORG-06.
