# Fase 10: pesquisa

Conferido em 2026-12-22. **Confirmado** = lido na documentação. **A provar** = o executor confere antes de depender.

## Limites do Supabase (confirmado)
| | Free | Pro (US$ 25/mês) |
|---|---|---|
| Armazenamento | 1 GB | 100 GB, depois US$ 0,0213/GB |
| Maior arquivo | 50 MB | 500 GB |
| Tráfego | 5 GB + 5 GB em cache | 250 GB + 250 GB em cache |

Fontes: https://supabase.com/pricing.md e https://supabase.com/docs/guides/storage/uploads/file-limits

**Estimativa:** foto + miniatura ocupam por volta de 0,5 MB; vídeo, até 50 MB. No Free cabem cerca de 1.800 fotos **ou** 18 vídeos no
máximo. O tráfego acaba antes: um vídeo de 50 MB visto por 15 pessoas gasta 750 MB. Por isso o vídeo nunca carrega sozinho
(`preload="none"`, só a miniatura). O plano atual do projeto não foi conferido; os padrões supõem Free.

## Armadilhas
1. **Apagar por SQL deixa arquivo órfão**, que continua ocupando espaço. Só a API do Storage apaga.
   https://supabase.com/docs/guides/storage/management/delete-objects
2. **`remove()` do Storage precisa de policy de select e de delete** no mesmo objeto.
3. **Policy de Storage com cast:** `(storage.foldername(name))[1]::uuid` quebra com nome fora do padrão, e o banco não garante a ordem
   do `and`. Use uma função que confere o formato por regex e devolve null.
4. **`active_uid()` não tem execute para `authenticated`**: dentro de policy vira 42501 (foi o bug da 20261229100000). Em policy, use
   `(select auth.uid())` com `is_team_member()`; `active_uid()` só dentro de função definer.
5. **Corrida no espaço:** dois envios juntos passariam do limite. `reserve_team_media` trava o time e depois `media_settings`.
6. **iPhone:** com `accept="image/jpeg,..."` o Safari costuma entregar HEIC como JPEG. A provar num iPhone real.
   Vídeo HEVC pode não tocar em navegador sem o codec: mostrar "Este aparelho não toca este vídeo" e o botão Baixar.
7. **Miniatura de vídeo no iOS** exige `muted`, `playsInline` e esperar `seeked`. Se falhar em 5 s, envie sem miniatura.
8. **Vídeo guarda a localização** do celular nos metadados, e o app não a remove. O aviso no envio precisa dizer isso.
9. **Compartilhar arquivo:** teste `navigator.canShare({ files })` antes. https://web.dev/articles/files/share-files
10. **Stub da prova local** (fase 7): `storage.objects` não tem a coluna `metadata jsonb`. Acrescente na cópia desta fase.

## Descartado
- Bucket público: qualquer pessoa com o endereço veria foto de outras pessoas, inclusive menores.
- `tus-js-client`: dependência nova para arquivos de no máximo 50 MB.
- ffmpeg no navegador: dezenas de MB e trava celular simples.
