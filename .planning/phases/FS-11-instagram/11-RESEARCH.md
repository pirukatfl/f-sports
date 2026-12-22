# Fase 11: pesquisa

Lido na documentação da Meta e do Supabase em 2026-12-22. Parte das páginas da Meta veio de cópia guardada, sem data: **antes de executar,
releia as páginas citadas** e confirme a versão atual da Graph API (não fixe uma de memória).

## Liberação (o que manda no prazo)
- Acesso padrão: só contas com papel no app da Meta (testadores). Não pede análise.
  https://developers.facebook.com/documentation/development/graph-api/overview/access-levels
- Contas de terceiros: Acesso Avançado = App Review **mais** verificação de empresa.
  https://developers.facebook.com/documentation/instagram-platform/overview
- A verificação individual, sem empresa, deixou de valer para acesso avançado.
  https://developers.facebook.com/blog/post/2023/02/01/developer-platform-requiring-business-verification-for-advanced-access/
  Interpretação do planejador: será preciso um CNPJ. A confirmar no Gerenciador de Negócios quais tipos (MEI, por exemplo) são aceitos.
- O prazo pode ser longo: em 2026 um desenvolvedor relatou mais de 22 dias úteis só na verificação.
  https://communityforums.atmeta.com/questions-and-discussions-26/business-verification-in-review-since-oct-1-2026-22-business-days-blocking-advanced-access-for-an-instagram-publishing-app-181550

## Conexão
https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login
1. GET `https://www.instagram.com/oauth/authorize` com `client_id`, `redirect_uri` idêntico ao cadastrado, `response_type=code`,
   `scope=instagram_business_basic,instagram_business_content_publish`, `state`.
2. POST de formulário em `https://api.instagram.com/oauth/access_token`. O código vale 1 hora e uma vez. A documentação mostra a resposta dentro de `data[0]`;
   aceite também o formato plano. Confira se `permissions` traz a de publicar, porque a pessoa pode desmarcar.
3. GET `https://graph.instagram.com/access_token?grant_type=ig_exchange_token`: token de 60 dias.
4. GET `https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token`: só com mais de 24 horas e ainda válido.

## Publicação
https://developers.facebook.com/docs/instagram-platform/content-publishing/
- POST `/<ig_id>/media` cria o contêiner, GET `/<contêiner>?fields=status_code` acompanha, POST `/<ig_id>/media_publish` publica.
- Estados: `IN_PROGRESS`, `FINISHED`, `ERROR`, `EXPIRED` (24 horas), `PUBLISHED`. Consultar uma vez por minuto, por uns 5 minutos.
- A Meta **baixa** o arquivo do endereço dado: precisa ser acessível sem login. O endereço assinado do bucket privado deve servir; provar na tarefa 1 do 11-04.
- Limite por conta em 24 horas: a página cita 100 e, na parte de carrossel, 50. Não fixe o número: leia `/<ig_id>/content_publishing_limit`.

| | Foto do feed | Reels |
|---|---|---|
| Formato | só JPEG, sRGB | MP4 ou MOV, H.264 ou HEVC, áudio AAC |
| Tamanho | 8 MB | 300 MB |
| Proporção | 4:5 a 1,91:1 | 9:16 recomendado |
| Duração | | 3 s a 15 min |

Vídeo exige `moov` no começo e sem edit lists. **Celulares costumam gravar o `moov` no fim**: teste com arquivo real de Android e de iPhone cedo. Se a Meta
recusar, mostre o erro e ofereça "Compartilhar"; converter no servidor não cabe na Edge Function (2 s de CPU, 256 MB).
https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media

## Supabase
- Edge Function no Free: 150 s de relógio, 2 s de CPU. Cada chamada faz um passo e termina. https://supabase.com/docs/guides/functions/limits
- Agendamento com `pg_cron` + `pg_net` + Vault. https://supabase.com/docs/guides/functions/schedule-functions
  A chave no cabeçalho pode ser lida na fila do `pg_net` por papéis que entram no banco: use um segredo próprio (`IG_TICK_SECRET`), nunca a service role.
- Segredos não podem começar com `SUPABASE_`. Confirme em https://supabase.com/docs/guides/functions/secrets o nome da chave de serviço injetada.

## Alternativas descartadas
- Rotas do Next na Vercel: o app precisaria da service role ou de um token legível por quem administra.
- Facebook Login: exige Página do Facebook ligada à conta.
- Metricool e similares: custo por conta e o time dependeria de outro serviço.
