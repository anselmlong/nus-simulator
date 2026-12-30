# Medicine, NUH & Kent Ridge MRT Dossier (`medicine`)

World coordinate convention: `x` = east, `z` = south (metres from origin `lat 1.2966, lon 103.7764`). Photos in this directory are all open-licensed (`<= 1600 px`, `<= 350 KB`).

**Key corrections vs current repo (`building_overrides.json` / `world.json`):**
1. **MD1 (Tahir Foundation Building)**: `building_overrides.json` misread `md1-01.jpg` — the dark blue glass building with white wrapping frame bands on the right is **S9 (Science)** (signed `S9` / `Science`), while **MD1** is the vertical-white-fin tower on the **left** (signed `TAHIR FOUNDATION BUILDING` / `MD1`).
2. **MD11 vs DSO @ Kent Ridge**: `building_overrides.json` attributed the porthole-window tower and silver cylinder in `md11-01.jpg` to MD11; `medicine-md-02.jpg` and `medicine-entrance-e-01.jpg` prove that porthole + silver-cylinder tower is **DSO @ Kent Ridge** (`w141910272`, bearing the `DSO` logo) standing immediately behind MD11 and MD10.
3. **Old MD6 Medical Library (`references/medicine-md/ref_02.jpg`)**: demolished c. 2008 to build the 15-storey MD6 Centre for Translational Medicine (opened 2012); Medical Library later merged into **Medicine+Science Library** (`w141913116`, opened 2023 in the former Dentistry building).
4. **NUH Main Building**: extensively over-clad since the 2006 photo — white composite panel grid + crimson-red angular Lobby F porte-cochère (`nuh-main-01..03.jpg`).

---

## 1. Kent Ridge MRT Station (CC24) & Exits

- **world.json id(s) and name**:
  - Exit A / Lower Kent Ridge Rd canopies: `w173224989` (unnamed, 40.6 × 70.3 m, lv 1 / 3.5 m, in `open_roofs.json`, c = `899.9, 228.1`, DTM ~19.6 m) and `w231917878` (unnamed, 58.4 × 78.9 m, lv 1 / 3.5 m, in `open_roofs.json`, c = `917.3, 185.2`); station concourse & platforms are underground (`layer < 0`).
  - Exit B (South Buona Vista Rd, beside bus stop 15139): `w167631174` (unnamed, 35.6 × 34.5 m, lv 4 / 16.0 m in `world.json`, c = `939.7, 457.9`, DTM ~35.2 m; rebuilt as 1-storey escalator enclosure in landmark code).
  - Storeys & height: Exit A pavilion is 1 storey above grade (~4.2–5.0 m to roof ridge, scaled from ~2.2 m headroom under sign & 1.7 m pedestrians in `krmrt-exit-a-01.jpg`, `krmrt-exit-a-03.jpg`). Exit B is 1 storey above grade (exact height unsourced). Station underground: concourse B1, island platform B3 (OSM / Land Transport Guru).
- **Massing**:
  - Exit A is an open-sided glazed & roofed transit pavilion tucked between the sunken NUH Main Building drop-off plaza (west/north) and NUH Medical Centre podium (south/east). Rather than an enclosed box, it is a wide overhanging wing-roof over a sunken stairwell/escalator core, with two pedestrian approaches: (a) a stepped main entry from the north-west facing Lower Kent Ridge Rd / NUH Lobby F (`krmrt-exit-a-01.jpg`, `krmrt-exit-a-03.jpg`, `krmrt-03.jpg`) and (b) a sloped covered ramp/underpass entry along its side (`krmrt-exit-a-02.jpg`).
  - Exits C and D are internal basement/podium links inside NUH Medical Centre; Exit E links underground to Science Park / Geneo (Land Transport Guru).
- **Roof**: Shallow-pitched standing-seam silver-grey metal wing-roof (`nuh-main-01.jpg`, `krmrt-02.jpg`) with broad flat white-panelled cantilevered eaves (~2.5 m overhang), grey steel fascia (~0.45 m deep), and glossy dark crimson-red soffit ceiling panels over the interior escalator/ramp bay (`krmrt-exit-a-02.jpg`, `krmrt-exit-a-03.jpg`). Connected north-eastward to a stepped white-steel louvre canopy trellis running along the footpath to Lower Kent Ridge Rd (`nuh-main-02.jpg`). No solar panels visible.
- **Visible elevations**:
  - **NW entry elevation (Exit A, `krmrt-exit-a-01.jpg`, `krmrt-exit-a-03.jpg`, `krmrt-03.jpg`)**: ~14–16 m wide canopy opening supported along the NE edge by a colonnade of white angled V/W-profile steel columns (~0.35 m square section, spaced ~4 m apart at top). Full-height frameless glass wind-screen panels sit along the colonnade behind a low polished granite plinth (~0.45 m high). 6 light-grey granite steps (~0.9 m total rise, ~5.5 m wide) with stainless steel tubular handrails climb from the forecourt into the covered entry deck.
  - **Side ramp entrance (`krmrt-exit-a-02.jpg`)**: ~4.5 m wide descending covered ramp flanked by ~1.2 m high white-tiled retaining walls with stainless handrails; glass balustrade + angled white V-struts rise above the left retaining wall to the canopy roof.
  - **Roof & upper approach from SE (`nuh-main-01.jpg`, `nuh-main-02.jpg`)**: Crimson-red exterior retaining/shaft wall faces the sunken trench on the SW side of Exit A; ribbed silver metal roof slopes down toward the NW; yellow-and-grey LTA MRT pylon stands at the street-edge stair (`nuh-main-02.jpg`).
  - **Structural skeleton (`krmrt-02.jpg`)**: Confirms exposed steel purlins under the single-slope wing roof and paired angled V-columns along the glass balustrade wall.
- **Colours (daylight sampled) & materials**:
  - Canopy soffit & fascia: `#C3C4C8` (off-white composite aluminium panels, dark grey steel edge trim).
  - Interior ceiling / accent shaft wall: `#CD3344` / `#8C232A` (glossy crimson-red composite panels).
  - Retaining walls & steps: `#C1C1BF` (flamed/honed light grey granite).
  - Paving: grey exposed-aggregate / granite pavers with yellow tactile strips (`krmrt-exit-a-02.jpg`).
- **Signage**:
  - Hanging dark-teal/navy lightbox over Exit A entry & ramp: `[SMRT logo] MRT | [orange pill] CC24 | Kent Ridge | [yellow square] A` (white sans-serif `Kent Ridge`; `krmrt-exit-a-01.jpg`–`03.jpg`, post-2019 LTA signage style; older 2011 sign in `krmrt-03.jpg` had red MRT box on right).
  - Standing directory totem right of steps: green-capped `A` + `CC24 Kent Ridge` + neighbourhood map.
  - Free-standing street pylon (`nuh-main-02.jpg`): grey post with yellow SMRT logo and bus-interchange icon.
- **Ground around it**: Grey granite / exposed-aggregate pedestrian plaza, stainless steel drainage grilles, low trimmed bright-green shrub hedges along the NUH Lobby F driveway kerb (`krmrt-exit-a-01.jpg`), palms/tropical foliage beside the side ramp (`krmrt-exit-a-02.jpg`), black-and-white kerbs at NUH drop-off loop.
- **Camera estimate (best photo `krmrt-exit-a-01.jpg`)**: `x ≈ 888, z ≈ 218`, eye height `~1.6 m` above plaza (~21.2 m abs), looking SSE (`~160°`) toward Exit A steps with NUH Main Building above right.
- **Confidence & unknowns**: High for Exit A exterior, canopy, columns, steps, signage and relation to NUH Lobby F. **Unknown**: exterior photo of **Exit B** (`w167631174`, along South Buona Vista Rd — confirmed no lift, stairs/escalators only via Land Transport Guru, exact canopy dimensions/colour unverified); exact height of stepped louvre trellis toward Lower Kent Ridge Rd; underground concourse/Exit E Geneo link geometry.

---

## 2. NUH Medical Centre

