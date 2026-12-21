import * as THREE from 'three';
import type {
  BusRouteDef,
  BusSnapshot,
  BusStopDef,
  IsbRouteId,
  TerrainQuery,
  WorldData,
} from '../types';

// Game palette (official ISB colours are not published in text; see scripts/data/isb_network.json).
const ROUTE_COLORS: Record<IsbRouteId, string> = {
  D1: '#EF7C00',
  D2: '#8B5CF6',
  A1: '#E11D48',
  A2: '#0D9488',
  K: '#2563EB',
  R1: '#65A30D',
  R2: '#65A30D',
};

// Termini per Land Transport Guru route pages (Dec 2025 - Aug 2026).
const ROUTE_HEADSIGN: Record<IsbRouteId, string> = {
  D1: 'COM 3 ⇄ UTOWN',
  D2: 'COM 3 · KR MRT · UTOWN',
  A1: 'KR BUS TERMINAL LOOP',
  A2: 'KR BUS TERMINAL LOOP',
  K: 'PGP ⇄ KENT VALE',
  R1: 'KENT VALE ⇄ PGP',
  R2: 'KENT VALE ⇄ PGP',
};

/** Code shown on the bus LED: R1/R2 buses alternate direction, so they carry NUS's "Service R". */
function ledCode(id: IsbRouteId): string {
  return id === 'R1' || id === 'R2' ? 'R' : id;
}

const BUS_CRUISE_SPEED = 12.2; // m/s (~44 km/h)
const BUS_MIN_CURVE_SPEED = 5.8; // m/s on tight turns
const BUS_ACCEL = 4.6; // m/s^2
const BUS_DECEL = 5.4; // m/s^2
const BUS_STOP_DWELL = 5.5; // seconds at each bus stop
const BUS_WHEEL_RADIUS = 0.52;
const BUS_HALF_WHEELBASE = 3.2;

interface PreparedStop {
  stopId: string;
  name: string;
  dist: number;
  svc: IsbRouteId;
}

interface PreparedRoute {
  def: BusRouteDef;
  color: string;
  pts: [number, number][];
  cumDist: number[];
  totalLen: number;
  stops: PreparedStop[];
}

interface BusEntity {
  id: string;
  route: PreparedRoute;
  mesh: THREE.Group;
  wheels: THREE.Group[];
  windowMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  beamMat: THREE.MeshBasicMaterial;
  beamGroup: THREE.Group;
  dist: number;
  speed: number;
  nextStopIdx: number;
  dwellTimer: number;
  atStop: boolean;
  wheelAngle: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  snapshot: BusSnapshot;
}

function wrapAngle(a: number): number {
  let r = (a + Math.PI) % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r - Math.PI;
}

