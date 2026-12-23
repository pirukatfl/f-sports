# Fase 11: Publicar no Instagram do time — Contexto

**Reunido:** 2026-12-22
**Revisado:** 2026-12-23, contra a main (29d1875) e a documentação da Meta. A Meta fechou o "Instagram Login" para apps novos; o plano passou para o "Unified Login".
**Status:** Planejada, D-01 respondida em 2026-12-22. O código da fase 10 está na main (PR 35).
**Depende de:** fase 10.

## Fronteira
Quem administra o time conecta a conta de Instagram do time e publica fotos, carrosséis e Reels do álbum sem sair do app.

## Decisões
- **D-01 Conta de cada time** (escolha do responsável em 2026-12-22). Descartados: um perfil oficial do F-sports e só o "Compartilhar" da fase 10.
- **D-02 Conta profissional:** a API só publica em conta Comercial ou Criador de conteúdo. A tela explica como mudar antes de conectar.
  Conexão pelo **Unified Login** da Meta: não precisa de Página do Facebook, mas a conta do time precisa estar num **portfólio empresarial** da Meta (gratuito),
  e quem conecta precisa ter controle total dele. O portfólio dono do app tem de ser **outro**, separado do portfólio do time.
- **D-03 Dois momentos de liberação:** (a) já: quem conecta tem função no app da Meta (administrador ou testador), começando pelo time do responsável;
  (b) depois: qualquer time, quando a Meta aprovar. `instagram_settings.open_to_all` controla: desligado, só os times que o admin liberar
  veem "Conectar Instagram".
- **D-04 [P] Quem conecta e desconecta:** o dono do time e o admin (este só desconecta). **Quem publica:** dono, administrador do time e admin.
- **D-05 O que publica:** 1 foto, 1 vídeo (sai como Reels) ou carrossel de 2 a 10 itens. Stories ficam para depois.
- **D-06 Nunca automático:** cada publicação tem prévia, legenda editável e confirmação "Publicar em @conta". O app lembra que é público e pede
  para marcar "Todos que aparecem concordam". A confirmação fica registrada.
- **D-07 Legenda:** sugestão com o nome do time e o jogo, até 2.200 caracteres e 30 hashtags. Nada de nome de jogador na sugestão.
- **D-08 Foto fora da proporção:** o feed aceita de 4:5 a 1,91:1. Foto em pé de celular (3:4) ganha faixas lisas para caber, sem cortar ninguém.
  A prévia mostra o resultado. No carrossel, todas seguem a proporção da primeira.
- **D-09 Segredo fora do app:** o app Next continua sem service role. Token e chave da Meta vivem só no Supabase: Edge Functions falam com a Meta, o
  token fica cifrado no Vault e nenhuma função chamável por usuário o devolve. É a única exceção à regra do service role, e fica fora do Next.
- **D-10 Publicação em etapas:** o vídeo demora minutos para processar. A publicação é uma linha com estado; a tela acompanha, e um agendamento por
  minuto termina o que ficou aberto se a pessoa fechar o app.
- **D-11 Não publicar em dobro:** antes de repetir um "publicar" que caiu no meio, a função pergunta à Meta se aquele contêiner já foi publicado.
- **D-12 Token:** a configuração do Unified Login usa token de sistema que **não vence**, então não há renovação. Se a Meta disser que há validade, ela é gravada e
  respeitada. Revogado, vencido ou conta mudada de portfólio (erro 190): "Reconecte o Instagram", sem perder nada.
- **D-13 Apagar:** apagar do álbum não apaga do Instagram, e a tela diz isso. O app não apaga posts.
- **D-14 Admin:** seção "Instagram" na aba Fotos de `/admin/times/[id]` (conta, publicações, erros, liberar, desconectar) e `open_to_all` em `/admin/midia`.
- **D-15 Páginas públicas:** `/privacidade`, `/termos` e `/exclusao-de-dados`, que a Meta usa na análise. Hoje o app não tem nenhuma delas. A exclusão usa
  a página de instruções, não uma função que a Meta chama.
- **D-16 Uma conta por conexão:** se a pessoa liberar mais de uma conta do Instagram, o app não escolhe por ela: pede para refazer marcando só a do time.
- **D-17 Onde fica:** tudo na tela `/times/[id]/fotos`, que já é aberta pelas abas Time e Gestão. Nenhuma aba nova.

## Critérios de sucesso
1. O dono conecta a conta do time e vê "@conta conectada"; ninguém consegue ler o token, nem o próprio dono.
2. Foto, carrossel e Reels saem na conta certa, e o álbum mostra "Publicado" com link.
3. Fechar o app no meio de um Reels não perde nem duplica a publicação.
4. Acesso revogado, conta pessoal, limite do dia e mídia recusada têm cada um sua mensagem com o próximo passo.
5. Jogador comum não vê os controles, e o banco e a função recusam a tentativa.
6. O pedido de análise da Meta está pronto para envio, com vídeo e textos.

## Requisitos
INS-01 a INS-08, em `.planning/REQUIREMENTS.md`.

## Ideias adiadas
Stories · agendar publicação · números de alcance · marcar jogadores com conta no Instagram · arte 16-bit automática do MVP