- **world.json id(s) and name**: `w380518636` `Medical Centre` (`partsOnly`: `w1560211591` 19 lv / 76 m main slab, `w1560211590` 18 lv / 72 m core, `w1560211586` 6 lv / 24 m podium, `w1560211589` 5 lv / 20 m podium, `w1560211587` & `w1560211588` 1 lv / 4 m; overall footprint 111.4 × 105.8 m, c = `893.9, 339.9`, DTM ~20.0 m).
- **Storeys & height**: **20 storeys** (Kahler Slater / CIAP architects, completed 2013; CTBUH; `world.json` has 19 lv / 76 m on main tower part `w1560211591`). Counting curtain-wall bands in `nuh-mc-02.jpg` shows ~16 glazed tower storeys above a 3–4 storey podium/carpark = 19–20 storeys.
- **Massing**: Tall rectangular slab (`~87 × 56 m` tower) oriented NW–SE with a crisp 3–4 storey white podium/multi-storey carpark wrapping the lower levels (SE/E/S) and a lower 3-storey white-and-glass wing extending NW (`nuh-mc-03.jpg`). Two prominent vertical white service/lift cores project slightly past the roofline at the SE and NW ends of the tower (`nuh-mc-01.jpg`, `nuh-mc-02.jpg`, `nuh-mc-04.jpg`). A recessed double-height sky-garden / mechanical loggia cuts horizontally across the SE facade around Level 6–7 (`nuh-mc-01.jpg`, `nuh-mc-02.jpg`).
- **Roof**: Flat roof on main slab; both end cores rise ~3–4 m above the main curtain-wall parapet (`nuh-mc-02.jpg`). Podium roof terrace at ~Level 4–5 carries planted trees and bougainvillea edge planters (`nuh-mc-04.jpg`). No visible solar panels.
- **Visible elevations**:
  - **SE / S elevation facing South Buona Vista Rd (`nuh-mc-01.jpg`, `nuh-mc-02.jpg`, `nuh-mc-03.jpg`)**: Continuous blue-grey reflective glass curtain wall divided into horizontal floor bands (~3.8–4.0 m floor-to-floor) with dark grey spandrels and thin horizontal projecting sunshade/transom fins (~0.3 m projection) on every floor; vertical mullions every ~1.5 m. Mid-tower recessed loggia (~2 storeys tall, spanning ~2/3 of the slab width) screened by thin vertical white mullions. Flanked left (SW) and right (NE) by ~10–12 m wide solid white aluminium-clad cores striped with dense vertical silver-grey louvres (`nuh-mc-01.jpg`, `nuh-mc-04.jpg`). Exposed 3-storey white-painted concrete carpark ramps visible at base (`nuh-mc-01.jpg`).
  - **NE / E elevation facing South Buona Vista Rd / Science Park (`nuh-mc-04.jpg`, `nuh-main-05.jpg`)**: Right half of the curtain wall is veiled behind a dense screen of horizontal silver/grey sunshade louvres spanning ~14 upper storeys; SE corner core wraps both faces with narrow stacked vertical stair windows down the corner crease (`nuh-mc-04.jpg`). Podium clad in grey perforated metal mesh with pink/magenta bougainvillea planters cascading over concrete ledges (`nuh-mc-04.jpg`).
  - **NW podium wing (`nuh-mc-03.jpg`)**: 3-storey dark-blue glass curtain wall topped by a 2-band white composite-panel parapet (`~2.5 m` deep).
- **Colours (daylight sampled) & materials**:
  - Curtain-wall glass: `#4B6070` (blue-grey reflective glass, dark spandrels).
  - End cores & podium panels: `#E8EAEB` in sun / `#7E8C9B` in overcast (`nuh-mc-02.jpg`), matte white aluminium cladding & painted concrete.
  - Louvre screens: mid-grey anodized aluminium (`#7C848C`).
  - Logo: NUH corporate blue (`#2E64A1`).
- **Signage**:
  - Top of SE corner core (on BOTH SE and NE faces, `nuh-mc-04.jpg`): blue cross emblem + bold blue `NUH` / smaller dark blue `National University Hospital`.
  - Lower NE podium parapet (`nuh-main-05.jpg`): blue square `3` + `MEDICAL CENTRE`.
- **Ground around it**: Divided carriageway of South Buona Vista Rd / Lower Kent Ridge Rd with black-and-white kerbs, green metal pedestrian railings, tall royal palms (*Roystonea regia*) and rain trees (*Samanea saman*) along the verge (`nuh-mc-01.jpg`, `nuh-mc-04.jpg`), standard LTA bus shelter in foreground of `nuh-mc-01.jpg`.
- **Camera estimate (best photo `nuh-mc-02.jpg`)**: `x ≈ 985, z ≈ 435` (junction of South Buona Vista Rd & Science Park Dr), eye height `~1.6 m`, looking NW (`~310°`) at the SE elevation.
- **Confidence & unknowns**: High for SE, E, NE elevations, tower/podium massing, cores, and signage. **Unknown**: NW courtyard elevation facing Main Building / Kent Ridge Wing; exact ground-level drop-off geometry on the north-west side.

---

## 3. NUH Main Building

- **world.json id(s) and name**: `r21426199_0` `Main Building` (`partsOnly`: 44 parts, `r21426200_0` 3 lv / 12 m podium base + wing blocks of 1–7 lv / 4–28 m, incl. `w439134475` `Mr. Bean` 1 lv / 4 m; overall footprint 304.2 × 230.9 m, c = `748.9, 259.1`, DTM ~17–21 m) and `w1561302440` `Khoo Teck Puat National University Children's Medical Institute` (7 lv / 28 m, 50.2 × 23.5 m, c = `706.8, 348.5`).
- **Storeys & height**: Originally 6-storey ward wings over a 3-storey podium (Phase 1 completed 1986; RDC Architects later remodelling). OSM `partsOnly` encodes 3-storey podium (`r21426200_0`), 4-storey front wings (`w1561302397..400`), and 7-storey ward wings (`w1561302391..396`). Front Lobby F block (`nuh-main-01.jpg`) reads as 3–4 storeys above the driveway (~14–16 m to main parapet, ~18 m to raised NUH logo pediment).
- **Massing**: Large sprawling comb/bar complex stepped into the Kent Ridge hillside: broad 3-storey clinical podium carrying parallel 4-to-7-storey ward bars above, plus a prominent **cantilevered angular crimson-red porte-cochère** projecting ~12–15 m forward over the Lobby F drop-off loop (`nuh-main-01.jpg`, `nuh-main-03.jpg`) and a single-storey flat-roofed **Ambulance / Emergency Bay** along the west/south-west edge (`md6-03.jpg`).
- **Roof**: Flat roofs across podium and ward wings; Lobby F porte-cochère has a flat dark-grey roof with a large circular recessed skylight/oculus (`nuh-main-03.jpg`, `krmrt-03.jpg`). OSM tags podium part `r21426200_0` with `roof:colour=#5e6e51` (green/planted roof sections).
- **Visible elevations**:
  - **East / NE entrance elevation — Main Building Lobby F (2025, `nuh-main-01.jpg`, `nuh-main-02.jpg`, `nuh-main-03.jpg`)**: Completely over-clad in rectangular white aluminium composite panels (`~3.0 × 1.2 m` modules) with crisp dark recessed panel joints. Two continuous recessed horizontal ribbon-window bands (dark bronze-tinted glass, ~1.4 m tall, divided into ~4.5 m bays by narrow white piers) run across Levels 2 and 3. A raised rectangular parapet pediment (~18 m wide, +2.5 m above roofline) carries the NUH logo. Beneath Level 2, the angular faceted crimson-red canopy (~2.2 m deep chamfered fascia) tapers inward at the corners onto angled white V-shaped piers, sheltering the glazed Lobby F doors and retail strip (Coffee Bean & Tea Leaf).
  - **West / NW Emergency / Ambulance elevation (2020, `md6-03.jpg`)**: 1-storey white-painted concrete ambulance porte-cochère (~4.5 m clear headroom, square white columns spaced ~6 m, ceiling downlights) projecting from a 3-storey pale grey-white grid-panelled wall block (`~12 m` high) with no upper windows on the angled wing.
  - **Pre-refurbishment 1986 facade (Nov 2006, `nuh-main-04.jpg`, historical/un-clad rear wings)**: Exposed aggregate light-grey/white concrete with deep projecting concrete box-hood sunshades (~1.2 m deep fins spaced every ~1.8 m) over recessed dark-brown windows and dark louvred mechanical top storey; cylindrical white vertical exhaust ducts wrapping over the parapet. Portions of the inner/rear ward blocks may retain this concrete fin articulation (not verified in 2025 photos).
