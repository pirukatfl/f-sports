# Fase 9: Pagamentos do time — Contexto

**Reunido:** 2026-12-20
**Status:** Executada em um plano (09-01).

> Pedido do responsável em 2026-12-20: "o admin do time pode definir se vai ser mensal o pagamento e qual o dia limite
> do pagamento, se for por jogo pode definir qual o valor do jogo, se for mensal o admin marca quem pagou mensal, e quem
> vai pagar por jogo, após o jogo fica marcado quem pagou mensal e quem falta pagar ainda, o admin marca quem for pagando
> referente ao jogo que passou, se não for mensal, a cada jogo que passou o admin vai marcando se os jogadores pagaram
> ou não, sempre marcações individuais".

## Decisões

- **D-01 Modos:** `game` (por jogo) ou `monthly` (mensal). Sem linha em `team_billing` o time não controla pagamentos
  (padrão). "Sem controle" desliga sem apagar planos e marcações.
- **D-02 Mensal:** dia limite 1..28 (evita mês curto) e valor da mensalidade opcional. O time mensal também guarda o
  valor do jogo, para quem paga por jogo.
- **D-03 Plano do jogador (mensal):** cada jogador é mensalista (padrão) ou paga por jogo. Mudar o plano não apaga
  marcações.
- **D-04 Quem deve um jogo:** quem jogou (vaga confirmada em `game_queue`, `wait = 0`) e paga por jogo (todos, no time
  por jogo). Quem já tem pagamento marcado continua na lista mesmo se deixou de dever (sem apagar o que o admin marcou).
  A fila usa a formação de agora, como o MVP antes de congelar; se isso incomodar, congelar a lista na hora é a evolução.
- **D-05 Mensalidade:** o mês é sempre o de Brasília de hoje, calculado no servidor (`monthStart`), nunca vindo do
  navegador; o banco recusa mês futuro. "Atrasado" = passou o dia limite deste mês sem pagar. Meses antigos não têm tela
  nesta fase; as marcações ficam guardadas.
- **D-06 Marcações individuais:** uma por jogador, por mês ou por jogo; sem "marcar todos".
- **D-07 Quem vê o quê:** o jogador vê a regra do time e só as próprias linhas; dono, administrador do time e admin
  veem e marcam tudo (RLS + `team_game_payments`).
- **D-08 Jogos listados:** os 6 mais recentes que já começaram e não foram cancelados.
- **D-09 Admin:** seção "Pagamentos" na aba Jogo de `/admin/times/[id]`, mesmos controles e actions do admin (regra
  "admin com controle total").
- **D-10 Visual:** só classes existentes; sem movimento novo.
