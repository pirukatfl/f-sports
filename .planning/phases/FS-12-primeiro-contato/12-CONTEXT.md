# Fase 12: Primeiro contato — Contexto

**Reunido:** 2026-12-25
**Origem:** relatório "F-sports: o que atrai o peladeiro brasileiro" (https://claude.ai/artifact/85JS8fEbEpssidSfAhvwEn).
Decisões [P] foram adotadas pelo planejador e podem ser trocadas pelo responsável antes da execução.
**Status:** Planejada em 3 planos, pronta para executar. Sem migration.
**Depende de:** nada em aberto.

## Fronteira
Quem chega pelo WhatsApp ou pelo endereço principal entende o app, faz algo útil e não trava. Convidado sem conta é a fase 13.

## O que foi visto (site no ar, 375x812, sem login, 2026-12-25)
- `/` leva direto ao login. O texto vende "autoavaliação", não a organização da pelada.
- Em `/sorteio`, depois de tocar em "Sortear" o resultado nasce em y=813 numa tela de 812: nada visível muda além do texto do botão.
- As páginas não têm `og:title` nem `og:image`: o link no WhatsApp chega sem imagem.
- Não existe "Esqueci minha senha" (CONTA-01, adiado na v1).
- "Primeiros passos" pede foto e autoavaliação antes de convidar a turma.
- O texto da presença leva só data, local e link; a turma continua escrevendo a lista à mão no grupo.

## Decisões
- **D-01 Página inicial [P]:** `/` sem login mostra a promessa ("Quem vai, quem paga e quem joga com quem"), o campinho e dois botões:
  "Criar minha pelada" (cadastro) e "Sortear times agora" (`/sorteio`). Com login, segue para `/times?auto=1`, como hoje.
- **D-02 Sorteio público:** ao sortear, a tela rola até o resultado e o foco vai para o título dele. Com movimento reduzido, sem animação.
- **D-03 [P]** A última lista fica guardada só no aparelho (`localStorage`), com "Limpar lista". O texto "nada fica salvo" vira "nada sai do seu celular".
- **D-04** Depois do resultado: "Compartilhar" primeiro, e "Criar um time para a próxima" em seguida.
- **D-05 Prévia dos links:** `/`, `/sorteio` e `/convite/[token]` ganham título, descrição e imagem 1200x630 com `next/og`. O convite usa só o que
  `invite_preview` já mostra a quem não tem conta: time, esporte, quem convidou (nome) e quantidade. Convite inválido usa a imagem genérica.
- **D-06** `/times/[id]/jogo` tem prévia genérica ("Confirme sua presença"): os dados do jogo são só do time até a fase 13.
- **D-07 Lista para o WhatsApp:** texto numerado com goleiros, linha, espera, quantos faltam e o link. Só nomes de exibição; nunca dívida, nota ou "não vai".
- **D-08 Senha:** "Esqueci minha senha" pelo Supabase Auth. A resposta é sempre a mesma, exista ou não o e-mail.
- **D-09 Primeiros passos [P]:** nova ordem: abrir o jogo, convidar a galera, escalar, foto, autoavaliação. A lista some como hoje, quando tudo estiver feito.
- **D-10** Campos de login com `autocomplete` (`email`, `current-password`, `new-password`) para o celular preencher.
- **D-11 Pix depois do jogo [P]:** na aba Time, a chave Pix desce para baixo do bloco do jogo.
- **D-13** Com jogo marcado, os primeiros passos ficam abaixo dele: hoje empurram "Você vai?" do dono para fora da tela.
- **D-14** "Quem vai" aparece no bloco do jogo com as fotos, como em `/times`; hoje o jogador rola até y=1713 para saber.
- **D-15 [P] Gestão começa pelo dinheiro:** hoje os pagamentos ficam em y=2652, depois do escudo, da bandeira e do clássico.
- **D-16** O elenco cabe na largura do celular; hoje a coluna da média é cortada.
- **D-12 Admin:** a fase não cria dado novo para administrar. "Mandar a lista no grupo" também aparece na aba Jogo de `/admin/times/[id]`.

## Critérios de sucesso
1. Uma pessoa sem conta sorteia dez nomes e vê o resultado sem rolar a tela.
2. O link do convite mostra imagem, nome do time e quem convidou no WhatsApp.
3. Quem esqueceu a senha volta a entrar sozinho.
4. A lista mandada no grupo dispensa reescrever nomes à mão.
5. Cinco pessoas que jogam pelada fazem as tarefas do 12-UAT sem ajuda.

## Requisitos
ENT-01 a ENT-10.