- **Colours (daylight sampled) & materials**:
  - Modern Lobby F cladding (`nuh-main-03.jpg`): matte white aluminium composite panels (`#E6EAEE` sunlit / `#95AAC2` overcast shadow), dark tinted glass (`#232C36`), deep crimson-red metal canopy (`#8A1E29` sunlit / `#220F1A` shadow), corporate blue logo (`#21395A`).
  - Older concrete wings (`nuh-main-04.jpg`): light grey concrete / aggregate render (`#D6D7D4`), dark bronze louvres/frames (`#2B2825`).
- **Signage**:
  - Lobby F parapet pediment: blue NUH cross + `NUH` / `National University Hospital` (`nuh-main-01.jpg`, `nuh-main-03.jpg`).
  - Upper right corner of Lobby F facade: red square `1` + dark blue stacked `MAIN BUILDING` (`nuh-main-03.jpg`).
  - Under red canopy: `MAIN BUILDING LOBBY F` (and `MAIN BUILDING LOBBY B` seen in 2011 `krmrt-03.jpg`).
  - Emergency bay fascia (`md6-03.jpg`): bold red 3D caps `AMBULANCE`, plus red `Ambulance Only` / amber `Except Ambulance & Police Vehicles` sign on pier and red asphalt legend `AMBULANCE ONLY`.
- **Ground around it**: Asphalt drop-off roundabout with black-and-white kerbs, yellow chevron pedestrian crossings (`nuh-main-01.jpg`, `md6-03.jpg`), manicured lawns with mature rain trees (*Samanea saman*) and frangipani/plumeria (`nuh-main-02.jpg`), yellow-and-black striped bumper bollards at the ambulance bay (`md6-03.jpg`).
- **Camera estimate (best photo `nuh-main-01.jpg`)**: `x ≈ 898, z ≈ 258`, elevated terrace at `~6 m` above plaza (~26 m abs), looking WNW (`~285°`) across Kent Ridge MRT Exit A toward Main Building Lobby F (with MD6 rising behind).
- **Confidence & unknowns**: High for East/NE Lobby F facade (2025) and SW Ambulance bay (2020); medium for 1986 concrete fin typology. **Unknown**: Current 2025 appearance of the 7-storey upper ward blocks (`w1561302391..396`) and **Khoo Teck Puat NUC-MI** (`w1561302440`, no dedicated photo); whether all rear wings were over-clad in white panels or keep the 1986 concrete fins.

---

## 4. National University Centre for Oral Health, Singapore (NUCOHS)

- **world.json id(s) and name**: `w425242348` `National University Centre for Oral Health, Singapore` (`partsOnly`: `w1559926569` 13 lv / 55 m tower, `w1559926567` 5 lv / 20 m mid-block, `w1559926568` 1 lv / 6 m base; footprint 93.6 × 107.2 m, c = `765.4, 84.0`, DTM ~15.9 m).
- **Storeys & height**: **11 storeys** per project engineers/architects (B+H Architects + Architects 61, completed 2019; Beca / Straits Times; ~30,000–34,000 m² GFA). OSM encodes 13 levels / 55 m (likely counting roof plant/truss crown ~50–55 m total height; photo `nucohs-02.jpg` shows ~11 occupied storeys plus tall roof truss).
- **Massing**: Sculptural rectilinear clinical tower with a **rounded NW corner** (`nucohs-02.jpg`), stepped horizontal white framing ribbons that pull outward on upper levels, a **deep horizontal sky-terrace cut-out** slicing completely through the white-clad SE wing at mid-height (~Level 6, `nucohs-01.jpg`), and a warm timber-louvred lower podium corner on the SW/S side (`nuh-main-02.jpg`). Linked to NUH Main Building across Lower Kent Ridge Rd via an elevated grey steel pedestrian bridge with lift tower (`nucohs-01.jpg`).
- **Roof**: Flat roof crowned by a prominent **angled/sloped open white steel roof-truss pergola** along the long parapet (`nuh-main-02.jpg`, `nucohs-02.jpg`) rising ~3.5–4 m above the top slab.
- **Visible elevations**:
  - **NW / W elevation (`nucohs-02.jpg`)**: Rounded corner features two stacked 3-storey projecting off-white rectangular frames packed with dense **vertical silver-white aluminium sunshade fins** (~0.4 m spacing, ~0.5 m deep) over dark-blue reflective curtain glass. To the right (south/west long face), interlocking white C-shaped frame ribbons enclose recessed bands of horizontal dark glass and horizontal aluminium sunshade blades. Lower 3 storeys wrap the corner in continuous dark-blue horizontal ribbon glass with rounded corners over a vertically finned ground colonnade.
  - **SE / E elevation facing Lower Kent Ridge Rd (`nucohs-01.jpg`)**: Left wing (~20 m wide) is clad in vertically fluted/ribbed matte white precast panels, split horizontally at mid-height by a 1.5-storey recessed glazed sky-terrace. Right of it, dark blue-grey glazed atrium bays framed in bronze-brown metal trim step forward/back, flanked by vertical dark-grey fin screens and an angled parapet with small `Dentistry` sign on the NE flank.
  - **S / SW elevation (`nuh-main-02.jpg`, `nuh-main-03.jpg`)**: Broad dark blue-grey horizontal curtain-wall facade framed by angled projecting white roof truss above and a 2-storey warm-timber vertical-louvre podium box at lower right signed `National University Centre for Oral Health`.
- **Colours (daylight sampled) & materials**:
  - White frames & fluted precast panels: `#E4E7E8` sunlit / `#AFB4B3` overcast (`nucohs-02.jpg`), matte white aluminium & fluted precast concrete.
  - Curtain-wall glass: `#102341` to `#3F5263` (deep blue-grey reflective glazing).
  - Podium accent: warm bronze/timber vertical louvres (`nuh-main-02.jpg`, `nucohs-01.jpg`).
  - Overhead pedestrian bridge (`nucohs-01.jpg`): blue-grey painted steel (`#6E7A85`) with white plastered lift shaft and `4.5m` clearance sign.
- **Signage**:
  - Top of SE fluted white wing (`nucohs-01.jpg`): blue-and-red NUHS cross + dark-blue 2-line `National University / Centre for Oral Health`.
  - Lower S/SW timber-louvred podium (`nuh-main-02.jpg`): white `National University / Centre for Oral Health`.
  - Upper NE flank (`nucohs-01.jpg`): `Dentistry` in dark lettering.
- **Ground around it**: Sloping grassed embankments along Lower Kent Ridge Rd, mature rain trees and roadside hedges, covered steel pedestrian overhead bridge + stair/lift tower (`nucohs-01.jpg`).
- **Camera estimate (best photo `nucohs-02.jpg`)**: `x ≈ 695, z ≈ 45` (Medical Drive / Lower Kent Ridge Rd west of NUCOHS), eye height `~1.6 m`, looking ESE (`~120°`) upward at the rounded NW corner.
- **Confidence & unknowns**: High for NW, W, S, and SE elevations, massing, and roof truss. **Unknown**: Exact ground-level drop-off entrance details (obscured by trees/bridge in `nucohs-01.jpg`) and north/NE rear elevation facing Service Block (`w453911871`).

---

## 5. MD6 — Centre for Translational Medicine (CeTM)

