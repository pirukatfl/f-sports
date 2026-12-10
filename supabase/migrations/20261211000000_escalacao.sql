-- F-sports: escalação. Número único por time, dono só mexe em posição/número/slot,
-- troca atômica de slot, dono não sai nem é removido, notas somem com o jogador.
-- Aplicar colando no SQL Editor do Supabase (ou supabase db push).
-- Antes de aplicar, rode o pré-voo de .planning/phases/02-escalacao/02-verify.sql.
--
-- Ordem (tudo em uma transação):
--   1. zera números repetidos (mantém o mais antigo) e cria o unique (team_id, number);
--   2. política "dono escala" com with check e UPDATE só nas colunas position, number e slot;
--   3. política de remoção: o dono não sai nem é removido;
--   4. função set_lineup_slot: move um jogador para um slot ou para o banco, trocando com quem estiver lá;
--   5. notas (peer_ratings) passam a depender do vínculo com o time e somem junto com ele.

begin;

-- ───────── 1. Número único por time ─────────
-- Quem repetir número no mesmo time fica sem número; permanece o de joined_at mais antigo.
update public.team_members m
   set number = null
  from (
    select team_id, user_id,
           row_number() over (partition by team_id, number order by joined_at, user_id) as rn
      from public.team_members
     where number is not null
  ) d
 where m.team_id = d.team_id and m.user_id = d.user_id and d.rn > 1;

-- Vários jogadores sem número continuam permitidos (null não colide).
alter table public.team_members
  add constraint team_members_team_number_key unique (team_id, number);

-- ───────── 2. Dono só edita posição, número e slot ─────────
drop policy "dono escala" on public.team_members;
create policy "dono escala" on public.team_members for update to authenticated
  using (public.is_team_owner(team_id)) with check (public.is_team_owner(team_id));

-- O revoke da tabela inteira vem primeiro: o Supabase dá UPDATE na tabela por padrão
-- e um grant por coluna sozinho não muda nada.
revoke update on public.team_members from anon, authenticated;
grant update (position, number, slot) on public.team_members to authenticated;

-- ───────── 3. Dono não sai nem é removido ─────────
-- O dono ainda remove qualquer outro jogador e o jogador ainda sai do time.
drop policy "dono remove ou jogador sai" on public.team_members;
create policy "dono remove ou jogador sai" on public.team_members for delete to authenticated
  using (role <> 'owner' and (public.is_team_owner(team_id) or user_id = auth.uid()));

-- ───────── 4. Troca atômica de slot ─────────
-- Roda como quem chamou (RLS e grants por coluna continuam valendo).
-- p_slot null = banco (mantém a posição). Posição vazia ganha o papel do slot:
-- 1 GOL, 2 FIX, 3 e 4 ALA, 5 PIV (vale também para quem é deslocado para outro slot).
create function public.set_lineup_slot(p_team uuid, p_user uuid, p_slot int) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  old_slot smallint;
  other uuid;
begin
  if not public.is_team_owner(p_team) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_slot is not null and p_slot not between 1 and 5 then
    raise exception 'invalid_slot' using errcode = '22023';
  end if;

  select slot into old_slot from public.team_members
   where team_id = p_team and user_id = p_user for update;
  if not found then
    raise exception 'not_member' using errcode = 'P0002';
  end if;
  if old_slot is not distinct from p_slot then return; end if;

  if p_slot is not null then
    select user_id into other from public.team_members
     where team_id = p_team and slot = p_slot for update;
  end if;

  -- Estaciona o selecionado no banco (null não colide no unique), depois troca.
  update public.team_members set slot = null where team_id = p_team and user_id = p_user;
  if other is not null then
    update public.team_members
       set slot = old_slot,
           position = case when old_slot is null then position
                           else coalesce(position, case old_slot when 1 then 'GOL' when 2 then 'FIX' when 5 then 'PIV' else 'ALA' end) end
     where team_id = p_team and user_id = other;
  end if;
  if p_slot is not null then
    update public.team_members
       set slot = p_slot,
           position = coalesce(position, case p_slot when 1 then 'GOL' when 2 then 'FIX' when 5 then 'PIV' else 'ALA' end)
     where team_id = p_team and user_id = p_user;
  end if;
end $$;

revoke execute on function public.set_lineup_slot(uuid, uuid, int) from public, anon;
grant execute on function public.set_lineup_slot(uuid, uuid, int) to authenticated;

-- ───────── 5. Notas somem com o jogador ─────────
-- Antes das chaves: apaga notas de quem já não está no time (como autor ou como avaliado).
delete from public.peer_ratings r
 where not exists (select 1 from public.team_members m where m.team_id = r.team_id and m.user_id = r.rated_id)
    or not exists (select 1 from public.team_members m where m.team_id = r.team_id and m.user_id = r.rater_id);

alter table public.peer_ratings
  add constraint peer_ratings_rated_member_fkey
    foreign key (team_id, rated_id) references public.team_members (team_id, user_id) on delete cascade,
  add constraint peer_ratings_rater_member_fkey
    foreign key (team_id, rater_id) references public.team_members (team_id, user_id) on delete cascade;

commit;

-- Fora da transação: faz o PostgREST enxergar a função nova na hora.
notify pgrst, 'reload schema';
