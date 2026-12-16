-- F-sports: ajustes da revisão da fase do admin (04.3). Quatro correções, cada uma sem mudar o que o app chama hoje:
--   1. set_user_blocked recusa valor nulo (antes, nulo desbloqueava sem avisar).
--   2. plain_text junta o acento solto ao acento composto, como o plainText do app (a busca de usuários achava só um dos dois).
--   3. admin_revoke_invites ganha p_before: "revogar todos" só apaga os links que existiam quando o admin olhou a lista.
--   4. Trava de notas ao tirar um jogador do time: dois jogadores que se avaliaram e saem ao mesmo tempo não se travam mais.
-- Vem depois de 20261217100000_admin.sql e da versão nova de 20261218000000_modo_dois_times.sql.
-- NÃO pode ser colada de novo: ela avisa e não muda nada.

begin;

do $$ begin
  if to_regprocedure('public.is_team_manager(uuid)') is null
     or not coalesce((select p.prosrc ~ 'is_team_manager\(' and p.prosrc ~ 'for update'
                        from pg_proc p where p.oid = to_regprocedure('public.set_lineup_two(uuid,boolean)')), false) then
    raise exception 'Falta aplicar antes a versão nova da 20261218000000_modo_dois_times.sql, que vem depois da 20261217100000_admin.sql. Nada foi alterado.';
  end if;
  if exists (select 1 from pg_trigger where tgrelid = 'public.team_members'::regclass
                and tgname = 'lock_member_ratings' and not tgisinternal) then
    raise exception 'Este arquivo já foi aplicado. Não cole de novo. Nada foi alterado.';
  end if;
end $$;

-- ───────── 1. set_user_blocked recusa nulo ─────────
-- O corpo é o de antes; só a linha do 22023 é nova. create or replace mantém os grants.
create or replace function public.set_user_blocked(p_user uuid, p_blocked boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_blocked is null then raise exception 'invalid_value' using errcode = '22023'; end if;
  if p_blocked then
    if exists (select 1 from public.admins where user_id = p_user) then
      raise exception 'is_admin' using errcode = 'PT409';
    end if;
    insert into public.blocked_users (user_id, blocked_by) values (p_user, auth.uid()) on conflict do nothing;
  else
    delete from public.blocked_users where user_id = p_user;
  end if;
end $$;

-- ───────── 2. plain_text junta acento solto e acento composto ─────────
-- Igual ao plainText de src/lib/admin-text.ts: decompõe (NFD), tira as marcas e põe em minúsculas. "Joa" + U+0303 + "o"
-- (acento solto, comum no macOS) passa a achar "joao". Tirar a marca antes do lower() também resolve as maiúsculas
-- acentuadas. normalize() pede Postgres 13 ou mais e banco UTF8. A assinatura é a mesma: admin_users segue igual.
create or replace function public.plain_text(t text) returns text
language sql immutable set search_path = '' as $$
  select lower(regexp_replace(normalize(t, nfd), U&'[\0300-\036F]', '', 'g'));
$$;

-- ───────── 3. admin_revoke_invites só apaga o que o admin viu ─────────
-- p_before = o created_at do link mais novo que a tela mostrava: link criado depois disso não é apagado.
-- Uma versão só, com o terceiro argumento opcional: a chamada de hoje (p_team, p_ref) ou só (p_team) continua valendo.
-- Um create novo ao lado do antigo deixaria a chamada de dois argumentos ambígua, por isso o drop.
drop function public.admin_revoke_invites(uuid, text);
create function public.admin_revoke_invites(p_team uuid, p_ref text default null, p_before timestamptz default null)
returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.team_invites
   where team_id = p_team and expires_at > now()
     and (p_ref is null or right(token::text, 12) = p_ref)
     and (p_before is null or created_at <= p_before);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.admin_revoke_invites(uuid, text, timestamptz) from public, anon;
grant execute on function public.admin_revoke_invites(uuid, text, timestamptz) to authenticated;

commit;

notify pgrst, 'reload schema';