- **world.json id(s) and name**: `w141912974` `MD6` (footprint 66.1 × 73.8 m, lv 15 / 59.7 m, c = `598.6, 138.5`, DTM ~20.5 m).
- **Storeys & height**: **15 storeys** lab tower integrated with a **9-storey** academic/teaching wing (RMJM Architects, opened 3 Jul 2012, 41,500 m² GFA; NUS News 4 Jul 2012 & RMJM project page). Height ~60 m (15 × ~4.0 m lab storeys).
- **Massing**: Two distinct interlocking volumes rising above a transparent double-height plaza podium: (a) a sleek 15-storey glazed lab slab stepping slightly along its perimeter, and (b) a bold sculptural block of **vertical limestone-coloured precast fins and cantilevered 3-storey terracotta-louvred boxes** stepping in and out vertically (`md6-01.jpg`, `md6-02.jpg`). A signature Level 5 recessed collaboration terrace cuts across the facade (`md6-01.jpg`, RMJM). Connected by a covered ground-level timber-soffit walkway to Medical Drive and a link bridge toward NUH (`md6-03.jpg`).
- **Roof**: Flat roof on the glazed slab; vertical fin towers rise ~3 m above the roof parapet as open-topped metal-louvered mechanical screens (`md6-03.jpg`). No solar panels visible.
- **Visible elevations**:
  - **West / SW plaza elevation (`md6-01.jpg`, `md6-02.jpg`)**: Right half (`md6-02.jpg`) consists of four monumental stepped vertical limestone/off-white precast concrete blade walls (~1.2 m thick, stepping forward/back every 3 storeys like giant Tetris blocks) with deep bays between them filled by horizontal **terracotta/rust-brown aluminium sunshade louvres** on upper tiers and dark charcoal-grey louvres on lower tiers (`md6-01.jpg`). Left half (`md6-02.jpg`) is a pale blue-green reflective glass curtain wall divided into ~4 m floor bands, each floor carrying a crisp projecting horizontal frosted-glass/aluminium sunshade fin (~0.5 m deep), interrupted at mid-height by a 2-storey white ribbed-panel mechanical/auditorium band. Deep dark-blue recessed glass atrium notch separates the two wings (`md6-02.jpg`).
  - **South / SE elevation viewed from NUH Ambulance Bay (`md6-03.jpg`)**: Broad horizontal blue-green glazed tower on the left with red/white `Medicine` sign near the top left; right two-thirds dominated by twin tall projecting bays of dense horizontal metallic louvres framed by off-white concrete edge fins, extending ~4 m above the roofline as open-grid mechanical crowns; exposed red-painted steel fire-escape stairs visible behind the rightmost louvre screen (`md6-03.jpg`).
- **Colours (daylight sampled) & materials**:
  - Stepped precast concrete fins/piers: `#AEADA8` / `#B4AEAE` (warm light grey-beige architectural precast concrete panels with horizontal joint grooves).
  - Upper horizontal louvres: `#824F40` (terracotta / rust-brown anodized aluminium).
  - Curtain-wall glazing: `#9AB5B2` sunlit / `#63767C` shaded (pale blue-green low-E glass), with darker `#2C4155` recessed atrium glass.
  - Plaza `#NUS` sculpture: `#AE5831` / bright NUS orange.
- **Signage**:
  - Upper SE/S glazed parapet (`md6-03.jpg`): bold white-edged / red-accented `Medicine` lettering.
  - Lower SW precast pier at plaza (`md6-02.jpg`): silver-grey 3D steel lettering `MD6`.
  - On MD6 Plaza lawn (`md6-02.jpg`): large freestanding orange 3D sculptural sign `#NUS` (~1.6 m tall).
- **Ground around it**: Flat manicured green lawn (`MD6 Plaza`, `md6-02.jpg`) bordered by wide grey concrete slab paving, low bollard path lights, tropical shrubs, young tiered *Bucida molineti* (Madagascar almond) trees, and a low timber-baffle-clad covered walkway linking the ground-floor entrance.
- **Camera estimate (best photo `md6-02.jpg`)**: `x ≈ 565, z ≈ 175` (south edge of MD6 Plaza), eye height `~1.6 m` (~22 m abs), looking NE (`~40°`) at the SW entrance and `#NUS` lawn.
- **Confidence & unknowns**: High for SW, W, S, and SE elevations, massing, materials, and plaza. **Unknown**: North elevation facing MD5/MD11 and exact rooftop plant layout behind the louvre crowns.

---

## 6. MD1 — Tahir Foundation Building

- **world.json id(s) and name**: `w141912739` `MD1 - Tahir Foundation Building` (footprint 93.7 × 74.4 m, lv 17 / 67.5 m, c = `454.2, 140.1`, DTM ~23.7 m).
- **Storeys & height**: **17 storeys** (NUS Medicine / OSM `building:levels=17`; RMJM New York Design Architect + CPG Consultants Project Architect; opened 2014). Height ~67–72 m (~4.0–4.2 m per lab storey; OSM `height=112.39` is sea-level elevation minus ~24 m ground = ~88 m? Wait: if ground is ~24 m and sea-level offset ~4.5 m, roof could be ~70–80 m — `world.json` 67.5 m is plausible for 17 storeys, exact architectural height not published).
- **Massing**: Tall rectilinear 17-storey tower rising from a projecting 2-to-3-storey white-clad podium with a recessed dark-glazed ground colonnade (`md1-01.jpg`, left side). An elevated enclosed sky-bridge / 2-storey horizontal white-framed link connects MD1's eastern podium directly into the adjacent **S9** Science building (`md1-01.jpg`, centre-left) — note the blue-glass building with thick white wrapping bands on the right of `md1-01.jpg` is **S9 (Science)**, NOT MD1!
- **Roof**: Flat roof with vertical facade fins extending slightly (~1 m) past the parapet as a crenellated/combed roofline (`md1-01.jpg`, `medicine-entrance-e-01.jpg` far left background).
- **Visible elevations**:
  - **North / NE elevation (`md1-01.jpg`, left side)**: Dominated by a dense, rhythmic curtain of **tall vertical white aluminium sunshade fins** (~0.6–0.8 m deep, spaced ~1.5 m on centre) running continuously from Level 3 to Level 17, broken into staggered diagonal/stepped clusters where fins thicken or shift phase across 3–4 storey vertical zones. Between the white fins are narrow vertical strips of dark blue-grey reflective glazing. Beneath Level 3 sits a bold horizontal white aluminium-panelled podium fascia (~3.5 m deep) over a dark-tinted ribbon window band and an open recessed ground-floor colonnade (~5 m tall) with dark grey rectangular piers. A lower 3-storey horizontal grey-louvered annex wing bridges eastward toward S9.
  - **East distant silhouette (`medicine-entrance-e-01.jpg`, far upper-left)**: Confirms the tall vertical white-striped slab profile rising above MD11 with a solid mid-grey vertical core wall on its flank.
- **Colours (daylight sampled) & materials**:
  - Vertical fins & podium fascia: matte off-white/cool-white aluminium cladding (`#E6ECEF` sunlit / `#A3BBC6` shadow).
  - Recessed tower glazing: dark teal-blue reflective glass (`#184A62`).
  - Podium base & columns: medium cool grey stone/render (`#5B6468`).
- **Signage**:
  - Along podium fascia above ground colonnade (`md1-01.jpg`): silver-white uppercase sans-serif `TAHIR FOUNDATION BUILDING`.
  - Lower ground-level entry column: `MD1`.
- **Ground around it**: Landscaped tiered turf lawn with young *Bucida molineti* trees, raised concrete planter retaining walls with vertical dark-grey metal bar railings, timber/composite boardwalk decking with dark concrete block benches, and a colonnaded white-column covered walkway running along the north-east side (`md1-01.jpg`).
- **Camera estimate (best photo `md1-01.jpg`)**: `x ≈ 420, z ≈ 85` (lawn plaza north of MD1 / S9 along Science Drive 2), eye height `~1.6 m`, looking SSE (`~160°`) with MD1 on the left and S9 on the right.
- **Confidence & unknowns**: High for N/NE facade, podium, signage, and correction vs S9. **Unknown**: South/SE elevation facing CeLS and Kent Ridge slope; west elevation; exact total roof height in metres.

---

## 7. NUH Kent Ridge Wing

