# utown-res: residential colleges, UTown Residence, NUS College (former Yale-NUS)

Conventions as in ../utown-core/DOSSIER.md. "View-only" = copyrighted page looked at, not saved.
"Rows" = window rows counted in a photo.

## Conflicts and naming to settle first
- **Cinnamon is called "Acacia Tower" in world.json** (OSM name; int_name "Cinnamon College"). NUS launched Acacia College in this complex in August 2025 (news.nus.edu.sg/acacia-college), and NUS College also uses a Cinnamon wing. Pick the label on purpose.
- **Yale-NUS towers and halls are unnamed in world.json.** Ids are matched below by position and by row count.
- **Yale-NUS heights use 4 m a storey.** Storey counts check out against photos. Metres do not have a source; residential floors are usually lower, so treat h as a likely overestimate, not as measured.
- All six college towers are stepped or two-slab forms. None is a plain box.

---

## 0. Read from the 2023 road views (supersedes the sections below where they differ)
KartaView photos, CC BY-SA 4.0, taken 2023-03-09 from a car roof about 2.4 m up. Camera is about 14 m ahead of the logged position along the logged heading, and headings read about 5 degrees high. Crops are in `.audit/realism/refs/<place>/`, one spot each in `campus/utown-res/spots.json`.

**CAPT** (1872620185, 1872620025, 1872620073, 1872624953, 1872619929). Off-white slab. Long faces: a white grid with a white pier every third bay, teal glass, a reddish-brown panel beside each window and brown metal hoods and slats. Open drop-off under the south-east corner. Signs: totem `College of / Alice & Peter Tan`, `8 COLLEGE AVENUE EAST`.
**RC4** (1872619577, 1872625433). Same tower type, handed. Totem `Residential / College 4`, `6 COLLEGE AVENUE EAST`.
**Tembusu** (1872624121, 1872624217, 1872624185, 1872623849, 1872624409). White boxes with grey heads, stone-coloured base walls with grey louvres, steps down to a lower court. Totem `Tembusu College` / `26, 28, 30` / `COLLEGE AVENUE EAST`. Board on the lawn: `NUS`, `Tembusu College`.
**Cinnamon / Acacia** (1872624377, 1872624601, 1872624633, 1872624761, 1872624809). Same grammar. Totem `Cinnamon College`; its numbers are partly illegible (perhaps `18, 20, 22`), then `COLLEGE AVENUE EAST`. NUS opened Acacia College in this wing in August 2025; no photo of an Acacia sign was found, so none is modelled. Directory by the bus stop: `Education Resource Centre / Tembusu College / Cinnamon College (USP) / Bus Stop / College Avenue East / College of Alice & Peter Tan / Residential College 4`.
**UTown Residence** (1872624185, 1872623417, 1872620793, 1872621145, 1872623801). Plain white, not cream: the 2020 photo was evening sun. The aerial shows both towers as slabs about 53 by 22 m lying east to west, not north to south. Faces are stacks of teal windows over 0.9 m deep white ledges, split by dark recesses. Bases, piers and the top band of the low wings are terracotta tile; shutters are dark; a flat dark canopy runs along the drive and a clear glass canopy on white arms marks the entrance. Sign `NUS`, orange, facing west.
**NUS College** (1872626137 to 1872627817). Off-white precast in warm light grey, not tan: raised piers, a double band at every floor, ribbed infill panels, grey metal hoods over windows, slatted louvres at the plant rooms. Two-bay gate through Cendana, sign on the left jamb `Cendana College` under a small college mark (illegible, lettered `NUS College`). Oculus: orange-red gridded ceiling with a square hole, slim white columns, a curved gallery hung with mesh, a round black pool. Saga road range stands on an arcade of round white columns hung with grey mesh. A wall by the way into Elm reads `10`.
**Looked and failed**: `*.nus.edu.sg` hosts and the Wikimedia API refused automated reading and were left alone. No open photo was found of the RC4 west end, the CAPT north face low down, the garden side of Cinnamon, the UTown Residence court, or the courts of Cendana, Elm and Saga.

---

## 1. Tembusu College and Cinnamon (Acacia Tower)
- **World**: Tembusu Tower w124230878 h 70 L 20; Tembusu hall (MPH) w124230875 L 4; learn lobe w124411297 L 2; dining w124236990 L 3. Acacia Tower w124542228 h 70 L 20; south learn lobe w124549211 L 2; USP Office w124543531 L 2; Chua Thian Poh Hall w124543532 h 17.5.
- **Storeys**: OSM 20. A USP page says Cinnamon has 21 floors and 600 rooms (read as a search quote). Difference is probably how the base is counted; not resolved. Architect: DP Architects.
- **Massing (utown-core/erc-04)**: each tower is two white slabs side by side, slid past each other, with a narrow recessed core between. From the south you see two flat white ends, one nearer and taller-looking. Both slabs stand on a white podium of about three storeys that spreads much wider than the tower.
- **Roof**: dark grey ribbed metal crown band wrapping each slab top, about 1.5 to 2 storeys high, flat top. Podium roofs are planted or grey (view-only aerial).

