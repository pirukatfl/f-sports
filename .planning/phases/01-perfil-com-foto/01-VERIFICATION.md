---
phase: 01-perfil-com-foto
verified: 2026-12-10T00:00:00Z
status: human_needed
score: 10/14 must-haves verified
covered_files:
  - ".planning/phases/01-perfil-com-foto/01-01-PLAN.md"
  - ".planning/phases/01-perfil-com-foto/01-01-SUMMARY.md"
  - ".planning/phases/01-perfil-com-foto/01-02-PLAN.md"
  - ".planning/phases/01-perfil-com-foto/01-02-SUMMARY.md"
  - ".planning/phases/01-perfil-com-foto/01-03-PLAN.md"
  - ".planning/phases/01-perfil-com-foto/01-03-SUMMARY.md"
  - ".planning/phases/01-perfil-com-foto/01-04-PLAN.md"
  - ".planning/phases/01-perfil-com-foto/01-04-SUMMARY.md"
  - ".planning/phases/01-perfil-com-foto/01-05-PLAN.md"
  - ".planning/phases/01-perfil-com-foto/01-05-SUMMARY.md"
  - "package.json"
  - "src/app/globals.css"
  - "src/app/layout.tsx"
  - "src/app/login/page.tsx"
  - "src/app/perfil/PhotoControls.tsx"
  - "src/app/perfil/actions.ts"
  - "src/app/perfil/page.tsx"
  - "src/app/times/[id]/page.tsx"
  - "src/app/times/page.tsx"
  - "src/components/Avatar.tsx"
  - "src/components/BottomNav.tsx"
  - "src/components/Pitch.tsx"
  - "src/components/RememberTeam.tsx"
  - "src/components/SubmitButton.tsx"
  - "src/components/TopBar.tsx"
  - "src/lib/avatar-image.ts"
  - "src/lib/initials.ts"
  - "src/lib/nav.ts"
  - "src/lib/profile.ts"
  - "supabase/migrations/20261210000000_perfil.sql"
  - "tests/avatar-image.test.mjs"
  - "tests/initials.test.mjs"
  - "tests/profile.test.mjs"
covered_digest: "v4:sha256:8f0ca5b935bbe230cb0e68244671481dce465bccfeb1fb1f1132bbf4f1ef3466"
behavior_unverified: 2
overrides_applied: 0
behavior_unverified_items:
  - truth: "O envio de foto (recorte 256x256, upload com upsert em avatars/<user_id>/avatar.webp, saveAvatar, router.refresh) faz a foto nova aparecer no TopBar, no elenco e no campinho"
    test: "Em /perfil, enviar uma foto JPG/PNG grande pelo celular (Android e iPhone) e abrir /times/[id]"
    expected: "'Foto atualizada.' aparece, a foto nova aparece no TopBar, no elenco e no campinho; objeto unico em avatars/<user_id>/; no iPhone o upload cai para JPEG e o Supabase serve o Content-Type real (premissa A2 ainda nao confirmada)"
    why_human: "Depende de canvas, Storage e RLS reais; nenhum teste automatizado exercita o fluxo (so checkFile/centerSquare sao testados) e nada rodou contra um banco ou navegador"
  - truth: "Quando a src de um avatar falha (404, bloqueio do Google), o Avatar troca para as iniciais sem imagem quebrada; uma src nova (?v= novo) e tentada de novo"
    test: "Gravar em profiles.avatar_url de um usuario de teste uma URL inexistente e abrir TopBar, elenco e campinho"
    expected: "Iniciais no lugar da imagem em todos os lugares, sem icone de imagem quebrada"
    why_human: "Transicao de estado (onError / img.complete + naturalWidth) em componente React; nao ha teste de componente, so a presenca do codigo foi verificada"
