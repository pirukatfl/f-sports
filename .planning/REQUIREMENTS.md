# Requirements: F-sports

**Defined:** 2026-12-10
**Core Value:** Montar o time e ver o elenco escalado no campinho, com foto, número, posição e nota de cada jogador, num link que qualquer pessoa da pelada consegue abrir e entrar.

## v1 Requirements

Requirements for initial release. Each maps to roadmap phases. Login, times e convite por link já estão prontos na base (ver PROJECT.md › Validated).

### Perfil

- [x] **PERF-01**: Usuário edita o próprio nome de exibição
- [x] **PERF-02**: Usuário envia uma foto de perfil (salva em `avatars/<user_id>/`) e pode trocá-la
- [x] **PERF-03**: A foto do usuário aparece ao lado do nome no elenco, no campinho e nas listas de times; sem foto, aparece um avatar padrão com as iniciais
- [x] **PERF-04**: Usuário navega entre Campinho, Times, Avaliar e Perfil pela barra inferior no mobile

### Escalação

- [x] **ESC-01**: Dono define a posição de cada jogador (GOL, FIX, ALA ou PIV)
- [x] **ESC-02**: Dono define o número da camisa de cada jogador
- [x] **ESC-03**: Dono coloca um jogador como titular num slot de 1 a 5 ou o manda para o banco
- [x] **ESC-04**: Dono escala por uma interação estilo menu de jogo (selecionar jogador e depois o destino), funcionando no toque e no teclado
- [x] **ESC-05**: Membro que não é dono vê o elenco e o campinho, sem controles de edição
- [x] **ESC-06**: Dono remove um jogador do time, e um jogador pode sair do time

### Habilidades

- [x] **HAB-01**: Usuário dá a si mesmo uma nota inteira de 40 a 99 em cada habilidade (autoavaliação global, por esporte)
- [x] **HAB-02**: Usuário dá nota inteira de 40 a 99 por habilidade para cada colega de um time em que joga, e pode alterar a nota depois
- [x] **HAB-03**: Usuário não consegue avaliar a si mesmo nem jogadores de times dos quais não participa
- [x] **HAB-04**: Na ficha do jogador dentro de um time aparecem, por habilidade, a autoavaliação e a média do time (com o número de votos)
- [x] **HAB-05**: A nota geral do jogador no elenco é a média das notas dos colegas naquele time, arredondada para inteiro (ex.: 84; sem votos: -)

### Vários esportes e painel admin

- [x] **ESP-01**: Admin (usuário marcado no banco) acessa /admin; quem não é admin não acessa e não consegue escrever nas tabelas de esportes
- [x] **ESP-02**: Admin cria, edita e desativa esportes (nome, número de titulares, formação)
- [x] **ESP-03**: Admin define as habilidades e as posições de cada esporte
- [x] **ESP-04**: Dono escolhe o esporte ao criar o time; times existentes são futsal
- [x] **ESP-05**: Campinho, escalação e avaliação usam posições, titulares e habilidades do esporte do time

### Campinho interativo e sorteio

- [x] **CAM-01**: Dono troca a formação do time no campinho, dentro dos limites do esporte
- [x] ~~**CAM-02**: limite de jogadores do time~~ Substituído em 2026-12-12 por JOG-01..JOG-04: o limite é do jogo, não do elenco (D-09)
- [x] **CAM-03**: Dono arrasta e solta jogadores entre lista e vagas (mouse e toque), com alternativa por teclado
- [x] **CAM-04**: Dono sorteia 2 times equilibrados pelas notas, 1 time com os melhores, ou aleatório; vê no campinho e salva para o time ver
- [x] **CAM-05**: Admin vê e ajusta formação e sorteio de qualquer time

### Jogo e presença

- [x] **JOG-01**: O elenco do time não tem limite; convite válido sempre funciona
- [x] **JOG-02**: Dono abre um jogo por vez (data, hora, local) e define quantos são reservas; o total de vagas soma os titulares dos dois times e as reservas
- [x] **JOG-03**: Jogador confirma "Vou" (linha ou gol) ou "Não vou"; o dono marca por qualquer um
- [x] **JOG-04**: Vagas separadas de goleiro e linha, com lista de espera que sobe sozinha quando alguém desiste
- [x] **JOG-05**: O sorteio usa quem confirmou presença
- [x] **JOG-06**: Admin vê e ajusta jogo e presenças de qualquer time

### Admin completo

