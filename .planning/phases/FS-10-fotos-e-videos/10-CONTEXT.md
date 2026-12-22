# Fase 10: Fotos e vídeos do time — Contexto

**Reunido:** 2026-12-22
**Status:** Planejada, pronta para executar. Decisões [P] foram adotadas pelo planejador e podem ser trocadas antes da execução.
**Depende de:** fase 7 (jogo e MVP). A fase 11 (Instagram) depende desta.

> Pedido do responsável em 2026-12-22: "GSD precisamos agora planejar upload de fotos e videos, e integração com o
> instagram para publicar essas fotos e videos do time".

## Fronteira
O time ganha um álbum: qualquer membro envia fotos e vídeos curtos, o time todo vê, e cada um pode mandar um item para o
Instagram, WhatsApp ou outro app pelo "Compartilhar" do celular. Publicar direto na conta do time é a fase 11.

## Decisões
- **D-01 Lugar:** rota própria `/times/[id]/fotos` ("Fotos do time"), com link na página do time ao lado de "Pagamentos".
  Sem aba nova nem item novo na barra inferior.
- **D-02 [P] Quem envia:** qualquer membro do time. Apaga: quem enviou (o próprio item), dono, administrador do time e admin.
- **D-03 Quem vê:** só o elenco e o admin. Bucket **privado** `team-media`; a tela usa endereços assinados de 1 hora.
- **D-04 Foto:** JPG, PNG ou WebP até 25 MB na entrada. O navegador reduz para no máximo 1920 px no maior lado e grava
  **JPEG** (único formato que o Instagram aceita), mais uma miniatura de 480 px. O canvas descarta EXIF e localização.
- **D-05 [P] Vídeo:** MP4 ou MOV, de 1 a 60 s e até **50 MB** (teto do plano Free do Supabase). Não há conversão no app.
  Um vídeo 1080p de celular passa de 50 MB em cerca de 25 a 30 s, então a mensagem de recusa ensina a cortar ou baixar a qualidade.
- **D-06 [P] Espaço:** 200 MB por time e 900 MB no app inteiro (o Free dá 1 GB, e os avatares usam parte). Os limites ficam em
  `media_settings`, e o admin muda pelo `/admin` se o Supabase for para o Pro.
- **D-07 Jogo:** cada item pode ficar ligado a um jogo do time (padrão no envio: o último jogo que começou há até 7 dias).
  O álbum agrupa por jogo, do mais novo para o mais antigo; sem jogo vai para "Outras fotos", por mês.
- **D-08 Legenda:** opcional, até 140 caracteres, escrita no envio e editável por quem enviou e por quem administra.
- **D-09 Envio em duas etapas:** `reserve_team_media` confere permissão e espaço e cria a linha `pending`; o arquivo sobe;
  `confirm_team_media` confere o tamanho real no Storage e publica. Item `pending` só aparece para quem envia.
- **D-10 Apagar de verdade:** apagar a linha não apaga o arquivo. Um gatilho anota o caminho em `media_trash`, e a action remove
  o arquivo pela API do Storage. Vale também para "apagar time" no `/admin`. O que falhar fica anotado e o admin limpa.
- **D-11 Admin:** aba "Fotos" em `/admin/times/[id]` (ver, editar legenda, apagar) e página `/admin/midia` (uso por time,
  limites, arquivos por apagar).
- **D-12 Compartilhar:** `navigator.share({ files })`. O arquivo é baixado antes do toque final, porque o navegador exige gesto
  recente. Sem suporte, o botão vira "Baixar".
- **D-13 Sem dependência nova.** Progresso do envio com `XMLHttpRequest` num endereço de envio assinado.
- **D-14 Visual:** `docs/DESIGN.md` e kit de movimento da fase 6. Grade em onda (`--d-stagger`), item aberto como painel.
  Nenhum terceiro momento autoral.

## Critérios de sucesso
1. Um membro escolhe até 10 arquivos no celular, vê o progresso e encontra as fotos no álbum, no jogo certo.
2. Quem não é do time não vê nem baixa nada, nem com o caminho do arquivo.
3. Vídeo longo, pesado ou em formato errado é recusado antes do envio, com texto que diz o que fazer.
4. Apagar um item, ou o time, tira também o arquivo do Storage.
5. O admin vê o uso de cada time, muda os limites e apaga qualquer item.
6. No celular, "Compartilhar" abre a lista de apps com a foto ou o vídeo anexado.

## Requisitos
MID-01 a MID-08, em `.planning/REQUIREMENTS.md`.

## Ideias adiadas
- Curtidas, comentários e marcar jogadores na foto
- Pedido de remoção feito por quem aparece na foto (hoje: pedir a quem administra)
- Cortar ou converter vídeo no app
- Trocar o armazenamento por Cloudflare R2, se o tráfego de vídeo pesar