- **world.json id(s) and name**: `r21426201_0` `Kent Ridge Wing` (`partsOnly`: 11 parts, main 7-storey bar `w1561302543` 125.3 × 33.2 m / 28 m + core `w1561302542` 7 lv / 28 m + lower 1–3 storey podium blocks `w1561302531..540`; overall 125.3 × 103.0 m, c = `797.5, 365.6`, DTM ~23.3 m).
- **Storeys & height**: **7 storeys** main wing (OSM `building:levels=7`, confirmed by counting 6 glazed storeys over ground/podium + tall white roof parapet in `nuh-krw-01.jpg` = 7 storeys, ~28 m).
- **Massing**: Long bent/angled 7-storey slab (`~125 m` long) hinged at a central white-panelled stair/lift core into two slightly angled glazed wings (`nuh-krw-01.jpg`). Sits above an open-columned ground drop-off and basement carpark entrance cut into the sloping green embankment, sheltered by a wide projecting white open-truss porte-cochère canopy.
- **Roof**: Flat roof concealed behind a deep (~3.5 m) 2-row white square-panelled parapet wall with flush recessed beige mechanical louvre bays at the top ends (`nuh-krw-01.jpg`).
- **Visible elevations**:
  - **South / SW elevation (`nuh-krw-01.jpg`)**: Sleek continuous reflective blue-grey curtain-wall glazing across 6 storeys (floor-to-floor ~3.8 m, horizontal dark spandrels, top-hung awning ventilator windows opening outward on Floors 3 & 5). Interrupted in the left-centre wing by alternating white horizontal spandrel bands across 3 bays, and at the central hinge by a 10 m wide solid white-panelled core striped with narrow recessed grey horizontal grooves. Open steel-truss drop-off canopy (~1.2 m deep exposed white Warren truss on slender round columns) wraps the ground floor; a curved polycarbonate-roofed enclosed pedestrian ramp climbs the grass embankment on the far left.
- **Colours (daylight sampled) & materials**:
  - Curtain-wall glass: `#6D93BA` (reflective sky-blue glass).
  - Parapet & core cladding: `#DCECEE` / `#E6EAEB` (white square-grid aluminium composite panels with dark joints).
  - Mechanical louvres in parapet: `#C2BEA8` (beige/champagne).
- **Signage**:
  - Centred on white roof parapet (`nuh-krw-01.jpg`): blue NUH cross logo + blue `National University Hospital`.
  - Above basement ramp: dark fascia `CARPARK ENTRANCE`.
- **Ground around it**: Steep terraced green grass embankment with concrete stormwater stepped drains (`nuh-krw-01.jpg`), low green hedge border, palm trees along the drop-off driveway, asphalt driveway with yellow chevron markings.
- **Camera estimate (best photo `nuh-krw-01.jpg`)**: `x ≈ 745, z ≈ 435` (slope between NUHS Tower & Kent Ridge Wing), eye height `~3 m` on grass bank, looking NE (`~45°`) at the SW/S facade.
- **Confidence & unknowns**: High for S/SW facade, massing, canopy, and height. **Unknown**: North elevation linking to Main Building; whether facade signage or cladding changed after 2010 (`nuh-krw-01.jpg` date).

---

## 8. NUHS Tower Block

- **world.json id(s) and name**: `w546374638` `NUHS Tower Block` (`partsOnly`: `w1560211601` 12 lv / 48 m main tower 92.8 × 47.1 m, `w1560211602` 4 lv / 16 m podium, `w1560211600` 1 lv / 4 m; overall 92.8 × 58.1 m, c = `794.0, 480.8`, DTM ~41.6 m).
- **Storeys & height**: **12–14 storeys** (opened Oct 2010; NUHS states 14 storeys including lower/podium levels; OSM `building:levels=12` / 48 m; counting visible bands in `nuhs-tower-01.jpg` shows 9 upper curtain-wall storeys above a 3-storey stone-clad podium = 12 storeys above South Buona Vista Rd slope).
- **Massing**: Broad rectilinear curtain-wall slab sitting on a 3-storey light-grey stone/panel podium set up on a landscaped embankment. Distinguished by a **cantilevered dark-blue glass box**, about 5 storeys tall and narrower than it is tall, its top one storey below the roof, projecting ~3 m out from the upper-east (right) flank (`nuhs-tower-01.jpg`) and an open-ribbed steel pergola crown along the roof edge.
- **Roof**: Flat roof with a distinctive row of **8 L-shaped silver-grey steel roof pergola ribs/fins** (~3.5 m tall, spaced ~6 m apart) framing a horizontal louvre canopy along the south/SW parapet, plus rooftop trees/shrubs visible on the NE corner terrace (`nuhs-tower-01.jpg`).
- **Visible elevations**:
  - **SE / S & E elevations facing South Buona Vista Rd / Science Park Dr (`nuhs-tower-01.jpg`)**: 9 uniform storeys of blue-grey curtain-wall glass (~3.8 m floor-to-floor) banded by narrow silver horizontal aluminium spandrel ledges and slender vertical mullions (~1.8 m grid). East flank wraps the same glass rhythm, broken on Floors 6–9 by the projecting 4-storey darker-glass sky-box with dark soffit underside. Lower 3 storeys form a solid pale-grey stone/panel podium with vertical recessed slits and a deep shadowed drop-off porch.
- **Colours (daylight sampled) & materials**:
  - Curtain-wall glass: `#455D77` (blue-grey reflective glass); cantilevered box `#466282` (slightly deeper blue).
  - Roof steel ribs & spandrel trims: `#D6DCEC` / silver-grey painted steel.
  - Lower podium: `#D2D4D6` light grey stone/composite panels.
- **Signage**:
  - Giant freestanding metallic-grey 3D lettering mounted along the landscaped grass embankment below the building (`nuhs-tower-01.jpg`): `National University Health System` (~1.2 m tall letters).
- **Ground around it**: Steep landscaped green embankment bordered by trimmed hedges, tall slender *Polyalthia longifolia* (mast trees) and shade trees screening the podium, green pedestrian fence along South Buona Vista Rd (`Science Park Dr` green street sign at corner).
- **Camera estimate (best photo `nuhs-tower-01.jpg`)**: `x ≈ 855, z ≈ 535` (South Buona Vista Rd / Science Park Dr), eye height `~1.6 m`, looking NW (`~310°`).
- **Confidence & unknowns**: High for SE/E elevations, cantilevered box, roof ribs, and embankment sign (2025 photo). **Unknown**: North elevation facing Kent Ridge Wing and Kent Ridge Rd link bridge (`w109013194`).

---

## 9. MD11 — Clinical Research Centre (CRC)

- **world.json id(s) and name**: `w141910336` `MD11` (`partsOnly`: `w1559926565` 8 lv / 32 m main block 48.7 × 66.4 m, `w1559926564` 3 lv / 12 m annex 20.4 × 32.1 m; overall 58.0 × 66.4 m, c = `602.6, 68.2`, DTM ~19.1 m; `building_heights.json` gives 8 lv / 36.1 m).
- **Storeys & height**: **6 storeys above Medical Drive drop-off** visible in `md11-01.jpg` and `medicine-md-01.jpg` (ground porte-cochère + 5 upper ribbon-window storeys, ~24–26 m above drop-off; OSM 8 levels / 32–36 m likely includes lower basement/hillside storeys or plant).
- **Massing**: Clean, slightly faceted white rectilinear box (`md11-01.jpg` shows an obtuse angled break along the right/north-west side) with a 1-storey projecting white flat-roofed porte-cochère supported by a single chunky cylindrical white column (`~1.2 m` diameter) at the front corner (`medicine-md-01.jpg`), and a low 2-storey white wing extending right (west/south). *(Note: the tall porthole-window tower and silver cylinder visible behind MD11 in `md11-01.jpg` is **DSO @ Kent Ridge**, NOT part of MD11.)*
- **Roof**: Flat roof with low white parapet and exposed rooftop chiller/AHU pipes visible along the rim (`md11-01.jpg`).
- **Visible elevations**:
  - **East / NE entrance elevation (`md11-01.jpg`, `medicine-md-01.jpg`)**: Clad in large crisp white aluminium/enamel composite panels (~1.8 × 1.2 m grid) with fine grey seams. Five uniform storeys of continuous recessed ribbon windows, each divided into tight square dark-tinted panes (~1.1 × 1.1 m, ~16–18 panes per facade face, occasional top-hung casements). Solid corner pier on the left (~6 m wide, blank white panels where a temporary centenary banner hung in 2006) with `MEDICINE MD 11` dark 3D lettering at mid-height. Deep recessed ground lobby behind the porte-cochère.
  - **South / SE flank (`medicine-md-01.jpg`, left side)**: Same white grid panel cladding and 5 continuous ribbon window bands; a 2-storey white enclosed link bridge connects leftward toward MD5/MD6.
  - **North / NW distant view (`medicine-entrance-e-01.jpg`, mid-left)**: Confirms white/light-grey horizontal-striped mid-rise podium signed `MEDICINE MD 11` behind the Entrance E roundabout.
