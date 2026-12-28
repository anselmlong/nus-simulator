# utown-core: ERC, Stephen Riady Centre, CREATE, Town Plaza, Town Green, entrance

Conventions. World x = east, z = south, metres, origin 1.2966 N 103.7764 E. "OSM" = tags pulled 2026-12-23.
Hex values are small averaged patches from the named photo; the light is stated where it is not plain daylight.
Camera x, z come from Commons geotags (phone GPS, about +-15 m, worse beside towers). "Plan" coordinates come from a fit of the
architect's floor plan to world polygon w125774787 (0.1636 m/px, residual 3 to 8 m): right to about 5 m, not better.
Words marked (view-only) come from a copyrighted page that was looked at and not saved.

## Conflicts with world.json to fix first

| Item | world.json | Evidence | Confidence |
|---|---|---|---|
| Stephen Riady Centre massing | one solid extrusion, h 16 | five or more separate volumes round open covered streets, under curved metal roofs and planted decks; hall and lecture theatre roofs about 21 m, disc top about 23.5 m above L1 | massing high, heights medium (scaled from the section) |
| SRC disc canopy w438349842 | h 3.5 | disc sits above the third storey, about 20 to 23.5 m above L1 | high that 3.5 is wrong |
| Create Tower | h 64, plain box | three offset slabs, four stacked sky terraces, open roof trellis; architect section scales to 4.4 to 4.7 m a floor, roof 72 to 77 m, trellis top 82 to 89 m. create-01, scaled on the known length of the Enterprise bar (0.25 m/px), gives roof at least 71 m, trellis top at least 78 m, CREATE slab top about 56 m, measured from the lowest visible point (trees hide the base) | storeys high; metres medium |
| Create (three bars) w420847275 | one h 24, L 6 | architect gives three bars of 5, 6 and 7 storeys | high; which bar has which count is inferred |
| Ngee Ann Kongsi Auditorium w124550688 | extruded from ground | glazed drum lifted on columns (OSM building:min_level 1, and erc-04) | high |

---

## 1. Stephen Riady Centre (SRC)
- **World**: w125774787, h 16, L 4. Disc canopy w438349842 at (-433,-924). Pool polygon x -454..-437, z -973..-938. Flavours node w1187504674, level 2. Sports hall nodes (-488,-941) and (-489,-931).
- **Facts**: DP Architects, 2012, 23,880 m2 (ArchDaily). Opened January 2013 as the EduSports Complex, with a 15 m climbing wall and Flavours on level 2 (NUS Provost blog). Three public storeys plus basement car park; storey about 5.3 m (scaled from the section, medium).

**Massing (plan coordinates)**. Do not extrude the outline. The volumes are:

| Volume | Corners x,z | Notes |
|---|---|---|
| Sports hall 1 (training) | (-517,-964) (-484,-962) (-485,-931) (-518,-930) | vaulted metal roof that curves down to become the wall |
| Sports hall 2 (competition) | (-510,-909) (-485,-931) (-465,-894) (-493,-878) | same roof type |
| Orchestra and dance block | (-456,-885) (-428,-868) (-448,-835) (-477,-852) | |
| Lecture theatre block | (-424,-865) (-391,-846) (-410,-816) (-444,-832) | |
| South-east lecture block | (-391,-845) (-363,-829) (-381,-798) (-405,-812) | |
| Green roof strip, Town Green side | (-469,-970) (-452,-925) (-418,-912) (-393,-895) (-410,-866) (-455,-892) (-471,-916) | north bar: office and student centre L1, gym L2, pool L3 |
| Green roof over the open food court | (-388,-892) (-379,-890) (-352,-859) (-363,-837) (-404,-863) | roof garden at L3 |
| Disc canopy | diameter about 36 m, centre (-438,-910) on the plan, (-433,-924) in OSM | position good to about 10 m |
| South-west entry canopy | teardrop (-490,-870) (-464,-888) (-476,-859) | covers the grand stair, foot about (-484,-865) |

Between the volumes are naturally ventilated streets, open at the ends, not corridors in a solid.

