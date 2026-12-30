# How to model a part of the campus

`node bake/main.ts` turns `data/world.json` and every module under `campus/` into the tiles in `public/campus/`. The browser only fetches, decodes and draws them. This page is the contract for adding or changing buildings.

## Files

| Path | What goes there |
| --- | --- |
| `campus/<area>/<building>.ts` | One building or tight group: `export default defineBuilding({...})` |
| `campus/<area>/area.ts` | `export const specs`: a facade recipe, height or roof for buildings that need no modelling |
| `campus/<area>/spots.json` | Camera spots for the comparison shots: `[{"id", "pos", "look", "photo"}]` |
| `docs/sources/<area>.md` | What each photo, page or drawing shows, with its URL and licence |

The baker finds modules by listing `campus/`, so there is no registry. Two modules that claim one building id fail the bake.

## Coordinates and sizes

- Metres. `x` is east, `z` is south, `y` is up. The origin is lat 1.2966, lon 103.7764.
- `site.def(id)` returns the surveyed footprint. `site.ground(x, z)` returns the ground height. Seat a building on its **lowest** ground and count storeys from there.
- `clean(ring)` before using a footprint. The outward normal of edge a to b is then `(dz, -dx)`.

## Roads through buildings

- A road that runs through or under a building at ground level carries `passage`, its headroom in metres. `bake/carve.ts` cuts the opening after the buildings are drawn, so a module need not leave a gap.
- OSM `tunnel=building_passage` and `covered=yes` ways get it by themselves. Add or correct one, with its photo, under `passages` in `scripts/data/road_overrides.json`. Set `"built": true` there if the module draws the opening.
- `node tools/audit-roads.ts x,z,radius -v` lists the walls and columns that stand on a carriageway, with the line of code that put them there. Run it after placing a building beside a road.

## Sources

- `sources` lists the evidence behind the shape. `guesses` lists everything a source does not back. Both are required, and an honest `guesses` list is part of the work.
- Never invent a detail. If nothing shows the back of a building, repeat the visible facade in its plain form and list that as a guess.
- Correct a wrong surveyed height or footprint through `scripts/data/*.json` and `scripts/enrich_world.py`, or in the module with its source. Never edit `data/world.json` by hand.

## Detail and cost

- Every part takes a `reach`: `near` (about 160 m), `mid` (400 m), `far` (1 km) or `always`. Railings, mullions and furniture are `near`. Anything that shapes the silhouette is `always`.
- One building costs no draw calls, because each tile's solids are one draw. It does cost triangles. Keep a large building under about 40,000 triangles at full detail, and a typical block under 15,000.
- Use the existing surfaces in `shared/materials.ts`. There are no textures on buildings.

## Weather and planting come for free

- Walls are streaked from the top edge of each face you draw and darkened near the ground (`WEATHER` in `shared/format.ts`). Draw a sill, spandrel or parapet as its own face and rain runs from it. Do not paint stains. Anything with a `floor` or ceiling above it stays clean.
- Trees and beds are planted against bare lawn walls by `bake/planting.ts`. `paving`, `floor` and `clearTrees` keep them off; letters drawn with `text` stay visible.

## Look at the result

```sh
node tools/peek.ts out.png px,py,pz lx,ly,lz 57     # geometry only, no browser, about 10 s
tools/shoot.sh x,z,radius spot-a,spot-b out_dir     # rebake that box and photograph spots in the real app
npm run typecheck
```

Pick camera spots that match a photo, then put the photo and the shot side by side:
`python3 tools/capture/sheet.py OUT.jpg DIR,DIR [ids]`.
