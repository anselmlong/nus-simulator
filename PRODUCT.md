# NUS Simulator — Product Truth

## What It Is
A 1:1 walkable, bikeable, flyable 3D browser simulator of the **National University of Singapore (Kent Ridge & University Town)** built from real OpenStreetMap footprints, roads, walkways, sports facilities, and real Kent Ridge elevation data, hosted at `https://nus.anselmlong.com`.

## Audience & Scene
NUS students, alumni, incoming freshies, and curious Singaporeans opening a link in a desktop or mobile browser (daytime campus study breaks, late-night dorm procrastination, sharing in Telegram groups). The visitor is immediately inside the 3D campus — the 3D world is the artifact, and the UI exists to orient, launch, customize, navigate, and connect without ever feeling like a Stanford Simulator clone or generic dark-glass AI template.

## Core Experience & Features
- **1:1 Real OpenStreetMap Campus:** 1,364 buildings, 4,673 roads/footpaths/covered linkways/bridges, real Kent Ridge hill relief (74.7 m), crisp vector sports tracks, tennis/basketball/soccer pitches, plazas, carparks, pools, and 15+ hand-crafted NUS landmarks (UTown ERC, Stephen Riady Centre + circular disc canopy + rooftop infinity pool, CREATE Tower, Town Plaza, College Link Bridge, Central Library & Forum, COM1/COM3, SDE4, UCC, University Hall, YIH, USC, Kent Ridge MRT CC24).
- **Traversal:** Walk/sprint/jump, campus bicycle (`B`, bell `G`), **Creative Fly** (`X` or double-tap `Space`), and toggleable parkour abilities (web swing `R`, glide, wall-run, charge jump `C`, ledge mantle).
- **Living Campus:** 12 rideable AI ISB shuttle buses on the current network (`A1`, `A2`, `D1`, `D2`, `K`, `R1`/`R2`; sourced stop sequences in `scripts/data/isb_network.json`) on real campus roads & 30 real bus stops (`E` to board/alight), 42 NUS student NPCs (with umbrellas in rain & Singlish speech bubbles), 8 pettable campus cats (`E`), and 4 PGPR/ridge wild boars.
- **Canteen Hop (`H`):** Timed speedrun across 6 iconic NUS canteens (The Deck, Techno Edge, Frontier, Fine Food, Flavours @ UTown, The Terrace) with Standard vs. Fun Mode global leaderboards.
- **Multiplayer (`wss://ws.nus.anselmlong.com`):** Real-time players, campus chat + proximity chat bubbles (`/`), persistent 3D sticky notes (`N`), and profanity/slur/SG-vulgarity moderation filter. (No Tag mode.)
- **Live Singapore Weather & Time:** Open-Meteo Singapore weather + manual presets (Live SGT, Golden Hour, Noon, Monsoon Storm, Night) and interactive full-screen campus map (`M`) with click-to-teleport + corner radar (`Y`).

## Brand & Visual Commitments
- Must feel unmistakably **NUS & Singaporean** — NOT a copy of Stanford Simulator's centered Inter-Light floating dark-glass title screen and NOT a generic "vibe coded" dark neon/glassmorphism AI dashboard.
- Zero pixelation: 100% crisp 1:1 OpenStreetMap vector geometry + analytical shaders across terrain, roads, courts, tracks, plazas, and buildings.
- Zero friction: immediate entry, generated default display name, zero `.edu` gate.