- [x] **ADM-01**: Admin lista e busca usuários, vê perfil e times, edita nome/foto e bloqueia acesso
- [x] **ADM-02**: Admin lista todos os times e edita nome, dono e elenco (posição, número, titular/banco, remover)
- [x] **ADM-03**: Admin vê e revoga links de convite de qualquer time
- [x] **ADM-04**: Admin vê notas com autor e apaga nota abusiva; usuários comuns continuam sem ver autores
- [x] **ADM-05**: Dono escolhe administradores do time, que cuidam do dia a dia (escalação, formação, sorteio, jogo, presenças, remover jogador comum); só o dono renomeia, apaga, escolhe administradores e remove administrador; o admin faz tudo isso pelo /admin
- [x] **ADM-06**: Dono de um time escolhe se cada jogador vê quem deu as notas que recebeu naquele time e os valores (desligado por padrão; também as notas já dadas; nunca as notas dadas a outra pessoa); quem avalia é avisado; administradores do time não mudam; o admin muda pelo /admin

### PWA e produção

- [x] **PWA-01**: Usuário instala o app na tela inicial (Android e iOS) com nome e ícones próprios
- [x] **PWA-02**: Sem conexão, o app mostra uma tela offline em vez de erro do navegador
- [x] **PWA-03**: App publicado na Vercel com Supabase de produção (URLs de redirect e login Google configurados)

## v2 Requirements

Deferred to future release. Tracked but not in current roadmap.

### Conta

- ~~**CONTA-01**: Usuário redefine a senha por link no email~~ Virou ENT-06 (fase 12)
- **CONTA-02**: Usuário confirma o email no cadastro

### Times

- **TIME-01**: Dono edita nome e escudo do time
- **TIME-02**: Dono passa a posse do time para outro membro
- **TIME-03**: Dono revoga um link de convite antes de expirar

### Habilidades

- **HAB-06**: Ocultar a média do time até ter um número mínimo de votos (feito na interface em 2026-12-11 com mínimo 2; falta endurecer no banco)

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
|---------|--------|
| Torneios e campeonatos | Fora do núcleo "montar time e avaliar" |
| Agendamento de quadras | Outro produto |
| Chat | A conversa já acontece no grupo da pelada |
| Busca de usuários para convidar | Convite é por link; protótipo 04 deixa isso de fora |
| Arte copiada de jogos existentes | Só inspiração; arte própria |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| PERF-01 | Phase 1 | Complete |
| PERF-02 | Phase 1 | Complete |
| PERF-03 | Phase 1 | Complete |
| PERF-04 | Phase 1 | Complete |
| ESC-01 | Phase 2 | Complete |
| ESC-02 | Phase 2 | Complete |
| ESC-03 | Phase 2 | Complete |
| ESC-04 | Phase 2 | Complete |
| ESC-05 | Phase 2 | Complete |
| ESC-06 | Phase 2 | Complete |
| HAB-01 | Phase 3 | Complete |
| HAB-02 | Phase 3 | Complete |
| HAB-03 | Phase 3 | Complete |
| HAB-04 | Phase 3 | Complete |
| HAB-05 | Phase 3 | Complete |
| ESP-01 | Phase 4 | Complete |
| ESP-02 | Phase 4 | Complete |
| ESP-03 | Phase 4 | Complete |
| ESP-04 | Phase 4 | Complete |
| ESP-05 | Phase 4 | Complete |
| CAM-01 | Phase 04.1 | Complete |
| CAM-02 | - | Substituído por JOG-01..04 |
| CAM-03 | Phase 04.1 | Complete |
| CAM-04 | Phase 04.1 | Complete |
| CAM-05 | Phase 04.1 | Complete |
| JOG-01 | Phase 04.2 | Complete |
| JOG-02 | Phase 04.2 | Complete |
| JOG-03 | Phase 04.2 | Complete |
| JOG-04 | Phase 04.2 | Complete |
| JOG-05 | Phase 04.2 | Complete |
| JOG-06 | Phase 04.2 | Complete |
| ADM-01 | Phase 04.3 | Complete |
| ADM-02 | Phase 04.3 | Complete |
| ADM-03 | Phase 04.3 | Complete |
| ADM-04 | Phase 04.3 | Complete |
| ADM-05 | Phase 04.3 | Complete |
| ADM-06 | Phase 04.3 | Complete |
| PWA-01 | Phase 5 | Complete |
| PWA-02 | Phase 5 | Complete |
| PWA-03 | Phase 5 | Complete |
| MVP-01 | Phase 7 | Complete |
| MVP-02 | Phase 7 | Complete |
| MVP-03 | Phase 7 | Complete |
| MVP-04 | Phase 7 | Complete |
| MVP-05 | Phase 7 | Complete |
| MVP-06 | Phase 7 | Complete |
| MVP-07 | Phase 7 | Complete |
| MVP-08 | Phase 7 | Complete |
| MVP-09 | Phase 7 | Complete |
| MVP-10 | Phase 7 | Complete |
| MVP-11 | Phase 7 | Complete |
| MVP-12 | Phase 7 | Complete |

