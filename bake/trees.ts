import { IMPOSTOR, TREE_STEP, VERTEX_STRIDE, type MeshHeader } from '../shared/format.ts';
import { hash, lerp, type P3 } from './geom.ts';
import { rasterise } from './raster.ts';
import { finishMesh, type Blob } from './tiles.ts';

/**
 * Trees are a branch skeleton carrying flat leaf sprays, authored once per species in metres. A rain tree is a short
 * bole forking low into long, nearly level limbs under a wide shallow umbrella (utown-erc-green/ref_03,
 * utown-create-plaza/ref_01); its sprays lie in tiers with sky between them.
 */
export interface Species {
  name: string;
  radius: number;
  height: number;
  extent: number;
  leaf: P3;
  bark: P3;
}
const extent = (r: number, h: number) =>
  Math.max(
    ...IMPOSTOR.el.map((e) => {
      const a = (e * Math.PI) / 180;
      return Math.max(r, r * Math.sin(a) + (h / 2) * Math.cos(a));
    }),
  ) * 1.06;
const sp = (name: string, radius: number, height: number, leaf: P3, bark: P3): Species => ({
  name,
  radius,
  height,
  extent: extent(radius, height),
  leaf,
  bark,
});
export const TREE_SPECIES: Species[] = [
  sp('raintree', 9, 12, [82, 108, 50], [74, 64, 54]),
  sp('palm', 3.2, 9, [92, 116, 58], [128, 118, 104]),
  sp('broadleaf', 5, 10.5, [60, 86, 42], [92, 82, 70]),
  sp('shrub', 2.6, 5, [74, 100, 46], [96, 86, 72]),
  sp('ornamental', 3.4, 6, [104, 128, 62], [112, 102, 90]),
];
/** Atlas cells, 2 x 2. */
const CELL = { feather: 0, broad: 1, frond: 2, fine: 3 };

const norm = (v: P3): P3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** Vertex colour bytes mean: u, v, crown shade, cell (255 = bark). */
export class TreeMesh {
  pos: number[] = [];
  nrm: number[] = [];
  uv: number[] = [];
  idx: number[] = [];
  private v(p: P3, n: P3, u: number, v: number, shade: number, cell: number) {
    this.pos.push(...p);
    this.nrm.push(...norm(n));
    this.uv.push(u, v, shade, cell);
    return this.pos.length / 3 - 1;
  }
  limb(a: P3, b: P3, ra: number, rb: number, sides: number) {
    const d = norm(add(b, a, -1)),
      s = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])),
      t = cross(d, s),
      base = this.pos.length / 3;
    for (let i = 0; i < sides; i++) {
      const q = (i / sides) * Math.PI * 2,
        n: P3 = [
          s[0] * Math.cos(q) + t[0] * Math.sin(q),
          s[1] * Math.cos(q) + t[1] * Math.sin(q),
          s[2] * Math.cos(q) + t[2] * Math.sin(q),
        ];
      this.v(add(a, n, ra), n, i / sides, 0, 0.6, 255);
      this.v(add(b, n, rb), n, i / sides, 1, 0.6, 255);
    }
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides,
        A = base + i * 2,
        B = base + j * 2;
      this.idx.push(A, B, A + 1, B, B + 1, A + 1);
    }
  }
  /** A leaf spray: one quad, lit by the crown's shape rather than its own plane. */
  card(c: P3, right: P3, up: P3, size: number, n: P3, shade: number, cell: number) {
    const h = size / 2,
      q = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([a, b]) => this.v(add(add(c, right, a * h), up, b * h), n, (a + 1) / 2, (b + 1) / 2, shade, cell));
    this.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  }
  strip(pts: P3[], side: P3, width: number, shade: number, cell: number) {
    const ids = pts.map((p, i) => {
      const v = i / (pts.length - 1),
        n: P3 = [p[0] * 0.1, 1, p[2] * 0.1];
      return [
        this.v(add(p, side, -width / 2), n, 0, v, shade, cell),
        this.v(add(p, side, width / 2), n, 1, v, shade, cell),
      ];
    });
    for (let i = 0; i < ids.length - 1; i++)
      this.idx.push(ids[i][0], ids[i][1], ids[i + 1][1], ids[i][0], ids[i + 1][1], ids[i + 1][0]);
  }
}

