-- Clássico do time: lista de clássicos (dois clubes) e a escolha por time, feita pelo dono, administrador do time ou admin.

create table public.classics (
  id       uuid primary key default gen_random_uuid(),
  name     text not null check (char_length(btrim(name)) between 2 and 80),
  club_a   text not null references public.clubs on delete cascade,
  club_b   text not null references public.clubs on delete cascade,
  state    text not null check (state ~ '^[A-Z]{2}$'),
  scope    text not null default 'estadual' check (scope in ('nacional','estadual','regional')),
  check (club_a <> club_b)
);

alter table public.classics enable row level security;
create policy "clássicos visíveis para logados" on public.classics for select to authenticated using (true);
create policy "admin cuida dos clássicos" on public.classics for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "conta bloqueada" on public.classics as restrictive for all to authenticated
  using ((select not public.is_blocked()));

insert into public.classics (name, club_a, club_b, state, scope) values
  ('Grenal', 'gremio', 'internacional', 'RS', 'nacional'),
  ('Ca-Ju (Caxias x Juventude)', 'caxias', 'juventude', 'RS', 'estadual'),
  ('Bra-Pel', 'brasil-de-pelotas', 'pelotas', 'RS', 'estadual'),
  ('Avaí x Figueirense (Clássico da Ilha)', 'avai', 'figueirense', 'SC', 'estadual'),
  ('Clássico da Cidade (Joinville x Avaí)', 'joinville', 'avai', 'SC', 'regional'),
  ('Atletiba', 'athletico-paranaense', 'coritiba', 'PR', 'nacional'),
  ('Paratiba (Paraná x Coritiba)', 'parana', 'coritiba', 'PR', 'estadual'),
  ('Paratiba (Paraná x Athletico)', 'parana', 'athletico-paranaense', 'PR', 'estadual'),
  ('Dérbi Paulista', 'corinthians', 'palmeiras', 'SP', 'nacional'),
  ('Majestoso', 'corinthians', 'sao-paulo', 'SP', 'nacional'),
  ('Choque-Rei', 'palmeiras', 'sao-paulo', 'SP', 'nacional'),
  ('San-São', 'santos', 'sao-paulo', 'SP', 'nacional'),
  ('Clássico Alvinegro', 'santos', 'corinthians', 'SP', 'nacional'),
  ('Santos x Palmeiras', 'santos', 'palmeiras', 'SP', 'nacional'),
  ('Dérbi Campineiro (Dérbi)', 'ponte-preta', 'guarani', 'SP', 'nacional'),
  ('Botafogo x Comercial (Ribeirão Preto)', 'botafogo-sp', 'comercial', 'SP', 'estadual'),
  ('Portuguesa x Juventus', 'portuguesa', 'juventus', 'SP', 'estadual'),
  ('Fla-Flu', 'flamengo', 'fluminense', 'RJ', 'nacional'),
  ('Clássico dos Milhões', 'flamengo', 'vasco-da-gama', 'RJ', 'nacional'),
  ('Clássico da Rivalidade', 'flamengo', 'botafogo', 'RJ', 'nacional'),
  ('Clássico Vovô', 'fluminense', 'botafogo', 'RJ', 'nacional'),
  ('Vasco x Fluminense', 'vasco-da-gama', 'fluminense', 'RJ', 'nacional'),
  ('Vasco x Botafogo', 'vasco-da-gama', 'botafogo', 'RJ', 'nacional'),
  ('Clássico Mineiro', 'atletico-mineiro', 'cruzeiro', 'MG', 'nacional'),
  ('Atlético x América (MG)', 'atletico-mineiro', 'america-mg', 'MG', 'estadual'),
  ('Cruzeiro x América (MG)', 'cruzeiro', 'america-mg', 'MG', 'estadual'),
  ('Clássico Vila Nova x Goiás', 'vila-nova', 'goias', 'GO', 'estadual'),
  ('Atlético-GO x Goiás', 'atletico-goianiense', 'goias', 'GO', 'estadual'),
  ('Atlético-GO x Vila Nova', 'atletico-goianiense', 'vila-nova', 'GO', 'estadual'),
  ('Ba-Vi', 'bahia', 'vitoria', 'BA', 'nacional'),
  ('Clássico dos Clássicos (Sport x Náutico)', 'sport', 'nautico', 'PE', 'nacional'),
  ('Clássico das Multidões', 'sport', 'santa-cruz', 'PE', 'nacional'),
  ('Clássico das Emoções', 'nautico', 'santa-cruz', 'PE', 'nacional'),
  ('Clássico Treze x Campinense', 'treze', 'campinense', 'PB', 'estadual'),
  ('Clássico Botafogo-PB x Treze', 'botafogo-pb', 'treze', 'PB', 'estadual'),
  ('Clássico Rei', 'fortaleza', 'ceara', 'CE', 'nacional'),
  ('Clássico Fortaleza x Ferroviário', 'fortaleza', 'ferroviario', 'CE', 'estadual'),
  ('Clássico Ceará x Ferroviário', 'ceara', 'ferroviario', 'CE', 'estadual'),
  ('Clássico Potiguar (ABC x América)', 'abc', 'america-rn', 'RN', 'estadual'),
  ('Clássico CRB x CSA', 'crb', 'csa', 'AL', 'estadual'),
  ('Clássico CSA x ASA', 'csa', 'asa', 'AL', 'estadual'),
  ('Clássico Sergipano (Confiança x Sergipe)', 'confianca', 'sergipe', 'SE', 'estadual'),
  ('Clássico Sampaio Corrêa x Moto Club', 'sampaio-correa', 'moto-club', 'MA', 'estadual'),
  ('Clássico Maranhense (Sampaio x Maranhão)', 'sampaio-correa', 'maranhao-ac', 'MA', 'estadual'),
  ('Re-Pa', 'remo', 'paysandu', 'PA', 'nacional'),
  ('Clássico Nacional x Fast', 'nacional-am', 'fast-clube', 'AM', 'estadual'),
  ('Clássico Rio Branco x Galvez', 'rio-branco-ac', 'galvez', 'AC', 'estadual'),
  ('Clássico Capixaba (Rio Branco x Desportiva)', 'rio-branco-es', 'desportiva-ferroviaria', 'ES', 'estadual'),
  ('Clássico Capixaba (Rio Branco x Vitória-ES)', 'rio-branco-es', 'vitoria-es', 'ES', 'estadual'),
  ('Clássico Candango (Brasiliense x Gama)', 'brasiliense', 'gama', 'DF', 'estadual'),
  ('Clássico Mixto x Operário-VG', 'mixto', 'operario-vg', 'MT', 'estadual'),
  ('Clássico Cuiabá x Mixto', 'cuiaba', 'mixto', 'MT', 'estadual'),
  ('Clássico Operário x Comercial (MS)', 'operario-ms', 'comercial-ms', 'MS', 'estadual'),
  ('Clássico Piauiense (River x Flu-PI)', 'river-pi', 'fluminense-pi', 'PI', 'estadual'),
  ('Clássico Rondoniense (Porto Velho x Ji-Paraná)', 'porto-velho', 'ji-parana', 'RO', 'estadual'),
  ('Clássico Amapaense (Trem x Santos-AP)', 'trem', 'santos-ap', 'AP', 'estadual');

-- O clássico escolhido pelo time. Só set_team_classic grava (o admin não lê `teams`: usa team_classic).
alter table public.teams add column classic_id uuid references public.classics on delete set null;

create function public.set_team_classic(p_team uuid, p_classic uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_team_manager(p_team) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_classic is not null and not exists (select 1 from public.classics where id = p_classic) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform 1 from public.teams where id = p_team for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  update public.teams set classic_id = p_classic where id = p_team;
end $$;
revoke execute on function public.set_team_classic(uuid, uuid) from public, anon;
grant execute on function public.set_team_classic(uuid, uuid) to authenticated;

-- Leitura para o elenco e para o admin (que não lê `teams`).
create function public.team_classic(p_team uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select t.classic_id from public.teams t
   where t.id = p_team and (public.is_team_member(p_team) or public.is_admin());
$$;
revoke execute on function public.team_classic(uuid) from public, anon;
grant execute on function public.team_classic(uuid) to authenticated;

notify pgrst, 'reload schema';
