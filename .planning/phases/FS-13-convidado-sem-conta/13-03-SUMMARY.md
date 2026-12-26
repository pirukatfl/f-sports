# 13-03: página pública do convidado

Feito: `/j/[token]` com confirmar, ver a situação, desistir e levar mais uma pessoa; prévia do link sem nomes; `/privacidade`.
Conferido num banco local: entra, recarrega, desiste, funciona sem JavaScript e o HTML não traz nome do elenco.

Desvios: `referrer: 'same-origin'` no lugar de `no-referrer` (com `no-referrer` o envio sem JavaScript sai sem origem e o Next
recusa; a mesma correção foi feita em `/convite/[token]`). Sem peças de movimento novas: só `cascade` e as listas que já existem.
