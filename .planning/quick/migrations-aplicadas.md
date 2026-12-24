# Migrations aplicadas no Supabase fora de uma fase

- 2026-12-20, `20261225000000_cancelar_semanal.sql`: aplicada (o usuário respondeu "Aplicado").
- 2026-12-20, `20261226000000_varias_posicoes.sql`: aplicada. O bloco 1 de `varias-posicoes-verify.sql` deu TUDO CERTO, segundo o sinal "Aplicado" do usuário.
- `20270109000000_dinheiro_so_para_quem_administra.sql`: ainda não aplicada. Depois de colar, rode `.planning/quick/20270109-dinheiro-so-admins/verify.sql` (tem de dar TUDO CERTO).
