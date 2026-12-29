# Streets: what the road audit of 28 December 2026 used

Photos are KartaView 360-degree panoramas, CC BY-SA 4.0. `python3 scripts/kartaview.py band <id> out.jpg` saves one. Lines and tags are OpenStreetMap, (c) OpenStreetMap contributors, ODbL. `scripts/fetch_osm_passages.py` fetches the tunnel, covered, layer and height tags into `scripts/data/passages.json`.

`tools/audit-roads.ts` drives every carriageway of the baked campus and lists the ones that are not built, run into a wall or climb too steeply.

## Roads that run through or under buildings

| Place (x, z) | Photo, date | What it shows | Where it is used |
| --- | --- | --- | --- |
| Create Way under the College Link junction (-240, -760) | 1872629769, 1872629881, 2023-03-09 | Road passes under a flat junction slab, round columns beside the lanes, planting on part of the south side, both ends open | `campus/utown/plaza.ts` |
| Estate Office Drive under College Link (-222, -546) | 1872639481, 1872639673, 2023-03-09 | One wide girder overhead, planted edge beam, 4.5 m limit sign, car park below | `campus/utown/link.ts` |
| Conservatory Drive (-349, -568) | 1872633385, 1872643385, 2023-03-09 | Passes under the white block, paved in setts | `scripts/data/road_overrides.json` passages |
| Research Link under COM3 (-157, 184) | 1872803365, 1872803785, 2023-03-09 | Passes under the building, 4.5 m limit sign | passages |
| PGPR lower road (699, 569) | 1875950953, 1875950665, 2023-03-29 | Passes under the blocks, 4.5 m limit | passages |
| Heng Mui Keng Terrace drive (150, 622) | 1875928777, 2023-03-29 | Drive runs through the ground floor | passages |
| Science Drive 2 between S14 and S15 (394, -50) | 1857580345, 1857580745, 2022-07-15 | Clear two-lane road under steel-deck links, S15's blank end wall on the east, 4.5 and 4.0 m signs | passages, `campus/science/s14-s15.ts` |
| Science Drive 4, S1A and S12 (235, 40) | 1872848067, 1872650057, 2023-03-09 | Road and car park mouth under the buildings | passages |
| Architecture Drive at SDE4 (-645, -33) | 1872676713, 2023-03-09 | Two lanes, tall plain concrete retaining wall on the north, beam overhead | passages, `campus/cde/sde4.ts` |
| E5 drop-off (-493, -164) | 1872656985, 1872656905, 2023-03-09 | Turning circle under a coffered porch | passages |
| Alumni House drop-off (-326, 347) | 1872867401, 1875889513, 2023-03-09 | Drive open under the upper floors, on columns | passages |
| The Deck loading bay (-466, 225) | 1872790921, 2023-03-09 | Open bay between The Deck and AS4 | passages |
| COM3 car park mouth (-195, 227) | 1872804905, 2023-03-09 | Opening under the green terrace | passages |
| E6 basement car park | 1872665353, 2023-03-09 | Ramp into the basement | passages |
| Business Link through BIZ2 (-137, 364) | 1872812633, 2023-03-09 | Two-lane portal | already drawn by `campus/soc-biz/biz2.ts` |

## Roadside parts

| Place (x, z) | Photo, date | What it shows |
| --- | --- | --- |
| College Link, south end (-222, -480) | pair sv-nw 04, 2023 | Meets Kent Ridge Crescent at grade between white parapets with rails |
| Arts Link at AS7 (-620, 245) | 1872788713, 1872788985, 2023-03-09 | Straight road with parking on both sides, porch columns beside the kerb |
| Stephen Riady Centre drop-off (-483, -872) | 1872628681, 2023-03-09 | Clear loop round a planted island, stairs behind it |
| Lane between the Stephen Riady Centre and Town Plaza (-370, -820) | 1872629481, 2023-03-09 | Red paved lane with planting on both sides |
| College Avenue West at the sports halls (-518, -940) | 1872628441, 2023-03-09 | Footpath and grass strip between road and wall |
| ERC arrival (-430, -1010) | 1872627817, 2023-03-09 | Level paved circle round one tree, curved canopy |
| Conservatory Drive beside YST (-353, -620) | 1872643225, 2023-03-09 | Two marked lanes, service doors in the wall, no covered walk |
| Kent Ridge Road reservoir (244, 225) | 1872727161, 2023-03-09 | Plain white tank on a bank behind a rubble-stone wall |
| Kent Ridge Wing link (832, 325) | 1857440537, 2022-07-07 | Two-storey enclosed glass link over the drop-off road |
| E6 canopy (-405, -300) | 1872664425, 2023-03-09 | Canopy over a brick-paved bay, off the through road |
