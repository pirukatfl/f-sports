# Fase 10: conferência no celular (depois de aplicar a migration)
Nada disto foi testado num navegador nem num Supabase de verdade.

1. Abrir o time → "Fotos do time". Enviar uma foto da câmera: aparece no álbum, no jogo certo.
2. Enviar 3 fotos e um vídeo curto de uma vez: cada um mostra o progresso.
3. Vídeo acima de 50 MB ou de 60 s: recusado antes de enviar, com o motivo.
4. iPhone: foto HEIC e vídeo gravado na câmera. O vídeo toca num Android?
5. Abrir um item → "Compartilhar" → "Compartilhar agora" → escolher o Instagram.
6. Editar a legenda. Apagar um item e conferir em Supabase → Storage → team-media que o arquivo sumiu.
7. Com uma conta de fora do time, abrir o endereço `/times/<id>/fotos`: não encontra.
8. `/admin/midia` mostra o uso; a aba Fotos do time deixa apagar.
9. Movimento reduzido ligado e uso só com teclado.
