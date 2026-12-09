# F-sports

PWA para montar times de futsal, convidar a galera por link e avaliar habilidades, com visual de ficha técnica inspirado em jogos de futebol 16-bit (design system em `docs/DESIGN.md`).

## Rodando localmente
1. `npm install`
2. Crie um projeto no [Supabase](https://supabase.com) e copie `.env.example` para `.env.local` com a URL e a anon key.
3. Aplique o schema: cole `supabase/migrations/20261209000000_init.sql` no SQL Editor (ou `supabase db push`).
4. Auth no Supabase:
   - **Authentication > URL Configuration**: Site URL = `http://localhost:3000` (e a URL de produção); adicione `http://localhost:3000/auth/callback` em Redirect URLs.
   - **Authentication > Providers > Google**: ative e informe Client ID/Secret do Google Cloud (OAuth; URI de redirecionamento autorizado = `https://SEU-PROJETO.supabase.co/auth/v1/callback`).
5. `npm run dev` e abra http://localhost:3000

O service worker só é registrado em produção (`npm run build && npm start`).

## Planejamento com GSD
- Contexto do projeto para o Claude Code: `CLAUDE.md`. Produto e próximas fases: `docs/BRIEFING.md`.
- Para usar Opus no planejamento e Sonnet na execução, rode o script `aplicar-modelos-gsd.cjs` antes do `/gsd-new-project`.
