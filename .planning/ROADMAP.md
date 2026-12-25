# Roadmap: F-sports

## Overview

A base já tem login, times, convite por link e a página do time com campinho e elenco. Este roadmap completa o produto do briefing em quatro fatias verticais: primeiro o perfil com foto (para o elenco ganhar rosto), depois a escalação feita pelo dono, em seguida as duas notas de habilidade, e por fim o polimento de PWA e a publicação em produção.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Perfil com foto** - Editar nome, enviar foto e exibi-la nas listas; barra inferior mobile
- [x] **Phase 2: Escalação** - Dono define posição, número e titulares com interação estilo menu de jogo
- [x] **Phase 3: Habilidades** - Autoavaliação, avaliar colegas e exibir as duas notas por habilidade
- [x] **Phase 4: Vários esportes e painel admin** - Esportes, habilidades, posições e titulares por esporte, editados num painel próprio em /admin
- [x] **Phase 04.1: Campinho interativo e sorteio** - Formação do time no campinho, arrastar e soltar, sorteio de times
- [x] **Phase 04.2: Jogo e presença** - Dono abre o jogo, jogadores confirmam presença, vagas, reservas e lista de espera; elenco sem limite
- [x] **Phase 04.3: Admin completo** - Painel /admin com controle total do que já existe: usuários, times, elenco, convites e avaliações
- [x] **Phase 5: PWA e produção** - Instalação, ícones, tela offline e deploy na Vercel com Supabase de produção
- [ ] **Phase 6: Movimento** - App inteiro animado com a impeccable e as skills de movimento do Emil Kowalski (mesmo padrão da fase 52 do lupa-vagas)
- [ ] **Phase 7: MVP da partida** - Quem jogou vota no MVP no dia do jogo; o MVP aparece com foto, coroa pixel e confetes; MVP do mês, coroa no campinho, perfil e controle no /admin
- [ ] **Phase 9: Pagamentos do time** - Cobrança por jogo ou mensal (dia limite), marcação individual de quem pagou, no time e no /admin
- [ ] **Phase 10: Fotos e vídeos do time** - Álbum do time com envio pelo celular, compartilhar, limites de espaço e controle no /admin
- [ ] **Phase 11: Publicar no Instagram do time** - Conectar a conta do time e publicar foto, carrossel e Reels do álbum
- [ ] **Phase 12: Primeiro contato** - Página inicial, prévia dos links, sorteio público que mostra o resultado, lista para o WhatsApp e senha nova
- [ ] **Phase 13: Convidado sem conta** - Avulso confirma só com o nome e conta na vaga, no sorteio e na cobrança
- [ ] **Phase 14: Noite de pelada** - Três ou mais times, partidas curtas, fila e modo quadra com cronômetro
- [ ] **Phase 15: Resenha** - Gols, passes, artilharia, nota rápida e imagem da rodada
- [ ] **Phase 16: Pelada organizada** - Lembrete automático, regras do time, chegada e faltas
- [ ] **Phase 17: Temporada** - Conquistas leves e retrospectiva

## Phase Details

### Phase 1: Perfil com foto
**Goal**: O usuário tem nome e foto próprios, e a foto aparece ao lado do nome em todo lugar que lista jogadores
**Mode:** mvp
**Depends on**: Nothing (first phase)
**Requirements**: PERF-01, PERF-02, PERF-03, PERF-04
**Success Criteria** (what must be TRUE):
  1. Usuário abre "Meu perfil", troca o nome e vê o novo nome no elenco do time
  2. Usuário envia uma foto pelo celular e ela aparece no elenco, no campinho e na lista de times
  3. Usuário sem foto aparece com avatar de iniciais, sem imagem quebrada
  4. No mobile, a barra inferior leva a Campinho, Times, Avaliar e Perfil
**Plans**: 5/5 plans executed

Plans:
**Wave 1**
- [x] 01-01-PLAN.md — Nome editável: /perfil salva o nome e o TopBar leva ao perfil (walking skeleton) — wave 1
- [x] 01-02-PLAN.md — Regra do nome no banco, cadastro seguro e limites do bucket (migration aplicada por humano) — wave 1
- [x] 01-03-PLAN.md — Rostos: Avatar com 2 iniciais e fallback, foto no campinho — wave 1

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 01-04-PLAN.md — Foto de perfil: enviar, trocar e remover em /perfil — wave 2

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 01-05-PLAN.md — Barra inferior mobile (Campinho, Times, Avaliar, Perfil) — wave 3
**UI hint**: yes