- **Pool, L3**: kidney outline (-453,-962) (-442,-967) (-442,-941) (-438,-931) (-448,-929) (-455,-939). Agrees with the OSM polygon to about 5 m. Straight infinity edge faces Town Green (east); sun deck on the west; timber deck and pump room at the north; pool office and sick bay behind. The parapet is dark blue mosaic with a glass and steel rail on top.
- **Flavours, L2**: the air-conditioned court is the north-west half, the open-air court the south-east half. Stalls stand in two curved rows, five or six in an arc on the south side and a cluster round a spiral grand stair in the middle. A wide open street runs behind. A footbridge leaves the east side, (-350,-854) to (-337,-846), to CREATE.
- **BACKLOG item, Flavours east passage**: the plan shows an opening at the east tip, beside the stair and lift, straight into the open-air court.
- **BACKLOG item, east-tip stair**: open to the sky, curved, black treads inside a white curved parapet, and it runs L1 to L2 to L3 roof garden. Seen on the L1 to L3 plans and in create-02.

**Elevations**
- *Town Green side, north-east (src-01, src-02, create-02).* Three parts, left to right in src-01:
  - Left block (open food court end): two storeys of dark flush curtain wall, mullions about 1.2 to 1.5 m apart, between white slab bands with big rounded corners. It floats over a recessed glazed ground floor on round white columns that carry coloured tenant wraps.
  - Centre: concave white wall with three open gallery storeys. You see daylight through them. Small square and slot windows are scattered at random, each with a timber-coloured reveal.
  - Right block: white band carrying the name; dark glazed gym strip behind trees below it; blue pool parapet above; then the open pool deck with white round columns and a pale blue soffit band. A thin metal-edged awning with a rounded end shades the ground floor cafe.
- *Disc canopy (src-01).* Pale metal rim about 0.6 to 1 m deep, dark underside with a square grid of louvres on dark steel beams. It rests on a few tall round white columns and shorter ones on the roof. Two small dark box caps sit on top. It overlaps both side blocks, not just the gap.
- *South-west drop-off (view-only, DPA page).* White teardrop canopy with a recessed ring, on four round white columns; about 20 wide grey granite steps with light bollards; to each side champagne-taupe standing-seam roofs that curve down to the ground; dark glazed gables; beige coursed stone cladding.
- *West side from Clementi Road (clementi-02, -03, -05)*: mostly trees; use only for the road, parapet and tree mass.
- **Roof**: standing-seam metal vaults, brown in shade, silver-grey from above (create-01, at left of the tower); planted decks elsewhere; roof-edge planting visible above the pool deck.
- **Colours**: white wall #B4B2A6 to #B5B8B1; dark glass #191B20; disc rim #BBBBB2; disc underside #232527; pool tile #242F41; pool soffit band #B3CCD0; metal roof #574D40 (create-02, overcast) and #90969E (create-01, distant evening).
- **Signage**: "STEPHEN RIADY CENTRE", black raised sans capitals, one line, on the white band below the pool, right of the disc (src-01). South-west: "STEPHEN RIADY / CENTRE", silver, slightly italic sans capitals, two lines on a low curved stone wall (view-only). A blue NUS banner below the first sign was temporary (2014).
- **Ground**: tan exposed-aggregate promenade #BEA38A with crazed joint lines; pale granite kerb #DEC9AB, about 0.45 m high and wide enough to sit on; interior streets are crazy-paved grey stone with white planters (view-only).
- **Best photo**: src-01. Geotag (-393,-951) is wrong for the view; it was taken from an upper ERC floor, about (-400,-985), eye about 9 to 11 m above the lawn, looking south-south-west. Not surveyed.
- **Confidence**: Town Green side high; south-west high on form, no saved photo; roof plan medium.
- *College Avenue West drop-off (KartaView 1872629177, 2023-03-09, CC BY-SA 4.0, 360 panorama from (-443.4, -837.3), view-only).* Road-level drive-in bay under a deep eave with a brown metal soffit and downlights on dark steel struts, open on the road side; curved tan tiled wall about 1.2-1.5 m high with round white columns behind; dark double door at drive level; dark blue board with an orange top beside it. Round the north-east corner a curved white upstand wall about 3 m high over a services bay (louvres, steel doors, bike rack, hydrant) on a kerbed apron with black-and-orange chevron bollards, and a straight stair up the wall. Walls white render, roofs champagne standing seam.
- **Unknown**: north and west faces of the halls, exact canopy heights, stall names today, food court ceiling and furniture. No open photo of the pool deck itself.