coincidental_reliance_items: []
human_verification:
  - test: "[BLOQUEANTE] Aplicar supabase/migrations/20261210000000_perfil.sql no SQL Editor do Supabase e rodar as consultas a-g e o passo 3 de 01-02-SUMMARY.md"
    expected: "a) 0 linhas fora da regra; b) constraint profiles_name_len 2..40; c) trigger on_auth_user_created existe; d) handle_new_user contem 'Jogador'; e) default do nome null; f) file_size_limit 5242880 e {image/webp,image/jpeg,image/png}; g) update com nome 'a' falha com 23514; cadastro novo 'Teste Cadastro' grava esse nome"
    why_human: "A migration esta escrita e commitada, mas nao foi aplicada; o verificador nao roda nada contra o Supabase remoto. O proprio plano 01-02 exige esse resultado antes de a fase ser dada como concluida"
  - test: "Fluxo do nome ponta a ponta: em /perfil trocar o nome, salvar, abrir /times/[id]"
    expected: "'Nome salvo.' em /perfil, novo nome no TopBar e no elenco; nome de 1 caractere ou so espacos e recusado com 'O nome precisa ter de 2 a 40 caracteres.'"
    why_human: "Fluxo de usuario completo contra Supabase real; nada foi executado em navegador"
  - test: "Decisao do dono: 'lista de times' (ROADMAP criterio 2 / PERF-03)"
    expected: "Confirmar se basta a foto do usuario no TopBar de /times mais os avatares do elenco e do campinho em /times/[id] (decisao 2 do orquestrador, hoje implementada), ou se /times deve mostrar avatares de jogadores. Se aceito, registrar override"
    why_human: "/times lista so nomes de time e nenhum jogador; a leitura literal do criterio nao e atendida, a leitura adotada e uma decisao de produto"
  - test: "Barra inferior no mobile (360x740 e iPhone): Campinho, Times, Avaliar (em breve), Perfil"
    expected: "Barra fixa de 4 itens abaixo de 1024px, item atual destacado, ultimo elemento de cada pagina visivel acima da barra e da area segura do iOS, barra ausente em /login e /convite/[token], 'Campinho' leva ao ultimo time aberto"
    why_human: "Aparencia, area segura do iOS e navegacao real nao sao verificaveis por grep"
  - test: "Proibicoes sem evidencia deterministica (sinalizadas, nao aprovadas): (1) nome nunca derivado do e-mail [tier test, sem teste ligado: fail-closed]; (2) nunca enviar o arquivo original, so o blob do canvas [tier judgment]; (3) remover foto apaga o objeto do bucket e nao volta para a foto do Google [tier judgment]"
    expected: "Revisao humana. Parecer do verificador (LLM, nao autoritativo): (1) conforme no SQL (fallback literal 'Jogador'), mas so vale depois da migration aplicada; ate la o handle_new_user antigo ainda usa split_part(email,'@',1); (2) conforme: so toAvatarBlob(file) vai para .upload(); (3) conforme: removeAvatar chama storage.remove([<uid>/avatar.webp]) antes de zerar avatar_url"
    why_human: "unverified-prohibition: revisao humana recomendada"
---

# Fase 1: Perfil com foto - Relatorio de Verificacao

**Objetivo da fase:** O usuario tem nome e foto proprios, e a foto aparece ao lado do nome em todo lugar que lista jogadores
**Verificado em:** 2026-12-10
**Status:** human_needed
**Re-verificacao:** Nao, verificacao inicial

## Resumo

O codigo do app esta presente, substantivo e ligado de ponta a ponta para os quatro criterios do ROADMAP. `npm test` (20 passam) e `npm run typecheck` passam no HEAD. Nenhum gap de codigo bloqueante foi encontrado. O status e `human_needed` e nao `passed` por tres motivos: (1) a migration do plano 01-02 nao foi aplicada ao Supabase, e o plano a declara `[BLOCKING]` para a verificacao da fase; (2) dois truths de comportamento (upload de foto e fallback de imagem quebrada) nao tem teste que os exercite; (3) o criterio "lista de times" e atendido so por uma leitura adotada, nao pela redacao literal. Nada foi rodado contra banco remoto ou navegador.

## Goal Achievement

### Observable Truths

