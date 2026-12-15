-- Página do convite antes do login: só o que aparece na tela, e só para quem tem um link que ainda vale.
-- Nada de ids, email ou lista de membros.
create function public.invite_preview(invite uuid)
returns table (team_name text, sport_label text, inviter_name text, inviter_avatar text, members int)
language sql stable security definer set search_path = '' as $$
  select t.name, s.label, p.name, p.avatar_url,
         (select count(*)::int from public.team_members m where m.team_id = t.id)
    from public.team_invites i
    join public.teams t on t.id = i.team_id
    join public.sports s on s.key = t.sport
    left join public.profiles p on p.id = i.created_by
   where i.token = invite and i.expires_at > now();
$$;
revoke execute on function public.invite_preview(uuid) from public;
grant execute on function public.invite_preview(uuid) to anon, authenticated;