## 2. Education Resource Centre (ERC) and Ngee Ann Kongsi Auditorium
- **World**: w124549217, h 16, L 4; auditorium w124550688, h 16, L 4. W Architects. Four storeys round a courtyard of retained Tembusu trees (architect text, read only as a search quote). building_overrides.json says 3 levels; erc-04 shows ground, open deck L2, glazed L3 and a set-back top floor, so 4 is right.
- **Massing**: free-form rounded plan, each floor slab a different outline, so terraces step in and out. Large open court in the middle with mature trees rising through it. Level 2 on the south is an open deck on round columns.
- **Roof**: planted roofs as overlapping polygons with metal edges (view-only aerial). The auditorium has a separate up-swept roof that oversails its drum, metal fascia #A09C95, dark underside #393A34.

**Elevations**
- *South, to Town Green (erc-04, eye level)*: ground floor Starbucks behind dark glass; above it a smooth grey curved parapet with the name; open deck; continuous strip of pale blue glazing at L3, panels about 1 m wide by 2.5 m; thick white rounded fascia bands; recessed top terrace with vertical-bar rail. At right, the auditorium: rounded glass drum about two storeys tall on white columns, faceted panels, thin steel mullions, dark at one side and pale at the other. In front, a thin white curved flat canopy on slim posts over the terrace seats.
- *West drop-off (utown-sunrise-01, and utown-res/utown-towers-02)*: rounded glazed prow at L3 with white bands, big round columns, grey undulating covered walkway on thin blade posts.
- *Courtyard (erc-01, -02, -03)*: white solid balustrade bands about 1.2 m deep at each floor, grey ledges below them, glazing with close vertical mullions at the top floor, dark ground floor with vertical pale strips. Red stair wall.
- *Interior (erc-05, erc-06)*: corridor with rust-red textured wall; auditorium seating. Low value for the outside model.
- **Colours**: white band #D2D7D1 (erc-04), #DEDAD7 (erc-02); name parapet #898987; canopy #CBD0CC; glass #718B9D, #767C79, #4A4A44; stone plinth #60574C; court paving dry #88614E with coping #AF8570; drum stools #5C534C.
- **Signage**: "EDUCATION RESOURCE CENTRE", dark raised sans capitals, one line on the grey L1 parapet, south side.
- **Ground**: three or four long stone steps up from the lawn; white bud-shaped sculpture at the south-east; court has red-brown plank paving in mixed tones, two-tier curved bench ring about 10 m across round one big multi-trunk tree, fern beds, about 15 grey tapered drum stools about 0.45 m high.
- **Best photo**: erc-04, camera (-388,-943), eye 1.6 m, looking north.
- **Confidence**: south and courtyard high; north and east faces unknown. Tree species in the court not confirmed from the photo (text says Tembusu). Unknown: exact slab outlines, ramp and stair positions.

## 3. CREATE Tower and wings
- **World**: Create Tower w125842215, h 64, L 16; Create w420847275, h 24, L 6. Perkins+Will with DP Architects, landscape SWA, 2013, 700,000 ft2. 16-storey tower and bars of 5, 6 and 7 storeys, three-storey sky terraces, fritted glass plaza canopy, 15 m green wall.

**Tower massing (create-01, -02, -03, -04; utown-res/utown-skyline-02)**. Three parallel slabs that slide past each other, with blank white or grey end walls:
  1. tall north-west slab
  2. central slab, carries the open steel trellis
  3. lower south-east slab, top about 3 to 4 storeys below, wearing the red CREATE sign