interface Crown {
  bole: number;
  limbs: number;
  cards: number;
  size: number;
  tilt: number;
  cell: number;
  sides: number;
  twigs: boolean;
  tiers: number;
  lift: number;
  girth: number;
}

function branching(s: Species, c: Crown, seed: number): TreeMesh {
  const m = new TreeMesh(),
    R = s.radius,
    H = s.height,
    top: P3 = [0.3, H * c.bole, 0.2];
  m.limb([0, -0.4, 0], [0.12, H * c.bole * 0.5, 0.1], c.girth * 1.25, c.girth, c.sides);
  m.limb([0.12, H * c.bole * 0.5, 0.1], top, c.girth, c.girth * 0.85, c.sides);
  const tips: P3[] = [];
  for (let i = 0; i < c.limbs; i++) {
    const a = ((i + hash(seed, i) * 0.6) / c.limbs) * Math.PI * 2,
      reach = R * lerp(0.42, 0.62, hash(i, seed, 1)),
      y1 = H * lerp(c.bole + 0.28, c.bole + 0.42, hash(i, seed, 2));
    const mid: P3 = [top[0] + Math.cos(a) * reach * 0.5, lerp(top[1], y1, 0.62), top[2] + Math.sin(a) * reach * 0.5],
      end: P3 = [Math.cos(a) * reach, y1, Math.sin(a) * reach];
    m.limb(top, mid, c.girth * 0.55, c.girth * 0.36, Math.max(3, c.sides - 3));
    m.limb(mid, end, c.girth * 0.36, c.girth * 0.2, Math.max(3, c.sides - 3));
    if (c.twigs)
      for (let k = 0; k < 3; k++) {
        const b = a + (k - 1) * 0.75,
          e: P3 = [
            end[0] + Math.cos(b) * R * 0.3,
            Math.min(H * 0.9, end[1] + H * 0.09),
            end[2] + Math.sin(b) * R * 0.3,
          ];
        m.limb(
          k === 1 ? end : mid,
          k === 1 ? e : [lerp(mid[0], e[0], 0.7), e[1], lerp(mid[2], e[2], 0.7)],
          c.girth * 0.18,
          c.girth * 0.07,
          3,
        );
        tips.push(e);
      }
  }
  for (let i = 0; i < c.cards; i++) {
    // Sunflower spread over the crown plan, with lobes so the silhouette is uneven.
    const f = (i + 0.5) / c.cards,
      a = i * 2.39996 + hash(seed, i, 3) * 0.5,
      lobe = 0.86 + 0.14 * Math.sin(a * 3 + seed) + 0.08 * Math.sin(a * 7 + seed * 2),
      r = Math.sqrt(f) * lobe;
    const tier = i % c.tiers,
      crownTop = H * (1 - (1 - c.lift) * 0.62 * r * r),
      depth = (H * c.lift * tier) / c.tiers;
    const p: P3 = [
      Math.cos(a) * r * (R - c.size * 0.32),
      crownTop - depth - c.size * 0.1 - hash(i, 4) * H * 0.06,
      Math.sin(a) * r * (R - c.size * 0.32),
    ];
    const out = norm([Math.cos(a) * r * 1.2, 0.35 + (1 - r) * 1.1 - tier * 0.15, Math.sin(a) * r * 1.2]);
    const yaw = hash(i, seed, 5) * 6.28,
      tilt = (hash(i, seed, 6) - 0.5) * c.tilt,
      pitch = (hash(i, seed, 7) - 0.5) * c.tilt;
    // Feathery sprays lie nearly level in tiers; other leaves clump round the crown's surface.
    let right = norm([Math.cos(yaw), tilt, Math.sin(yaw)]),
      fwd = norm([-Math.sin(yaw), pitch, Math.cos(yaw)]);
    if (c.cell !== CELL.feather) {
      const face = norm([
          out[0] * 0.8 + tilt * 0.7,
          Math.max(0.35, out[1]) + Math.abs(pitch) * 0.5,
          out[2] * 0.8 - tilt * 0.7,
        ]),
        s = norm(cross(face, [0.02, 1, 0.01])),
        t = cross(face, s);
      right = norm(add([s[0] * Math.cos(yaw), s[1] * Math.cos(yaw), s[2] * Math.cos(yaw)], t, Math.sin(yaw)));
      fwd = cross(face, right);
    }
    m.card(
      p,
      right,
      fwd,
      c.size * lerp(0.8, 1.2, hash(i, seed, 8)),
      out,
      lerp(1, 0.42, tier / Math.max(1, c.tiers - 1)) * lerp(0.82, 1, hash(i, 9)),
      c.cell,
    );
  }
  return m;
}
function palm(s: Species, fronds: number, seg: number, sides: number): TreeMesh {
  const m = new TreeMesh(),
    H = s.height,
    y = H * 0.74;
  let p: P3 = [0, -0.3, 0];
  for (let i = 1; i <= seg; i++) {
    const q: P3 = [0.35 * Math.sin((i / seg) * 1.3), (y * i) / seg, (0.1 * i) / seg];
    m.limb(p, q, 0.2, 0.15, sides);
    p = q;
  }
  for (let i = 0; i < fronds; i++) {
    const a = i * 2.39996,
      up = lerp(1.1, -0.35, i / fronds),
      L = s.radius * 1.12,
      d: P3 = [Math.cos(a), 0, Math.sin(a)],
      pts: P3[] = [];
    for (let k = 0; k <= seg; k++) {
      const t = k / seg;
      pts.push([
        p[0] + d[0] * L * t * Math.cos(up * 0.8),
        p[1] + L * (Math.sin(up) * t - 0.62 * t * t),
        p[2] + d[2] * L * t * Math.cos(up * 0.8),
      ]);
    }
    m.strip(pts, [-d[2], 0, d[0]], 1.35, lerp(1, 0.55, i / fronds), CELL.frond);
  }
  return m;
}

