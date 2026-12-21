-- Escudos em PNG (500x500) para Mirassol e Remo: o endereço do escudo passa a aceitar .png além de .svg.
alter table public.clubs drop constraint clubs_crest_url_check;
alter table public.clubs add constraint clubs_crest_url_check
  check (crest_url is null or (char_length(crest_url) <= 200 and crest_url ~ '^(/escudos/[a-z0-9-]+\.(svg|png)|https://[^\s]+)$'));
update public.clubs set crest_url = '/escudos/' || key || '.png' where key in ('mirassol', 'remo');
