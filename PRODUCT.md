# NUS Simulator

A 1:1 model of the National University of Singapore's Kent Ridge campus and University Town that opens from a link in a desktop or mobile browser, at `https://nus.anselmlong.com`.

## Who it is for

Students, alumni, incoming students and anyone curious about the campus. They open a link and are standing in it.

## What it does

- Shows the whole campus: terrain, buildings, landmarks, walk-in interiors, roads, paths, covered linkways, bridges, stairs, bus stops, signs, trees and planting, in daylight.
- Lets you explore as a third-person student avatar (or switch to first-person), walk, sprint, jump, fly, teleport between areas, pet the 17 campus cats and one dog (`E`), and hop on rideable D1/D2/A1/A2 ISB shuttle buses (`E`) or drive one (`F`).
- Gives wandering a point: a passport of places, cats and tricks, food carts with a kick, bike stunts off real stairs, tissue packets, emotes and a flock of chickens, all with sound made in the browser.
- Has people in it: Bro at Cool Spot, 15 invented characters with small favours to run across campus, and passers-by on the real footpaths. Lines and places are in `app/npc-cast.ts`. `node tools/people-ground.ts` works out where they may walk, and must run again after a bake that moves walls or roads.
- Shows every cat on a campus map (`C`) drawn from `data/world.json` by `node tools/campus-map.ts`.
- Connects players live over WebSockets (`wss://ws.nus.anselmlong.com`) with real-time avatars, filtered campus chat (`/`), overhead speech bubbles, and display names.

## What matters most

1. **It looks like NUS.** Positions, footprints, heights, terrain and paths are in real metres. Someone who studied here should recognise each place at a glance.
2. **It is honest.** Every modelled shape names its source. What no source backs stays plain and is listed as a guess.
3. **It is smooth.** At most 300 draw calls in a normal view (typical views use far fewer), 60 fps on an ordinary laptop and 30 fps on a mid-range phone.
4. **It opens fast.** The coarse campus appears first and detail streams in around you.

## How it is built

`node bake/main.ts` turns survey data and the building modules in `campus/` into compressed tiles. The browser streams the tiles near you and draws them. See `docs/BUILDING.md` for modelling and `DESIGN.md` for the look.