### Phase 2: Escalação
**Goal**: O dono monta a escalação do time (posição, número, titulares) e todos os membros veem o resultado no campinho
**Mode:** mvp
**Depends on**: Phase 1
**Requirements**: ESC-01, ESC-02, ESC-03, ESC-04, ESC-05, ESC-06
**Success Criteria** (what must be TRUE):
  1. Dono escolhe um jogador, define posição e número, e o elenco mostra os novos valores
  2. Dono coloca 5 jogadores como titulares (slots 1–5) e o campinho mostra cada um no seu lugar; os outros ficam no banco
  3. A escalação funciona por toque e por teclado, no fluxo "selecionar jogador → escolher destino"
  4. Um membro que não é dono vê a escalação mas não encontra controles de edição, e o banco rejeita alterações dele
  5. Dono remove um jogador e um jogador sai do time; o elenco atualiza
**Plans**: 5/5 plans executed

Plans:
**Wave 1**
- [x] 02-01-PLAN.md — Regras da escalação no banco: número único, dono só mexe em posição/número/slot, troca atômica, dono não sai, notas em cascata (migration aplicada por humano) — wave 1
- [x] 02-02-PLAN.md — Escalar titulares: selecionar jogador → destino no painel e no campinho, toque e teclado; membro sem controles (tracer) — wave 1

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 02-03-PLAN.md — Posição e número da camisa no painel (único por time, mensagem "Número já usado por…") — wave 2
- [x] 02-04-PLAN.md — Sair do time com confirmação inline (membro) e mensagem em /times — wave 2

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 02-05-PLAN.md — Remover jogador do time com confirmação inline (dono) e suíte completa — wave 3
**UI hint**: yes

### Phase 3: Habilidades
**Goal**: Cada jogador tem duas notas por habilidade: a própria e a média dos colegas em cada time
**Mode:** mvp
**Depends on**: Phase 1
**Requirements**: HAB-01, HAB-02, HAB-03, HAB-04, HAB-05
**Success Criteria** (what must be TRUE):
  1. Usuário define a autoavaliação das 7 habilidades e a vê no perfil
  2. Usuário abre "Avaliar", escolhe um colega de um time, envia notas e consegue alterá-las depois
  3. Ninguém consegue avaliar a si mesmo nem alguém de fora dos seus times (bloqueado pela RLS)
  4. A ficha do jogador no time mostra, por habilidade, autoavaliação e média do time com o número de votos
  5. A nota geral no elenco é a média dos colegas naquele time (só habilidades com 2+ votos), ou a autoavaliação com tag "Auto" enquanto não houver média; número inteiro (escala 40–99, D-02, D-10, D-11)
**Plans**: 4 plans

Plans:
**Wave 1**
- [x] 03-01-PLAN.md — Regras das notas no banco: esportes, escala 40–99, notas dos colegas anônimas, quem avalia quem; docs na escala nova (migration aplicada por humano) — wave 1
- [x] 03-02-PLAN.md — Autoavaliação por esporte em /perfil e "Média por time" + contrato puro ratings.ts testado, SkillRatings e CSS da fase (tracer) — wave 1

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 03-03-PLAN.md — Avaliar: /avaliar (time → colega → notas), enviar e alterar depois, barra inferior e topo — wave 2
- [x] 03-04-PLAN.md — Ficha do jogador no time (membro e dono) e nota geral inteira na página do time — wave 2
**UI hint**: yes