function lerpAngle(a: number, b: number, t: number): number {
  return a + wrapAngle(b - a) * t;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export class IsbBusSystem {
  private readonly scene: THREE.Scene;
  private readonly world: WorldData;
  private readonly terrain: TerrainQuery;
  private readonly root = new THREE.Group();
  private readonly sheltersGroup = new THREE.Group();
  private readonly busesGroup = new THREE.Group();

  private readonly routes: PreparedRoute[] = [];
  private readonly buses: BusEntity[] = [];
  private readonly busById = new Map<string, BusEntity>();
  private readonly shelterLightMats: THREE.MeshStandardMaterial[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];

  private readonly _samplePos = { x: 0, z: 0, dx: 0, dz: 1 };

  constructor(scene: THREE.Scene, world: WorldData, terrain: TerrainQuery) {
    this.scene = scene;
    this.world = world;
    this.terrain = terrain;

    this.root.name = 'IsbBusSystem';
    this.sheltersGroup.name = 'BusStopShelters';
    this.busesGroup.name = 'IsbBuses';
    this.root.add(this.sheltersGroup);
    this.root.add(this.busesGroup);
    this.scene.add(this.root);

    this.prepareRoutes();
    this.buildShelters();
    this.spawnBuses();
  }

  private prepareRoutes(): void {
    for (const def of this.world.busRoutes) {
      const pts = def.pts;
      if (pts.length < 2) continue;

      const cumDist: number[] = new Array(pts.length);
      cumDist[0] = 0;
      for (let i = 1; i < pts.length; i++) {
        const dx = pts[i][0] - pts[i - 1][0];
        const dz = pts[i][1] - pts[i - 1][1];
        cumDist[i] = cumDist[i - 1] + Math.hypot(dx, dz);
      }
      const totalLen = cumDist[pts.length - 1];
      if (totalLen < 10) continue;

      const stops: PreparedStop[] = def.stops
        .map((st) => {
          const idx = Math.max(0, Math.min(pts.length - 1, st.ptIdx));
          return {
            stopId: st.stopId,
            name: st.name,
            dist: cumDist[idx],
            svc: st.svc ?? def.id,
          };
        })
        .sort((a, b) => a.dist - b.dist);

      const color = def.color || ROUTE_COLORS[def.id] || '#EF7C00';
      this.routes.push({
        def,
        color,
        pts,
        cumDist,
        totalLen,
        stops,
      });
    }
  }

  private sampleRouteAt(route: PreparedRoute, rawDist: number): { x: number; z: number; dx: number; dz: number } {
    const { pts, cumDist, totalLen } = route;
    let d = rawDist % totalLen;
    if (d < 0) d += totalLen;

    // Binary search for segment
    let lo = 0;
    let hi = cumDist.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (cumDist[mid] <= d) lo = mid;
      else hi = mid;
    }

    const d0 = cumDist[lo];
    const d1 = cumDist[hi];
    const segLen = Math.max(1e-5, d1 - d0);
    const t = Math.max(0, Math.min(1, (d - d0) / segLen));

    const p0 = pts[lo];
    const p1 = pts[hi];
    const x = p0[0] + (p1[0] - p0[0]) * t;
    const z = p0[1] + (p1[1] - p0[1]) * t;

    // Look ahead slightly for smoother tangent around short polyline segments
    const aheadD = (d + 4.5) % totalLen;
    let alo = 0;
    let ahi = cumDist.length - 1;
    while (alo + 1 < ahi) {
      const mid = (alo + ahi) >> 1;
      if (cumDist[mid] <= aheadD) alo = mid;
      else ahi = mid;
    }
    const at = Math.max(
      0,
      Math.min(1, (aheadD - cumDist[alo]) / Math.max(1e-5, cumDist[ahi] - cumDist[alo]))
    );
    const ax = pts[alo][0] + (pts[ahi][0] - pts[alo][0]) * at;
    const az = pts[alo][1] + (pts[ahi][1] - pts[alo][1]) * at;

    let dx = ax - x;
    let dz = az - z;
    const len = Math.hypot(dx, dz);
    if (len > 1e-4) {
      dx /= len;
      dz /= len;
    } else {
      dx = p1[0] - p0[0];
      dz = p1[1] - p0[1];
      const sl = Math.hypot(dx, dz) || 1;
      dx /= sl;
      dz /= sl;
    }

    this._samplePos.x = x;
    this._samplePos.z = z;
    this._samplePos.dx = dx;
    this._samplePos.dz = dz;
    return this._samplePos;
  }

  private findShelterFacingYaw(sx: number, sz: number): number {
    // Orient the shelter's open front (+Z local) square to the nearest bus route segment (the foot of
    // the perpendicular, not the nearest polyline vertex: route vertices can sit 10+ m along the kerb,
    // which skewed shelters across the pavement and kerb, e.g. AS 5). Falls back to the nearest
    // vehicular road when no route passes within 45 m (e.g. EA stop).
    let bestDistSq = Infinity;
    let targetX = sx;
    let targetZ = sz + 10;
    const scan = (pts: [number, number][]): void => {
      for (let i = 0; i + 1 < pts.length; i++) {
        const ax = pts[i][0];
        const az = pts[i][1];
        const dx = pts[i + 1][0] - ax;
        const dz = pts[i + 1][1] - az;
        const l2 = dx * dx + dz * dz;
        const t = l2 > 0 ? Math.max(0, Math.min(1, ((sx - ax) * dx + (sz - az) * dz) / l2)) : 0;
        const cx = ax + t * dx;
        const cz = az + t * dz;
        const dSq = (cx - sx) * (cx - sx) + (cz - sz) * (cz - sz);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          targetX = cx;
          targetZ = cz;
        }
      }
    };

    for (const r of this.routes) scan(r.pts as [number, number][]);
    if (bestDistSq > 45 * 45) {
      for (const road of this.world.roads) {
        if (road.kind === 'campus' || road.kind === 'secondary' || road.kind === 'primary' || road.kind === 'service') {
          scan(road.pts as [number, number][]);
        }
      }
    }

    const fx = targetX - sx;
    const fz = targetZ - sz;
    if (fx * fx + fz * fz < 0.01) return 0;
    return Math.atan2(fx, fz);
  }

  /** Fit text into maxW by shrinking the font from `size` down. */
  private fitFont(ctx: CanvasRenderingContext2D, text: string, weight: string, size: number, maxW: number): void {
    let s = size;
    ctx.font = `${weight} ${s}px Archivo, system-ui, sans-serif`;
    while (s > 10 && ctx.measureText(text).width > maxW) {
      s -= 2;
      ctx.font = `${weight} ${s}px Archivo, system-ui, sans-serif`;
    }
  }

  /**
   * NUS ISB flag plate, from photos of the AS 5 stop (ZKang123, 2024, CC BY-SA 4.0) and the
   * LT 27 stop (alex.ch, 2007, CC BY 2.0) in references/isb-stops: white plate with a red-orange
   * top band carrying the stop name, "NUS INTERNAL SHUTTLE BUS" and the services in one row.
   */
  private createIsbPlateTexture(stop: BusStopDef): THREE.CanvasTexture {
    const W = 512;
    const H = 288;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Plate body + thin red-orange edge
    ctx.fillStyle = '#D9532F';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#F7F7F4';
    ctx.fillRect(6, 64, W - 12, H - 70);

    // Top band: stop name
    ctx.fillStyle = '#3A1A10';
    this.fitFont(ctx, stop.name.toUpperCase(), '600', 30, W - 40);
    ctx.fillText(stop.name.toUpperCase(), W / 2, 34);

    ctx.fillStyle = '#1E3A7B';
    this.fitFont(ctx, 'NUS INTERNAL SHUTTLE BUS', '700', 32, W - 48);
    ctx.fillText('NUS INTERNAL SHUTTLE BUS', W / 2, 104);

    const routes = (stop.routes.length > 0 ? stop.routes : ['ISB']).join('  ');
    this.fitFont(ctx, routes, '800', 92, W - 48);
    ctx.fillText(routes, W / 2, 196);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.ownedTextures.push(tex);
    return tex;
  }

  /** LTA-style oval bus pictogram plate topping the pole; carries the 5-digit stop code if any. */
  private createBusPictogramTexture(ltaCode?: string): THREE.CanvasTexture {
    const W = 256;
    const H = 192;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#F4F4F2';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(W / 2, 80, 110, 64, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Side-view bus silhouette
    ctx.fillStyle = '#1A1A1A';
    roundRectPath(ctx, 52, 52, 152, 50, 8);
    ctx.fill();
    ctx.fillStyle = '#F4F4F2';
    for (let i = 0; i < 6; i++) ctx.fillRect(60 + i * 23, 59, 17, 17);
    ctx.fillStyle = '#1A1A1A';
    ctx.beginPath();
    ctx.arc(84, 104, 10, 0, Math.PI * 2);
    ctx.arc(172, 104, 10, 0, Math.PI * 2);
    ctx.fill();
    if (ltaCode) {
      ctx.font = '700 30px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(ltaCode, W - 14, H - 22);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.ownedTextures.push(tex);
    return tex;
  }

  private buildShelters(): void {
    // Shelter body: flat, thin dark metal canopy with downlights over the waiting area (AS 5
    // photo). Shelter designs vary across campus and LTA stops on public roads use LTA shelters;
    // this one generic design is low confidence everywhere except AS 5 (medium).
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#b9bcbd', roughness: 0.92, metalness: 0.02 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#5a5550', roughness: 0.55, metalness: 0.45 });
    const postMat = new THREE.MeshStandardMaterial({ color: '#4a4744', roughness: 0.5, metalness: 0.55 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#c8ccd0', roughness: 0.28, metalness: 0.85 });
    const panelMat = new THREE.MeshStandardMaterial({ color: '#8d9298', roughness: 0.5, metalness: 0.5 });
    const plateEdgeMat = new THREE.MeshStandardMaterial({ color: '#D9532F', roughness: 0.5, metalness: 0.1 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#a46c3e', roughness: 0.78, metalness: 0.05 });
    const planterGrassMat = new THREE.MeshStandardMaterial({ color: '#5f7d3a', roughness: 0.95, metalness: 0 });
    const lightMat = new THREE.MeshStandardMaterial({
      color: '#fff6dc',
      emissive: '#ffe2a8',
      emissiveIntensity: 0.15,
      roughness: 0.3,
    });
    this.shelterLightMats.push(lightMat);

    const padGeo = new THREE.BoxGeometry(8.2, 0.22, 3.1);
    const canopyGeo = new THREE.BoxGeometry(7.4, 0.1, 3.0);
    const fasciaGeo = new THREE.BoxGeometry(7.4, 0.22, 0.05);
    const postGeo = new THREE.BoxGeometry(0.12, 2.9, 0.12);
    const downlightGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.03, 10);
    const benchSeatGeo = new THREE.BoxGeometry(2.15, 0.08, 0.5);
    const benchBackGeo = new THREE.BoxGeometry(2.15, 0.34, 0.06);
    const benchLegGeo = new THREE.BoxGeometry(0.08, 0.44, 0.42);
    const poleGeo = new THREE.CylinderGeometry(0.045, 0.045, 3.5, 10);
    const pictoGeo = new THREE.BoxGeometry(0.02, 0.36, 0.48);
    const plateGeo = new THREE.BoxGeometry(0.025, 0.42, 0.75);
    const panelGeo = new THREE.BoxGeometry(0.62, 0.95, 0.1);
    const canopyTilt = 0.07; // drains to the rear

    for (const stop of this.world.busStops) {
      const group = new THREE.Group();
      group.name = `BusStop_${stop.id}`;

      // Pad centre: pushed back off the kerb when the stop point is too close to the road edge
      // (enrich_world.py shelter_kerb_offset); stop.x/z stays the boarding point.
      const sx = stop.shelterX ?? stop.x;
      const sz = stop.shelterZ ?? stop.z;
      const groundY = this.terrain.getGroundHeight(sx, sz);
      const yaw = this.findShelterFacingYaw(sx, sz);
      group.position.set(sx, groundY, sz);
      group.rotation.y = yaw;

      const pad = new THREE.Mesh(padGeo, concreteMat);
      pad.position.set(0, -0.02, 0);
      pad.receiveShadow = true;
      group.add(pad);

      // Raised planter behind the pad (AS 5 photo: low concrete retaining wall, grassy bank behind it).
      // One box: concrete sides, grass top; sunk 0.3 m so it meets a bank that rises behind the pad.
      if (stop.planter) {
        const { h, d } = stop.planter;
        const sink = 0.3;
        const geo = new THREE.BoxGeometry(8.2, h + sink, d);
        const bed = new THREE.Mesh(geo, [concreteMat, concreteMat, planterGrassMat, concreteMat, concreteMat, concreteMat]);
        bed.position.set(0, 0.09 + (h - sink) / 2, -1.55 - d / 2);
        bed.castShadow = true;
        bed.receiveShadow = true;
        group.add(bed);
      }

      // Canopy (front edge ~3.0 m, tilted back) + front fascia
      const canopy = new THREE.Mesh(canopyGeo, canopyMat);
      canopy.position.set(-0.3, 2.92, 0.15);
      canopy.rotation.x = canopyTilt;
      canopy.castShadow = true;
      canopy.receiveShadow = true;
      group.add(canopy);
      const fascia = new THREE.Mesh(fasciaGeo, canopyMat);
      fascia.position.set(-0.3, 2.95, 1.66);
      group.add(fascia);

      // Downlights under the canopy
      for (const dx of [-2.8, -0.3, 2.2]) {
        const dl = new THREE.Mesh(downlightGeo, lightMat);
        dl.position.set(dx, 2.86, 0.5);
        group.add(dl);
      }

      // Rear posts
      for (const px of [-3.6, -0.3, 3.0]) {
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(px, 1.36, -1.15);
        post.castShadow = true;
        group.add(post);
      }

      // Two slatted benches
      for (const bx of [-1.95, 1.35]) {
        const bench = new THREE.Group();
        bench.position.set(bx, 0.08, -0.62);
        const seat = new THREE.Mesh(benchSeatGeo, woodMat);
        seat.position.set(0, 0.44, 0);
        seat.castShadow = true;
        seat.receiveShadow = true;
        bench.add(seat);
        const back = new THREE.Mesh(benchBackGeo, woodMat);
        back.position.set(0, 0.76, -0.22);
        back.rotation.x = -0.14;
        bench.add(back);
        for (const lx of [-0.82, 0.82]) {
          const leg = new THREE.Mesh(benchLegGeo, postMat);
          leg.position.set(lx, 0.22, 0);
          bench.add(leg);
        }
        group.add(bench);
      }

      // Bus stop pole at the kerb beyond the shelter's right end. Plates are flags: their faces
      // point along the road (local ±X) so approaching drivers can read them.
      const sign = new THREE.Group();
      sign.position.set(4.6, 0.09, 1.25);
      const pole = new THREE.Mesh(poleGeo, steelMat);
      pole.position.set(0, 1.75, 0);
      pole.castShadow = true;
      sign.add(pole);

      const pictoTex = this.createBusPictogramTexture(stop.ltaCode);
      const pictoMat = new THREE.MeshStandardMaterial({ map: pictoTex, roughness: 0.5 });
      const picto = new THREE.Mesh(pictoGeo, [pictoMat, pictoMat, steelMat, steelMat, steelMat, steelMat]);
      picto.position.set(0, 3.32, 0);
      sign.add(picto);

      const plateTex = this.createIsbPlateTexture(stop);
      const plateMat = new THREE.MeshStandardMaterial({
        map: plateTex,
        emissiveMap: plateTex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.06,
        roughness: 0.45,
      });
      const plate = new THREE.Mesh(plateGeo, [
        plateMat,
        plateMat,
        plateEdgeMat,
        plateEdgeMat,
        plateEdgeMat,
        plateEdgeMat,
      ]);
      // Hangs off the pole on the pavement side
      plate.position.set(0, 2.82, -0.42);
      plate.castShadow = true;
      sign.add(plate);

      // Information / route-map panel lower on the pole
      const panel = new THREE.Mesh(panelGeo, panelMat);
      panel.position.set(0, 1.35, -0.08);
      sign.add(panel);

      group.add(sign);
      this.sheltersGroup.add(group);
      if (stop.uDrain) this.sheltersGroup.add(this.buildUDrain(stop.uDrain));
      if (stop.gratings) {
        const { at, l, w } = stop.gratings;
        const gratingMat = this.gratingMaterial();
        const geo = new THREE.PlaneGeometry(w, l);
        geo.rotateX(-Math.PI / 2);
        for (const [gx, gz, gyaw] of at) {
          const g = new THREE.Mesh(geo, gratingMat);
          g.position.set(gx, this.terrain.getGroundHeight(gx, gz) + 0.045, gz);
          g.rotation.y = gyaw;
          g.receiveShadow = true;
          g.name = `BusStopGrating_${stop.id}`;
          this.sheltersGroup.add(g);
        }
      }
    }
  }

  /** Open concrete U-drain (AS 5 photo): thin concrete walls either side of a dark wet channel, laid on the
   *  terrain like the road-verge monsoon drains (campus.ts), one small ribbon mesh per stop. */
  private buildUDrain(d: { pts: [number, number][]; w: number }): THREE.Mesh {
    const wall = Math.min(0.08, d.w * 0.18);
    // cross-section: [offset from centreline, height above ground, grey]
    const h = d.w / 2;
    const prof: [number, number, number][] = [
      [-h, 0.07, 0.58],
      [-h + wall, 0.1, 0.62],
      [-h + wall, 0.065, 0.09],
      [h - wall, 0.065, 0.09],
      [h - wall, 0.1, 0.62],
      [h, 0.07, 0.58],
    ];
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const pts = d.pts;
    let rows = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const nx = -(bz - az) / len;
      const nz = (bx - ax) / len;
      const n = Math.max(1, Math.ceil(len / 0.5));
      for (let k = i === 0 ? 0 : 1; k <= n; k++) {
        const t = k / n;
        const cx = ax + (bx - ax) * t;
        const cz = az + (bz - az) * t;
        for (const [o, y, g] of prof) {
          const x = cx + nx * o;
          const z = cz + nz * o;
          pos.push(x, this.terrain.getGroundHeight(x, z) + y, z);
          col.push(g, g * 1.0, g * 0.98);
        }
        if (rows > 0) {
          const a0 = (rows - 1) * prof.length;
          const b0 = rows * prof.length;
          for (let j = 0; j < prof.length - 1; j++) {
            idx.push(a0 + j, b0 + j, a0 + j + 1, a0 + j + 1, b0 + j, b0 + j + 1);
          }
        }
        rows++;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -4,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'BusStopUDrain';
    mesh.receiveShadow = true;
    return mesh;
  }

  /** Dark steel gully grating with bars across its width (AS 5 photo), shared by every grating. */
  private gratingMat?: THREE.MeshStandardMaterial;
  private gratingMaterial(): THREE.MeshStandardMaterial {
    if (this.gratingMat) return this.gratingMat;
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#0c0d0e';
    ctx.fillRect(0, 0, 32, 128);
    ctx.fillStyle = '#3a3b3c';
    ctx.fillRect(0, 0, 32, 4);
    ctx.fillRect(0, 124, 32, 4);
    ctx.fillRect(0, 0, 3, 128);
    ctx.fillRect(29, 0, 3, 128);
    for (let y = 8; y < 124; y += 6) ctx.fillRect(3, y, 26, 2);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.ownedTextures.push(tex);
    this.gratingMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.6,
      metalness: 0.6,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -6,
    });
    return this.gratingMat;
  }

  private createLedSignTexture(
    routeId: IsbRouteId,
    color: string
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;

    // Dark LED matrix housing
    ctx.fillStyle = '#090b10';
    ctx.fillRect(0, 0, 512, 128);

    // Subtle LED dot grid background
    ctx.fillStyle = '#151924';
    for (let x = 8; x < 512; x += 12) {
      for (let y = 8; y < 128; y += 12) {
        ctx.fillRect(x, y, 4, 4);
      }
    }

    // Route pill on the left
    ctx.fillStyle = color;
    roundRectPath(ctx, 16, 18, 134, 92, 16);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 62px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ledCode(routeId), 83, 67);

    // Glowing amber LED destination text (shrunk to fit the 330 px panel)
    ctx.fillStyle = '#ffb703';
    ctx.shadowColor = '#ff8800';
    ctx.shadowBlur = 12;
    const headsign = ROUTE_HEADSIGN[routeId] || 'NUS CAMPUS';
    ctx.font = 'bold 34px monospace';
    const fit = Math.min(34, Math.floor((34 * 330) / Math.max(1, ctx.measureText(headsign).width)));
    ctx.font = `bold ${fit}px monospace`;
    ctx.textAlign = 'left';
    ctx.fillText(headsign, 168, 52);

    ctx.font = 'bold 22px monospace';
    ctx.fillStyle = '#ffd166';
    ctx.fillText('NUS INTERNAL SHUTTLE', 168, 92);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.ownedTextures.push(tex);
    return tex;
  }

  private createSideBadgeTexture(
    routeId: IsbRouteId,
    color: string
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#090b10';
    ctx.fillRect(0, 0, 128, 64);

    ctx.fillStyle = color;
    roundRectPath(ctx, 8, 8, 112, 48, 10);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 36px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ledCode(routeId), 64, 34);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.ownedTextures.push(tex);
    return tex;
  }

  private createBusMesh(
    routeId: IsbRouteId,
    color: string
  ): {
    mesh: THREE.Group;
    wheels: THREE.Group[];
    windowMat: THREE.MeshStandardMaterial;
    headlightMat: THREE.MeshStandardMaterial;
    taillightMat: THREE.MeshStandardMaterial;
    beamMat: THREE.MeshBasicMaterial;
    beamGroup: THREE.Group;
  } {
    const bus = new THREE.Group();
    bus.rotation.order = 'YXZ';

    const bodyWhiteMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.35,
      metalness: 0.12,
    });
    const nusBlueMat = new THREE.MeshStandardMaterial({
      color: '#003D7C',
      roughness: 0.36,
      metalness: 0.18,
    });
    const routeAccentMat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.34,
      metalness: 0.16,
    });
    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.65,
      metalness: 0.25,
    });
    const windowMat = new THREE.MeshStandardMaterial({
      color: '#18263a',
      emissive: '#ffdca8',
      emissiveIntensity: 0.02,
      roughness: 0.12,
      metalness: 0.6,
    });
    const headlightMat = new THREE.MeshStandardMaterial({
      color: '#fffbeb',
      emissive: '#fef08a',
      emissiveIntensity: 0.6,
      roughness: 0.2,
    });
    const taillightMat = new THREE.MeshStandardMaterial({
      color: '#991b1b',
      emissive: '#ef4444',
      emissiveIntensity: 0.45,
      roughness: 0.25,
    });

    // Main bus body sits above wheel arches (length 10.2m along Z, width 2.52m along X)
    // Facing +Z
    const lowerChassis = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 0.88, 10.1),
      nusBlueMat
    );
    lowerChassis.position.set(0, 0.92, 0);
    lowerChassis.castShadow = true;
    lowerChassis.receiveShadow = true;
    bus.add(lowerChassis);

    // Vibrant route-colored horizontal livery belt around the bus
    const liveryBelt = new THREE.Mesh(
      new THREE.BoxGeometry(2.54, 0.34, 10.14),
      routeAccentMat
    );
    liveryBelt.position.set(0, 1.46, 0);
    bus.add(liveryBelt);

    // Upper crisp white shell
    const upperBody = new THREE.Mesh(
      new THREE.BoxGeometry(2.48, 1.42, 9.96),
      bodyWhiteMat
    );
    upperBody.position.set(0, 2.34, -0.04);
    upperBody.castShadow = true;
    upperBody.receiveShadow = true;
    bus.add(upperBody);

    // Roof cap & classic Singapore tropical AC pod
    const roofCap = new THREE.Mesh(
      new THREE.BoxGeometry(2.38, 0.12, 9.6),
      bodyWhiteMat
    );
    roofCap.position.set(0, 3.08, -0.05);
    bus.add(roofCap);

    const acPod = new THREE.Mesh(
      new THREE.BoxGeometry(1.72, 0.28, 3.4),
      new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        roughness: 0.5,
        metalness: 0.2,
      })
    );
    acPod.position.set(0, 3.24, -0.2);
    acPod.castShadow = true;
    bus.add(acPod);

    // Side route stripe accent on the AC pod
    const acStripe = new THREE.Mesh(
      new THREE.BoxGeometry(1.76, 0.08, 3.2),
      routeAccentMat
    );
    acStripe.position.set(0, 3.24, -0.2);
    bus.add(acStripe);

    // Front panoramic windshield
    const frontWindshield = new THREE.Mesh(
      new THREE.BoxGeometry(2.26, 1.15, 0.08),
      windowMat
    );
    frontWindshield.position.set(0, 2.15, 4.98);
    frontWindshield.rotation.x = -0.08;
    bus.add(frontWindshield);

    // Side panoramic window strips (left & right)
    const sideWinGeo = new THREE.BoxGeometry(0.06, 1.02, 8.7);
    const leftWin = new THREE.Mesh(sideWinGeo, windowMat);
    leftWin.position.set(1.24, 2.24, -0.15);
    bus.add(leftWin);

    const rightWin = new THREE.Mesh(sideWinGeo, windowMat);
    rightWin.position.set(-1.24, 2.24, -0.15);
    bus.add(rightWin);

    // Window vertical pillars along both sides for authentic bus framing
    const mullionGeo = new THREE.BoxGeometry(0.08, 1.04, 0.14);
    for (const mz of [-3.2, -1.4, 0.4, 2.2, 3.6]) {
      const mL = new THREE.Mesh(mullionGeo, darkTrimMat);
      mL.position.set(1.245, 2.24, mz);
      bus.add(mL);
      const mR = new THREE.Mesh(mullionGeo, darkTrimMat);
      mR.position.set(-1.245, 2.24, mz);
      bus.add(mR);
    }

    // Left-side boarding doors (front + middle doors on +X in SG left-hand drive)
    const doorGeo = new THREE.BoxGeometry(0.07, 1.85, 1.12);
    for (const dz of [3.55, -0.45]) {
      const door = new THREE.Mesh(doorGeo, windowMat);
      door.position.set(1.245, 1.66, dz);
      bus.add(door);
    }

    // Rear window
    const rearWin = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.92, 0.06),
      windowMat
    );
    rearWin.position.set(0, 2.25, -5.03);
    bus.add(rearWin);

    // Front LED Route Sign (glowing emissive canvas)
    const ledTex = this.createLedSignTexture(routeId, color);
    const ledMat = new THREE.MeshStandardMaterial({
      map: ledTex,
      emissiveMap: ledTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 1.15,
      roughness: 0.2,
    });
    const frontLed = new THREE.Mesh(new THREE.PlaneGeometry(2.12, 0.48), ledMat);
    frontLed.position.set(0, 2.86, 5.01);
    bus.add(frontLed);

    // Rear & side route badge signs
    const badgeTex = this.createSideBadgeTexture(routeId, color);
    const badgeMat = new THREE.MeshStandardMaterial({
      map: badgeTex,
      emissiveMap: badgeTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.95,
      roughness: 0.25,
    });
    const rearLed = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.42), badgeMat);
    rearLed.position.set(0, 2.85, -5.04);
    rearLed.rotation.y = Math.PI;
    bus.add(rearLed);

    const sideLed = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.36), badgeMat);
    sideLed.position.set(1.27, 2.84, 3.55);
    sideLed.rotation.y = Math.PI / 2;
    bus.add(sideLed);

    // Front & rear bumpers
    const bumperGeo = new THREE.BoxGeometry(2.56, 0.28, 0.24);
    const frontBumper = new THREE.Mesh(bumperGeo, darkTrimMat);
    frontBumper.position.set(0, 0.56, 5.06);
    bus.add(frontBumper);
    const rearBumper = new THREE.Mesh(bumperGeo, darkTrimMat);
    rearBumper.position.set(0, 0.56, -5.06);
    bus.add(rearBumper);

    // Side mirrors
    const mirrorGeo = new THREE.BoxGeometry(0.14, 0.36, 0.16);
    for (const sx of [-1.42, 1.42]) {
      const mirror = new THREE.Mesh(mirrorGeo, darkTrimMat);
      mirror.position.set(sx, 2.2, 4.92);
      bus.add(mirror);
    }

    // Headlights
    const headlightGeo = new THREE.BoxGeometry(0.42, 0.2, 0.1);
    for (const hx of [-0.92, 0.92]) {
      const hl = new THREE.Mesh(headlightGeo, headlightMat);
      hl.position.set(hx, 0.96, 5.06);
      bus.add(hl);
    }

    // Soft additive headlight cones visible at dusk/night
    const beamGroup = new THREE.Group();
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#fef3c7',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const coneGeo = new THREE.ConeGeometry(1.75, 11.5, 14, 1, true);
    coneGeo.rotateX(-Math.PI / 2);
    coneGeo.translate(0, 0, 5.75);
    for (const hx of [-0.9, 0.9]) {
      const cone = new THREE.Mesh(coneGeo, beamMat);
      cone.position.set(hx, 0.92, 5.1);
      cone.rotation.x = 0.08;
      beamGroup.add(cone);
    }
    beamGroup.visible = false;
    bus.add(beamGroup);

    // Rear tail/brake lights
    const taillightGeo = new THREE.BoxGeometry(0.46, 0.22, 0.1);
    for (const tx of [-0.94, 0.94]) {
      const tl = new THREE.Mesh(taillightGeo, taillightMat);
      tl.position.set(tx, 1.05, -5.06);
      bus.add(tl);
    }

    // 4 spinning wheels with visible hubcap spokes
    const wheels: THREE.Group[] = [];
    const tireMat = new THREE.MeshStandardMaterial({
      color: '#111827',
      roughness: 0.88,
      metalness: 0.08,
    });
    const hubMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.32,
      metalness: 0.72,
    });
    const tireGeo = new THREE.CylinderGeometry(
      BUS_WHEEL_RADIUS,
      BUS_WHEEL_RADIUS,
      0.34,
      16
    );
    tireGeo.rotateZ(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.36, 10);
    hubGeo.rotateZ(Math.PI / 2);
    const spokeGeo = new THREE.BoxGeometry(0.38, 0.44, 0.08);

    const wheelCoords: [number, number][] = [
      [-1.16, BUS_HALF_WHEELBASE],
      [1.16, BUS_HALF_WHEELBASE],
      [-1.16, -BUS_HALF_WHEELBASE],
      [1.16, -BUS_HALF_WHEELBASE],
    ];

    for (const [wx, wz] of wheelCoords) {
      const wGroup = new THREE.Group();
      wGroup.position.set(wx, BUS_WHEEL_RADIUS, wz);

      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.castShadow = true;
      wGroup.add(tire);

      const hub = new THREE.Mesh(hubGeo, hubMat);
      wGroup.add(hub);

      const spoke1 = new THREE.Mesh(spokeGeo, darkTrimMat);
      wGroup.add(spoke1);
      const spoke2 = new THREE.Mesh(spokeGeo, darkTrimMat);
      spoke2.rotation.x = Math.PI / 2;
      wGroup.add(spoke2);

      bus.add(wGroup);
      wheels.push(wGroup);
    }

    return {
      mesh: bus,
      wheels,
      windowMat,
      headlightMat,
      taillightMat,
      beamMat,
      beamGroup,
    };
  }

  private findNextStopIndex(route: PreparedRoute, dist: number): number {
    if (route.stops.length === 0) return -1;
    for (let i = 0; i < route.stops.length; i++) {
      if (route.stops[i].dist >= dist) return i;
    }
    return 0;
  }

  private spawnBuses(): void {
    for (const route of this.routes) {
      const routeId = route.def.id;
      for (let i = 0; i < 2; i++) {
        const id = `${routeId}-${i + 1}`;
        const startDist = (route.totalLen * (i * 0.5 + 0.06)) % route.totalLen;
        const nextStopIdx = this.findNextStopIndex(route, startDist);

        const built = this.createBusMesh(routeId, route.color);
        built.mesh.name = `ISB_${id}`;

        const sample = this.sampleRouteAt(route, startDist);
        const y = this.terrain.getGroundHeight(sample.x, sample.z);
        const yaw = Math.atan2(sample.dx, sample.dz);

        const nextStopName =
          nextStopIdx >= 0 ? route.stops[nextStopIdx].name : route.def.name;

        const snapshot: BusSnapshot = {
          id,
          routeId,
          color: route.color,
          x: sample.x,
          y,
          z: sample.z,
          yaw,
          speed: BUS_CRUISE_SPEED * 0.6,
          nextStop: nextStopName,
          atStop: false,
        };

        const entity: BusEntity = {
          id,
          route,
          mesh: built.mesh,
          wheels: built.wheels,
          windowMat: built.windowMat,
          headlightMat: built.headlightMat,
          taillightMat: built.taillightMat,
          beamMat: built.beamMat,
          beamGroup: built.beamGroup,
          dist: startDist,
          speed: BUS_CRUISE_SPEED * 0.6,
          nextStopIdx,
          dwellTimer: 0,
          atStop: false,
          wheelAngle: 0,
          x: sample.x,
          y,
          z: sample.z,
          yaw,
          pitch: 0,
          roll: 0,
          snapshot,
        };

        this.syncBusTransform(entity, 1);
        this.busesGroup.add(entity.mesh);
        this.buses.push(entity);
        this.busById.set(id, entity);
      }
    }
  }

  private distanceToNextStop(bus: BusEntity): number {
    const { route, nextStopIdx, dist } = bus;
    if (nextStopIdx < 0 || route.stops.length === 0) return Infinity;
    const stopDist = route.stops[nextStopIdx].dist;
    let delta = stopDist - dist;
    if (delta < 0) delta += route.totalLen;
    return delta;
  }

  private syncBusTransform(bus: BusEntity, blend: number): void {
    const sample = this.sampleRouteAt(bus.route, bus.dist);
    const x = sample.x;
    const z = sample.z;
    const y = this.terrain.getGroundHeight(x, z);
    const targetYaw = Math.atan2(sample.dx, sample.dz);

    bus.yaw = blend >= 1 ? targetYaw : lerpAngle(bus.yaw, targetYaw, blend);
    const fwdX = Math.sin(bus.yaw);
    const fwdZ = Math.cos(bus.yaw);
    const rightX = Math.cos(bus.yaw);
    const rightZ = -Math.sin(bus.yaw);

    // Pitch smoothly with terrain slope along the wheelbase
    const hFront = this.terrain.getGroundHeight(
      x + fwdX * BUS_HALF_WHEELBASE,
      z + fwdZ * BUS_HALF_WHEELBASE
    );
    const hBack = this.terrain.getGroundHeight(
      x - fwdX * BUS_HALF_WHEELBASE,
      z - fwdZ * BUS_HALF_WHEELBASE
    );
    const targetPitch = -Math.atan2(hFront - hBack, BUS_HALF_WHEELBASE * 2);

    // Subtle lateral roll on crowned/sloped campus roads
    const hRight = this.terrain.getGroundHeight(x + rightX * 1.15, z + rightZ * 1.15);
    const hLeft = this.terrain.getGroundHeight(x - rightX * 1.15, z - rightZ * 1.15);
    const targetRoll = THREE.MathUtils.clamp(
      Math.atan2(hRight - hLeft, 2.3),
      -0.14,
      0.14
    );

    bus.pitch =
      blend >= 1
        ? targetPitch
        : THREE.MathUtils.lerp(bus.pitch, targetPitch, blend);
    bus.roll =
      blend >= 1
        ? targetRoll
        : THREE.MathUtils.lerp(bus.roll, targetRoll, blend);

    bus.x = x;
    bus.y = y;
    bus.z = z;

    bus.mesh.position.set(x, y, z);
    bus.mesh.rotation.set(bus.pitch, bus.yaw, bus.roll, 'YXZ');

    bus.snapshot.x = x;
    bus.snapshot.y = y;
    bus.snapshot.z = z;
    bus.snapshot.yaw = bus.yaw;
    bus.snapshot.speed = bus.speed;
    bus.snapshot.atStop = bus.atStop;
    const rs = bus.route.stops;
    if (bus.nextStopIdx >= 0 && rs.length > 0) {
      bus.snapshot.nextStop = rs[bus.nextStopIdx].name;
      // Service = the one the bus took on at its last stop (R1 -> R2 flips at PGP / Kent Vale).
      bus.snapshot.routeId = rs[(bus.nextStopIdx + rs.length - 1) % rs.length].svc;
    }
  }

  public update(dt: number, nightFactor: number): void {
    const clampedDt = Math.min(Math.max(dt, 0), 0.1);
    const night = THREE.MathUtils.clamp(nightFactor, 0, 1);

    // Shelter night lights & illuminated totem signs
    const shelterGlow = 0.1 + night * 1.05;
    for (let i = 0; i < this.shelterLightMats.length; i++) {
      this.shelterLightMats[i].emissiveIntensity = shelterGlow;
    }

    const yawBlend = 1 - Math.exp(-clampedDt * 7.5);

    for (let i = 0; i < this.buses.length; i++) {
      const bus = this.buses[i];
      const { route } = bus;

      let braking = false;

      if (bus.atStop) {
        bus.speed = 0;
        braking = true;
        bus.dwellTimer -= clampedDt;
        if (bus.dwellTimer <= 0) {
          bus.atStop = false;
          if (route.stops.length > 0) {
            bus.nextStopIdx = (bus.nextStopIdx + 1) % route.stops.length;
          }
        }
      } else {
        const distToStop = this.distanceToNextStop(bus);

        // Compute curve speed limit by looking 12m ahead
        const curSample = this.sampleRouteAt(route, bus.dist);
        const curDx = curSample.dx;
        const curDz = curSample.dz;
        const farSample = this.sampleRouteAt(route, bus.dist + 14);
        const dot = THREE.MathUtils.clamp(
          curDx * farSample.dx + curDz * farSample.dz,
          -1,
          1
        );
        const turnSeverity = Math.acos(dot) / (Math.PI * 0.5);
        const curveTarget = THREE.MathUtils.lerp(
          BUS_CRUISE_SPEED,
          BUS_MIN_CURVE_SPEED,
          THREE.MathUtils.clamp(turnSeverity, 0, 1)
        );

        let targetSpeed = curveTarget;
        if (distToStop < 24) {
          // Smooth braking envelope into bus stop
          const approachSpeed = Math.sqrt(Math.max(0, 2 * 3.1 * distToStop));
          targetSpeed = Math.min(targetSpeed, approachSpeed);
        }

        if (bus.speed < targetSpeed) {
          bus.speed = Math.min(targetSpeed, bus.speed + BUS_ACCEL * clampedDt);
        } else if (bus.speed > targetSpeed) {
          bus.speed = Math.max(targetSpeed, bus.speed - BUS_DECEL * clampedDt);
          braking = true;
        }

        const step = bus.speed * clampedDt;
        if (route.stops.length > 0 && distToStop <= Math.max(step + 0.35, 0.8)) {
          // Arrive at stop and begin 5.5s dwell
          bus.dist = route.stops[bus.nextStopIdx].dist;
          bus.speed = 0;
          bus.atStop = true;
          bus.dwellTimer = BUS_STOP_DWELL;
          braking = true;
        } else {
          bus.dist = (bus.dist + step) % route.totalLen;
        }
      }

      // Spin wheels proportionally to distance travelled
      if (bus.speed > 0.01) {
        bus.wheelAngle += (bus.speed * clampedDt) / BUS_WHEEL_RADIUS;
        for (let w = 0; w < bus.wheels.length; w++) {
          bus.wheels[w].rotation.x = bus.wheelAngle;
        }
      }

      // Night lighting: warm glowing cabin windows, bright headlights + cones, active brake lights
      bus.windowMat.emissiveIntensity = 0.03 + night * 0.85;
      bus.headlightMat.emissiveIntensity = 0.45 + night * 2.2;
      bus.taillightMat.emissiveIntensity = (braking ? 1.55 : 0.45) + night * 0.7;

      const showBeams = night > 0.22;
      bus.beamGroup.visible = showBeams;
      if (showBeams) {
        bus.beamMat.opacity = Math.min(0.24, (night - 0.22) * 0.32);
      }

      this.syncBusTransform(bus, yawBlend);
    }
  }

  /** True if a world point lies inside any bus body (allocation-free; used for camera collision) */
  public isPointInsideBus(x: number, y: number, z: number): boolean {
    for (let i = 0; i < this.buses.length; i++) {
      const b = this.buses[i];
      const dx = x - b.x;
      const dz = z - b.z;
      if (dx > 7 || dx < -7 || dz > 7 || dz < -7) continue;
      const c = Math.cos(b.yaw);
      const sn = Math.sin(b.yaw);
      const along = dx * sn + dz * c; // body length (10.2 m) runs along the bus yaw
      const across = dx * c - dz * sn; // width 2.52 m
      if (Math.abs(along) < 5.4 && Math.abs(across) < 1.55 && y > b.y - 0.2 && y < b.y + 3.6) return true;
    }
    return false;
  }

  public getSnapshots(): BusSnapshot[] {
    return this.buses.map((b) => ({ ...b.snapshot }));
  }

  public getBus(busId: string): BusSnapshot | null {
    const bus = this.busById.get(busId);
    return bus ? { ...bus.snapshot } : null;
  }

  public getNearestBoardableBus(
    x: number,
    y: number,
    z: number,
    maxDist = 18
  ): BusSnapshot | null {
    const maxDistSq = maxDist * maxDist;
    let best: BusEntity | null = null;
    let bestScore = Infinity;

    for (let i = 0; i < this.buses.length; i++) {
      const bus = this.buses[i];
      const dx = bus.x - x;
      const dy = bus.y - y;
      const dz = bus.z - z;
      const dSq = dx * dx + dz * dz + dy * dy * 0.5;
      if (dSq > maxDistSq) continue;

      // Slightly prefer buses currently dwelling at a stop when two are close
      const score = Math.sqrt(dSq) - (bus.atStop ? 2.5 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = bus;
      }
    }

    return best ? { ...best.snapshot } : null;
  }

  public getExitPoint(busId: string): { x: number; y: number; z: number } | null {
    const bus = this.busById.get(busId);
    if (!bus) return null;

    // Exit onto the left (curb/door) side of the bus (+X in bus local space)
    const doorDirX = Math.cos(bus.yaw);
    const doorDirZ = -Math.sin(bus.yaw);
    const rawX = bus.x + doorDirX * 3.1;
    const rawZ = bus.z + doorDirZ * 3.1;
    const rawY = this.terrain.getGroundHeight(rawX, rawZ);

    const resolved = this.terrain.resolveHorizontal(rawX, rawY, rawZ, 0.45, 1.7);
    const finalY = this.terrain.getGroundHeight(resolved.x, resolved.z);
    return { x: resolved.x, y: finalY, z: resolved.z };
  }

  public dispose(): void {
    for (const tex of this.ownedTextures) {
      tex.dispose();
    }
    this.ownedTextures.length = 0;
    this.scene.remove(this.root);
  }
}