| #  | Truth | Status | Evidencia |
| -- | ----- | ------ | --------- |
| 1  | SC1: usuario abre "Meu perfil", troca o nome e ve o novo nome no elenco | ✓ VERIFIED | `src/app/perfil/page.tsx` tem `<form action={updateName}>`; `updateName` em `src/app/perfil/actions.ts` faz `getUser()`, `cleanName`, `profiles.update({name}).eq('id', user.id)` sob a policy "edita o proprio perfil" (init.sql:144) e `revalidatePath('/', 'layout')`; `src/app/times/[id]/page.tsx` le `profiles(name, avatar_url)` para o elenco. Validacao de nome testada em `tests/profile.test.mjs` |
| 2  | SC2 (parte 1): usuario envia foto pelo celular e ela aparece no elenco e no campinho | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | `PhotoControls.tsx` -> `checkFile` -> `toAvatarBlob` -> `storage.upload(<uid>/avatar.webp, {upsert:true, contentType: blob.type})` -> `saveAvatar()` (URL montada no servidor com `getPublicUrl` + `?v=`) -> `router.refresh()`; `RosterPanel` e `Pitch` renderizam `<Avatar src={p.avatar_url}>`; policies de storage de insert/update/delete existem em init.sql:178-184. Presente e ligado, mas so `checkFile`/`centerSquare` tem teste; o fluxo real (canvas, Storage, iOS JPEG, premissa A2) nunca rodou |
| 3  | SC2 (parte 2): a foto aparece "na lista de times" | ? UNCERTAIN | `src/app/times/page.tsx` lista so nomes de time; a foto aparece no TopBar de `/times` (usuario proprio) e nos avatares de `/times/[id]` (elenco e campinho). E a leitura adotada na CONTEXT e na decisao 2 do orquestrador, sem override registrado. Decisao do dono pendente |
| 4  | SC3 (parte 1): usuario sem foto aparece com avatar de iniciais, sem `<img>` | ✓ VERIFIED | `Avatar.tsx`: `showImg = Boolean(src) && src !== failed`; com `src` nulo renderiza `<span>` com `initials(name)`, nunca `<img>`. `initials()` testada em `tests/initials.test.mjs` (NFC, code points, '?' vazio, 'RM' etc.) |
| 5  | SC3 (parte 2): src que falha (404/bloqueio) cai para iniciais, sem imagem quebrada | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | `Avatar.tsx` tem `onError={() => setFailed(src)}` e o efeito `img.complete && naturalWidth === 0` para erro pre-hidratacao. Nenhum teste de componente exercita a transicao |
| 6  | SC4: no mobile, a barra inferior leva a Campinho, Times, Avaliar e Perfil | ✓ VERIFIED | `BottomNav.tsx` renderiza 4 itens nessa ordem (Avaliar como `<span aria-disabled="true">` com "em breve"); montada em `/times`, `/times/[id]` e `/perfil` (grep: so essas 3 paginas); CSS `.bottomnav` grid 4 colunas, `display:none` a partir de 1024px (globals.css:81), padding `.frame:has(.bottomnav)` e `viewportFit: 'cover'` em `layout.tsx` |
| 7  | Regra do nome: trim + 2..40 code points, nao-string vira null | ✓ VERIFIED | `src/lib/profile.ts` (`Array.from`), 8 testes passam |
| 8  | TopBar: celula do usuario e um link para `/perfil` (aria-label "Meu perfil", aria-current), "Sair" e irmao do link | ✓ VERIFIED | `TopBar.tsx`: `<Link href="/perfil" aria-label="Meu perfil" {...page('perfil')}>`; o `<form>` de sair fica ao lado, nao dentro |
| 9  | Conteudo da migration 01-02: check 2..40, backfill antes do check, `handle_new_user` sanitizado com fallback 'Jogador', drop do default, limites do bucket, tudo em um `begin/commit`; campo de cadastro com `minLength 2 / maxLength 40` | ✓ VERIFIED | `supabase/migrations/20261210000000_perfil.sql` lido por inteiro (ordem funcao -> backfill -> constraint -> drop default -> bucket); `src/app/login/page.tsx:61` tem `minLength={2} maxLength={40}`. Verificado como arquivo, nao como estado do banco |
| 10 | `[BLOCKING]` Um humano aplicou a migration no Supabase e as consultas a-g deram o esperado antes da verificacao da fase | ? UNCERTAIN | `01-02-SUMMARY.md` registra "Recorded results: Pending". Estado conhecido: nao aplicada. O verificador nao consulta o Supabase remoto. Bloqueia o fechamento da fase |
| 11 | `saveAvatar`/`removeAvatar` nao recebem URL do cliente, reconferem sessao e usam o cliente com JWT do usuario (sem service role) | ✓ VERIFIED | `actions.ts`: ambos chamam `auth.getUser()`, `saveAvatar()` sem argumentos monta a URL com `getPublicUrl(<uid>/avatar.webp)`; nenhum uso de service role (grep) |
| 12 | Caminho fixo `avatars/<user_id>/avatar.webp` com upsert; "Remover foto" apaga o objeto e zera `avatar_url`, so aparece com foto, com confirmacao inline | ✓ VERIFIED | `PhotoControls.tsx` (`upsert: true`, `role="group"`, foco em "Manter foto", botao so com `avatarUrl`), `removeAvatar` chama `storage.remove` antes do `update({avatar_url:null})`. Codigo lido; comportamento de foco nao exercitado por teste (UAT) |
| 13 | `20261209000000_init.sql` continua intacto | ✓ VERIFIED | `git log` do arquivo mostra so o commit base `054ae9b` |
| 14 | `RosterPanel.tsx` permanece byte-identico (ordenacao inalterada) | ✓ VERIFIED | `git hash-object` = `e40cede6...`, igual ao registrado em 01-03-SUMMARY |

