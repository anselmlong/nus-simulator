# Interiors: evidence and state

What shows the inside of each building, and what a visitor can enter. "Before" is the walk-in area under a roof measured with `node tools/survey-interiors.ts` on the model at 8d47474 (2026-12-28), using the app's own walking code. `node tools/check-interiors.ts` walks in through the doors listed in `tools/interiors.json` and back out.

Commons photos are by ZKang123 unless another name is given, CC BY-SA 4.0. NUS plans, tour pages and venue sheets are copyright NUS: they were looked at for layout and colour, and none is stored or used as a texture. People, portraits and faces on banners are left out.

## Opened from photos or plans

| Building | Evidence | Before | Now |
|---|---|---|---|
| COM2 Level 1 hall with Cool Spot | Cool Spot photos (`.audit/dossiers/soc/coolspot-01.jpg`, `coolspot-02-lt16-lt17.jpg`), School of Computing Level 1 plan (NUS), Business School walking tour PDF (NUS, 2025), OSM node 11210351494 | shut | portal, corner door, hall, stall |
| LT16, LT17 | walking tour PDF photos, School of Computing plan | shut | both, from the COM2 hall |
| COM3, The Terrace | School of Computing plan, walking tour PDF photo | open, guessed layout | relaid: stalls on an arc, skylight, booths; reached from COM2 and by the stairs |
| LT2 | Commons `NUS Lecture Theatre 2 20240409 145650`, `145653`, `145707` | shut | open |
| LT3 | Commons `NUS Lecture Theatre 3 20240315 092801` | shut | open, with the covered way under LT4 |
| LT7 | Commons `NUS Lecture Theatre 7 20240319 121453`, `121517`, `121552`, `121602` | shut | open |
| LT8 | `.audit/dossiers/fass/lt8-01.jpg` (Commons, 2008) | shut | open, through the AS5 passage |
| LT9 | Commons `NUS Lecture Theatre 9 20240319 174644` | shut | open |
| LT10 | `.audit/dossiers/fass/lt10-01.jpg` (Commons, 2024) | shut | open |
| Medicine+Science Library | Commons `Atrium of Medicine+Science Library`, NoPhysicist, 2023-07-20, CC BY-SA 4.0 | shut | atrium |
| BIZ1 Mochtar Riady Building | walking tour PDF photos of the atrium, The Spread, donor wall, BIZCareers door and entry stairs | 115 m2 of open portal, no way up | stairs, lobby, atrium |
| The Deck | `.audit/dossiers/fass/the-deck-01.jpg`, `-02`, `-04` | open | ceiling now stops the camera |

## Mapped footways opened through a building

No photo of these: the OSM way gives the line, and the finish is plain.

| Building | OSM way |
|---|---|
| UTown Residence North Tower | w438846905 |
| BIZ2 | w746945693 |
| MD11 | w1035571337 |
| Chinese Library | w438383146 |
| AS5 to LT8 | w1430299787, w1284673668 |
| NUH main building | w174886375 |

## Open before this pass

Walk-in area in m2: Education Resource Centre 9723, SDE4 5521, Stephen Riady Centre 4420, Central Library 3852, Yusof Ishak House 3158, AS8 2547, Frontier Phase 2 2177, Techno Edge 1978, SDE1 1965, E7 1613, E5 1382, LT27 826, E2 676, University Sports Centre 486, Lee Kong Chian Natural History Museum 451, Create 376, Ngee Ann Kongsi Auditorium 336, LT31 308, LT5 280, Block EA 276, SDE2 217, E8 195, Town Plaza 130.

Commons has newer interior photos to check some of them against: LT27 (2024-03-22, four), Block EA (2024-03-14), Yusof Ishak House canteen, cafe and Centre for Future-ready Graduates (2025), Central Library (2024), the museum (Jacklee, 2015).

## Evidence found, not built

| Building | Evidence | What stops it |
|---|---|---|
| LT4 | Commons `NUS Lecture Theatre 4 20240405 120041`, `120055` | no source gives its door |
| LT6 | Commons `NUS Lecture Theatre 6 20240314 154514` | door position unclear |
| LT7A | Commons `NUS Lecture Theatre 7A 20240314 093234`, `093248` | the footprint and door are unclear |
| Engineering Auditorium | Commons `NUS Engineering Auditorium 20240819 122232` | footways w1284884127 and w1284884128 end at two walls; which door leads in is unclear |
| Hon Sui Sen Memorial Library lobby | walking tour PDF photos | not started |
| BIZ2 lounge stairs, Bizad Club door | walking tour PDF photos | not started; photos show doors, not rooms |
| UTown Auditoriums 1 to 3, LT50 to LT53, SRC seminar rooms | venue PDFs (NUS); Commons photos of Auditorium 1 (2025-09-27) | not started; route from the lobby unknown |
| COM1 | School of Computing plans (NUS) | plan only, no photo |
| Shaw Foundation Alumni House | venue sheet (NUS) | not started |
| Yale-NUS library, foyer | Commons (2019) | room positions unknown |
| UCC | none of the foyer; footway w1007616284 stops at (-391.6, -531.7) and (-368.1, -574.3) | no photo |

## No usable interior photo found

COM4, SDE3, E1, E3, E4, EW1, AS1 to AS7 beyond the AS5 passage, S1 to S17 except the lecture theatres above, MD1 to MD11 beyond the MD11 passage, NUH, LT13, LT18, LT19, LT32 to LT34, the halls and residences, and the unnamed service blocks. Sources tried: `references/`, the dossiers, Commons categories, NUS pages, OSM `indoor` tags. KartaView has only road panoramas. Mapillary needs a login, and the admissions virtual tour is a viewer whose scenes a fetch cannot read; both were left alone.
