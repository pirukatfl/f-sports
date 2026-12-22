# 10-01: resumo
- Migration `20270101000000_fotos_e_videos.sql`, `10-verify.sql` e prova em `prova/t-midia.mjs` (76 conferências, PostgreSQL 16 local com stub do Supabase).
- Diferenças do plano: leitura de arquivo por `media_can_read` (mais estrita que "membro do time"); `media_path_id` no lugar de `media_path_team`;
  `p_bytes` é o tamanho do arquivo principal; miniatura limitada a 1 MB.
- `10-verify.sql` ignora dois apontamentos antigos do verify da fase 7 (`team_overall` e a coluna `club_id`), que são de fases posteriores e intencionais.
- Limite conhecido: um endereço de envio já assinado (2 h) ainda aceita o arquivo depois de o item ser apagado; ele ficaria sem registro.
- Falta o usuário aplicar no Supabase (10-03).
