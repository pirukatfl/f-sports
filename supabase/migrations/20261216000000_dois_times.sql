-- F-sports: escalação com Time A e Time B.
-- Cada titular passa a ter um lado (1 = Time A, 2 = Time B) além da vaga. As vagas (team_slots) continuam 1..titulares
-- e valem para os dois lados; quem está no banco ignora o lado. Só o dono mexe, pela mesma função de antes.

alter table public.team_members
  add column side smallint not null default 1 check (side in (1, 2));

-- A vaga deixa de ser única no time e passa a ser única por lado.
alter table public.team_members drop constraint team_members_team_id_slot_key;
alter table public.team_members add constraint team_members_team_side_slot_key unique (team_id, side, slot);

revoke update on public.team_members from anon, authenticated;
grant update (position, number, slot, side) on public.team_members to authenticated;

-- Assinatura nova (p_side): a antiga sai para o PostgREST não ter duas funções com o mesmo nome.
drop function public.set_lineup_slot(uuid, uuid, int);
create function public.set_lineup_slot(p_team uuid, p_user uuid, p_slot int, p_side int default 1) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  old_slot smallint;
  old_side smallint;
  other uuid;
begin
  if not public.is_team_owner(p_team) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_side not in (1, 2) then
    raise exception 'invalid_slot' using errcode = '22023';
  end if;
  if p_slot is not null and not exists (
       select 1 from public.team_slots where team_id = p_team and slot = p_slot) then
    raise exception 'invalid_slot' using errcode = '22023';
  end if;

  select slot, side into old_slot, old_side from public.team_members
   where team_id = p_team and user_id = p_user for update;
  if not found then
    raise exception 'not_member' using errcode = 'P0002';
  end if;
  if old_slot is not distinct from p_slot and (p_slot is null or old_side = p_side) then return; end if;

  if p_slot is not null then
    select user_id into other from public.team_members
     where team_id = p_team and side = p_side and slot = p_slot for update;
  end if;

  -- Estaciona o selecionado no banco (null não colide no unique), depois troca.
  update public.team_members set slot = null where team_id = p_team and user_id = p_user;
  if other is not null then
    update public.team_members m
       set slot = old_slot,
           side = coalesce(old_side, 1),
           position = case when old_slot is null then m.position
                           else coalesce(m.position, public.team_slot_position(p_team, old_slot)) end
     where m.team_id = p_team and m.user_id = other;
  end if;
  if p_slot is not null then
    update public.team_members m
       set slot = p_slot,
           side = p_side,
           position = coalesce(m.position, public.team_slot_position(p_team, p_slot))
     where m.team_id = p_team and m.user_id = p_user;
  end if;
end $$;
revoke execute on function public.set_lineup_slot(uuid, uuid, int, int) from public, anon;
grant execute on function public.set_lineup_slot(uuid, uuid, int, int) to authenticated;
