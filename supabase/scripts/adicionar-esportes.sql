-- F-sports: adicionar esportes (com posições, vagas e habilidades) de uma vez.
-- Script reutilizável: cole inteiro no SQL Editor do Supabase e rode. Não é uma migration (não entra em supabase/migrations).
--
-- COMO USAR
--   1. Aplique antes a migration 20261216100000_quadras.sql (libera as quadras novas) e depois rode este script.
--   2. Para cadastrar outro esporte, edite só o bloco "DADOS" logo abaixo: copie uma linha entre parênteses,
--      troque os valores e lembre da vírgula entre as linhas (a última não leva vírgula). A parte de baixo nunca precisa mudar.
--   3. Pode rodar de novo à vontade. Esporte cuja chave já existe NÃO é alterado (nada é sobrescrito, nenhuma posição
--      ou habilidade é acrescentada); o resultado do final diz quais foram criados agora e quais já existiam.
--   4. Dado errado (vagas diferentes dos titulares, quadra desconhecida, habilidade repetida...) faz o script inteiro
--      falhar com uma mensagem em português, sem criar nada.
--   Esporte novo nasce completo e ativo: já aparece para quem cria time.
--
-- O QUE CADA COLUNA SIGNIFICA
--   chave        identificador do esporte: minúsculas sem acento, números e "_" (2 a 30). Nunca muda depois.
--   nome         como aparece no app (2 a 40 letras).
--   goleiro      true se o esporte tem goleiro (a vaga 1 é dele e conta como mais um titular).
--   formacao     só as linhas de linha, de trás para a frente, separadas por hífen (ex.: 4-4-2).
--   quadra       desenho do campinho: quadra, campo, society, volei, areia, basquete, handebol ou futebol_areia.
--   vagas        a posição sugerida de cada vaga, separadas por espaço, vaga 1 primeiro (goleiro, se houver; depois
--                coluna por coluna da formação, de cima para baixo). Tem de ter uma por titular.
--   posicoes     SIGLA=Nome separadas por vírgula (sigla de 2 a 4 letras maiúsculas). Toda sigla de "vagas" precisa estar aqui.
--   habilidades  SIGLA=Nome separadas por vírgula (de 1 a 12). A chave de cada uma é <esporte>_<nome sem acento>.

-- ───────── DADOS (edite aqui) ─────────
create or replace function pg_temp.dados_esportes()
returns table (ordem int, chave text, nome text, goleiro boolean, formacao text, quadra text, vagas text, posicoes text, habilidades text)
language sql as $dados$
  select row_number() over ()::int, v.* from (values
    ('futebol', 'Futebol de campo', true, '4-4-2', 'campo',
      'GOL LAT ZAG ZAG LAT MEI VOL VOL MEI ATA ATA',
      'GOL=Goleiro, LAT=Lateral, ZAG=Zagueiro, MEI=Meia, VOL=Volante, ATA=Atacante',
      'CHU=Chute, PAS=Passe, DRI=Drible, MAR=Marcação, VEL=Velocidade, FIS=Físico, GOL=Goleiro'),

    ('society', 'Futebol society', true, '2-3-1', 'society',
      'GOL ZAG ZAG ALA MEI ALA ATA',
      'GOL=Goleiro, ZAG=Zagueiro, ALA=Ala, MEI=Meia, ATA=Atacante',
      'CHU=Chute, PAS=Passe, DRI=Drible, MAR=Marcação, VEL=Velocidade, FIS=Físico, GOL=Goleiro'),

    ('futebol_areia', 'Futebol de areia', true, '1-2-1', 'futebol_areia',
      'GOL FIX ALA ALA PIV',
      'GOL=Goleiro, FIX=Fixo, ALA=Ala, PIV=Pivô',
      'CHU=Chute, PAS=Passe, DOM=Domínio de bola, MAR=Marcação, FOL=Fôlego, GOL=Goleiro'),

    ('volei', 'Vôlei', false, '3-3', 'volei',
      'PON LIB LEV OPO CEN PON',
      'PON=Ponteiro, LIB=Líbero, LEV=Levantador, OPO=Oposto, CEN=Central',
      'SAQ=Saque, REC=Recepção, ATA=Ataque, BLO=Bloqueio, DEF=Defesa, LEV=Levantamento'),

    ('volei_areia', 'Vôlei de areia', false, '1-1', 'areia',
      'DEF BLO',
      'DEF=Defensor, BLO=Bloqueador',
      'SAQ=Saque, REC=Recepção, ATA=Ataque, BLO=Bloqueio, DEF=Defesa, VIS=Visão de jogo'),

    ('futevolei', 'Futevôlei', false, '2', 'areia',
      'ESQ DIR',
      'ESQ=Esquerda, DIR=Direita',
      'SAQ=Saque, REC=Recepção, ATA=Ataque, DEF=Defesa, DOM=Domínio de bola, MOV=Movimentação'),

    ('basquete', 'Basquete', false, '1-2-2', 'basquete',
      'ARM ALA AAR ALP PIV',
      'ARM=Armador, ALA=Ala, AAR=Ala-armador, ALP=Ala-pivô, PIV=Pivô',
      'ARR=Arremesso, PAS=Passe, DRI=Drible, REB=Rebote, DEF=Defesa, VEL=Velocidade, FIS=Físico'),

    ('handebol', 'Handebol', true, '3-3', 'handebol',
      'GOL ARE CEN ARD PTE PIV PTD',
      'GOL=Goleiro, ARE=Armador esquerdo, CEN=Armador central, ARD=Armador direito, PTE=Ponta esquerda, PIV=Pivô, PTD=Ponta direita',
      'ARR=Arremesso, PAS=Passe, DRI=Drible, MAR=Marcação, VEL=Velocidade, FIS=Físico, GOL=Goleiro')

    -- Exemplo de mais um esporte (tire os "--" e ponha uma vírgula depois do parêntese da linha de cima):
    -- ('beach_tenis', 'Beach tênis', false, '1', 'areia',
    --   'DUP',
    --   'DUP=Dupla',
    --   'SAQ=Saque, VOL=Voleio, SMA=Smash, DEF=Defesa')
  ) as v (chave, nome, goleiro, formacao, quadra, vagas, posicoes, habilidades)