**Elevations**
- *South ends (erc-04)*: flat white wall. One vertical column of tall dark openings, and beside it a column of small tilted box bay windows. About 17 residential rows above the podium.
- *Long sides (erc-04, right-hand face)*: dense brick-bond pattern of tilted window boxes, each with a dark hood and dark side, shifted half a bay on alternate rows. This pattern is the building's identity; a plain window grid is wrong. Pairs of dark horizontal fins cross the face at roughly one third and two thirds of the height (view-only, DPA dusk photo).
- *Podium (view-only)*: white walls with tall slot windows at irregular spacing, grey-green glass, glazed link entrance.
- **Colours**: wall #B3B3A8 and crown #868A8B, both under heavy cloud; in sun the wall reads white.
- **Signage**: none seen. Unknown.
- **Best photo**: utown-core/erc-04, camera (-388,-943), eye 1.6 m, looking north-north-east. Tembusu is the near tower at right, Cinnamon the far one in the centre.
- **Confidence**: tower south and one long side high; podiums medium. **Unknown**: north sides, entrances, courts at ground, dining hall, learn lobes (no saved photo of any of them).

## 2. College of Alice and Peter Tan (CAPT) and Residential College 4 (RC4)
- **World**: CAPT tower w124543527 h 63 L 18; MPH w124543528 L 3; dining w124543529 L 4. RC4 Tower w124543999 h 63 L 18; MPH w124543998 L 3. Storeys from OSM only.
- **Evidence**: one copyrighted aerial, 900 px wide (legacy.yale-nus.edu.sg). **No ground photo and no open photo found.**
- **What the aerial shows**: two white slab towers. Short ends: white frame, central recessed dark slot of glazing or balconies, a column of windows on each side. Long sides: brown to bronze-dark grid, read as balconies or fins. Flat roof, parapet, white plant boxes. White three-storey podium buildings with grey metal roofs and planted courts.
- **Colours**: not sampled; source is too small.
- **Confidence**: low. **Unknown**: everything at eye level, signs, window type, balcony depth.

## 3. UTown Residence (North and South towers)
- **World**: North r7765113_0 h 98.7 L 25; South r7765114_0 h 96 L 24. AWP, 2011. 25 floors for the North Tower (repo override, citing Skyscraper Center, which also estimates about 86 m; that page refused automated reading here). **World heights are about 10 to 13 m above that estimate.**
- **Massing (utown-towers-02, utown-skyline-01, utown-core/create-01)**: two towers linked low down. Each has a dark grey frame that runs across the top and down one side as an upside-down L, standing proud of a paler tower behind. A lower wing of about eight or nine storeys joins them; it has an orange-ochre wall panel, visible at street level in utown-towers-02.
- **Roof**: flat, hidden by the frame; the frame oversails with a gap below it, so sky shows through at the corner.

**Elevations**
- *South Tower, west and south-west (utown-towers-02)*: at left, three stacks of projecting balconies or ledges, white, one per floor. Then a full-height blank beige wall. Then a recessed strip about four windows wide inside the grey frame, white slab lines at each floor with teal-tinted glass between.
- *North Tower, south-west (utown-towers-02, left)*: blank beige wall with a pair of narrow window columns near the top right and a wide grey roof overhang.
- *South (utown-skyline-01, create-01)*: dark frame round a dense grid, one horizontal white band per floor with dark vertical slots; white end wall on the east.
- **Colours**: frame #86817E, wall #CDB89D (both low warm sun, so true wall is a paler beige); frame #646B73 (evening, distant).
- **Signage**: "NUS", orange raised sans capitals, near the left end of the South Tower's top band, facing west (utown-towers-02). A second one on the south face is seen in distant views only.
- **Best photo**: utown-towers-02. Camera at the ERC west drop-off, about (-434,-1002), eye 1.6 m, looking east-south-east.
- **Confidence**: west and south high on form; north and east unknown. Atrium court between towers: text only.

## 4. NUS College, former Yale-NUS campus
Pelli Clarke Pelli with Forum Architects, 2015, 667,000 ft2. Residences keep the names Cendana, Elm and Saga.