- **Colours (daylight sampled) & materials**:
  - Cladding: `#D0D0D0`–`#E6E6E4` (matte white/off-white aluminium composite panels).
  - Windows: `#2C415B` (dark blue-grey tinted glass with dark mullions).
- **Signage**:
  - Left corner facade at Level 3 (`medicine-md-01.jpg`, `md6-03.jpg` far right, `medicine-entrance-e-01.jpg`): dark grey uppercase `MEDICINE MD 11`.
  - Ground-floor left fascia (`medicine-md-01.jpg`): `NUS / CLINICAL RESEARCH CENTRE (MD11)`.
- **Ground around it**: Asphalt drop-off cul-de-sac / mini-roundabout with manicured topiary shrub bed, spherical globe lampposts, mature palms (*Roystonea* / *Veitchia*) and shade trees, covered carpark canopy with white corrugated barrel roofs in foreground (`md11-01.jpg`).
- **Camera estimate (best photo `medicine-md-01.jpg`)**: `x ≈ 648, z ≈ 85` (Medical Drive drop-off roundabout east of MD11), eye height `~1.6 m`, looking WNW (`~290°`).
- **Confidence & unknowns**: High for E, SE, and NE elevations, cladding, windows, and disambiguation from DSO. **Unknown**: West rear elevation facing MD7; exact storey count on the downhill side (6 visible vs 8 in OSM).

---

## 10. MD10 (Department of Anatomy)

- **world.json id(s) and name**: `w141908489` `MD10` (footprint 68.8 × 41.3 m, lv 4 / 16.8 m, c = `594.6, 14.2`, DTM ~17.1 m).
- **Storeys & height**: **4 storeys + 2 basements** (NUS Anatomy / OSM `building:levels=4`; `height=16.8 m`).
- **Massing**: Multi-part institutional block combining a prominent **angled/sloped-parapet stair/end wing** on the left (3+ storeys visible with deep recessed corner balconies) and an adjacent **barrel-vaulted / curved-roof laboratory wing** on the right with external open-air balcony corridors (`medicine-md-02.jpg`).
- **Roof**: Sloped mono-pitch parapet on the signed front stair/balcony block; **shallow curved grey metal barrel-vault roof** with perimeter steel safety rail on the adjoining main block (`medicine-md-02.jpg`).
- **Visible elevations**:
  - **NE / E elevation (`medicine-md-02.jpg`)**: Pale mint-green / off-white painted render with score-line joints. Left block has stacked recessed open-air landings/balconies (~3.5 m wide) screened across their upper half by dark-brown horizontal metal louvre panels (~1.2 m deep) and fitted with thin green or silver metal pipe balustrades. Right wing has open horizontal walkways with pale-grey concrete parapets, green pipe railings, white rear wall with recessed vertical orange-painted downpipes, and projecting vertical stacks of brown metal sunshade louvres at the right corner.
- **Colours (daylight sampled) & materials**:
  - Rendered walls: `#C9D0CB` (very pale mint-grey / off-white plaster render).
  - Sunshade louvres: `#2A2827` / dark bronze-brown metal.
  - Curved roof fascia: `#A8A3A6` (light grey painted concrete/metal).
  - Balcony railings: muted teal-green painted steel pipe.
- **Signage**: Bold dark-grey 3D uppercase sans-serif mounted on the mint-green sloped-parapet wall (`medicine-md-02.jpg`): `MEDICINE MD 10`.
- **Ground around it**: Tropical palms and dense shrubs at base (`medicine-md-02.jpg`).
- **Camera estimate (`medicine-md-02.jpg`)**: `x ≈ 640, z ≈ 25` (east of MD10 looking W/SW with DSO @ Kent Ridge directly behind), eye height `~1.6 m`, looking WNW (`~285°`).
- **Confidence & unknowns**: Medium-high for E/NE corner and roof form (Nov 2006 photo). **Unknown**: Whether repainted since 2006; north, south, and west elevations; ground-level entrances.

---

## 11. DSO @ Kent Ridge *(non-NUS building embedded in Medicine precinct)*

- **world.json id(s) and name**: `w141910272` `DSO @ Kent Ridge` (footprint 46.6 × 53.7 m, lv 17 / 70 m per `building_heights.json` Street View measurement, c = `568.5, 29.8`, DTM ~18.4 m).
- **Storeys & height**: **~15–17 storeys, ~70 m** (`building_heights.json`: Street View Jul 2022 angle measurement = ~70 m, agreeing with OSM sea-level height `93.3 m` minus ~18 m ground & offset).
- **Massing**: Distinctive high-tech tower combining a **flat rectangular slab punched with rows of circular porthole windows** and a **tall projecting cylindrical silver-clad drum** at its corner (`medicine-md-02.jpg`, `medicine-entrance-e-01.jpg`), flanked by an articulated stepped glass-and-balcony side wing.
- **Roof**: Flat roof crowned by a 2-storey open colonnaded mechanical/plant pergola frame on the rectangular slab (`medicine-md-02.jpg`, `medicine-entrance-e-01.jpg`) and a flat-capped silver cylinder rising ~1 storey higher.
- **Visible elevations**:
  - **East / NE elevations (`medicine-md-02.jpg`, `medicine-entrance-e-01.jpg`)**: Silver-white aluminium panel grid cladding. Rectangular face features a grid of small circular dark-tinted porthole windows (8–9 columns across, spaced ~2.5 m, ~1.0 m diameter). Cylindrical drum (~10–12 m diameter) is wrapped in curved metallic silver panels with a vertical curved band of dark blue-green glazing and a recessed vertical slit down its front face; blue `DSO` logo near top of drum. Right (north) wing has recessed open-air balcony bands between horizontal silver slabs (`medicine-entrance-e-01.jpg`).
- **Colours (daylight sampled) & materials**: Metallic silver-white aluminium panels (`#D6DADE`–`#F8F5F6` sunlit highlight), blue-green glazing (`#4C6B74`), dark grey steel rooftop frame.
- **Signage**: Blue swirl emblem + `DSO` at top of silver cylinder (`medicine-md-02.jpg`, `medicine-entrance-e-01.jpg`).
- **Camera estimate (`medicine-entrance-e-01.jpg`)**: `x ≈ 685, z ≈ -25` (Lower Kent Ridge Rd Entrance E roundabout), eye height `~1.6 m`, looking SW (`~235°`).
- **Confidence & unknowns**: High for upper E/NE elevations and rooftop form (2006 & 2021 photos). **Unknown**: Ground-level base (screened by MD10/MD11/trees) and west/south faces.

---

## 12. Medicine+Science Library (formerly Faculty of Dentistry Building)

- **world.json id(s) and name**: `w141913116` `Medicine+Science Library` (footprint 82.0 × 70.0 m, lv 5 / 20.7 m, c = `597.2, -36.7`, DTM ~13.9 m; address 11 Lower Kent Ridge Road).
- **Storeys & height**: **4 storeys** (NUS Libraries / Designing Libraries: 4-storey adaptive reuse of former Faculty of Dentistry building, soft-opened 15 Jun 2023, officially opened 1 Aug 2023; OSM `building:levels=5`, `height=30.5 m` sea-level).
- **Massing & interior (`msl-01.jpg`)**: Large courtyard-plan institutional block; renovated central 4-storey enclosed skylight atrium ("The Cascade") features a sculptural white **DNA double-helix spiral staircase** at the far end, tall white-clad columns with recessed vertical LED light strips, warm walnut-brown wood-panelled upper balcony spandrels, dark-framed interior ribbon glazing, and large HVLS ceiling fans (`msl-01.jpg`).
- **Confidence & unknowns**: High for storeys, opening date, and atrium interior (`msl-01.jpg`). **Unknown (no exterior open photo)**: exterior facade cladding, window rhythm, entrance canopy, roof skylight exterior form, and colours.