### Phase 4: Vários esportes e painel admin
**Goal**: O app aceita vários esportes: um admin cadastra esportes, habilidades, posições e número de titulares num painel próprio em /admin (escolha do usuário em 2026-12-11, sem Payload), e cada time joga um esporte
**Notes**: Painel dentro do app Next, com o mesmo login (Google/email). Admin é um usuário marcado no banco (ex.: `profiles.is_admin` ou tabela `admins`), e a permissão de escrita em esportes/habilidades/posições fica nas policies RLS. Sem dependências novas.
**Mode:** mvp
**Depends on**: Phase 3
**Requirements**: ESP-01, ESP-02, ESP-03, ESP-04, ESP-05
**Success Criteria** (what must be TRUE):
  1. Um usuário marcado como admin abre /admin e cria, edita e desativa esportes; quem não é admin não acessa e o banco rejeita escrita dele
  2. No painel, o admin define as habilidades, as posições e o número de titulares (e a formação) de cada esporte
  3. Ao criar um time, o dono escolhe o esporte; times antigos são futsal
  4. Campinho, escalação e avaliação usam as posições, o número de titulares e as habilidades do esporte do time
**Plans**: 5 plans

Plans:
**Wave 1**
- [x] 04-01-PLAN.md — Regras dos esportes no banco: admins + is_admin, formação/goleiro/desenho, posições e vagas por esporte, habilidades ativas, times por esporte, RLS só do admin; 04-verify.sql e CLAUDE.md (migration aplicada por humano) — wave 1
- [x] 04-02-PLAN.md — Campinho e escalação pelo esporte do time: formation.ts testado, Pitch genérico (quadra/campo, denso, prévia), lineup.ts sem constantes do futsal, CSS da fase (tracer) — wave 1

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 04-03-PLAN.md — Painel /admin: acesso só do admin (404), lista e cadastro de esportes, nome e status com checklist, Times por esporte, contrato puro sports.ts testado — wave 2
- [x] 04-04-PLAN.md — Criar time escolhendo o esporte, esporte na lista de times, só habilidades ativas em /avaliar e /perfil, entrada do admin em /perfil — wave 2

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 04-05-PLAN.md — Editor do esporte: formação com prévia e sugestão por vaga (diminuir titulares com confirmação), posições e habilidades (adicionar, editar, desativar, reordenar) — wave 3
**UI hint**: yes

### Phase 04.1: Campinho interativo e sorteio (INSERTED)

**Goal:** O dono monta o time direto no campinho: troca a formação, arrasta jogadores entre vagas e sorteia 1 ou 2 times equilibrados
**Mode:** mvp
**Requirements**: CAM-01, CAM-03, CAM-04, CAM-05
**Depends on:** Phase 4
**Success Criteria** (what must be TRUE):
  1. O dono troca a formação do seu time no próprio campinho, dentro dos limites do esporte (o padrão vem do admin)
  2. O dono escolhe a formação numa lista, sem precisar digitar (D-08). O limite de jogadores saiu desta fase: vale para o jogo, não para o elenco (D-09, fase 04.2)
  3. O dono arrasta um jogador da lista para uma vaga, ou de uma vaga para outra (troca), no mouse e no toque; tocar para escolher continua funcionando pelo teclado
  4. O dono sorteia 2 times equilibrados pelas notas (ou 1 time com os melhores), ou de forma aleatória, vê o resultado no campinho em cores diferentes e decide se salva; salvo, todos do time veem
  5. O admin vê e ajusta no /admin a formação e o último sorteio de qualquer time (regra do admin)
**Plans:** 6 plans

Plans:
**Wave 1** *(nada aqui depende do banco novo; pode ir para a main antes da migration)*
- [x] 04.1-01-PLAN.md — Banco: formação, reservas, vagas e último sorteio por time, convite com limite, leituras do admin; 04.1-verify.sql e CLAUDE.md (migration aplicada por humano) — wave 1
- [x] 04.1-02-PLAN.md — Arrastar e soltar no campinho e no elenco, com mouse e toque, e todo o CSS da fase (conferir à mão num celular de verdade) — wave 1
- [x] 04.1-03-PLAN.md — Regras puras testadas: sorteio (draw.ts), formação e tamanho do time (team.ts), geometria dos dois times (formation.ts) — wave 1

**Wave 2** *(blocked on Wave 1 completion; só começa com a migration aplicada)*
- [x] 04.1-04-PLAN.md — O dono troca a formação no campinho e define o tamanho do time; convite mostra "Time cheio" e explica quando recusa — wave 2

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 04.1-05-PLAN.md — Aba Sorteio: três modos, presença, prévia em duas cores, salvar; membro vê o Último sorteio — wave 3

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 04.1-06-PLAN.md — /admin/times/[id]: formação, tamanho e último sorteio de qualquer time, com os mesmos componentes do dono — wave 4

