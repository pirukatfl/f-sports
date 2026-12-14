# Quick: quadras por esporte e script de esportes

**User (2026-12-14):** "crie um script para adicionar outros esportes e tambem quadras para esses esportes, por exemplo, se for futsal, um campo azul escuro, se for volei de areia uma quadra da cor de areia, se for futebol de campo, quadra verde assim por diante"

Bigger player circles are done by another thread. Do not change the size of `.spot`, `.dot` or `.name`, and do not touch `LineupBoard.tsx`, `perfil/page.tsx`, `times/page.tsx` or `times/[id]/page.tsx`.

## Courts (`sports.shape`)

Existing values keep their meaning: `quadra` is the futsal court, `campo` the football pitch.

| shape | Name in /admin | Surface | Markings |
|---|---|---|---|
| quadra | Quadra de futsal | dark blue | half line, circle, goal areas |
| campo | Campo de futebol | green | as today |
| society | Campo society | lighter green, synthetic | half line, circle, boxes |
| volei | Quadra de vôlei | orange/clay court | net, attack lines |
| areia | Quadra de areia (vôlei) | sand | net, no attack lines |
| basquete | Quadra de basquete | wood | half line, circle, keys, three-point arcs |
| handebol | Quadra de handebol | a blue or teal clearly different from futsal | half line, 6 m arcs, dashed 9 m arcs |
| futebol_areia | Campo de areia (futebol) | sand | goals, half line, no boxes |

- Net sports: with one team on screen the court is that team's half, so the net is on the right edge. With two teams (`teams.away` not null) the net is in the middle.
- One source of truth: a typed list of shapes with their names in a pure module, used by the parser, `sportConfig`, the admin forms and `Pitch`. An unknown value must not break a team page: draw it as `quadra`.
- Colors as CSS variables per shape (`--pitch`, `--pitch-line`). Lines, empty spots and their text ("vago", position hint) need at least 4.5:1 against the surface. Sand and wood need dark lines. Red (Time A) and blue (Time B) players must stand out on every surface, futsal blue included.
- Own drawing with CSS only. No images, no dependencies.

## Admin

- `/admin/esportes/[key]`: the "Desenho" choice becomes a select with the eight names and the live preview.
- New sport form: the same select, starting at `quadra`.
- The server validates the value.

## Database: two files, applied by the user

1. `supabase/migrations/20261216100000_quadras.sql`: in one transaction, replace the check of `sports.shape` with the eight values. Find the constraint's real name on a local database. Nothing else changes; futsal stays `quadra` and turns blue through CSS.
2. `supabase/scripts/adicionar-esportes.sql`: reusable script, in one transaction, for the SQL Editor. Data first in an easy-to-edit block with a short pt-BR explanation and a commented example of one more sport; the generic part below never needs editing.
   - A sport whose key already exists is left exactly as it is (nothing overwritten, no positions or skills added), and the script says so.
   - Safe to run again. It fails as a whole on wrong data (number of slot suggestions different from starters, unknown court, repeated skill key) with a readable pt-BR message.
   - New sports are created complete and active.
   - Ends with a select listing each sport of the block with: created now or already there, starters, positions, skills.

| key | Name | GK | Formation | Court | Slot suggestions |
|---|---|---|---|---|---|
| futebol | Futebol de campo | yes | 4-4-2 | campo | GOL, LAT ZAG ZAG LAT, MEI VOL VOL MEI, ATA ATA |
| society | Futebol society | yes | 2-3-1 | society | GOL, ZAG ZAG, ALA MEI ALA, ATA |
| futebol_areia | Futebol de areia | yes | 1-2-1 | futebol_areia | GOL, FIX, ALA ALA, PIV |
| volei | Vôlei | no | 3-3 | volei | PON LIB LEV, OPO CEN PON |
| volei_areia | Vôlei de areia | no | 1-1 | areia | DEF, BLO |
| futevolei | Futevôlei | no | 2 | areia | ESQ DIR |
| basquete | Basquete | no | 1-2-2 | basquete | ARM, ALA AAR, ALP PIV |
| handebol | Handebol | yes | 3-3 | handebol | GOL, ARE CEN ARD, PTE PIV PTD |

- Positions: the ones above with their names in Portuguese. Skills: 6 or 7 per sport, pt-BR, the goalkeeper one only where there is a goalkeeper. Keys are `<sport>_<skill>` and follow the checks.
- The sports may already exist in the user's database under these keys (created in /admin): that is the "left as it is" case.

## Order of delivery

App code must work before the migration (only `quadra` and `campo` in the database) and after. The code goes to main first, then the user applies 1 and then 2. Before the migration, choosing a new court in /admin is refused by the database: show a clear error, not a crash.

## Checks

- Unit tests for the shape list and parser; existing tests stay green.
- Local Postgres: all migrations, then the new one, then the script twice, then with a sport that already exists, then with wrong data. Create a team in each new sport and check slots, positions and ratings.
- Screens at 360px and 1280px: each court with one team, two teams and empty spots. Record measured contrast.
