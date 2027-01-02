import type { AreaEntry } from '../map/shared/format.ts';
import type { Resident } from './cats.ts';
import { readStats, strings, writeStats } from './stats.ts';

export interface Canteen {
  id: string;
  name: string;
  x: number;
  z: number;
  /** Where the food cart stands: open, level ground beside the canteen, and the way it faces. */
  cart: { x: number; z: number; near: number; yaw: number };
}
/** Positions from data/world.json `canteens`; cart spots checked against the baked collision. */
export const CANTEENS: readonly Canteen[] = [
  { id: 'the-deck', name: 'The Deck', x: -434, z: 209.3, cart: { x: -427, z: 204, near: 39.8, yaw: 0 } },
  { id: 'techno-edge', name: 'Techno Edge', x: -523.1, z: -161.4, cart: { x: -516, z: -151, near: 40.2, yaw: 0 } },
  { id: 'frontier', name: 'Frontier', x: 447.4, z: 20, cart: { x: 437.4, z: 12, near: 15.9, yaw: 0 } },
  { id: 'fine-food', name: 'Fine Food', x: -290.8, z: -825, cart: { x: -285.8, z: -824, near: 14.4, yaw: 0 } },
  { id: 'flavours', name: 'Flavours', x: -390.5, z: -845.8, cart: { x: -400.5, z: -854.8, near: 9.2, yaw: 0 } },
  { id: 'the-terrace', name: 'The Terrace', x: -233.7, z: 250.5, cart: { x: -246.7, z: 267.5, near: 26, yaw: 0 } },
];

interface Place {
  id: string;
  name: string;
  x: number;
  z: number;
  r: number;
}
/** Named buildings in data/world.json that no area or canteen covers. */
const LANDMARKS: readonly Place[] = [
  { id: 'museum', name: 'Natural History Museum', x: -317, z: -544, r: 45 },
  { id: 'conservatory', name: 'Conservatory of Music', x: -418, z: -632, r: 45 },
  { id: 'src', name: 'Stephen Riady Centre', x: -436, z: -892, r: 50 },
  { id: 'erc', name: 'Education Resource Centre', x: -390, z: -1020, r: 45 },
  { id: 'krbt', name: 'Kent Ridge Bus Terminal', x: -726, z: 262, r: 45 },
  { id: 'uhc', name: 'University Health Centre', x: 6, z: -281, r: 45 },
  { id: 'ventus', name: 'Ventus', x: -688, z: 149, r: 45 },
  { id: 'guild', name: 'Kent Ridge Guild House', x: -420, z: 312, r: 45 },
  { id: 'alumni', name: 'Shaw Alumni House', x: -315, z: 370, r: 40 },
  { id: 'nuhs', name: 'NUHS Tower', x: 794, z: 481, r: 60 },
];

export const TRICKS = {
  stunt: ['Land a bike stunt', 'Ride fast off some stairs'],
  spin: ['Spin the bike all the way round', 'Steer while you are in the air'],
  double: ['Spin twice in one jump', 'Find taller stairs'],
  hang: ['Stay up for 1.2 seconds', 'Jump at the very top'],
  chope: ['Chope a seat at a canteen', 'Drop a tissue packet'],
  makan: ['Eat at every canteen', 'Look for the giant cup and bowl'],
  chickens: ['Get the chickens to dance', 'Dance near some'],
} as const;
export type Trick = keyof typeof TRICKS;

/** Places needed for the convocation cap. */
export const GRADUATE_AT = 20;

export interface Target {
  id: string;
  name: string;
  x: number;
  z: number;
}

/** What has been found so far, and what to point at next. No DOM and no scene in here. */
export class Passport {
  readonly places: readonly Place[];
  readonly found: Set<string>;
  readonly done: Set<Trick>;
  /** Chosen by the player from the list; otherwise the nearest is picked. */
  pinned: string | null = null;
  private residents: () => Resident[];
  /** Places the player was dropped into by a jump or by flying: they count once you leave and come back. */
  private skipped = new Set<string>();
  private lastX = NaN;
  private lastZ = NaN;
  private target: Target | null = null;

  constructor(areas: readonly AreaEntry[], residents: () => Resident[]) {
    this.residents = residents;
    this.places = [
      ...areas.filter((a) => a.mode === 'walk').map((a) => ({ id: a.id, name: a.name, x: a.pos[0], z: a.pos[2], r: 45 })),
      ...CANTEENS.map((c) => ({ id: c.id, name: c.name, x: c.x, z: c.z, r: 32 })),
      ...LANDMARKS,
    ];
    const s = readStats();
    this.found = new Set(strings(s.places).filter((id) => this.places.some((p) => p.id === id)));
    this.done = new Set(strings(s.tricks).filter((id): id is Trick => id in TRICKS));
  }
  get graduated() {
    return this.found.size >= GRADUATE_AT;
  }
  list(): Resident[] {
    return this.residents();
  }
  /** Returns the place just discovered, if any. Flying past or jumping in does not count. */
  visit(x: number, z: number, onFoot: boolean): Place | null {
    const jumped = Math.hypot(x - this.lastX, z - this.lastZ) > 45;
    this.lastX = x;
    this.lastZ = z;
    for (const p of this.places) {
      const inside = Math.hypot(x - p.x, z - p.z) < p.r;
      if (!inside) this.skipped.delete(p.id);
      else if (jumped || !onFoot) this.skipped.add(p.id);
      else if (!this.found.has(p.id) && !this.skipped.has(p.id)) {
        this.found.add(p.id);
        writeStats({ places: [...this.found] });
        return p;
      }
    }
    return null;
  }
  /** Returns true the first time. */
  complete(t: Trick): boolean {
    if (this.done.has(t)) return false;
    this.done.add(t);
    writeStats({ tricks: [...this.done] });
    return true;
  }
  /** The pinned goal, or the nearest thing not found yet. Sticks to one until something is clearly closer. */
  next(x: number, z: number): Target | null {
    const open: Target[] = [
      ...this.places.filter((p) => !this.found.has(p.id) && !this.skipped.has(p.id)),
      ...this.residents().filter((r) => !r.met),
    ];
    const away = (t: Target) => Math.hypot(t.x - x, t.z - z),
      pin = open.find((t) => t.id === this.pinned);
    if (pin) return (this.target = pin);
    this.pinned = null;
    let best: Target | null = null;
    for (const t of open) if (!best || away(t) < away(best)) best = t;
    const cur = this.target && open.find((t) => t.id === this.target!.id);
    if (cur && best && away(best) > away(cur) * 0.6) best = cur;
    return (this.target = best);
  }
}