### Phase 04.2: Jogo e presença (INSERTED)

**Goal:** O dono abre o próximo jogo e diz quantas pessoas cabem; cada jogador confirma se vai, e o sorteio usa quem confirmou. O elenco do time não tem limite
**Mode:** mvp
**Requirements**: JOG-01, JOG-02, JOG-03, JOG-04, JOG-05, JOG-06
**Depends on:** Phase 04.1
**Success Criteria** (what must be TRUE):
  1. Qualquer pessoa com convite válido entra no time, com qualquer número de jogadores; "Limitar o tamanho do time" e "Time cheio" não existem mais
  2. O dono abre um jogo com data, hora e local e define quantos são reservas; o app mostra o total de vagas (titulares dos dois times + reservas) e só há um jogo aberto por vez
  3. Cada jogador toca "Vou" (na linha ou no gol) ou "Não vou", e o dono marca por qualquer um; o time todo vê quem confirmou
  4. Com as vagas cheias, quem confirma entra na lista de espera e sobe sozinho, em ordem, quando alguém desiste; goleiro e linha têm vagas separadas, e o limite vale também com duas pessoas confirmando ao mesmo tempo
  5. O sorteio parte de quem está confirmado no jogo
  6. O admin vê e ajusta no /admin o jogo e as presenças de qualquer time (regra do admin)
**Plans:** 6 plans

Plans:
**Wave 1** *(funciona antes e depois da migration; precisa estar na main antes de ela ser aplicada)*
- [x] 04.2-01-PLAN.md — Elenco sem limite no app e a migration da fase (jogo, presença, lista de espera e três correções da revisão da 04.1), testada num Postgres local; 04.2-verify.sql e CLAUDE.md — wave 1
- [x] 04.2-02-PLAN.md — Regras e textos do jogo testados (game.ts), CSS da fase e confirmação que aceita outro botão — wave 1

**Wave 2** *(blocked on Wave 1 na main)*
- [x] 04.2-03-PLAN.md — O usuário aplica a migration no Supabase e confere (bloqueante) — wave 2

**Wave 3** *(blocked on Wave 2: só começa com a migration aplicada)*
- [x] 04.2-04-PLAN.md — Aba Jogo: o dono abre, edita, cancela e marca por qualquer um; cada jogador responde e vê vagas e lista de espera — wave 3

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 04.2-05-PLAN.md — Próximo jogo acima do campinho e em "Seus times"; sorteio a partir dos confirmados, com "Reservas"; aviso ao trocar a formação — wave 4

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 04.2-06-PLAN.md — /admin/times/[id]: jogo e presenças de qualquer time, com os mesmos componentes do dono — wave 5

### Phase 04.3: Admin completo (INSERTED)

**Goal:** O admin controla pelo painel /admin tudo o que o app já faz (regra do usuário, 2026-12-11: toda funcionalidade tem reflexo no admin)
**Mode:** mvp
**Requirements**: ADM-01, ADM-02, ADM-03, ADM-04, ADM-05, ADM-06
**Depends on:** Phase 04.2
**Success Criteria** (what must be TRUE):
  1. O admin lista e busca usuários, vê o perfil (nome, foto, times) e pode editar nome/foto ou bloquear o acesso
  2. O admin lista todos os times, abre qualquer um e edita nome, dono, elenco (posição, número, titular/banco) e remove jogadores
  3. O admin vê e revoga links de convite de qualquer time
  4. O admin vê as notas (autoavaliação e notas dos colegas, com autor) e pode apagar uma nota abusiva; o anonimato continua valendo para os usuários comuns
  5. O dono escolhe administradores do time, que cuidam do dia a dia (escalação, formação, sorteio, jogo, presenças e remover jogador comum) sem poder renomear, apagar, passar o time, escolher administradores ou remover outro administrador; o admin faz o mesmo pelo /admin
  6. O dono escolhe se cada jogador do time vê quem deu as notas que recebeu (também as já dadas, nunca as de outra pessoa); quem avalia é avisado; o admin faz o mesmo pelo /admin
