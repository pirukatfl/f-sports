# Phase 1: Perfil com foto - Context

**Gathered:** 2026-12-10
**Status:** Ready for planning

<domain>
## Phase Boundary

O usuário edita o próprio nome e envia, troca ou remove a foto de perfil. A foto aparece ao lado do nome em todo lugar que lista jogadores: elenco, campinho e trilho de times. Quem não tem foto aparece com avatar de iniciais. No mobile, uma barra inferior leva a Campinho, Times, Avaliar e Perfil.

Requisitos: PERF-01, PERF-02, PERF-03, PERF-04.
Fora desta fase: autoavaliação e notas (fase 3), escalação (fase 2) e ver o perfil de outro jogador.

</domain>

<decisions>
## Implementation Decisions

### Dados do perfil
- **D-01:** O perfil global tem só **nome + foto**. Apelido, camisa, posição e pé dominante, que aparecem no protótipo 03, ficam de fora. Camisa e posição já são por time (`team_members`), e a fase 2 cuida delas.
- **D-02:** O nome tem de 2 a 40 caracteres, com espaços das pontas removidos (trim). Uma **migration nova** adiciona `check (char_length(name) between 2 and 40)` em `profiles.name`. Antes de aplicar o check, a migration corrige perfis antigos fora da regra, por exemplo nome vazio vindo do default `''`. Nunca editar `20261209000000_init.sql`.

### Foto
- **D-03:** A foto é recortada em quadrado (centro) e reduzida para **256×256 em WebP** no navegador, com canvas e sem lib nova. A entrada aceita imagens de até **5 MB**, e o erro aparece em pt-BR quando o arquivo passa disso ou não é imagem.
- **D-04:** O caminho é fixo: `avatars/<user_id>/avatar.webp`, com upsert. `profiles.avatar_url` recebe a URL pública com `?v=<timestamp>` para furar o cache depois de uma troca.
- **D-05:** O botão **"Remover foto"** apaga o arquivo do bucket e grava `avatar_url = null`. O usuário volta para o avatar de iniciais, e **não** para a foto do Google.
- **D-06:** O avatar de iniciais usa até 2 iniciais (primeiro e último nome). Hoje o `Avatar` mostra só 1 letra. Nunca exibir imagem quebrada: se a `src` falhar, cai para as iniciais.

### Rota e navegação
- **D-07:** Nova rota privada `/perfil` ("Meu perfil"), com só o bloco de identidade do protótipo 03: foto, nome e o vínculo "Conectado via Google/email". A seção de autoavaliação e "Média por time" entra na fase 3.
- **D-08:** No `TopBar`, o avatar e o nome do usuário viram link para `/perfil`.
- **D-09:** A barra inferior mobile (PERF-04) entra **nesta fase**, com 4 itens: Campinho, Times, Avaliar e Perfil. **"Avaliar" aparece desabilitado com o rótulo "em breve"** até a fase 3. "Campinho" leva ao último time aberto, ou ao primeiro time, ou a `/times` quando o usuário não tem time (critério do planejador).

### Fora desta fase
- **D-10:** Não existe tela de perfil de outro jogador. Tocar num jogador no elenco ou no campinho continua sem ação.

### Decisão que vale para fases futuras
- **D-11 (fase 3):** As notas de habilidade usam a escala **40 a 99** (inteiros), como no protótipo, e não 1 a 10. A fase 3 precisa de: uma migration nova trocando os `check` de `self_ratings.score` e `peer_ratings.score` para `between 40 and 99`; atualizar HAB-01/HAB-02 no REQUIREMENTS.md e a Key Decision "Notas de 1 a 10" no PROJECT.md; atualizar o DESIGN.md (nota inteira, ex.: `88`, e não mais `8.4`). O HAB-05 ("uma casa decimal") também precisa ser revisto.

### Claude's Discretion
- Como a foto aparece no campinho (dentro do `.dot` com o número em selo, ou ao lado do nome), desde que siga o DESIGN.md.
- Upload pelo cliente (`@/lib/supabase/client` direto no Storage, com a RLS do bucket garantindo o caminho) ou por Server Action. A preferência é o cliente, porque o redimensionamento já acontece no navegador.
- Layout exato da tela `/perfil` e da barra inferior, usando as classes existentes (`.field`, `.card`, `.section`).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

- `.planning/ROADMAP.md` (Phase 1: objetivo e critérios de sucesso)
- `.planning/REQUIREMENTS.md` (PERF-01 a PERF-04)
- `CLAUDE.md` (regras de stack, RLS, migrations, sem dependências novas)
- `AGENTS.md` (Next.js 16 difere do conhecido: ler `node_modules/next/dist/docs/` antes de codar)
- `docs/DESIGN.md` (tokens, `.avatar`, `.field`, `.card`, voz pt-BR; tabela de telas cita a barra inferior mobile)
- `docs/design/prototipos/03._meu_perfil_e_autoavalia_o.html` (bloco de identidade e barra inferior "Campinho/Times/Avaliar/Perfil")
- `docs/design/prototipos/02b._campinho_e_elenco_mobile.html` (referência mobile)
- `supabase/migrations/20261209000000_init.sql` (tabela `profiles`, policy "edita o próprio perfil", bucket `avatars` e policies de storage por `<user_id>/`)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/components/Avatar.tsx`: já renderiza `<img>` ou a inicial. Será ampliado para 2 iniciais e com fallback quando a imagem falhar (isso exige `'use client'` ou `onError` num componente pequeno).
- `src/components/RosterPanel.tsx`: já usa `Avatar` no elenco.
- `src/components/TopBar.tsx`: já busca `profiles(name, avatar_url)` e mostra `Avatar`; ponto de entrada para o link `/perfil`.
- `src/lib/supabase/{server,client}.ts`: clientes prontos.

### Gaps encontrados
- `src/components/Pitch.tsx` **não mostra foto** (só número e primeiro nome), mas o critério 2 exige a foto no campinho.
- `src/app/times/page.tsx` lista só nomes de times, sem jogadores. Para o critério "aparece na lista de times", a leitura adotada é: a foto aparece no `TopBar` e nas listas de jogadores do trilho/página do time. O planejador confirma se algum lugar de `/times` deve mostrar avatares.
- `src/lib/supabase/proxy.ts`: `/perfil` é privada por padrão (não está em `PUBLIC`), então não precisa mudar nada.

### Integration Points
- `src/app/times/[id]/page.tsx` monta `Player` com `profiles(name, avatar_url)`, e a foto já chega até o elenco e o campinho.
- Layout raiz `src/app/layout.tsx` é onde a barra inferior mobile entra (ou um wrapper das páginas privadas).

</code_context>

<specifics>
## Specific Ideas

- Visual do bloco de identidade segue o protótipo 03 (nome grande em Archivo, linha mono "Conectado via Google · Participa de N times").
- Fotos do Google que já estão em `avatar_url` (vindas do trigger `handle_new_user`) continuam valendo até o usuário trocar ou remover.

</specifics>

<deferred>
## Deferred Ideas

- Perfil público de outro jogador (tocar no elenco) — fase futura.
- Apelido e pé dominante no perfil — talvez junto com Habilidades.
- Escala 40–99 — aplicar na fase 3 (ver D-11).

</deferred>

---

*Phase: 01-perfil-com-foto*
*Context gathered: 2026-12-10*