---

## 13. Centre for Life Sciences (CeLS)

- **world.json id(s) and name**: `w141913023` `Centre for Life Sciences` (footprint 121.0 × 113.6 m, lv 6 / 27.0 m in `building_heights.json` from OSM sea-level height `63.8 m` minus ~38 m DTM ground; address 28 Medical Drive, c = `484.1, 236.7`).
- **Storeys & height**: **5–6 storeys** above Medical Drive + basement (NUS Life Sciences Institute / World Scientific document a 5-storey research complex; `building_heights.json` gives 6 lv / 27.0 m from sea-level elevation; opened c. 2007). *(Note: some informal web listings confuse CeLS's storey count with 15-storey MD6.)*
- **Massing / facade (text sources only, no open photo)**: Large rectangular/courtyard biomedical laboratory complex (~121 × 114 m) in neutral white/grey cladding with glass curtain walls and sun-shading louvres/fins (NUS pages).
- **Confidence & unknowns**: Low (no photo). **Unknown**: Exact exterior elevation geometry, roof form/plant, daylight hex colours, signage, and ground-level entrance.

---

## 14. Other MD Blocks & Named Buildings in `medicine`

- **MD2** (`w141912951`, 86.3 × 51.1 m, lv 4 / 16.8 m, c = `517.5, 188.5`): **4 storeys** vivarium & Brenner Centre (CPG / RMJM; BCA Green Mark Gold 2009); modern curtain wall/lab envelope — **no open photo**; elevations, roof, colours, signage unknown.
- **MD3** (`w141912946`, 41.2 × 52.2 m, lv 6 / 23.8 m, c = `527.0, 133.3`): **6 storeys** (NUS Medicine / Centre for Healthcare Simulation; agrees with `building_heights.json` 6 lv / 23.8 m) — **no open photo**; facade, roof, colours unknown.
- **MD4** (`w141910523`, 57.6 × 39.3 m, lv 5 / 22.2 m, c = `493.2, 89.0`): **no photo source** (storeys/height derived from OSM sea-level roof `47.1 m`).
- **MD4A** (`w141910559`, 51.4 × 32.2 m, lv 5 / 22.6 m, c = `482.1, 103.9`): **no photo source** (storeys/height derived from OSM sea-level roof `47.1 m`).
- **MD5** (`w141910561`, 57.0 × 34.1 m, lv 4 / 16.8 m, c = `551.0, 104.7`): Houses Division of Graduate Medical Studies (SGDI); **no photo source** (height in `building_heights.json` is default guess).
- **MD7** (`w141910273`, 59.7 × 52.9 m, lv 6 / 23.1 m, c = `539.8, 74.0`): Former Saw Swee Hock School of Public Health / labs; **no photo source** (storeys derived from OSM sea-level roof `44.9 m`).
- **MD8**: Not present as a building in `world.json` (no footprint in OSM).
- **MD9** (`w141908093`, 60.0 × 32.7 m, lv 4 / 17.6 m, c = `531.4, -13.3`, 2 Medical Drive): **no photo source** (storeys derived from OSM sea-level roof `36.1 m`).
- **NUH Utility Block** (`r7803345_0`, `partsOnly`: `w1560211597` 9 lv / 36 m, `w546374637` 7 lv / 25 m, `w1560211595` & `r21410828_0` 3 lv / 12 m; 132.1 × 55.5 m, c = `641.2, 415.0`, 5A Lower Kent Ridge Rd): **no photo source**.
- **Service Block (NUH)** (`w453911871`, 61.2 × 120.4 m, lv 4 / 16.0 m, c = `711.1, 66.5`): **no photo source**.
- **Khoo Teck Puat National University Children's Medical Institute** (`w1561302440`, 50.2 × 23.5 m, lv 7 / 28.0 m, c = `706.8, 348.5`): **no photo source**.
- **Mr. Bean** (`w439134475`, 9.4 × 11.0 m, lv 1 / 4.0 m, c = `858.0, 255.8`, NUH Main Building part): **no photo source**.

---

## Sources

| URL | Licence | Author | What it backs |
|---|---|---|---|
| https://commons.wikimedia.org/wiki/File:Faculty_of_Science,_National_University_of_Singapore,_February_2020_(2).jpg | CC BY-SA 4.0 | Joshua Rommel Hayag Vargas | `md1-01.jpg` — MD1 (left) & S9 (right) disambiguation, vertical white fins, signage |
| https://commons.wikimedia.org/wiki/File:Centre_for_Translational_Medicine_(MD6),_February_2020.jpg | CC BY-SA 4.0 | Joshua Rommel Hayag Vargas | `md6-01.jpg` — MD6 stepped limestone fins, terracotta louvres, glazed wing |
| https://commons.wikimedia.org/wiki/File:MD6_Plaza,_NUS_Yong_Loo_Lin_School_of_Medicine,_February_2020.jpg | CC BY-SA 4.0 | Joshua Rommel Hayag Vargas | `md6-02.jpg` — MD6 SW plaza, `#NUS` sign, `MD6` sign, curtain wall |
| https://commons.wikimedia.org/wiki/File:MD6_and_National_University_Hospital,_National_University_of_Singapore,_February_2020.jpg | CC BY-SA 4.0 | Joshua Rommel Hayag Vargas | `md6-03.jpg` — MD6 SE elevation (`Medicine` sign) & NUH Ambulance bay |
| https://commons.wikimedia.org/wiki/File:NUS,_Medicine,_Nov_06.JPG | Copyrighted free use | User:Sengkang | `md11-01.jpg` — MD11 CRC E/NE elevation (with DSO behind) |
| https://commons.wikimedia.org/wiki/File:NUS,_Medicine_2,_Nov_06.JPG | Copyrighted free use | User:Sengkang | `medicine-md-01.jpg` — MD11 CRC porte-cochère, ribbon windows, signage |
| https://commons.wikimedia.org/wiki/File:NUS,_Medicine_4,_Nov_06.JPG | Copyrighted free use | User:Sengkang | `medicine-md-02.jpg` — MD10 mint facade, curved roof, DSO logo & portholes |
| https://commons.wikimedia.org/wiki/File:Entrance_E_of_the_National_University_of_Singapore_20210426_165000.jpg | CC BY-SA 4.0 | ZKang123 | `medicine-entrance-e-01.jpg` — DSO @ Kent Ridge, MD11, MD1 skyline at Entrance E |
| https://commons.wikimedia.org/wiki/File:Atrium_of_Medicine%2BScience_Library.jpg | CC BY-SA 4.0 | NoPhysicist | `msl-01.jpg` — Medicine+Science Library 4-storey atrium & spiral stair |
| https://commons.wikimedia.org/wiki/File:NUH_Main_Building_(2025)_-_img_01.jpg | CC BY 4.0 | Chainwit. | `nuh-main-01.jpg` — NUH Main Building Lobby F (2025) & KR MRT Exit A roof |
| https://commons.wikimedia.org/wiki/File:NUH_Main_Building_(2025)_-_img_02.jpg | CC BY 4.0 | Chainwit. | `nuh-main-02.jpg` — NUH Main Building, NUCOHS SW, KR MRT stepped trellis |
| https://commons.wikimedia.org/wiki/File:NUH_Main_Building_(2025)_-_img_03.jpg | CC BY 4.0 | Chainwit. | `nuh-main-03.jpg` — NUH Main Building close-up cladding, `1 MAIN BUILDING`, red canopy |
| https://commons.wikimedia.org/wiki/File:National_University_Hospital,_Nov_06.JPG | Copyrighted free use | User:Sengkang | `nuh-main-04.jpg` — NUH Main Building 1986 concrete fin facade (historical) |
| https://commons.wikimedia.org/wiki/File:National_University_Hospital_05-12-2024.jpg | CC BY-SA 4.0 | LN9267 | `nuh-main-05.jpg` — NUH Medical Centre NE elevation & `3 MEDICAL CENTRE` sign |
| https://commons.wikimedia.org/wiki/File:NUH_Medical_Centre_(2025)_-_img_05.jpg | CC BY 4.0 | Chainwit. | `nuh-mc-01.jpg` — NUH Medical Centre SE facade, carpark base, palms |
| https://commons.wikimedia.org/wiki/File:NUH_Medical_Centre_(2025)_-_img_01.jpg | CC BY 4.0 | Chainwit. | `nuh-mc-02.jpg` — NUH Medical Centre full SE elevation & sky-garden notch |
| https://commons.wikimedia.org/wiki/File:NUH_Medical_Centre_(2025)_-_img_02.jpg | CC BY 4.0 | Chainwit. | `nuh-mc-03.jpg` — NUH Medical Centre SE + NW 3-storey podium wing |
| https://commons.wikimedia.org/wiki/File:NUH_Medical_Centre_(2025)_-_img_06.jpg | CC BY 4.0 | Chainwit. | `nuh-mc-04.jpg` — NUH Medical Centre SE/NE corner core, louvre screen, bougainvillea |
| https://commons.wikimedia.org/wiki/File:KRW_Facade2_final.jpg | CC BY-SA 3.0 | sunshine2010 | `nuh-krw-01.jpg` — Kent Ridge Wing SW elevation, space-frame canopy, glass facade |
| https://commons.wikimedia.org/wiki/File:NUHS_Tower,_Singapore_(2025)_-_img_01.jpg | CC BY 4.0 | Chainwit. | `nuhs-tower-01.jpg` — NUHS Tower Block SE/E facade, cantilever box, roof fins, sign |
| https://commons.wikimedia.org/wiki/File:National_University_Centre_for_Oral_Health_05-12-2024.jpg | CC BY-SA 4.0 | LN9267 | `nucohs-01.jpg` — NUCOHS SE fluted facade, sky terrace, overhead bridge |
| https://commons.wikimedia.org/wiki/File:National_University_Centre_for_Oral_Health,_February_2020.jpg | CC BY-SA 4.0 | Joshua Rommel Hayag Vargas | `nucohs-02.jpg` — NUCOHS NW rounded corner, vertical fins, white frame bands |
| https://commons.wikimedia.org/wiki/File:CC23_Kent_Ridge_MRT_Exit_A_20210426_155844.jpg | CC BY-SA 4.0 | ZKang123 | `krmrt-exit-a-01.jpg` — Kent Ridge MRT Exit A steps, canopy, signage, NUH backdrop |
| https://commons.wikimedia.org/wiki/File:CC23_Kent_Ridge_MRT_Exit_A_20210426_165800.jpg | CC BY-SA 4.0 | ZKang123 | `krmrt-exit-a-02.jpg` — Kent Ridge MRT Exit A side ramp, red soffit, V-struts |
| https://commons.wikimedia.org/wiki/File:CC23_Kent_Ridge_MRT_Exit_A_20210426_170254.jpg | CC BY-SA 4.0 | ZKang123 | `krmrt-exit-a-03.jpg` — Kent Ridge MRT Exit A colonnade V-columns, steps, interior |
| https://commons.wikimedia.org/wiki/File:CC24KentRidge.jpg | Public domain | T201911 | `krmrt-02.jpg` — Kent Ridge MRT Exit structural steel wing-roof & V-columns (2011) |
| https://commons.wikimedia.org/wiki/File:KentRidgeMRT.JPG | CC BY-SA 3.0 | Circleline4 | `krmrt-03.jpg` — Kent Ridge MRT Exit A interior & NUH red canopy oculus (2011) |
| https://www.openstreetmap.org/ (API 0.6 ways/relations) | ODbL 1.0 | OpenStreetMap contributors | Building footprints, `building:levels`, `partsOnly` parts, `roof:colour`, addresses |
| https://www.rmjm.com/ & http://newshub.nus.edu.sg/headlines/0712/ctm_04Jul12.php | Copyrighted (facts only) | RMJM / NUS News | MD6 15-storey + 9-storey wing, opened 3 Jul 2012, 41,500 m², L5 terrace; MD1 RMJM+CPG |
| https://www.kahlerslater.com/ & https://www.nuhs.edu.sg/ | Copyrighted (facts only) | Kahler Slater / NUHS | NUH Medical Centre 20 storeys (Kahler Slater + CIAP, 2013); NUHS Tower opened Oct 2010 |
| https://bharchitects.com/ & https://a61.com.sg/ | Copyrighted (facts only) | B+H Architects / A61 | NUCOHS 11 storeys, B+H + A61, ~30–34k m² GFA |
| https://landtransportguru.net/kent-ridge-station/ | Copyrighted (facts only) | Land Transport Guru | Kent Ridge MRT Exits A–E layout, Exit B no lift (bus stop 15139) |
| https://www.designinglibraries.org.uk/ & NUS Libraries | Copyrighted (facts only) | Designing Libraries / NUS | Medicine+Science Library 4 storeys, former Dentistry building, opened Jun/Aug 2023 |


---

## Modelling Verification Notes (`campus/medicine/`)

- **NUCOHS (`w425242348` / `w1559926569`)**: OSM footprint vertices confirm the rounded vertical-fin corner (`nucohs-02.jpg`) is the **SW** corner (`[738.5, 117.4]`..`[742.9, 121.8]`), the interlocking white C-frames and sloped roof truss run along the **south** elevation (`z ≈ 121.9`, matching `nuh-main-02.jpg`), the fluted white precast wing with recessed sky-terrace cut-out (`nucohs-01.jpg`) is on the **SE** corner, and the bronze-framed atrium + `Dentistry` sign face **NE**.
- **MD1 (`w141912739`) vs S9 (`w141906130`)**: S9 sits north-west of MD1 (`c = 400, 68` vs `454, 140`); `md1-01.jpg` looks SSW from north-east of S9 toward MD1's north front (`[420.4, 101.3]`..`[499.1, 130.3]`).
- **CeLS (`w141913023`) & MD2 (`w141912951`)**: Both sit on steep Kent Ridge slopes (`dh = 23.6 m` and `11.5 m`). Setting `area.ts` heights to `31.5 m` (CeLS, bringing roof to ~`64 m` matching OSM's `63.8 m` elevation) and `23.5 m` (MD2) keeps the upper storeys above uphill ground.
- **Kent Ridge MRT Exit B (`w167631174`)**: Replaces landmark road `w439837569` (covered descending escalator) and lowers the generic 16 m / 4-storey height to a 1-storey 4.3 m granite escalator enclosure facing bus stop 15139.

## Rebuilt from newer photos (December 2026)
These replace what sections 9, 10, 12, 13 and the MD2 entry say where they differ. The photos stay private; `sources` in each module names them.
- **MD11** was re-clad before July 2022: long metal strips in three greys, dark ribbons under hoods, a dark mesh cube with `MEDICINE MD 11` on the Medical Drive corner. The 2006 photos show the old white skin. Solved camera (643.9, 39), looking 259 degrees; wall top 49 m.
- **MD10**: the wall facing Medical Drive reads `MD10` in 2022. Same camera, looking 310 degrees; gable 35.8 m.
- **Medicine+Science Library**: the corner drum has centre (612.5, -27.3) and radius 22.4 m, four storeys of 4.7 m (`campus/medicine/library.ts`).
- **CeLS and Brenner Centre** share outline `w141913023`. The rounded glass tower at the north-west belongs to the Brenner Centre. Its sign box stands on the south end of the narrow limb that the map gives to MD2 (`w141912951`). Enlarged, the sign reads `BRENNER CENTRE / FOR MOLECULAR MEDICINE / 30 MEDICAL DRIVE`; the figures are blurred. Solved camera (529, 203.6), looking 278 degrees; long front 57 m, tower 65 m plus an open crown.
- **MD2**: glass cube to 45 m, stone body to 42.3 m, west part about 47 m. Camera (626.5, 182.9), looking 261 degrees.