**Plans:** 12 plans

Plans:
**Wave 1** *(funciona antes e depois da migration; precisa estar na main antes de ela ser aplicada)*
- [x] 04.3-01-PLAN.md — A migration da fase, 20261217100000_admin.sql (bloqueio, usuários, convites, dono, apagar time, notas, administradores do time, notas abertas no time e as duas correções que ficaram da 04.2), e a nova 20261218000000_modo_dois_times.sql (modo 2 times também para administradores do time), testadas num Postgres local; 04.3-verify.sql e a regra do bloqueio no CLAUDE.md — wave 1
- [x] 04.3-02-PLAN.md — Escalação, foto e confirmação viram peças que o dono e o admin usam, sem mudar nada para o dono — wave 1
- [x] 04.3-03-PLAN.md — Textos e regras do painel testados, abas, busca que não aparece no endereço, página 404 em português — wave 1

**Wave 2** *(blocked on Wave 1 na main)*
- [x] 04.3-04-PLAN.md — O usuário aplica a migration e depois a nova 20261218 no Supabase e confere (bloqueante) — wave 2

**Wave 3** *(blocked on Wave 2: só começa com a migration aplicada)*
- [x] 04.3-05-PLAN.md — /admin/usuarios: lista, busca por nome ou e-mail, página da pessoa com times, nome e foto — wave 3
- [x] 04.3-06-PLAN.md — /admin/times/[id] em abas: elenco com a escalação do dono, jogo e sorteio; o banco confere a lista de presença ao salvar o sorteio — wave 3
- [x] 04.3-07-PLAN.md — /admin/times: todos os times com dono e busca; /admin fica só com os esportes — wave 3

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 04.3-08-PLAN.md — Bloquear e desbloquear, com a página "Sua conta está bloqueada" — wave 4
- [x] 04.3-09-PLAN.md — Abas Convites e Time: revogar links, mudar o nome, passar o time e apagar — wave 4

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 04.3-11-PLAN.md — Administradores do time: o dono escolhe no painel do jogador, eles ganham os controles do dia a dia, etiqueta no elenco e o mesmo no /admin — wave 5

**Wave 6** *(blocked on Wave 5 completion)*
- [x] 04.3-10-PLAN.md — Aviso em /avaliar junto com a aba Notas (autor e apagar), e a conferência final da fase — wave 6

**Wave 7** *(blocked on Wave 6 completion)*
- [x] 04.3-12-PLAN.md — Notas abertas no time: o cartão do dono (abrir pede confirmação), "Quem te avaliou" para o jogador, o aviso em /avaliar e o mesmo cartão no /admin — wave 7

### Phase 5: PWA e produção
**Goal**: O app pode ser instalado no celular e está publicado para a pelada usar de verdade
**Mode:** mvp
**Depends on**: Phase 4
**Requirements**: PWA-01, PWA-02, PWA-03
**Success Criteria** (what must be TRUE):
  1. No Android e no iOS, o app pode ser adicionado à tela inicial com nome e ícone próprios
  2. Sem internet, o app abre uma tela offline em português
  3. A URL de produção na Vercel faz login com Google e email, e um link de convite gerado lá funciona em outro aparelho
  4. E-mail de confirmação de cadastro chega a qualquer endereço (SMTP próprio no Supabase, ex.: Resend), com link apontando para o domínio de produção
**Status (2026-12-16):** o usuário confirmou que o aviso de instalar aparece no celular e que o site está no ar na Vercel em https://www.f-sports.app.br (f-sports.app.br redireciona para www). Manifest, service worker e tela offline já existiam no código; a tela offline passava pelo login e foi corrigida (cbd8813, service worker v2). E-mails pelo Resend funcionando em 2026-12-16 (domínio verificado, SMTP no Supabase; critério 4). Concluída em 2026-12-16: o usuário disse "tudo certo" para os testes finais (link do e-mail em produção, convite em outro celular, tela offline). Antes faltava: conferir no Supabase as URLs de produção (Site URL e Redirect URLs com www) e o login Google em produção, e testar convite, tela offline e instalação no iOS (critérios 1 a 3).
**Plans**: sem plano GSD: passos de configuração do usuário e checagem final
**UI hint**: no

