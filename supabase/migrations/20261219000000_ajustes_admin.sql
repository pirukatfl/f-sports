-- F-sports: ajustes da revisão da fase do admin (04.3). Cinco correções, cada uma sem mudar o que o app chama hoje:
--   1. set_user_blocked recusa valor nulo (antes, nulo desbloqueava sem avisar).
--   2. plain_text junta o acento solto ao acento composto, como o plainText do app (a busca de usuários achava só um dos dois).
--   3. admin_revoke_invites ganha p_before: "revogar todos" só apaga os links que existiam quando o admin olhou a lista.
--   4. Trava de notas ao tirar um jogador do time: dois jogadores que se avaliaram e saem ao mesmo tempo não se travam mais.
--   5. Dar nota passa a pedir a trava do time primeiro, na mesma ordem das funções (time, depois elenco): o raro impasse
--      entre uma nota nova e set_team_manager (ou outra função que trava time e elenco) deixa de existir.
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

-- ───────── 4. Dois jogadores que se avaliaram saem ao mesmo tempo ─────────
-- O apagar em cascata das notas (peer_ratings aponta para team_members como autor e como avaliado) trava as notas dos
-- dois jogadores em ordens opostas, e o Postgres derruba um dos dois com 40P01. Antes de apagar o jogador, este gatilho
-- trava TODAS as notas dele neste time (como autor e como avaliado) numa ordem só: (team_id, rater_id, rated_id, skill).
-- Quem chega depois espera na primeira nota em comum, sem ciclo. Vale também para o apagar do time (cascata) e para o
-- admin. É security definer porque a RLS de peer_ratings só mostra "as notas que dei": sem isso o gatilho não veria as
-- notas dos outros. Gatilho não decide acesso (quem pode apagar o jogador é a policy de team_members); por isso não
-- chama is_admin() e nem active_uid(). Ninguém chama a função direto: execute fora de public, anon e authenticated.
create function public.lock_member_ratings() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.peer_ratings
   where team_id = old.team_id and (rater_id = old.user_id or rated_id = old.user_id)
   order by team_id, rater_id, rated_id, skill
     for update;
  return old;
end $$;
revoke execute on function public.lock_member_ratings() from public, anon, authenticated;
create trigger lock_member_ratings before delete on public.team_members
  for each row execute function public.lock_member_ratings();

-- ───────── 5. Dar nota respeita a ordem das travas ─────────
-- As funções do app travam o time e só depois o elenco (esporte, time, jogo, elenco). Gravar uma nota direto na tabela
-- pode travar o elenco primeiro (a chave de peer_ratings para team_members) e o time depois, conforme a ordem em que o
-- Postgres confere as chaves (ela segue o nome dos gatilhos internos, com o número do objeto como texto). Se uma função
-- segura o time e espera o elenco que a nota segura, e a nota espera o time, o Postgres derruba uma delas com 40P01
-- (visto 1 vez em 240 mil chamadas do estresse de 90 s). O gatilho abaixo pede o time ANTES de tudo, na ordem das funções.
-- É for no key update, e não for key share: com key share, vários gatilhos seguram o mesmo time ao mesmo tempo e os
-- impasses entre eles e as funções (for update) ficaram MAIS frequentes no estresse (8 a 12 em 90 s). Com no key update
-- cada nota espera a sua vez no time, uma de cada vez, e o estresse deu 0. Só a nota nova espera; leitura nunca espera.
-- security definer pelo mesmo motivo do gatilho de cima: a RLS de teams não mostra todo time a quem avalia.
create function public.lock_rating_team() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.teams where id = new.team_id for no key update;
  return new;
end $$;
revoke execute on function public.lock_rating_team() from public, anon, authenticated;
create trigger lock_rating_team before insert on public.peer_ratings
  for each row execute function public.lock_rating_team();

commit;

notify pgrst, 'reload schema';