- Four stacked sky terraces on the plaza side near (-286,-797); three are three storeys tall, the top one four. White slabs, round white columns, timber soffits, glass rails, six or seven vine cables per bay.
- The tower proper is only about 55 m wide seen from the south-south-east (same scaling); the OSM outline is wider because it includes podium and canopy.
- A second garden void, about three storeys, low on the south-west side toward the AYE.
- Podium of about three storeys in beige stone with a green roof.
- **Roof**: white open steel frame about two storeys tall over plant and blue screens; vines; exhausts.
- **Tower faces**: horizontal stripes. Each storey is one clear green-grey strip and one paler fritted strip, with a thin projecting shade per floor. Blank white end wall at the south-west corner; a second white blade beside the CREATE slab. Dark horizontal louvres over the north corner stair. Dark panels, read as solar shades, on part of the east face.
- **Bars**: three long parallel bars, staggered back. Each storey: green glass strip over grey spandrel, modules about 1.5 m. Grey ribbed metal parapet at the top carries the name. White end frame at the east end of Enterprise. Plaza ends lift on round columns over food outlets, timber soffit. Roofs carry solar arrays on white curved-edge steel frames, silver exhaust stacks and white plant rooms (utown-res/utown-towers-01).
- **Colours**: clear strip #394B50; frit strip #5F6968 (overcast), #58686E (evening); white wall #969895 (overcast); louvres #53585A; podium stone #8A8277 (overcast) to #D2C2AB (sun, from Kent Vale); end wall grey #A19C89; bar parapet #666D75 (evening). utown-towers-01 is shot through tinted glass, so its greens are not trustworthy.
- **Signage**: "CREATE" red sans capitals, on the grey top band of the lower slab, facing south, over the AYE. "RESEARCH" (north bar), "INNOVATION" (middle), "ENTERPRISE" (south, nearest the AYE): dark grey sans capitals at the left end of each parapet as seen from the south-west. White-lit names repeat at the plaza ends at night (create-05).
- **Best photo**: create-01, geotag (-136,-438), high floor, eye roughly level with the bars' roofs, looking north-north-west. create-02 from upper ERC, geotag (-395,-976), looking south-south-east.
- **Confidence**: high on form and colour from south and north-west; medium on metres. **Unknown**: north-east face of the bars, exact sky terrace depth, which bar has 5, 6 or 7 storeys (Enterprise looks lowest).

## 4. Town Plaza, Fine Food and plaza shops
- **World**: Town Plaza r15314907_0, h 16. Link roof w1151101087 at (-219,-779).
- **Form**: open plaza under a white steel canopy with fritted glass, about three storeys up, on tall white blade or square columns; it is a roof over open air, not a building. Bars' undersides form the edges (town-plaza-01, -02, create-04, create-05).
- **Ground**: grey granite planks #A09D9B, long grey granite benches, saucer planters, shallow pools with jets, fan palms and small feathery trees.
- **Shops seen**: Jollibee, open red interior at a bar corner (2024, geotag (-287,-841)); PastaMania food truck (2025, (-254,-793)). The 2016 NUS map lists Koufu, Cheers, Hwang's, Sapore, Spice Table, Royals Bistro and Subway; treat as history.
- **Best photo**: town-plaza-01, camera (-287,-841), eye 1.6 m.
- **Fine Food**: no source. No open or viewable photo of its frontage or inside was found.
- **Confidence**: materials high, canopy outline medium, tenant positions low.

## 5. Town Green
- **World**: lawn w125775139, shrubs w125775138. OSM grass outline is usable as is.
- **Form (src-01, src-02, erc-04)**: gently dished lawn; inner granite kerb; then a second mown strip; the tan promenade about 5 m wide; two more curved seat kerbs stepping up the west bank with grass between. Five mature trees were kept (AWP text, search quote only).
- **Details**: small dark red steel bench-arms on the kerbs, a slim white and orange wayfinding pillar about 2.2 m high, a clump of seven or eight young trees on the lawn's south-west corner.
- **Colours**: lawn #6C793C (sun), #5F6734 (shade); kerb #DEC9AB; path #BEA38A.
- **Confidence**: west and south-west high; east side low.

## 6. UTown entrance, Dover Road
- **Photo**: utown-entrance-01, geotag (-377,-1360), eye level.
- **Form**: two overlapping low free-standing slabs on a grass bank under mature trees. Blue slab: NUS crest and name, orange stripe at the base. White slab: "University Town", dark, letter-spaced sans, upper and lower case.
- **World id**: none. **Unknown**: exact size, gate or barrier, the Clementi Road entrance sign.

## 7. Minor structures
- Roof w1136122283 at (-442,-845): no source.
- Create Way link roof w1151101087: no close photo; the college link walkway arrives here (see ucc-sports).
- Clementi Road edge: concrete parapet with three metal rails, dense roadside trees (clementi-03, -05).

---

## Sources

Every saved photo was viewed and downscaled from the page below. "Copyrighted free use" is the Commons tag for: any use, no conditions.