### Phase 6: Movimento
**Goal**: Todo o app tem movimento com propósito (retorno, continuidade e um momento autoral: o sorteio entrando em campo), sem dependência nova e com caminho para movimento reduzido
**Mode:** mvp
**Depends on**: Phase 5
**Requirements**: MOV-01, MOV-02, MOV-03, MOV-04, MOV-05, MOV-06
**Success Criteria** (what must be TRUE):
  1. Trocar de página, tocar em botão ou vaga, abrir o painel do jogador e escalar alguém têm retorno visível e curto
  2. "Sortear" faz os jogadores pousarem nas vagas em onda; abrir a página ou ajustar o sorteio não repete a animação
  3. Com "reduzir movimento" ligado, nada se desloca e todo conteúdo aparece de primeira
  4. `npm test` inclui a guarda de CSS de movimento e passa
**Plans**: 1 plan
- [x] 06-01-PLAN.md — kit de movimento, aplicação nas telas, guarda e regra permanente
**UI hint**: yes

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5 → 6

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Perfil com foto | 5/5 | In Progress | - |
| 2. Escalação | 5/5 | In Progress | - |
| 3. Habilidades | 0/4 | Planned | - |
| 4. Vários esportes e painel admin | 0/TBD | Not started | - |
| 5. PWA e produção | 0/TBD | Not started | - |
| 6. Movimento | 1/1 | Awaiting verification | - |

### Phase 7: MVP da partida

**Goal:** Quando o jogo termina no dia, quem participou vota no MVP da partida; os MVPs das partidas aparecem sempre com a foto de perfil, uma coroa na cabeça caída um pouco para a direita e confetes
**Requirements**: MVP-01, MVP-02, MVP-03, MVP-04, MVP-05, MVP-06, MVP-07, MVP-08, MVP-09, MVP-10, MVP-11, MVP-12
**Depends on:** Phase 6
**Plans:** 8/8 plans executed

Plans:
**Wave 1**
- [x] 07-01-PLAN.md — banco: migration da votação, apuração congelada, MVP do mês, admin; prova local e 07-verify.sql — wave 1
- [x] 07-02-PLAN.md — regras e textos puros do MVP com testes (`src/lib/mvp.ts`) e leitura/gravação (`src/lib/mvp-write.ts`) — wave 1

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 07-03-PLAN.md — [BLOCKING] você aplica a migration no Supabase e confere o bloco 1 (TUDO CERTO) — wave 2

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 07-04-PLAN.md — card de voto na aba Jogo, aviso "Vote no MVP" no topo do time e action `voteMvp` — wave 3
- [x] 07-05-PLAN.md — /admin: seção "MVP das partidas" na aba Jogo, quem votou em quem e apagar voto — wave 3

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 07-06-PLAN.md — revelação: card do MVP com coroa pixel e confetes, MVP do mês e histórico; segundo momento autoral na regra — wave 4

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 07-07-PLAN.md — coroa no campinho, banco, elenco e painel do jogador até o próximo jogo (também no /admin) — wave 5
- [x] 07-08-PLAN.md — MVPs no /perfil e em /admin/usuarios/[id]; linha das telas do MVP no CLAUDE.md — wave 5

### Phase 9: Pagamentos do time

**Goal:** O dono, o administrador do time e o admin do app definem se o time cobra por jogo (valor do jogo) ou por mês (dia limite, valor opcional) e marcam, jogador por jogador, quem pagou. No time mensal cada jogador é mensalista ou paga por jogo; depois de cada jogo fica claro quem já pagou e quem falta.
**Depends on:** Phase 7
**Plans:** 1/1 plans executed

Plans:
- [x] 09-01-PLAN.md — migration 20261229, regras puras (`src/lib/payments.ts`), leitura/gravação, tela `/times/[id]/pagamentos`, seção na aba Jogo do /admin, testes

### Phase 10: Fotos e vídeos do time

**Goal:** Qualquer membro envia fotos e vídeos curtos para o álbum do time, só o time vê, e cada item pode ser compartilhado pelo celular
**Requirements**: MID-01, MID-02, MID-03, MID-04, MID-05, MID-06, MID-07, MID-08
**Depends on:** Phase 7
**Plans:** 0/5 plans executed

