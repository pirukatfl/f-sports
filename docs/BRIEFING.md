# F-sports: briefing do produto

Use este arquivo como entrada do `/gsd-new-project` (ou do mapeamento do código) ao planejar as próximas fases.

## Visão
Aplicação web/PWA em que qualquer usuário monta um time de futsal, convida pessoas de fora por link e vê o elenco e a escalação num visual de ficha técnica clara inspirado nas listas de elenco dos jogos de futebol 16-bit (design original, ver `docs/DESIGN.md`).

## Requisitos
1. **Login**: Google e cadastro com email e senha (Supabase Auth).
2. **Perfil**: nome e foto. A foto aparece ao lado do nome nas listas.
3. **Times**: qualquer usuário cria times; o criador é o dono.
4. **Convite por link**: membros geram um link; quem abre e faz login entra no time.
5. **Elenco e escalação**: lista de jogadores (número, foto, nome, posição, nota) e quadra com os 5 titulares, no estilo de lista de elenco de jogo 16-bit, conforme `docs/DESIGN.md`.
6. **Habilidades**: cada usuário tem duas pontuações por habilidade:
   - autoavaliação (global, do próprio usuário);
   - média das notas dadas pelos colegas do mesmo time (uma média por time).
7. **Foco inicial**: futsal (5 titulares, posições GOL/FIX/ALA/PIV).

## Já pronto (base)
- Scaffold Next.js + Supabase + PWA, schema completo com RLS (`supabase/migrations`).
- Login (Google/email), callback, logout, proteção de rotas.
- Listar/criar times, página do time com quadra + elenco, gerar link de convite, aceitar convite.

## Próximas fases sugeridas
1. Perfil: editar nome e enviar foto (bucket `avatars/<user_id>/`).
2. Escalação: dono define posição, número e titulares (slot 1–5), com interação estilo menu.
3. Habilidades: tela de autoavaliação e de avaliar colegas; exibir as duas notas por habilidade.
4. Polimento PWA: instalação, ícones, tela offline; deploy (Vercel) e configuração do Supabase em produção.

## Fora de escopo por enquanto
Outros esportes, torneios, agendamento de quadras, chat.