| File | URL | Licence | Author | Backs |
|---|---|---|---|---|
| clementi-02 | https://commons.wikimedia.org/wiki/File:Mapillary_%28filipb%29_2026-05-27_03H19M33S000_%28998840439412036_at_qzOwv7pAUhe9WFjbZEYmHk%29_taken_with_Apple_iPhone.jpg | CC BY-SA 4.0 | filipb | Clementi Road edge |
| clementi-03 | https://commons.wikimedia.org/wiki/File:Mapillary_%28filipb%29_2026-05-27_03H19M36S000_%281862122127817350_at_qzOwv7pAUhe9WFjbZEYmHk%29_taken_with_Apple_iPhone.jpg | CC BY-SA 4.0 | filipb | Clementi Road edge, parapet |
| clementi-05 | https://commons.wikimedia.org/wiki/File:Mapillary_%28filipb%29_2026-05-27_03H19M42S000_%282018514415541067_at_qzOwv7pAUhe9WFjbZEYmHk%29_taken_with_Apple_iPhone.jpg | CC BY-SA 4.0 | filipb | Clementi Road edge, trees |
| create-01 | https://commons.wikimedia.org/wiki/File:CREATE_Tower,_National_University_of_Singapore_15Jul2026.jpg | CC BY 4.0 | RFNirmala | tower, bars, signs, SRC roofs, College Link bridge |
| create-02 | https://commons.wikimedia.org/wiki/File:CREATE_Tower,_University_Town,_National_University_of_Singapore_-_20140920.jpg | CC BY-SA 3.0 | Smuconlaw | tower north-west side, SRC east tip |
| create-03 | https://commons.wikimedia.org/wiki/File:CREATE_Tower,_National_University_of_Singapore_at_night_13Jul2026.jpg | CC BY 4.0 | RFNirmala | tower at night, same viewpoint |
| create-04 | https://commons.wikimedia.org/wiki/File:CREATE_Tower,_University_Town,_National_University_of_Singapore,_at_night_-_20140920.jpg | CC BY-SA 4.0 | Smuconlaw | sky terraces, plaza canopy |
| create-05 | https://commons.wikimedia.org/wiki/File:CREATE,_University_Town,_National_University_of_Singapore,_at_night_-_20140920.jpg | CC BY-SA 4.0 | Smuconlaw | bar ends, names lit at night |
| erc-01 | https://commons.wikimedia.org/wiki/File:Education_Resource_Centre,_University_Town,_National_University_of_Singapore_-_20140920-01.jpg | CC BY-SA 3.0 | Smuconlaw | ERC courtyard |
| erc-02 | https://commons.wikimedia.org/wiki/File:Education_Resource_Centre,_University_Town,_National_University_of_Singapore_-_20140920-02.jpg | CC BY-SA 3.0 | Smuconlaw | ERC courtyard paving, bench ring |
| erc-03 | https://commons.wikimedia.org/wiki/File:Education_Resource_Centre,_University_Town,_National_University_of_Singapore_-_20140920-03.jpg | CC BY-SA 3.0 | Smuconlaw | ERC courtyard, slab bands |
| erc-04 | https://commons.wikimedia.org/wiki/File:National_University_of_Singapore_-_Education_Research_Centre_6Jul2026.jpg | CC BY 4.0 | RFNirmala | ERC south, auditorium, Tembusu, Cinnamon, Elm |
| erc-05 | https://commons.wikimedia.org/wiki/File:Corridor_outside_the_Ngee_Ann_Kongsi_Auditorium,_Education_Resource_Centre,_University_Town,_National_University_of_Singapore_-_20140920.jpg | CC BY-SA 4.0 | Smuconlaw | interior corridor |
| erc-06 | https://commons.wikimedia.org/wiki/File:Ngee_Ann_Kongsi_Auditorium,_Education_Resource_Centre,_University_Town,_National_University_of_Singapore_-_20140920.jpg | CC BY-SA 4.0 | Smuconlaw | auditorium interior |
| src-01 | https://commons.wikimedia.org/wiki/File:EduSports_Complex,_University_Town,_National_University_of_Singapore_-_20140920-01.jpg | CC BY-SA 3.0 | Smuconlaw | SRC Town Green side, disc canopy, lawn |
| src-02 | https://commons.wikimedia.org/wiki/File:EduSports_Complex,_University_Town,_National_University_of_Singapore_-_20140920-02.jpg | CC BY-SA 3.0 | Smuconlaw | SRC Town Green side, lawn |
| town-plaza-01 | https://commons.wikimedia.org/wiki/File:Jolibee_at_NUS_%282024%29.jpg | CC BY-SA 4.0 | ZKang123 | plaza ground, Jollibee |
| town-plaza-02 | https://commons.wikimedia.org/wiki/File:Pastamania_food_truck_in_NUS_University_Town_20251024_113552.jpg | CC BY-SA 4.0 | ZKang123 | plaza, canopy columns, food truck |
| utown-entrance-01 | https://commons.wikimedia.org/wiki/File:National_University_of_Singapore_UTown_entrance_%28Dover_Road%29_12Jul2026.jpg | CC BY 4.0 | RFNirmala | Dover Road name sign |
| utown-sunrise-01 | https://commons.wikimedia.org/wiki/File:University_Town_at_sunrise,_National_University_of_Singapore,_February_2020.jpg | CC BY-SA 4.0 | Joshua Rommel Hayag Vargas | ERC west side |