Plans:
**Wave 1** *(nada no app chama o banco novo; pode ir para a main antes da migration)*
- [ ] 10-01-PLAN.md — banco: álbum, espaço, lixo de arquivos e bucket privado `team-media`; prova local e 10-verify.sql — wave 1
- [ ] 10-02-PLAN.md — regras testadas (`media.ts`), preparo de foto e vídeo no navegador, leitura e gravação — wave 1

**Wave 2** *(blocked on Wave 1 completion)*
- [ ] 10-03-PLAN.md — [BLOCKING] você aplica a migration no Supabase e confere o bloco 1 — wave 2

**Wave 3** *(blocked on Wave 2 completion)*
- [ ] 10-04-PLAN.md — `/times/[id]/fotos`: enviar em lote, álbum por jogo, item aberto, compartilhar e apagar — wave 3

**Wave 4** *(blocked on Wave 3 completion)*
- [ ] 10-05-PLAN.md — /admin: aba Fotos, uso e limites em `/admin/midia`, apagar o time leva os arquivos — wave 4

### Phase 11: Publicar no Instagram do time

**Goal:** Quem administra o time conecta o Instagram do time e publica fotos, carrosséis e Reels do álbum, com prévia e confirmação
**Requirements**: INS-01, INS-02, INS-03, INS-04, INS-05, INS-06, INS-07, INS-08
**Depends on:** Phase 10
**Plans:** 0/5 plans executed

Plans:
**Wave 1**
- [ ] 11-01-PLAN.md — banco: conta, token no Vault e publicações em etapas; prova local e 11-verify.sql — wave 1
- [ ] 11-02-PLAN.md — duas Edge Functions que falam com a Meta (Unified Login), com os passos testados — wave 1

**Wave 2** *(blocked on Wave 1 completion)*
- [ ] 11-03-PLAN.md — [BLOCKING] páginas de privacidade e termos; você configura a Meta (pode começar antes) e o Supabase — wave 2

**Wave 3** *(blocked on Wave 2 completion)*
- [ ] 11-04-PLAN.md — conectar, publicar e acompanhar na tela de fotos — wave 3

**Wave 4** *(blocked on Wave 3 completion)*
- [ ] 11-05-PLAN.md — /admin, UAT e pedido de análise da Meta — wave 4

### Phase 12: Primeiro contato

**Goal:** Quem chega pelo WhatsApp ou pelo endereço principal entende o app, faz algo útil na primeira tela e nunca fica trancado para fora
**Requirements**: ENT-01, ENT-02, ENT-03, ENT-04, ENT-05, ENT-06, ENT-07, ENT-08, ENT-09, ENT-10
**Depends on:** Phase 7
**Plans:** 0/3 plans executed

Plans:
**Wave 1** *(sem migration)*
- [ ] 12-01-PLAN.md — sorteio público termina no resultado, lista numerada para o WhatsApp, ordem da tela do time — wave 1
- [ ] 12-02-PLAN.md — página inicial e prévia dos links — wave 1

**Wave 2** *(blocked on Wave 1 completion)*
- [ ] 12-03-PLAN.md — esqueci minha senha e teste com cinco peladeiros — wave 2

### Phase 13: Convidado sem conta

**Goal:** Um avulso confirma só com o nome e passa a contar na vaga, na espera, no sorteio e na cobrança, sem ver dados do time
**Requirements**: CON-01, CON-02, CON-03, CON-04, CON-05, CON-06, CON-07, CON-08
**Depends on:** Phase 12
**Plans:** 0/4 plans executed

Plans:
**Wave 1**
- [ ] 13-01-PLAN.md — banco: convidado na fila do jogo, link público e sorteio; prova local e 13-verify.sql — wave 1

**Wave 2** *(blocked on Wave 1 completion)*
- [ ] 13-02-PLAN.md — [BLOCKING] você aplica a migration no Supabase e confere o bloco 1 — wave 2

**Wave 3** *(blocked on Wave 2 completion)*
- [ ] 13-03-PLAN.md — `/j/[token]`: entrar no jogo só com o nome — wave 3

**Wave 4** *(blocked on Wave 3 completion)*
- [ ] 13-04-PLAN.md — convidado no elenco do jogo, sorteio, cartaz, cobrança e /admin — wave 4

