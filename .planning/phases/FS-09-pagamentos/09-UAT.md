---
status: testing
phase: 09-pagamentos
---

## Tests (depois de aplicar a migration)

1. **Por jogo:** em `/times/[id]/pagamentos`, como dono, "Definir cobrança" → Por jogo, R$ 15. Depois de um jogo com
   presenças, a lista do jogo mostra os confirmados como "Falta pagar"; marcar um como pago muda só ele; desmarcar volta.
2. **Mensal:** trocar para Mensal, dia 10, R$ 80. Mensalistas aparecem com "Falta pagar" (ou "Atrasado" depois do dia 10);
   marcar pago; passar um jogador para "Por jogo" e ver que ele some dos mensalistas e passa a dever os jogos.
3. **Jogador comum:** abrir a mesma página; ver a regra e só a própria linha, sem botões.
4. **Administrador do time:** mesmos controles do dono. Jogador comum que forçar a action recebe recusa.
5. **/admin:** `/admin/times/[id]`, aba Jogo, seção "Pagamentos" com os mesmos controles.
6. **Desligar:** "Sem controle de pagamentos" some a lista; ligar de novo mantém as marcações.
7. 360 px: botões com 44 px, nomes longos quebram sem cortar.