export function speciesMesh(i: number, lod: 0 | 1): TreeMesh {
  const s = TREE_SPECIES[i],
    hi = lod === 0;
  switch (s.name) {
    case 'palm':
      return palm(s, hi ? 17 : 11, hi ? 4 : 2, hi ? 7 : 4);
    case 'raintree':
      return branching(
        s,
        {
          bole: 0.3,
          limbs: hi ? 7 : 5,
          cards: hi ? 560 : 130,
          size: hi ? 2.0 : 3.8,
          tilt: 1.1,
          cell: CELL.feather,
          sides: hi ? 8 : 4,
          twigs: hi,
          tiers: 4,
          lift: 0.3,
          girth: 0.46,
        },
        11,
      );
    case 'broadleaf':
      return branching(
        s,
        {
          bole: 0.28,
          limbs: hi ? 5 : 4,
          cards: hi ? 430 : 105,
          size: hi ? 1.6 : 3.0,
          tilt: 1.9,
          cell: CELL.broad,
          sides: hi ? 7 : 4,
          twigs: hi,
          tiers: 5,
          lift: 0.56,
          girth: 0.27,
        },
        23,
      );
    case 'shrub':
      return branching(
        s,
        {
          bole: 0.12,
          limbs: 4,
          cards: hi ? 150 : 40,
          size: hi ? 1.05 : 2.0,
          tilt: 1.8,
          cell: CELL.broad,
          sides: 4,
          twigs: false,
          tiers: 4,
          lift: 0.65,
          girth: 0.09,
        },
        37,
      );
    default:
      return branching(
        s,
        {
          bole: 0.24,
          limbs: 5,
          cards: hi ? 190 : 54,
          size: hi ? 1.15 : 2.1,
          tilt: 1.2,
          cell: CELL.fine,
          sides: 5,
          twigs: hi,
          tiers: 3,
          lift: 0.4,
          girth: 0.12,
        },
        51,
      );
  }
}
/** Knee-high planting: a handful of crossed sprays. */
export function shrubMesh(): TreeMesh {
  const m = new TreeMesh();
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4,
      r = 0.18 + 0.22 * hash(i, 78),
      t = lerp(0.4, 1.3, hash(i, 77));
    m.card(
      [Math.cos(a) * r, 0.26, Math.sin(a) * r],
      norm([-Math.sin(a), 0, Math.cos(a)]),
      norm([Math.cos(a) * 0.8 * t, 1, Math.sin(a) * 0.8 * t]),
      0.95,
      [Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6],
      0.6 + 0.4 * t,
      CELL.broad,
    );
  }
  return m;
}

