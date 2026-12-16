# Quick: botão "Salvar recorrência" e notas abertas para o dono e os administradores do time

**User (2026-12-16):** "quando eu seleciono o dia da semana pra ter o jogo recorrente, o botão não deveria ter o texto que tem hoje, deveria ser salvar recorrência por exemplo, e no card notas abertas no time, não deve aparcer que só o admin do app ve, deve aparecer que o dono e administradores veem as notas, e deve funcionar assim, se estiver marcado, o dono do time e os administradores vem as notas."

## Decisões

- **Botão:** com "Repetir toda semana" marcado, o botão do formulário do jogo diz "Salvar recorrência" (abrindo ou editando); "Salvando…" enquanto envia. Sem recorrência, segue "Abrir jogo" / "Salvar jogo".
- **D-15 muda de sentido.** `teams.ratings_visible` ligado = o dono e os administradores do time (`is_team_manager`) veem quem deu cada nota a cada jogador do time, com os valores (só leitura, como a aba Notas do admin, sem apagar). Jogador comum deixa de ver quem o avaliou. Desligado = só as médias para o time; o admin do app sempre vê tudo. Quem liga e desliga continua sendo o dono ou o admin.
- **Banco (migration `20261221000000_notas_gestores.sql`):** `team_player_ratings(p_team, p_rated)` (mesmo formato de `admin_player_ratings`; nada se o time está fechado, se quem chama não é `is_team_manager`, ou se `p_rated` não é do time). `my_team_ratings` passa a devolver 0 linhas sempre (o app novo não a chama; o deploy antigo não quebra enquanto a migration não roda) e sai em uma limpeza futura.
- **Tela:** `/times/[id]/notas` vira "Notas do time": só para quem administra o time com as notas abertas (outros veem o texto de fechado/sem acesso). Lista o elenco; `?jogador=<id>` abre quem deu as notas para aquela pessoa (`receivedList`). O botão para a página aparece no time só para o dono e os administradores do time, com as notas abertas.
- **Textos:** cartão, pergunta, ajuda, toasts, aviso de `/avaliar` (`raterNotice`) e ajuda da aba Notas do admin passam a dizer "o dono e os administradores do time". Nenhum texto diz "só o administrador do app".

## Verificação

Testes (ratings e game), typecheck, build; migration aplicada num Postgres temporário sobre as anteriores. Commit na main e push. O usuário cola a migration.