| Part | World id | Centre | OSM storeys | Rows counted |
|---|---|---|---|---|
| Cendana, tall | w732229053, h 100 | (-436,-1285) | 25 | about 25 |
| Cendana, short | w732229054, h 52 | (-485,-1249) | 13 | 10 to 11 plus podium |
| Elm | w732229048, h 96 | (-449,-1099) | 24 | about 22 plus 2 |
| Saga, east | w732229040, h 84 | (-459,-1001) | 21 | about 18 plus 3 |
| Saga, west | w732229041, h 72 | (-511,-1000) | 18 | 14 to 15 plus 3 |
| West Core | w732229049 | (-492,-1164) | | 3 |
| East Core | w732229050 | (-423,-1205) | | 3 |
| Low blocks | w732229035, 037, 038, 039, 042 to 047, 051, 052 | | | about 3 |

Row counts were made on a view-only campus photo and agree with OSM.

**Towers (saga-01, elm-01, elm-02, cendana-01, facade-01)**
- Cream precast wall. Raised white pilasters and cornices make a tall grid; a thin cornice crosses every three storeys.
- Windows: paired casements, dark bronze frames, about two to three times taller than wide, each under a flat grey perforated metal hood that projects like a shelf. The hoods make the long sides look spiky.
- End walls (saga-01): ribbed cream panels, thin dark vertical pipes, one narrow column of windows, all still crossed by the three-storey cornices.
- Top: shoulders step in; the crown is a screen of tall pale translucent or fluted panels, lit at night.
- Sky gardens two to three storeys tall are stacked in a central slot, with planted balconies (Elm north side, Cendana).

**Low blocks (saga-01, campus-01, campus-02, westcore-02)**
- Three storeys. Same cream panels, white frame, moulded white bands above the ground floor, hooded windows.
- Open planted loggias two bays wide cut into the top floor.
- Deep sloping eaves, about 2 to 3 m, with orange-brown coffered timber-look soffit in long strips.
- Ground floor recessed; dark metal vertical-bar screens between posts in places.

**Cores and court (courtyard-01, westcore-01, westcore-02)**
- West and East Core: long three-storey halls with shallow dark grey standing-seam pitched roofs, ground colonnade with a terracotta floor, patterned metal screens.
- Oculus entrance: square roof sloping in to a square hole, on thin round columns, above a round black reflecting pool; curved two-storey link beside it.
- Green-tinted glass canopies over paths; pond, stepping stones, large retained trees.

- **Interiors**: library-01, hall-01. Low value for an exterior model.
- **Colours**: wall #F2EFDC (direct sun, saga-01), #CCBB9E (raking sun), #B6B7B1 (courtyard-01), #A7A7AD to #C3C4C9 (blue shade); frame #1A1B20; soffit #5C4335 (shade; reads orange-brown where lit); roof #81827D; terracotta floor #966651; glass canopy #80988B.
- **Signage**: none recorded in the saved photos. The Yale-NUS name has been retired, so do not letter it.
- **Best photos**: courtyard-01, camera (-445,-1097) on a high floor of Elm, looking north-north-west over both cores: use for roofs. saga-01, camera (-445,-1037), eye 1.6 m, looking south-west along a low block to the Saga tower.
- **Confidence**: materials and grid high; overall plan high; west side to Clementi Road low. **Unknown**: storey height, exact hood depth, crown height, new NUS College or Faculty of Law signs.

## 5. Named halls with no source
Tembusu dining and MPH, west learn lobe; Cinnamon south learn lobe, USP Office; Chua Thian Poh Hall; CAPT MPH and dining; RC4 MPH: no source beyond the small aerial.

---

## Sources

Every saved photo was viewed and downscaled from the page below. "Copyrighted free use" is the Commons tag for: any use, no conditions.

