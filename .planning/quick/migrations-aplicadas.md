# Migrations aplicadas no Supabase fora de uma fase

- 2026-12-20, `20261225000000_cancelar_semanal.sql`: aplicada (o usuário respondeu "Aplicado").
- 2026-12-20, `20261226000000_varias_posicoes.sql`: aplicada. O bloco 1 de `varias-posicoes-verify.sql` deu TUDO CERTO, segundo o sinal "Aplicado" do usuário.
- `20270109000000_dinheiro_so_para_quem_administra.sql`: ainda não aplicada. Depois de colar, rode `.planning/quick/20270109-dinheiro-so-admins/verify.sql` (tem de dar TUDO CERTO).
- `20270110000000_pix_visivel_ao_time.sql`: ainda não aplicada. Depois de colar, rode `.planning/quick/20270110-pix-visivel-ao-time-verify.sql` (TUDO CERTO). Ordem: a 20270109000000 (PR 79) e esta são independentes.
- `20270111000000_encerrar_cobranca_do_jogo.sql`: ainda não aplicada. Depois de colar, rode `.planning/quick/20270111-encerrar-cobranca/verify.sql` (TUDO CERTO).