**Score:** 10/14 truths verificados (2 presentes, comportamento nao verificado; 2 incertos)

### Deferred Items

Nenhum. "Avaliar" desabilitado e intencional ate a Fase 3 (D-09), nao e gap.

### Required Artifacts

| Artifact | Esperado | Status | Detalhes |
| -------- | -------- | ------ | -------- |
| `src/lib/profile.ts` | `NAME_MIN`, `NAME_MAX`, `cleanName` | ✓ VERIFIED | Substantivo, usado por `actions.ts`, testado |
| `src/lib/initials.ts` | `initials` | ✓ VERIFIED | Usado por `Avatar.tsx`, testado |
| `src/lib/avatar-image.ts` | `checkFile`, `centerSquare`, `toAvatarBlob`, constantes | ✓ VERIFIED | Usado por `PhotoControls.tsx` e `actions.ts` (`AVATAR_FILE`); `toAvatarBlob` nao testavel em Node |
| `src/lib/nav.ts` | `LAST_TEAM_COOKIE` | ✓ VERIFIED | Importado por `BottomNav` e `RememberTeam` |
| `src/app/perfil/actions.ts` | `updateName`, `saveAvatar`, `removeAvatar` | ✓ VERIFIED | Os tres exportados e usados |
| `src/app/perfil/page.tsx` | Rota privada `/perfil` | ✓ VERIFIED | `/perfil` nao esta em `PUBLIC` do proxy, logo e privada; `redirect('/login?next=/perfil')` sem sessao |
| `src/app/perfil/PhotoControls.tsx` | Fluxo de foto | ✓ VERIFIED | Montado em `page.tsx` com `<PhotoControls>` |
| `src/components/Avatar.tsx` | Client Avatar, 2 iniciais, fallback | ✓ VERIFIED | Usado por TopBar, RosterPanel, Pitch, PhotoControls |
| `src/components/Pitch.tsx` | Rosto + selo de numero | ✓ VERIFIED | `dot face` com `<Avatar>`; sem `onClick` (D-10) |
| `src/components/BottomNav.tsx`, `RememberTeam.tsx`, `SubmitButton.tsx`, `TopBar.tsx` | Conforme planos | ✓ VERIFIED | Todos importados e usados |
| `supabase/migrations/20261210000000_perfil.sql` | Regra do nome + bucket | ⚠️ ORPHANED ate ser aplicada | Arquivo correto, mas nao esta no banco |
| `package.json` | script `test` | ✓ VERIFIED | `node --test "tests/*.test.mjs"` |

### Key Link Verification

| De | Para | Via | Status | Detalhes |
| -- | ---- | --- | ------ | -------- |
| `perfil/page.tsx` | `perfil/actions.ts` | `action={updateName}` | WIRED | |
| `actions.ts` | `profile.ts` | `cleanName(form.get('name'))` | WIRED | |
| `PhotoControls.tsx` | `avatar-image.ts` | `checkFile` / `toAvatarBlob` | WIRED | |
| `PhotoControls.tsx` | `actions.ts` | `saveAvatar()` / `removeAvatar()` | WIRED | |
| `Avatar.tsx` | `initials.ts` | `initials(name)` | WIRED | |
| `Pitch.tsx` | `Avatar.tsx` | `<Avatar ... className="" />` em `span.dot.face` | WIRED | |
| `times/[id]/page.tsx` | `RememberTeam.tsx` / `BottomNav.tsx` | `<RememberTeam id>` e `<BottomNav teamId>` | WIRED | |
| `BottomNav.tsx` | `nav.ts` | `cookies().get(LAST_TEAM_COOKIE)` validado contra a lista de times (RLS) | WIRED | href sempre vem do banco |
| `login/page.tsx` | migration | `signUp` envia `full_name`, sanitizado por `handle_new_user` | PARTIAL | So efetivo depois da migration aplicada |

### Data-Flow Trace (Level 4)

