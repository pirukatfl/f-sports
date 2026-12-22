-- F-sports: chave Pix do time, para quem deve pagar copiar na hora.
-- Aplicar colando no SQL Editor do Supabase, depois de 20270103000000_fotos_e_videos.sql. Não cole duas vezes.
--
-- A chave fica em team_billing (o time lê, como o resto da cobrança). Só set_team_pix grava: dono, administrador do
-- time ou admin. Sem cobrança definida não há onde guardar a chave (P0002).

begin;

do $$
begin
  if to_regclass('public.team_billing') is null then
    raise exception 'Aplique primeiro as migrations anteriores. Nada foi alterado.';
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'team_billing' and column_name = 'pix_key') then
    raise exception 'Este arquivo já foi aplicado. Não cole de novo. Nada foi alterado.';
  end if;
end $$;

alter table public.team_billing
  add column pix_key text check (pix_key is null or char_length(pix_key) between 3 and 140);

-- p_key vazio ou null apaga a chave.
create function public.set_team_pix(p_team uuid, p_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_key text := nullif(btrim(coalesce(p_key, '')), '');
begin
  if public.active_uid() is null or not (public.is_team_manager(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_key is not null and char_length(v_key) not between 3 and 140 then
    raise exception 'invalid' using errcode = '22023';
  end if;
  perform 1 from public.teams where id = p_team for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  update public.team_billing set pix_key = v_key, updated_at = now() where team_id = p_team;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end $$;
revoke execute on function public.set_team_pix(uuid, text) from public, anon;
grant execute on function public.set_team_pix(uuid, text) to authenticated;

commit;