export function encodeTree(blob: Blob, m: TreeMesh): MeshHeader {
  const n = m.pos.length / 3,
    dv = new DataView(new ArrayBuffer(n * VERTEX_STRIDE));
  for (let i = 0; i < n; i++) {
    const o = i * VERTEX_STRIDE;
    for (let k = 0; k < 3; k++) {
      dv.setInt16(o + k * 2, Math.round(m.pos[i * 3 + k] / TREE_STEP), true);
      dv.setInt8(o + 8 + k, Math.round(m.nrm[i * 3 + k] * 127));
    }
    dv.setUint8(o + 11, 255);
    dv.setUint8(o + 12, Math.round(m.uv[i * 4] * 255));
    dv.setUint8(o + 13, Math.round(m.uv[i * 4 + 1] * 255));
    dv.setUint8(o + 14, Math.round(m.uv[i * 4 + 2] * 255));
    dv.setUint8(o + 15, m.uv[i * 4 + 3]);
  }
  return finishMesh(blob, new Uint8Array(dv.buffer), new Uint32Array(m.idx));
}

// --- Leaf atlas: painted leaflet by leaflet, so edges and colour are ours and licence-free.
export const ATLAS = 1024;
export function leafAtlas(): Uint8Array {
  const S = ATLAS,
    half = S / 2,
    px = new Float32Array(S * S * 4);
  const leaf = (
    cell: number,
    x: number,
    y: number,
    ang: number,
    len: number,
    wid: number,
    shade: number,
    hue: number,
  ) => {
    const ox = (cell % 2) * half,
      oy = (cell >> 1) * half,
      cx = x * half,
      cy = y * half,
      L = (len * half) / 2,
      W = (wid * half) / 2,
      ca = Math.cos(ang),
      sa = Math.sin(ang),
      r = Math.ceil(Math.max(L, W)) + 1;
    for (let j = Math.floor(cy - r); j <= cy + r; j++)
      for (let i = Math.floor(cx - r); i <= cx + r; i++) {
        if (i < 2 || j < 2 || i >= half - 2 || j >= half - 2) continue;
        const dx = i + 0.5 - cx,
          dy = j + 0.5 - cy,
          u = (dx * ca + dy * sa) / L,
          v = (-dx * sa + dy * ca) / W,
          taper = 1 - 0.35 * u,
          d = 1 - Math.sqrt(u * u + (v / taper) ** 2),
          a = Math.min(1, Math.max(0, d * Math.min(L, W) + 0.5));
        if (a <= 0) continue;
        const k = ((oy + j) * S + ox + i) * 4,
          rib = 1 + 0.12 * Math.exp(-v * v * 40),
          c = shade * rib * (0.93 + 0.1 * u);
        px[k] = px[k] * (1 - a) + a * c * (1 + hue);
        px[k + 1] = px[k + 1] * (1 - a) + a * c;
        px[k + 2] = px[k + 2] * (1 - a) + a * c * (1 - hue);
        px[k + 3] = Math.max(px[k + 3], a);
      }
  };
  const sh = (k: number, l: number) => 0.74 + 0.4 * hash(k, l, 13),
    hu = (k: number) => (hash(k, 17) - 0.4) * 0.16;
  // Rain tree: twice-pinnate sprays fanned over the card.
  for (let t = 0; t < 17; t++) {
    const a0 = t * 2.39996,
      r0 = 0.06 + 0.3 * Math.sqrt(t / 17),
      bx = 0.5 + Math.cos(a0) * r0,
      by = 0.5 + Math.sin(a0) * r0,
      a = a0 + (hash(t, 1) - 0.5) * 1.4;
    for (let p = -4; p <= 4; p++) {
      // pinnae
      const u = p / 4,
        qx = bx + Math.cos(a) * u * 0.13,
        qy = by + Math.sin(a) * u * 0.13;
      for (const s of [-1, 1]) {
        const pa = a + s * 1.05,
          pl = 0.1 * (1 - 0.3 * u * u);
        leaf(CELL.feather, qx + Math.cos(pa) * pl * 0.5, qy + Math.sin(pa) * pl * 0.5, pa, pl, 0.005, 0.5, 0.1);
        for (let l = 1; l <= 6; l++)
          for (const z of [-1, 1]) {
            const d = (l / 6) * pl;
            leaf(
              CELL.feather,
              qx + Math.cos(pa) * d + Math.cos(pa + z * 1.2) * 0.011,
              qy + Math.sin(pa) * d + Math.sin(pa + z * 1.2) * 0.011,
              pa + z * 1.0,
              0.03,
              0.0145,
              sh(t * 40 + p, l * s * z),
              hu(t * 9 + p),
            );
          }
      }
    }
  }
  // Broadleaf: whorls of small leaves at twig ends, with gaps between the whorls.
  for (let t = 0; t < 46; t++) {
    const a = t * 2.39996,
      r = 0.41 * Math.sqrt((t + 0.5) / 46),
      x = 0.5 + Math.cos(a) * r,
      y = 0.5 + Math.sin(a) * r,
      depth = 0.8 + 0.3 * hash(t, 31);
    for (let k = 0; k < 15; k++) {
      const b = k * 2.39996 + t,
        q = 0.018 + 0.042 * Math.sqrt(k / 15),
        j = hash(k, t, 3);
      leaf(
        CELL.broad,
        x + Math.cos(b) * q,
        y + Math.sin(b) * q,
        b + (j - 0.5) * 0.9,
        0.062 * lerp(0.75, 1.15, j),
        0.026,
        sh(k, t) * depth,
        hu(t * 20 + k),
      );
    }
  }
  for (let k = 0; k < 520; k++) {
    const a = k * 2.39996,
      r = 0.45 * Math.sqrt((k + 0.5) / 520),
      j = hash(k, 4);
    if (hash(k, 8) < 0.25) continue;
    leaf(CELL.fine, 0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r, a + (j - 0.5) * 3, 0.05, 0.022, sh(k, 6), hu(k));
  }
  // Palm frond: v runs along the rib.
  leaf(CELL.frond, 0.5, 0.5, Math.PI / 2, 0.98, 0.022, 0.8, 0.15);
  for (let k = 0; k < 44; k++)
    for (const s of [-1, 1]) {
      const v = 0.05 + 0.92 * (k / 44),
        L = 0.46 * Math.sin(Math.PI * Math.min(1, 0.18 + v * 0.8)) ** 0.6,
        a = s > 0 ? 0.42 : Math.PI - 0.42;
      leaf(CELL.frond, 0.5 + Math.cos(a) * L * 0.5, v + Math.sin(a) * L * 0.5 - 0.03, a, L, 0.017, sh(k, s), hu(k));
    }
  const out = new Uint8Array(S * S * 4);
  // Fill clear texels with the cell's mean so mipmaps do not darken leaf edges.
  for (let c = 0; c < 4; c++) {
    const ox = (c % 2) * half,
      oy = (c >> 1) * half,
      mean = [0, 0, 0];
    let n = 0;
    const each = (f: (k: number) => void) => {
      for (let j = 0; j < half; j++) for (let i = 0; i < half; i++) f(((oy + j) * S + ox + i) * 4);
    };
    each((k) => {
      if (px[k + 3] > 0.9) {
        n++;
        for (let q = 0; q < 3; q++) mean[q] += px[k + q];
      }
    });
    each((k) => {
      const a = px[k + 3];
      for (let q = 0; q < 3; q++)
        out[k + q] = Math.min(
          255,
          Math.round(150 * (a > 0.02 ? lerp(mean[q] / n, px[k + q], Math.min(1, a * 1.5)) : mean[q] / n)),
        );
      out[k + 3] = Math.round(a * 255);
    });
  }
  return out;
}

