# Fase 11: pesquisa

Lido na documentação da Meta e do Supabase em 2026-12-22 e revisto em 2026-12-23. As páginas da Meta vieram de cópia guardada.
**A página oficial do Unified Login não abriu** (erro do servidor em três tentativas): o que está aqui sobre ele vem do guia de migração, da visão geral, da página do Facebook Login for
Business e de projetos abertos que já o usam. **Releia-a antes de executar o 11-02**, junto com a versão atual da Graph API:
https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login

## O que mudou em relação ao primeiro plano
- "Newly created apps can't set up the Instagram API with Instagram Login" (guia de migração, 11/11/2026). Apps antigos seguem, sem data de fim.
  https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/migration-guide
- Integração nova usa o **Unified Login**: endereço `graph.facebook.com`, permissões `instagram_*` (não `instagram_business_*`), sem Página do Facebook, com portfólio
  empresarial obrigatório. https://developers.facebook.com/documentation/instagram-platform/overview
- Contêiner, consulta e publicação continuam iguais, só muda o endereço.

## Liberação (o que manda no prazo)
- Acesso padrão: só pessoas com função no app da Meta. Não pede análise. Quem testa "must have a role on the app and full control of the client business".
  https://developers.facebook.com/documentation/facebook-login/facebook-login-for-business
- Contas de terceiros: Acesso Avançado = App Review **mais** verificação de empresa.
  https://developers.facebook.com/documentation/instagram-platform/overview
- A verificação individual, sem empresa, deixou de valer para acesso avançado.
  https://developers.facebook.com/blog/post/2023/02/01/developer-platform-requiring-business-verification-for-advanced-access/
  Interpretação do planejador: será preciso um CNPJ. Um guia de terceiro lista CNPJ, certificado MEI, contrato social, extrato da empresa e conta de consumo como documentos
  aceitos no Brasil; confirmar no Gerenciador de Negócios. https://support.wati.io/pt-BR/articles/11463208-verificacao-de-negocios-da-meta-documentos-exigidos-por-pais
- O prazo pode ser longo: em 2026 um desenvolvedor relatou mais de 22 dias úteis só na verificação.
  https://communityforums.atmeta.com/questions-and-discussions-26/business-verification-in-review-since-oct-1-2026-22-business-days-blocking-advanced-access-for-an-instagram-publishing-app-181550

## Conexão (Unified Login)
Fontes: https://developers.facebook.com/documentation/facebook-login/facebook-login-for-business ·
https://github.com/nouamanefadil/postiz-app/pull/5 · https://hemang-doshi.github.io/ig-comment-dm/docs/unified-login/ (os dois últimos são de terceiros)
1. No painel: caso de uso Instagram → configuração de login com token de **usuário do sistema**, validade **nunca**, recurso só **contas do Instagram**, permissões
   `instagram_basic` e `instagram_content_publish`. O painel gera um `config_id` (não é segredo). Se ele exigir outra permissão, anote no 11-SETUP.
2. Autorizar: `https://www.facebook.com/<versão>/dialog/oauth` com `client_id`, `config_id`, `redirect_uri` idêntico ao cadastrado, `response_type=code`,
   `override_default_response_type=true` e `state`. Sem `scope`: quem define é a configuração.
3. Trocar o código em `https://graph.facebook.com/<versão>/oauth/access_token` (`client_id`, `client_secret`, `code`, `redirect_uri`).
4. `debug_token`: confere as permissões dadas e a validade (0 = não vence).
5. `GET /me/assigned_instagram_accounts?fields=id,username`: as contas liberadas. **O `/me` não devolve a conta do Instagram.** Zero contas: a pessoa não marcou a do time ou
   a conta é pessoal. Mais de uma: D-16.
- O dono do time desliga por fora em Configurações do negócio → Integrações → Apps conectados; o app descobre pelo erro 190.
- Portfólio do app e do time têm de ser diferentes. Se a conexão falhar por isso, a correção é no painel, não no código.

## Publicação
https://developers.facebook.com/docs/instagram-platform/content-publishing/
- POST `/<ig_id>/media` cria o contêiner, GET `/<contêiner>?fields=status_code` acompanha, POST `/<ig_id>/media_publish` publica.
- Estados: `IN_PROGRESS`, `FINISHED`, `ERROR`, `EXPIRED` (24 horas), `PUBLISHED`. Consultar uma vez por minuto, por uns 5 minutos.
- A Meta **baixa** o arquivo do endereço dado: precisa ser acessível sem login. O endereço assinado do bucket privado deve servir; provar na tarefa 1 do 11-04.
  Plano B só para vídeo: envio direto a `rupload.facebook.com` (`upload_type=resumable`), que a documentação libera para o Facebook Login for Business.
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
- Instagram Login: fechado para apps novos desde novembro de 2026.
- Facebook Login com Página: exige Página do Facebook ligada à conta, e a Meta o indica só para integrações existentes.
- Metricool e similares: custo por conta e o time dependeria de outro serviço.
