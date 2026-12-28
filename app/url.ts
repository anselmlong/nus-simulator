import type { Mode } from './controls.ts';

export interface UrlView {
  area?: string;
  mode?: Mode;
  pos?: [number, number, number];
  yaw?: number;
  pitch?: number;
}

const DEG = Math.PI / 180;

export function readUrl(): UrlView {
  const p = new URLSearchParams(location.search),
    out: UrlView = {};
  const area = p.get('area');
  if (area) out.area = area;
  const m = p.get('mode');
  if (m === 'walk' || m === 'fly') out.mode = m;
  const pos = p.get('pos')?.split(',').map(Number);
  if (pos && pos.length === 3 && pos.every(Number.isFinite)) out.pos = [pos[0], pos[1], pos[2]];
  const dir = p.get('dir')?.split(',').map(Number);
  if (dir && dir.length === 2 && dir.every(Number.isFinite)) {
    out.yaw = dir[0] * DEG;
    out.pitch = dir[1] * DEG;
  }
  return out;
}

export function writeUrl(v: {
  area: string;
  mode: Mode;
  pos: [number, number, number];
  yaw: number;
  pitch: number;
}) {
  const p = new URLSearchParams(location.search);
  if (v.area) p.set('area', v.area);
  else p.delete('area');
  p.set('mode', v.mode);
  p.set('pos', v.pos.map((n) => n.toFixed(1)).join(','));
  p.set('dir', `${(v.yaw / DEG).toFixed(1)},${(v.pitch / DEG).toFixed(1)}`);
  const next = `${location.pathname}?${p.toString()}`;
  if (next !== `${location.pathname}${location.search}`) {
    history.replaceState(null, '', next);
  }
}