/** Orthographic views of every species: rows are species x elevation, columns azimuth. */
export function impostorAtlas(atlas: Uint8Array): { w: number; h: number; rgba: Uint8Array } {
  const C = IMPOSTOR.cell,
    w = C * IMPOSTOR.az,
    h = C * IMPOSTOR.el.length * TREE_SPECIES.length,
    out = new Uint8Array(w * h * 4),
    SS = 3,
    n = C * SS;
  TREE_SPECIES.forEach((s, si) => {
    const m = speciesMesh(si, 0),
      nv = m.pos.length / 3;
    IMPOSTOR.el.forEach((eDeg, ei) => {
      for (let az = 0; az < IMPOSTOR.az; az++) {
        const a = (az / IMPOSTOR.az) * Math.PI * 2,
          e = (eDeg * Math.PI) / 180,
          view: P3 = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)],
          right: P3 = [Math.sin(a), 0, -Math.cos(a)],
          up = cross(view, right);
        const screen = new Float32Array(nv * 3);
        for (let i = 0; i < nv; i++) {
          const p: P3 = [m.pos[i * 3], m.pos[i * 3 + 1] - s.height / 2, m.pos[i * 3 + 2]],
            d = (q: P3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
          screen[i * 3] = ((d(right) / s.extent) * 0.5 + 0.5) * n;
          screen[i * 3 + 1] = (0.5 - (d(up) / s.extent) * 0.5) * n;
          screen[i * 3 + 2] = 100 - d(view);
        }
        const at = (t: number, k: number, x: number, y: number, z: number) =>
          m.uv[m.idx[t] * 4 + k] * x + m.uv[m.idx[t + 1] * 4 + k] * y + m.uv[m.idx[t + 2] * 4 + k] * z;
        const texel = (t: number, x: number, y: number, z: number) => {
          const cell = m.uv[m.idx[t] * 4 + 3],
            u = Math.min(511, at(t, 0, x, y, z) * 512) | 0,
            v = Math.min(511, at(t, 1, x, y, z) * 512) | 0;
          return (((cell >> 1) * 512 + v) * ATLAS + (cell % 2) * 512 + u) * 4;
        };
        const r = rasterise(n, n, {
          screen,
          idx: m.idx,
          test: (t, x, y, z) => m.uv[m.idx[t] * 4 + 3] === 255 || atlas[texel(t, x, y, z) + 3] > 110,
        });
        for (let y = 0; y < C; y++)
          for (let x = 0; x < C; x++) {
            const acc = [0, 0, 0];
            let cov = 0;
            for (let j = 0; j < SS; j++)
              for (let i = 0; i < SS; i++) {
                const k = (y * SS + j) * n + x * SS + i,
                  t = r.id[k];
                if (t < 0) continue;
                cov++;
                const b = r.bary[k * 2],
                  c = r.bary[k * 2 + 1],
                  shade = at(t, 2, 1 - b - c, b, c),
                  bark = m.uv[m.idx[t] * 4 + 3] === 255,
                  tx = bark ? 0 : texel(t, 1 - b - c, b, c);
                for (let q = 0; q < 3; q++)
                  acc[q] += bark ? s.bark[q] * 0.7 : s.leaf[q] * (atlas[tx + q] / 128) * shade;
              }
            const o = (((si * IMPOSTOR.el.length + ei) * C + y) * w + az * C + x) * 4;
            for (let q = 0; q < 3; q++) out[o + q] = Math.min(255, cov ? acc[q] / cov : s.leaf[q] * 0.8);
            out[o + 3] = Math.round((255 * cov) / (SS * SS));
          }
      }
    });
  });
  return { w, h, rgba: out };
}

