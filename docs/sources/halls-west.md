# Halls West Area Additions (`halls-west`)

Supplemental site geometry, OSM mappings, camera solves, and web sources for `campus/halls-west/`
(companion to the shared dossier [halls.md](halls.md)).

## OSM & Site Geometry Resolutions

1. **Kent Ridge Hall ochre entrance/admin block (`w627395978` + `w455250293` Blk A)** — resolves `docs/BACKLOG.md` open item:
   - `w627395978` (`c = -207.1, 539.4`, front edge `e2`: `[-204.7, 522.6] -> [-173.8, 536.1]`, outward normal `(0.40, -0.92)` facing Heng Mui Keng Terrace) sits immediately west of `w455250293` (`Blk A`, `[-164.9, 535.5]`) across a ~4 m corridor gap.
   - Standing on the entrance driveway north of Blk A (`x ≈ -171, z ≈ 509`) looking SSW (`krh-01.jpg`): Block A (`KR-A`) is on the left, the east corner of `w627395978` is the 4-storey mustard-ochre entrance cube (`#B38A4B`) with rooftop angled steel pergola, and the sweeping curved-edge metallic-grey & glass porte-cochère projects westward across the red-brick drop-off bay in front of the rest of `w627395978` (MPH/dining wing).
2. **Raffles Hall Block 1 (`w241265458`) entrance porte-cochère & 4-bay sawtooth Dining Hall**:
   - The `11.2 × 11.2 m` projecting bay on the uphill ENE face (`e2..e4`: `[-269.0, -383.4] -> [-264.3, -373.2]`, `g ≈ 19.3–19.9 m`, facing Kent Ridge Crescent service driveway `w241265466`) matches the white concrete `RAFFLES HALL` porte-cochère (`raffles-01.jpg`) stepping down into the lower hall (`g ≈ 15.0–16.5 m`).
   - The SE wing (`[-250.8, -342.9]`, `[-276.2, -330.7]`, `[-289.1, -360.8]`, `[-260.4, -364.2]`, `28 × 26 m`) drops from `g ≈ 18.5 m` (ENE) to `g ≈ 16.2 m` (WSW), matching the lower-ground floor beneath the cantilevered Level 2 dining balcony and 4-bay sawtooth terracotta roof with glazed triangular clerestories (`raffles-dining-01.jpg`).
3. **Kuok Foundation House (`w241265457`) orientation**:
   - `kuok-01.jpg` shows YST Conservatory (`-418, -632`) to the far left of Kuok (`-308, -414`) and Raffles Hall roofs in the right foreground, confirming a camera SE of Raffles Hall (~`-235, 34, -322`) looking NW across the three linked 8-storey towers (SW wing, central spine + taller stair turret, NE wing) with independent terracotta-red hipped clay-tile roofs.
4. **Temasek Hall A-frame entrance (`w142221851`) hillside drop**:
   - Terrain across `w142221851` drops 9.4 m from the north roundabout (`e0`: `[-574.4, 411.0] -> [-557.0, 403.6]`, `g ≈ 17.1–18.3 m`) to the south rear (`[-568.3, 465.3]`, `g ≈ 8.9 m`). The asymmetric A-frame gable rises ~13 m above the roundabout datum (`yBase = 17.1 m`) while the rear communal wing steps down to `g.min` with a grounded hillside plinth.
5. **Eusoff Hall courtyard walkways (`w142219256`, `w142219257`)**:
   - OSM tags `w142219256` and `w142219257` as `covered` across the central lawn, whereas `eusoff-03.jpg` shows an open-air elevated curved red-quarry-tile ramp with bright 3-bar teal-green tubular railings. `campus/halls-west/eusoff.ts` claims both via `replacesRoads` and models the open-air curved ramp directly.
6. **Area boundary note (RVRC)**:
   - `halls-west.json` includes RVRC Blocks A–E (`w427077073/81/76/83/84`) by distance, while Ridge View Annex and Ridge View Tower belong to `halls-east.json`. Per area brief rules, RVRC is left to `halls-east` to avoid duplicate module/spec ID collisions.

## Additional Web Sources (Surrounding Named Buildings in `area.ts`)

| URL | Facts backed |
|---|---|
| https://www.iss.nus.edu.sg/ | Institute of Systems Science (`r4548824_0`, 25 Heng Mui Keng Terrace): modern white/off-white exterior with full-height clear glass windows |
| https://theridge.sg/ | Supper Stretch (`w455239345`, `w1152988247`–`w1152988253`, 16 Clementi Rd / Pasir Panjang Rd): 2-storey varied commercial shophouses with terracotta clay-tile pitched roofs |
| https://en.wikipedia.org/wiki/Masjid_Hussain_Sulaiman | Masjid Hussain Sulaiman (`w743796829`, 394 Pasir Panjang Rd, "Green Mosque"): green-painted exterior walls, pitched roof with central dome |
| https://sheares.nus.edu.sg/ & https://nussu.net/ | Sheares Hall (`w455250294`, `w627395979`, `w455250299`, `w455250300`, `w639080232`, `w627395974`, 20 Heng Mui Keng Terrace): open-air corridors, neutral cream/beige institutional facades, central dining hall, signature warm orange accents |
