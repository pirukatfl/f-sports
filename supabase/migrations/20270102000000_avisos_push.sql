-- F-sports: avisos de jogo no celular (notificações push).
-- Aplicar colando no SQL Editor do Supabase, depois de 20261231600000_escudos_football_logos.sql. Não cole duas vezes.
--
-- Cada pessoa liga os avisos em cada aparelho (inscrição do navegador). Só funções gravam. Quem administra o time
-- (dono, administrador do time) lê as inscrições dos membros apenas por team_push_targets, para avisar "jogo aberto" e
-- lembrar quem ainda não respondeu. Sem agendador e sem service role: o aviso sai quando alguém administra, no app.

begin;

do $$
begin
  if to_regprocedure('public.is_team_manager(uuid)') is null or to_regclass('public.team_game_players') is null then
    raise exception 'Aplique primeiro as migrations anteriores. Nada foi alterado.';
  end if;
  if to_regclass('public.push_subscriptions') is not null then
    raise exception 'Este arquivo já foi aplicado. Não cole de novo. Nada foi alterado.';
  end if;
end $$;

create table public.push_subscriptions (
  endpoint   text primary key check (char_length(endpoint) between 20 and 1000),
  user_id    uuid not null references public.profiles on delete cascade,
  p256dh     text not null check (char_length(p256dh) between 20 and 200),
  auth       text not null check (char_length(auth) between 8 and 100),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
-- Cada um vê só os próprios aparelhos (nunca as chaves de outros). Ninguém grava direto.
create policy "ver os próprios aparelhos" on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy "conta bloqueada" on public.push_subscriptions as restrictive for all to authenticated
  using ((select not public.is_blocked()));
grant select (endpoint, created_at) on public.push_subscriptions to authenticated;

-- Liga os avisos neste aparelho. Se o aparelho já era de outra conta, passa para quem chama.
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.active_uid();
begin
  if me is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth)
  values (p_endpoint, me, p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = me, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;
revoke execute on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

create function public.delete_push_subscription(p_endpoint text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.active_uid();
begin
  if me is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = me;
end $$;
revoke execute on function public.delete_push_subscription(text) from public, anon;
grant execute on function public.delete_push_subscription(text) to authenticated;

-- Aparelhos dos membros do time para avisar. p_pending = só de quem ainda não respondeu o jogo aberto (que ainda
-- não começou). Quem chama não recebe o próprio aviso. Dono, administrador do time ou admin.
create function public.team_push_targets(p_team uuid, p_pending boolean)
returns table (user_id uuid, endpoint text, p256dh text, auth text)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.active_uid();
begin
  if me is null or not (public.is_team_manager(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select s.user_id, s.endpoint, s.p256dh, s.auth
      from public.push_subscriptions s
      join public.team_members m on m.user_id = s.user_id and m.team_id = p_team
     where s.user_id <> me
       and (not p_pending or exists (
              select 1 from public.team_games g
               where g.team_id = p_team and g.status = 'open' and g.starts_at > now()
                 and not exists (select 1 from public.team_game_players p
                                  where p.game_id = g.id and p.user_id = s.user_id)));
end $$;
revoke execute on function public.team_push_targets(uuid, boolean) from public, anon;
grant execute on function public.team_push_targets(uuid, boolean) to authenticated;

-- Aparelhos que o serviço de push recusou (apagados no celular): quem avisou limpa a lista do time.
create function public.drop_push_endpoints(p_team uuid, p_endpoints text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.active_uid() is null or not (public.is_team_manager(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.push_subscriptions s
   where s.endpoint = any (p_endpoints)
     and exists (select 1 from public.team_members m where m.team_id = p_team and m.user_id = s.user_id);
end $$;
revoke execute on function public.drop_push_endpoints(uuid, text[]) from public, anon;
grant execute on function public.drop_push_endpoints(uuid, text[]) to authenticated;

-- /admin: quantos aparelhos com aviso ligado tem cada pessoa (sem mostrar as chaves).
create function public.admin_push_count(p_user uuid) returns int
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select count(*)::int from public.push_subscriptions where user_id = p_user);
end $$;
revoke execute on function public.admin_push_count(uuid) from public, anon;
grant execute on function public.admin_push_count(uuid) to authenticated;

commit;