| File | URL | Licence | Author | Backs |
|---|---|---|---|---|
| utown-skyline-01 | https://commons.wikimedia.org/wiki/File:University_Town_Skyline_from_Northwest_Kent_Ridge_Campus,_National_University_of_Singapore,_February_2020.jpg | CC BY-SA 4.0 | Joshua Rommel Hayag Vargas | CREATE, UTR south, College Link bridge |
| utown-skyline-02 | https://commons.wikimedia.org/wiki/File:View_of_University_Town_from_Kent_Vale,_National_University_of_Singapore_-_20151219.jpg | CC BY-SA 4.0 | Smuconlaw | CREATE west, conservatory north-west |
| utown-towers-01 | https://commons.wikimedia.org/wiki/File:NUS_UTown_towers.jpg | CC BY-SA 4.0 | Shirokaito1412 | CREATE bars, roof solar and plant |
| utown-towers-02 | https://commons.wikimedia.org/wiki/File:University_Town,_National_University_of_Singapore,_February_2020_%282%29.jpg | CC BY-SA 4.0 | Joshua Rommel Hayag Vargas | UTR west, ERC west prow, CREATE north-west |
| yalenus-campus-01 | https://commons.wikimedia.org/wiki/File:Yale-NUS_College_Campus_-_Aug_2019.jpg | CC BY-SA 4.0 | Joshua Vargas | low blocks |
| yalenus-campus-02 | https://commons.wikimedia.org/wiki/File:Yale-NUS_College_Campus_Dusk.jpg | CC BY-SA 4.0 | Nick Allen | dusk, crown lighting |
| yalenus-cendana-01 | https://commons.wikimedia.org/wiki/File:Cendana_College,_Yale-NUS_College,_February_2020.jpg | CC BY-SA 4.0 | Joshua Rommel Hayag Vargas | Cendana tower |
| yalenus-courtyard-01 | https://commons.wikimedia.org/wiki/File:Central_Courtyard,_Yale-NUS_College,_February_2020.jpg | CC BY-SA 4.0 | Joshua Rommel Hayag Vargas | core roofs, court, canopies |
| yalenus-elm-01 | https://commons.wikimedia.org/wiki/File:Elm_College,_Yale-NUS_College,_February_2020.jpg | CC BY-SA 4.0 | Joshua Rommel Hayag Vargas | Elm tower |
| yalenus-elm-02 | https://commons.wikimedia.org/wiki/File:Yale-NUS_Elm_Residential_College_-_Sep_2019.jpg | CC BY-SA 4.0 | Joshua Vargas | Elm sky gardens |
| yalenus-facade-01 | https://commons.wikimedia.org/wiki/File:Yale-NUS_College_Facade_-_Aug_2019.jpg | CC BY-SA 4.0 | Joshua Vargas | facade grid |
| yalenus-hall-01 | https://commons.wikimedia.org/wiki/File:Yale-NUS_College_Performance_Hall_Foyer_-_Jul_2019.jpg | CC BY-SA 4.0 | Joshua Vargas | performance hall foyer, interior |
| yalenus-library-01 | https://commons.wikimedia.org/wiki/File:Yale-NUS_College_Library_-_Jul_2019.jpg | CC BY-SA 4.0 | Joshua Vargas | library interior |
| yalenus-saga-01 | https://commons.wikimedia.org/wiki/File:Saga_College,_Yale-NUS_College,_February_2020.jpg | CC BY-SA 4.0 | Joshua Rommel Hayag Vargas | Saga tower, low block, eaves |
| yalenus-westcore-01 | https://commons.wikimedia.org/wiki/File:West_Core_and_Courtyard,_Yale-NUS_College,_February_2020.jpg | CC BY-SA 4.0 | Joshua Rommel Hayag Vargas | West Core and court |
| yalenus-westcore-02 | https://commons.wikimedia.org/wiki/File:Yale-NUS_College_West_Core_-_Aug_2019.jpg | CC BY-SA 4.0 | Joshua Vargas | West Core |

View-only pages (copyright; nothing saved):

| URL | Backs |
|---|---|
| https://www.dpa.com.sg/projects/nus-university-town/ | Tembusu and Cinnamon dusk view, architect |
| https://legacy.yale-nus.edu.sg/stories/the-architecture | aerial (CAPT, RC4, podiums), tower row counts |
| https://www.architectmagazine.com/project-gallery/yale-nus-college_o | architect, area |
| https://www.archdaily.com/254921/ | early design views |
| https://news.nus.edu.sg/acacia-college/ | Acacia College naming |
| https://usp.nus.edu.sg/?p=4841 | 21 floors, 600 rooms (search quote only) |
| https://www.skyscrapercenter.com/building/nus-university-town-graduate-residences-north-tower/24011 | 25 floors, about 86 m (via repo override; page not readable here) |
| https://www.openstreetmap.org (ODbL, OpenStreetMap contributors) | ids, storeys, names |

---

## Modelling notes (implemented in `campus/utown-res/`)
- **UTown Residence**: storeys at 3.25 m over a 6.4 m base give about 86 m to the top of the roof frame, the Skyscraper Center estimate.
- **NUS College**: lowest floors 3.6 m, rooms 3.1 m. Tops, fitted to one aerial photo from the north-west: Cendana 99 and 57, Elm 87, Saga 83 and 61 m above sea level.
- **Naming**: buildings and signs say Cendana, Elm, Saga, Cinnamon; the retired Yale-NUS name is not lettered anywhere.