### Phase 14: Noite de pelada

**Goal:** O app acompanha a noite inteira: três ou mais times, partidas curtas, quem fica e quem entra, mesmo sem sinal
**Requirements**: NOI-01, NOI-02, NOI-03, NOI-04, NOI-05, NOI-06, NOI-07
**Depends on:** Phase 13
**Plans:** 0/5 plans executed

Plans:
**Wave 1**
- [ ] 14-01-PLAN.md — banco: times, regras, partidas e eventos; prova local e 14-verify.sql — wave 1

**Wave 2** *(blocked on Wave 1 completion)*
- [ ] 14-02-PLAN.md — [BLOCKING] você aplica a migration no Supabase e confere o bloco 1 — wave 2

**Wave 3** *(blocked on Wave 2 completion)*
- [ ] 14-03-PLAN.md — sorteio com N times, regras e próximo confronto — wave 3

**Wave 4** *(blocked on Wave 3 completion)*
- [ ] 14-04-PLAN.md — modo quadra e fila de toques sem internet — wave 4

**Wave 5** *(blocked on Wave 4 completion)*
- [ ] 14-05-PLAN.md — resumo, /admin e uma noite de verdade — wave 5

### Phase 15: Resenha

**Goal:** A turma sai do jogo com artilheiro, nota rápida e uma imagem da rodada para o grupo
**Requirements**: RES-01, RES-02, RES-03, RES-04, RES-05, RES-06
**Depends on:** Phase 14
**Plans:** 0/4 plans executed

Plans:
**Wave 1**
- [ ] 15-01-PLAN.md — banco: autor, artilharia, Paredão e nota rápida; prova local e 15-verify.sql — wave 1

**Wave 2** *(blocked on Wave 1 completion)*
- [ ] 15-02-PLAN.md — [BLOCKING] você aplica a migration no Supabase e confere o bloco 1 — wave 2

**Wave 3** *(blocked on Wave 2 completion)*
- [ ] 15-03-PLAN.md — autor do gol na quadra e nota rápida — wave 3

**Wave 4** *(blocked on Wave 3 completion)*
- [ ] 15-04-PLAN.md — ranking, imagem da rodada e /admin — wave 4

### Phase 16: Pelada organizada

**Goal:** As regras do grupo são cumpridas pelo app: lembrete, prioridade, prazo, chegada e faltas
**Requirements**: ORG-01, ORG-02, ORG-03, ORG-04, ORG-05, ORG-06
**Depends on:** Phase 13, Phase 15
**Plans:** 0/5 plans executed

Plans:
**Wave 1**
- [ ] 16-01-PLAN.md — banco: regras, chegada, faltas e caixa de avisos; prova local e 16-verify.sql — wave 1
- [ ] 16-02-PLAN.md — Edge Function de avisos e agendamento versionado — wave 1

**Wave 2** *(blocked on Wave 1 completion)*
- [ ] 16-03-PLAN.md — [BLOCKING] você aplica a migration no Supabase e confere o bloco 1; liga o agendador — wave 2

**Wave 3** *(blocked on Wave 2 completion)*
- [ ] 16-04-PLAN.md — regras na Gestão e seus efeitos — wave 3

**Wave 4** *(blocked on Wave 3 completion)*
- [ ] 16-05-PLAN.md — chegada, faltas, avisos, /admin e uma semana de uso — wave 4

### Phase 17: Temporada

**Goal:** Conquistas leves e retrospectiva dão motivo para voltar e para mostrar o app
**Requirements**: TEM-01, TEM-02, TEM-03
**Depends on:** Phase 15, Phase 16
**Plans:** 0/3 plans executed

Plans:
**Wave 1**
- [ ] 17-01-PLAN.md — conferir os 8 jogos reais; banco das conquistas e prova local — wave 1

**Wave 2** *(blocked on Wave 1 completion)*
- [ ] 17-02-PLAN.md — [BLOCKING] você aplica a migration no Supabase e confere o bloco 1 — wave 2

**Wave 3** *(blocked on Wave 2 completion)*
- [ ] 17-03-PLAN.md — conquistas no perfil e retrospectiva — wave 3