| Artifact | Variavel | Fonte | Dados reais | Status |
| -------- | -------- | ----- | ----------- | ------ |
| `TopBar.tsx` | `me.name`, `me.avatar_url` | `supabase.from('profiles').select(...)` | Sim | ✓ FLOWING |
| `RosterPanel` / `Pitch` | `p.name`, `p.avatar_url` | `team_members` + `profiles(name, avatar_url)` em `times/[id]/page.tsx` | Sim | ✓ FLOWING |
| `perfil/page.tsx` | `name`, `avatar_url`, `count` | `profiles` e `team_members` | Sim | ✓ FLOWING |
| `BottomNav.tsx` | `teams` | `supabase.from('teams').select('id')` | Sim | ✓ FLOWING |

### Behavioral Spot-Checks

| Comportamento | Comando | Resultado | Status |
| ------------- | ------- | --------- | ------ |
| Testes unitarios (name, initials, avatar-image) | `npm test` | 20 passam, 0 falham | ✓ PASS |
| Tipos | `npm run typecheck` | sem erros | ✓ PASS |
| Build | `npm run build` | nao reexecutado (resumos e o estado conhecido dizem que passa) | ? SKIP |
| Fluxos de upload, fallback de imagem, barra inferior | exigem navegador e Supabase | | ? SKIP (viram itens humanos) |

### Probe Execution

Nenhuma probe declarada nos planos e nenhuma `scripts/*/tests/probe-*.sh` no repositorio. Pulado.

### Requirements Coverage

| Requisito | Plano de origem | Descricao | Status | Evidencia |
| --------- | --------------- | --------- | ------ | --------- |
| PERF-01 | 01-01, 01-02 | Usuario edita o proprio nome de exibicao | ✓ SATISFIED (codigo); regra no banco pendente da migration | Truths 1, 7, 9; check 2..40 no banco so apos aplicar |
| PERF-02 | 01-02, 01-04 | Usuario envia foto (em `avatars/<user_id>/`) e pode troca-la | ? NEEDS HUMAN | Truths 2, 12; fluxo nao exercitado em ambiente real |
| PERF-03 | 01-03, 01-04 | Foto ao lado do nome no elenco, campinho e listas de times; sem foto, iniciais | ? NEEDS HUMAN | Elenco, campinho e iniciais verificados; "listas de times" pela leitura adotada (truth 3) |
| PERF-04 | 01-05 | Navegacao pela barra inferior no mobile | ✓ SATISFIED (codigo); conferencia visual humana | Truth 6 |

Todos os IDs dos frontmatters dos planos (PERF-01, PERF-02, PERF-03, PERF-04) existem em `.planning/REQUIREMENTS.md`, e os quatro IDs mapeados para a Fase 1 aparecem em algum plano. Nenhum requisito orfao.

### Anti-Patterns Found

| Arquivo | Linha | Padrao | Severidade | Impacto |
| ------- | ----- | ------ | ---------- | ------- |
| (varredura de `TODO/FIXME/XXX/TBD/HACK` em `src`, `tests` e na migration) | - | nenhum | - | - |

Nenhum marcador de debito, stub ou prop vazia hardcoded nos arquivos da fase. Nenhum uso de service role.

### Human Verification Required

Ver o frontmatter `human_verification`. Ordem sugerida:

1. **Aplicar a migration (bloqueante)**. Colar `supabase/migrations/20261210000000_perfil.sql` no SQL Editor e registrar as consultas a-g em `01-02-SUMMARY.md`.
2. **Fluxo do nome** ponta a ponta no navegador.
3. **Envio de foto** no Android e no iPhone (inclui a premissa A2 do Content-Type no JPEG do Safari).
4. **Fallback de imagem quebrada** com uma `avatar_url` invalida.
5. **Barra inferior** em 360x740 e no iPhone (area segura).
6. **Decisao sobre "lista de times"**. Se o dono aceitar a leitura atual, adicionar ao frontmatter:

```yaml
overrides:
  - must_have: "SC2: a foto aparece na lista de times"
    reason: "/times lista so nomes de time; a foto do usuario aparece no TopBar de /times e os avatares dos jogadores aparecem no elenco e no campinho (decisao 2 do orquestrador)"
    accepted_by: "{nome}"
    accepted_at: "{ISO timestamp}"
```

7. **Proibicoes sinalizadas** (unverified-prohibition): revisar os tres itens do frontmatter.

### Gaps Summary

Sem gaps de codigo. As pendencias sao de verificacao em ambiente real: a migration nao aplicada (bloqueante pelo plano 01-02), dois comportamentos sem teste, e uma decisao de produto sobre a redacao do criterio 2. A fase nao deve ser marcada como concluida ate a migration ser aplicada e os resultados serem registrados.

---

_Verificado: 2026-12-10_
_Verificador: Claude (gsd-verifier)_
