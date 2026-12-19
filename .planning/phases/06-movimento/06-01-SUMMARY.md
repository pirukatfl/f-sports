---
phase: 06-movimento
plan: 01
status: complete
completed: 2026-12-19
requirements: [MOV-01, MOV-02, MOV-03, MOV-04, MOV-05, MOV-06]
---

# 06-01 Kit de movimento e aplicação em todo o app — resumo

- **Skills:** `impeccable` + skills de movimento do Emil Kowalski copiadas do lupa-vagas para `.claude/skills/`
  (commit `64eb3de` de `emilkowalski/skills`, em `skills-lock.json`). Brief em `.impeccable/surfaces/app.md`.
- **Kit (D-01, D-02):** tokens `--ease-out`, `--ease-drawer`, `--ease-snap`, `--d-press|state|overlay|moment`; bloco
  "Movimento" no fim de `globals.css`, tudo em `no-preference`; toast e esqueleto migrados para o bloco.
- **Telas:** página (só o conteúdo), toque em botão/vaga/polegar, painel do jogador, encaixe na escalação, cursor 16-bit,
  toasts, `ConfirmInline` (`.confirm`), alertas em `aria-live`, placa do login (`Pitch enter`).
- **Momento autoral (D-07):** `DrawBoard` conta os sorteios da tela (`rounds`); `DrawPitch enter={rounds}` remonta o
  campinho e os jogadores pousam em onda (`--i` = ordem da vaga); `DrawTeams` entra uma batida depois. Abrir a página
  ou ajustar por arraste não reanima.
- **Regra:** "Movimento em toda tela" no `CLAUDE.md` e `AGENTS.md`; seção Movimento no `docs/DESIGN.md`.
- **Testes:** `tests/motion-css.test.mjs` (RED → GREEN); `npm test` 257/257 (inclui os 6 da guarda), `tsc --noEmit` limpo, `next build` ok
  (feito numa cópia com fontes locais: a máquina de execução não alcançava o Google Fonts).
- **Olhado:** `/login` em 360 e 1280 px (meio e fim da animação; reduzido = nenhuma animação, nada com opacidade < 1);
  sorteio e painel numa página de teste descartável com dados fictícios (fora do repositório).

**Pendente (verificação humana):** sortear de verdade num time, escalar arrastando no celular e conferir com
"reduzir movimento" ligado no sistema.
