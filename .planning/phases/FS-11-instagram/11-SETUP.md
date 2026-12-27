# Fase 11: o que fazer para ligar o Instagram

Nada aparece para os times antes do último passo.

## 1. Banco
A migration `supabase/migrations/20270108000000_instagram.sql` aplicada no SQL Editor (com a extensão Vault ligada) e
`11-verify.sql` respondendo TUDO CERTO.

## 2. Meta (developers.facebook.com)
A interface muda; confira os nomes na documentação atual.
1. Criar um app do tipo Empresa (Business) no portfólio empresarial de quem responde pelo F-sports.
2. Adicionar o produto de login para empresas (Facebook Login for Business) e a API do Instagram.
3. Criar uma **configuração** de login com as permissões `instagram_basic` e `instagram_content_publish`, pedindo a
   conta do Instagram como ativo e token sem vencimento (ou o mais longo que houver). Anotar o `config_id`.
4. Em "URIs de redirecionamento do OAuth válidos": `https://www.f-sports.app.br/instagram/retorno`.
5. Preencher no app as páginas `https://www.f-sports.app.br/privacidade`, `/termos` e `/exclusao-de-dados` (antes,
   preencher o responsável e o e-mail em `src/lib/legal.ts`).

## 3. Funções do Supabase
No terminal, na pasta do projeto. **A chave secreta do app nunca vai para o chat nem para o repositório.**

    supabase secrets set IG_APP_ID=... IG_APP_SECRET=... IG_CONFIG_ID=... IG_TICK_SECRET=... SITE_URL=https://www.f-sports.app.br
    supabase functions deploy instagram
    supabase functions deploy instagram-tick --no-verify-jwt

`IG_TICK_SECRET` é um texto longo e aleatório que você inventa.

## 4. Agendamento
No SQL Editor: gravar os dois segredos no Vault (comandos comentados no topo do arquivo) e rodar
`supabase/scripts/agendar-instagram.sql`.

## 5. Ligar
1. Na hospedagem do app: `NEXT_PUBLIC_INSTAGRAM=on` e publicar de novo.
2. No `/admin`, aba Fotos do time de teste: "Liberar este time".
3. Seguir `11-UAT.md`.
4. Depois da aprovação da Meta (`11-APP-REVIEW.md`): `/admin/midia`, "Liberar para todos os times".
