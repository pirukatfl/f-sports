<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Regra obrigatória: movimento em toda tela (fase 6)
Toda tela nova ou alteração visual usa a skill **impeccable** (`.claude/skills/impeccable`: contexto → referência do
subcomando, como `animate` ou `polish` → `reference/craft-floor.md`) junto das skills de movimento do Emil Kowalski em
`.claude/skills/` (`animate` para decidir e construir, `choreograph` para várias peças juntas, `gestures` para arrastar,
`review-animations` antes do commit). Se faltarem, reinstale com `npx skills add emilkowalski/skills` (registro em
`skills-lock.json`) e a impeccable de https://github.com/pbakaus/impeccable.
- Brief da superfície em `.impeccable/surfaces/` (modo, tese, o que não anima); o do app é `app.md`.
- Só os tokens e classes do bloco "Movimento" de `src/app/globals.css` (`--ease-out`, `--ease-drawer`, `--ease-snap`, `--ease-type`,
  `--d-press`, `--d-state`, `--d-overlay`, `--d-moment`, `--d-confetti`, `--d-stagger`). Nenhuma curva ou duração solta, nenhuma biblioteca de animação.
- Invioláveis: conteúdo nasce visível; toda animação dentro de `prefers-reduced-motion: no-preference`; só
  `transform`/`translate`/`scale`/`opacity`/`clip-path`; 100–150 ms retorno, 150–300 ms estado, 300–500 ms painel,
  500–800 ms por peça só nos dois momentos autorais: o sorteio (onda de até ~1 s) e a revelação do MVP (coroa com `--d-moment`; confetes caem uma vez por ~2 s com `--d-confetti` e param; com movimento reduzido só os confetes parados); saída mais rápida que entrada; listas e
  campinho entram em onda (`--d-stagger`, teto de 10 passos), nunca vaga do campinho editável (remonta a cada toque);
  nada anima em ação de teclado repetida. Plano: sem sombra, brilho ou blur no movimento.
- A guarda é `tests/motion-css.test.mjs` (`npm test`). Decisões em `.planning/phases/06-movimento/06-CONTEXT.md`.