$dados$;

-- ───────── PARTE GENÉRICA (não precisa editar) ─────────
begin;

do $script$
declare
  d           record;
  p           record;
  v_def       text;
  v_aceitas   text[];
  v_chaves    text[] := '{}';
  v_skill_keys text[] := '{}';
  v_criados   text[] := '{}';
  v_titulares int;
  v_vagas     text[];
  v_psig      text[];
  v_pnome     text[];
  v_ssig      text[];
  v_snome     text[];
  v_skey      text[];
  v_slug      text;
  v_key       text;
  v_sort      int;
  v_n         int;
begin
  -- Quadras que o banco aceita agora (o check de sports.shape é a fonte; a migration das quadras amplia a lista).
  select pg_get_constraintdef(oid) into v_def
    from pg_constraint where conrelid = 'public.sports'::regclass and conname = 'sports_shape_check';
  select coalesce(array_agg(m[1]), '{}') into v_aceitas from regexp_matches(coalesce(v_def, ''), '''([a-z_]+)''', 'g') as m;

  for d in select * from pg_temp.dados_esportes() order by ordem loop
    -- ── conferir os dados (qualquer erro desfaz o script inteiro) ──
    if d.chave is null or d.chave !~ '^[a-z][a-z0-9_]{1,29}$' then
      raise exception 'Esporte "%": a chave precisa ter de 2 a 30 caracteres, começar com letra minúscula e usar só minúsculas sem acento, números e "_".', coalesce(d.chave, '');
    end if;
    if d.chave = any (v_chaves) then
      raise exception 'Esporte "%": a chave aparece mais de uma vez nos dados. Cada esporte precisa de uma chave diferente.', d.chave;
    end if;
    v_chaves := v_chaves || d.chave;

    if d.nome is null or char_length(btrim(d.nome)) not between 2 and 40 then
      raise exception 'Esporte "%": o nome precisa ter de 2 a 40 caracteres.', d.chave;
    end if;
    if d.goleiro is null then
      raise exception 'Esporte "%": diga se tem goleiro (true ou false).', d.chave;
    end if;
    if d.formacao is null or d.formacao !~ '^[1-6](-[1-6]){0,4}$' then
      raise exception 'Esporte "%": a formação "%" não vale. Use só as linhas de linha, de 1 a 6 jogadores cada, até 5 linhas, separadas por hífen. Ex.: 4-4-2.', d.chave, coalesce(d.formacao, '');
    end if;
    select sum(x::int) + (case when d.goleiro then 1 else 0 end) into v_titulares from unnest(string_to_array(d.formacao, '-')) as x;
    if v_titulares > 15 then
      raise exception 'Esporte "%": a formação % dá % titulares e o máximo é 15.', d.chave, d.formacao, v_titulares;
    end if;
    if d.quadra is null or not (d.quadra = any (v_aceitas)) then
      raise exception 'Esporte "%": a quadra "%" não existe. Quadras que o banco aceita agora: %. (As quadras novas só existem depois da migration 20261216100000_quadras.sql.)',
        d.chave, coalesce(d.quadra, ''), array_to_string(v_aceitas, ', ');
    end if;

    -- posições: SIGLA=Nome
    v_psig := '{}'; v_pnome := '{}';
    for p in
      select t.n, btrim(t.item) as item from regexp_split_to_table(coalesce(d.posicoes, ''), ',') with ordinality as t(item, n) order by t.n
    loop
      if strpos(p.item, '=') = 0 then
        raise exception 'Esporte "%": a posição "%" precisa ser escrita como SIGLA=Nome, ex.: GOL=Goleiro.', d.chave, p.item;
      end if;
      if btrim(split_part(p.item, '=', 1)) !~ '^[A-Z]{2,4}$' then
        raise exception 'Esporte "%": a sigla da posição "%" precisa ter de 2 a 4 letras maiúsculas, sem acento.', d.chave, p.item;
      end if;
      if char_length(btrim(substr(p.item, strpos(p.item, '=') + 1))) not between 2 and 30 then
        raise exception 'Esporte "%": o nome da posição "%" precisa ter de 2 a 30 caracteres.', d.chave, p.item;
      end if;
      if btrim(split_part(p.item, '=', 1)) = any (v_psig) then
        raise exception 'Esporte "%": a posição % aparece mais de uma vez.', d.chave, btrim(split_part(p.item, '=', 1));
      end if;
      v_psig := v_psig || btrim(split_part(p.item, '=', 1));
      v_pnome := v_pnome || btrim(substr(p.item, strpos(p.item, '=') + 1));
    end loop;
    if cardinality(v_psig) not between 1 and 12 then
      raise exception 'Esporte "%": cadastre de 1 a 12 posições (achei %).', d.chave, cardinality(v_psig);
    end if;

    -- vagas: uma posição sugerida por titular
    v_vagas := regexp_split_to_array(btrim(coalesce(d.vagas, '')), '\s+');
    if cardinality(v_vagas) <> v_titulares then
      raise exception 'Esporte "%": a formação % (%) tem % titulares, mas a lista de vagas tem % posições. Ponha uma posição para cada vaga.',
        d.chave, d.formacao, case when d.goleiro then 'com goleiro' else 'sem goleiro' end, v_titulares, cardinality(v_vagas);
    end if;
    for v_n in 1 .. cardinality(v_vagas) loop
      if not (v_vagas[v_n] = any (v_psig)) then
        raise exception 'Esporte "%": a vaga % pede a posição "%", que não está na lista de posições.', d.chave, v_n, v_vagas[v_n];
      end if;
    end loop;

    -- habilidades: SIGLA=Nome; a chave é <esporte>_<nome sem acento> e vale no banco inteiro
    v_ssig := '{}'; v_snome := '{}'; v_skey := '{}';
    for p in
      select t.n, btrim(t.item) as item from regexp_split_to_table(coalesce(d.habilidades, ''), ',') with ordinality as t(item, n) order by t.n
    loop
      if strpos(p.item, '=') = 0 then
        raise exception 'Esporte "%": a habilidade "%" precisa ser escrita como SIGLA=Nome, ex.: PAS=Passe.', d.chave, p.item;
      end if;
      if btrim(split_part(p.item, '=', 1)) !~ '^[A-Z]{2,4}$' then
        raise exception 'Esporte "%": a sigla da habilidade "%" precisa ter de 2 a 4 letras maiúsculas, sem acento.', d.chave, p.item;
      end if;
      if char_length(btrim(substr(p.item, strpos(p.item, '=') + 1))) not between 2 and 30 then
        raise exception 'Esporte "%": o nome da habilidade "%" precisa ter de 2 a 30 caracteres.', d.chave, p.item;
      end if;
      v_slug := btrim(
        regexp_replace(
          lower(translate(btrim(substr(p.item, strpos(p.item, '=') + 1)),
                          'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
                          'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn')),
          '[^a-z0-9]+', '_', 'g'),
        '_');
      v_key := regexp_replace(left(d.chave || '_' || v_slug, 40), '_+$', '');
      if v_slug = '' or v_key !~ '^[a-z][a-z0-9_]{1,39}$' then
        raise exception 'Esporte "%": o nome da habilidade "%" precisa ter letras ou números.', d.chave, p.item;
      end if;
      if v_key = any (v_skill_keys) then
        raise exception 'Esporte "%": a habilidade "%" gera a chave "%", que já está em uso nos dados (nome repetido). Troque o nome.', d.chave, p.item, v_key;
      end if;
      if btrim(split_part(p.item, '=', 1)) = any (v_ssig) then
        raise exception 'Esporte "%": a sigla de habilidade % aparece mais de uma vez.', d.chave, btrim(split_part(p.item, '=', 1));
      end if;
      v_skill_keys := v_skill_keys || v_key;
      v_ssig := v_ssig || btrim(split_part(p.item, '=', 1));
      v_snome := v_snome || btrim(substr(p.item, strpos(p.item, '=') + 1));
      v_skey := v_skey || v_key;
    end loop;
    if cardinality(v_skey) not between 1 and 12 then
      raise exception 'Esporte "%": cadastre de 1 a 12 habilidades (achei %).', d.chave, cardinality(v_skey);
    end if;

    -- ── esporte que já existe fica exatamente como está ──
    if exists (select 1 from public.sports where key = d.chave) then
      raise notice 'Esporte "%": já existia, não foi mexido.', d.chave;
      continue;
    end if;
    if exists (select 1 from public.skills where key = any (v_skey)) then
      raise exception 'Esporte "%": uma das habilidades gera uma chave que já existe em outro esporte (%). Troque o nome da habilidade.',
        d.chave, (select string_agg(key, ', ') from public.skills where key = any (v_skey));
    end if;

    -- ── criar o esporte completo e, no fim, ativar ──
    select coalesce(max(sort), 0) + 1 into v_sort from public.sports;
    insert into public.sports (key, label, sort, formation, has_goalkeeper, shape, active)
      values (d.chave, btrim(d.nome), v_sort, d.formacao, d.goleiro, d.quadra, false);  -- o gatilho cria as vagas 1..titulares
    insert into public.positions (sport, key, label, sort)
      select d.chave, s.sig, s.nome, s.n from unnest(v_psig, v_pnome) with ordinality as s(sig, nome, n);
    update public.sport_slots ss set position = v.pos
      from unnest(v_vagas) with ordinality as v(pos, slot) where ss.sport = d.chave and ss.slot = v.slot;
    get diagnostics v_n = row_count;
    if v_n <> v_titulares then
      raise exception 'Esporte "%": esperava % vagas criadas e achei %.', d.chave, v_titulares, v_n;
    end if;
    insert into public.skills (key, sport, label, short, sort)
      select s.k, d.chave, s.nome, s.sig, s.n from unnest(v_skey, v_snome, v_ssig) with ordinality as s(k, nome, sig, n);
    update public.sports set active = true where key = d.chave;

    v_criados := v_criados || d.chave;
    raise notice 'Esporte "%": criado (% titulares, % posições, % habilidades).', d.chave, v_titulares, cardinality(v_psig), cardinality(v_skey);
  end loop;

  -- Guarda quais foram criados agora para o resultado do final.
  perform set_config('esportes_script.criados', array_to_string(v_criados, ','), false);
end
$script$;

commit;

-- ───────── RESULTADO ─────────
select d.chave as esporte,
       s.label as nome,
       case when d.chave = any (string_to_array(coalesce(current_setting('esportes_script.criados', true), ''), ','))
            then 'criado agora' else 'já existia, não foi mexido' end as situacao,
       s.starters as titulares,
       (select count(*)::int from public.positions p where p.sport = d.chave) as posicoes,
       (select count(*)::int from public.skills k where k.sport = d.chave) as habilidades,
       s.shape as quadra,
       s.active as ativo
  from pg_temp.dados_esportes() d
  left join public.sports s on s.key = d.chave
 order by d.ordem;