**Coverage:**
- v1 requirements: 39 total
- Mapped to phases: 39
- Unmapped: 0 ✓
- MVP da partida (fase 7): 12 total, all mapped to Phase 7

---
*Requirements defined: 2026-12-10*
*Last updated: 2026-12-15, ADM-06 (notas abertas no time, D-15) added to phase 04.3, after ADM-05 (administradores do time); counts recounted from the list*

## Movimento (fase 6)
- [x] **MOV-01**: Kit de movimento único (tokens e classes em `globals.css`), sem biblioteca nova
- [x] **MOV-02**: Troca de página, toque em botão/vaga e painel do jogador com movimento curto
- [x] **MOV-03**: Jogador escalado encaixa na vaga; cursor do selecionado pisca como menu 16-bit
- [x] **MOV-04**: Sorteio novo entra em campo em onda (momento autoral); não repete ao abrir a página
- [x] **MOV-05**: Toda animação respeita `prefers-reduced-motion` (conteúdo visível de primeira)
- [x] **MOV-06**: Regra permanente (CLAUDE.md/AGENTS.md, DESIGN.md, brief da impeccable) e guarda em teste

## MVP da partida (fase 7)
- [x] **MVP-01**: A votação do MVP abre no horário do jogo e fecha à meia-noite de Brasília do dia do jogo; jogo cancelado não tem votação; a virada do jogo semanal não apaga votos nem resultado
- [x] **MVP-02**: Só quem está confirmado com vaga vota e recebe voto; ninguém vota em si; um voto por partida, trocável enquanto a votação está aberta
- [x] **MVP-03**: Apuração ao fechar: mais votos é MVP, empate = todos, sem voto = sem MVP; a apuração usa a lista de quando a votação fecha e não muda depois
- [x] **MVP-04**: Voto secreto: durante a votação cada um vê só o próprio voto e "X de Y votaram"; o resultado só aparece ao fechar; só o admin do app vê quem votou em quem
- [x] **MVP-05**: Aba Jogo: card de voto, card "MVP da partida" com foto, coroa e confetes, e histórico "MVPs das partidas"
- [x] **MVP-06**: Aviso "Vote no MVP" no topo da página do time para quem pode e ainda não votou
- [x] **MVP-07**: Perfil mostra "N× MVP", "N× MVP do mês" e as partidas em que a pessoa foi MVP
- [x] **MVP-08**: Coroa pequena no campinho e no elenco para o MVP da última partida até o próximo jogo começar
- [x] **MVP-09**: MVP do mês automático (mais coroas; desempate por votos; empate = todos; mês sem coroa = sem MVP), revelado no dia 1º, coroa maior
- [x] **MVP-10**: Coroa pixel 16-bit própria inclinada para a direita e confetes só em CSS, como segundo momento autoral, com caminho para movimento reduzido
- [x] **MVP-11**: No `/admin/times/[id]` o admin vê os votos com autor, o MVP e o MVP do mês de cada partida, e apaga um voto (o MVP é recalculado)
- [x] **MVP-12**: Tudo com RLS, "conta bloqueada" e funções definer que conferem acesso com os helpers do banco

## Fotos e vídeos do time (fase 10)
- [ ] **MID-01**: Membro do time envia até 10 fotos ou vídeos por vez, com progresso e nova tentativa por arquivo
- [ ] **MID-02**: Foto vira JPEG reduzido sem EXIF; vídeo MP4 ou MOV de até 60 s e 50 MB; o que não serve é recusado antes do envio
- [ ] **MID-03**: Só o elenco e o admin veem o álbum e baixam os arquivos (bucket privado, endereço assinado)
- [ ] **MID-04**: Quem enviou, quem administra o time e o admin apagam, e o arquivo sai do Storage junto
- [ ] **MID-05**: Álbum agrupado por jogo, com legenda opcional
- [ ] **MID-06**: Limite de espaço por time e do app, que vale também com envios simultâneos
- [ ] **MID-07**: "Compartilhar" manda o arquivo para qualquer app do celular; sem suporte, baixa
- [ ] **MID-08**: No /admin: itens de qualquer time, uso por time, limites e arquivos por apagar

## Instagram do time (fase 11)
- [ ] **INS-01**: O dono conecta e desconecta a conta profissional do time; ninguém consegue ler o token
- [ ] **INS-02**: Quem administra publica 1 foto, 1 vídeo (Reels) ou carrossel de 2 a 10 itens do álbum
- [ ] **INS-03**: Toda publicação passa por prévia, legenda, concordância de quem aparece e confirmação com o nome da conta
- [ ] **INS-04**: Fechar o app no meio não perde nem duplica a publicação
- [ ] **INS-05**: A conexão não vence sozinha; revogada ou sem acesso, a tela pede para reconectar, sem perder nada
- [ ] **INS-06**: Cada publicação mostra estado, link ou motivo da falha com o próximo passo; o admin vê tudo e desconecta
- [ ] **INS-07**: Páginas públicas de privacidade, termos e exclusão de dados, com o que a Meta pede
- [ ] **INS-08**: Qualquer time pode conectar, depois do App Review e da verificação de empresa