View-only pages (copyright; nothing saved):

| URL | Backs |
|---|---|
| https://www.archdaily.com/600305/stephen-riady-centre-dp-architects | SRC area, section, photos |
| https://archello.com/project/stephen-riady-centre | SRC floor and roof plans |
| https://www.dpa.com.sg/projects/stephen-riady-centre/ | SRC south-west entry, dusk view |
| https://blog.nus.edu.sg/provost/2013/01/17/edusports-complex-at-university-town | opening, climbing wall, Flavours level |
| https://www.archdaily.com/604001/create-perkins-will | CREATE plan, section, photos |
| https://perkinswill.com/project/create/ and https://www.dpa.com.sg/?p=959 | storeys, architects |
| https://meinhardtgroup.com/portfolio-item/create-nus/ | green wall, solar |
| https://legacy.yale-nus.edu.sg/stories/the-architecture | aerial of UTown roofs |
| https://world-architects.com/en/projects/view/nus-university-town-nus-utown | ERC and Town Green text; page refused automated reading, so only a search-engine quote was read |
| https://map.nus.edu.sg/assets/campusmap/pdf/campus_map_full_version.pdf | 2016 tenants |
| https://www.openstreetmap.org (ODbL, OpenStreetMap contributors) | ids, levels, pool, lawn |

---

## 8. Rebuild notes (campus/utown modules)

Labels: **measured** is solved from a photo or read off survey data, **inferred** follows from those, **guess** has no source.

- **Cameras** (measured by resection against OSM corners): src-01 at (-397,-987), eye 17.1; create-02 at (-385,-984), eye 16.9; create-01 at (-129,-422), eye 66; town-plaza-01 at (-302,-841), eye 15.95. The geotags differ by up to 30 m. erc-02 has no solve: its spot is placed by eye at the east gallery of the south court.
- **Levels in metres** (inferred from those solves): green and promenade 9.0; Riady L1 9.15; plaza, Riady L2 and College Link 14.4; Riady L3 19.75; pool deck 19.9; Riady roof garden 22.7. ERC café terrace 10.7, ERC deck 15.3.
- **CREATE Tower plan** (measured bearings, create-02 and utown-skyline-02): the OSM outline is podium plus tower. Three offset slabs stand on it. Two readings of the outline were tried; only this one puts the corners on create-02's bearings and matches the notch in the podium. A storey of 4.95 m makes the parapet land where create-02 shows it.
- **CREATE wings**: names RESEARCH, INNOVATION, ENTERPRISE from create-01 and -05. Storey counts 5, 4 and 3 over two lifted floors are inferred from create-01.
- **Conflicts settled**: dossier section 1 puts L1 and L2 of the Riady Centre on different sides; the promenade enters at L1 and the plaza at L2, which agrees with src-01 and the DP Architects section. OSM draws roofs w438349842 and w1136122283 as buildings; src-01 shows them as canopies of the centre, so they are part of it.
- **ERC courts** (erc-01 to -03): galleries, ledges, dark wall with pale strips, bench ring, tail, stools, fern beds and red stair are from the photos. The court floor at café level is inferred: the gallery coping sits at the photographer's eye, one storey above the paving, and daylight shows through that storey as it does through the open deck in erc-04. Which of the two courts it is, and the passage in beside the café, are guesses.
- **Guesses that matter**: College Avenue West at 5.8 to 6.4 m; Riady elevations on the street and road sides; south-west canopy outline; Flavours stall order and wording (dishes, never tenant names); the Fine Food room; the plaza high canopy outline; the Dover Road name wall, placed to about 10 m.
