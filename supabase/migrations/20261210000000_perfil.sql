-- F-sports: regra do nome de exibição (2 a 40 caracteres) e limites do bucket de fotos.
-- Aplicar colando no SQL Editor do Supabase (ou supabase db push).
--
-- Ordem (tudo em uma transação):
--   1. troca handle_new_user() para nunca quebrar o cadastro com a nova regra;
--   2. corrige os nomes já existentes (aparar espaços, cortar em 40, mínimo 2);
--   3. adiciona o check profiles_name_len;
--   4. remove o default '' do nome (nunca passaria no check);
--   5. limita o bucket avatars (5 MB; webp, jpeg ou png).
--
-- Privacidade: perfis são legíveis por qualquer usuário logado, então o nome
-- de reserva é sempre o texto 'Jogador', nunca parte do e-mail.

begin;

-- ───────── 1. Cadastro: nome sempre válido ─────────
-- create or replace mantém o trigger on_auth_user_created apontando para esta função.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  n text;
begin
  n := btrim(
    left(
      btrim(
        coalesce(
          nullif(btrim(new.raw_user_meta_data->>'full_name', E' \t\r\n'), ''),
          nullif(btrim(new.raw_user_meta_data->>'name', E' \t\r\n'), ''),
          'Jogador'
        ),
        E' \t\r\n'
      ),
      40
    ),
    E' \t\r\n'
  );
  if n is null or char_length(n) < 2 then
    n := 'Jogador';
  end if;

  insert into public.profiles (id, name, avatar_url)
  values (new.id, n, new.raw_user_meta_data->>'avatar_url');
  return new;
end $$;

-- ───────── 2. Corrige nomes existentes antes do check ─────────
update public.profiles
   set name = btrim(left(btrim(name, E' \t\r\n'), 40), E' \t\r\n')
 where name is distinct from btrim(name, E' \t\r\n')
    or char_length(name) > 40;

update public.profiles
   set name = 'Jogador'
 where name is null or char_length(name) < 2;

-- ───────── 3. Regra do nome ─────────
alter table public.profiles add constraint profiles_name_len check (char_length(name) between 2 and 40);

-- ───────── 4. O default vazio nunca passaria no check ─────────
-- O trigger sempre informa o nome e clientes não têm policy de insert em profiles.
alter table public.profiles alter column name drop default;

-- ───────── 5. Limites do bucket de fotos ─────────
-- 5 MB = 5242880 bytes, igual ao limite do cliente (D-03). image/jpeg é necessário
-- porque o Safari do iOS não codifica WebP no canvas (o upload cai para JPEG).
-- Os nomes das colunas seguem o tipo Bucket do storage-js. Se este comando der erro,
-- remova-o do texto colado, rode de novo e configure os mesmos limites em
-- Dashboard > Storage > avatars > Edit bucket.
update storage.buckets
   set file_size_limit = 5242880,
       allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png']
 where id = 'avatars';

commit;