## Primeiro contato (fase 12)
- [ ] **ENT-01**: No sorteio público, sortear leva direto ao resultado
- [ ] **ENT-02**: A última lista do sorteio público fica guardada só no aparelho e pode ser apagada
- [ ] **ENT-03**: Quem não tem conta vê uma página inicial que explica o app e oferece criar a pelada ou sortear
- [ ] **ENT-04**: Links do app, do sorteio e do convite têm título e imagem no WhatsApp, sem expor o elenco
- [ ] **ENT-05**: Quem administra manda no grupo a lista numerada, com goleiros, linha, espera e quantos faltam
- [ ] **ENT-06**: Usuário redefine a senha pelo e-mail, sem o app revelar se a conta existe
- [ ] **ENT-07**: Time novo é guiado primeiro a abrir o jogo e convidar; foto e notas vêm depois
- [ ] **ENT-08**: Cinco peladeiros completam as tarefas principais, com ao menos 4 de 5 sem ajuda em cada uma
- [ ] **ENT-09**: No celular, dono e jogador respondem à presença e veem quem vai sem rolar até o elenco
- [ ] **ENT-10**: A Gestão abre nos pagamentos, e o elenco cabe na largura do celular

## Convidado sem conta (fase 13)
- [ ] **CON-01**: Quem administra adiciona e remove convidado só com o nome
- [ ] **CON-02**: Com o link ligado, o convidado confirma sozinho, sem conta, e vê se tem vaga ou espera
- [ ] **CON-03**: Convidado e membro dividem as mesmas vagas e a mesma espera, na ordem de chegada
- [ ] **CON-04**: Convidado entra no sorteio com nível simples, no cartaz e na lista do WhatsApp
- [ ] **CON-05**: O link público não mostra nomes, fotos, notas nem dinheiro do time
- [ ] **CON-06**: Convidado entra na cobrança do jogo
- [ ] **CON-07**: MVP, ranking de presença e cobrança dos membros não mudam quando não há convidado
- [ ] **CON-08**: O admin vê, adiciona e remove convidados de qualquer time

## Noite de pelada (fase 14)
- [ ] **NOI-01**: O sorteio do jogo monta de 2 a 8 times com nome e cor
- [ ] **NOI-02**: Um jogo tem várias partidas, cada uma com placar e fim por tempo, gols ou manual
- [ ] **NOI-03**: O time define tempo, gols, empate e limite de vitórias
- [ ] **NOI-04**: O app sugere quem fica e quem entra, e quem administra confirma ou troca
- [ ] **NOI-05**: Modo quadra em tela cheia, escuro, com placar, cronômetro e desfazer
- [ ] **NOI-06**: Toques sem internet ficam guardados e chegam uma vez só quando a conexão volta
- [ ] **NOI-07**: O admin vê e corrige partidas de qualquer time

## Resenha (fase 15)
- [ ] **RES-01**: Cada gol pode ter autor e passe, em até dois toques, ou ficar sem autor
- [ ] **RES-02**: Artilharia e passes por mês e no ano, sem mostrar os últimos
- [ ] **RES-03**: Goleiro tem ranking próprio de partidas sem sofrer gol
- [ ] **RES-04**: Nota rápida opcional depois do jogo, separada das habilidades
- [ ] **RES-05**: Imagem da rodada pronta para o grupo
- [ ] **RES-06**: Correção de gols por quem administra e pelo admin

## Pelada organizada (fase 16)
- [ ] **ORG-01**: Lembrete automático antes do jogo, no máximo dois por pessoa, com opção de parar
- [ ] **ORG-02**: O time pode dar prioridade ao mensalista até um prazo
- [ ] **ORG-03**: O time pode isentar goleiros da cobrança
- [ ] **ORG-04**: Desistência depois do prazo fica registrada
- [ ] **ORG-05**: Jogador marca "Cheguei", e a ordem de chegada fica visível
- [ ] **ORG-06**: Falta registrada por quem administra, visível só para a pessoa e para quem administra

## Temporada (fase 17)
- [ ] **TEM-01**: Conquistas leves por presença e turma, calculadas do que já existe
- [ ] **TEM-02**: Retrospectiva em imagem, com a pessoa escolhendo o que mostrar
- [ ] **TEM-03**: Nenhuma conquista ou imagem expõe último lugar, falta ou dívida