/** Tileable noise: R broad value noise, G fine, B cloud-like billow. */
export function noiseTexture(size = 256): Uint8Array {
  const out = new Uint8Array(size * size * 3);
  const vn = (x: number, y: number, p: number, s: number) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      f = x - i,
      g = y - j,
      u = f * f * (3 - 2 * f),
      v = g * g * (3 - 2 * g),
      H = (a: number, b: number) => hash(((a % p) + p) % p, ((b % p) + p) % p, s);
    return lerp(lerp(H(i, j), H(i + 1, j), u), lerp(H(i, j + 1), H(i + 1, j + 1), u), v);
  };
  const fbm = (x: number, y: number, p: number, o: number, s: number, bil = false) => {
    let a = 0,
      w = 0.5,
      t = 0;
    for (let k = 0; k < o; k++) {
      const n = vn((x * p) / size, (y * p) / size, p, s + k);
      a += w * (bil ? 1 - Math.abs(2 * n - 1) : n);
      t += w;
      w *= 0.5;
      p *= 2;
    }
    return a / t;
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const o = (y * size + x) * 3;
      out[o] = fbm(x, y, 4, 5, 1) * 255;
      out[o + 1] = fbm(x, y, 32, 3, 20) * 255;
      out[o + 2] = fbm(x, y, 4, 6, 40, true) * 255;
    }
  return out;
}
