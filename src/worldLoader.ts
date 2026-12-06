import type { WorldData } from './types';

export async function loadWorldData(onProgress?: (f: number) => void): Promise<WorldData> {
  const report = (f: number) => onProgress?.(Math.max(0, Math.min(1, f)));
  report(0.05);

  const canDecompress = typeof DecompressionStream !== 'undefined';
  const url = canDecompress ? '/data/world.json.gz' : '/data/world.json';

  const resp = await fetch(url);
  if (!resp.ok) {
    // Fallback to plain json if gz missing
    if (url.endsWith('.gz')) {
      const fallback = await fetch('/data/world.json');
      if (!fallback.ok) throw new Error(`Failed to fetch world data (${fallback.status})`);
      report(0.8);
      const data = (await fallback.json()) as WorldData;
      report(1);
      return data;
    }
    throw new Error(`Failed to fetch world data (${resp.status})`);
  }

  const total = Number(resp.headers.get('content-length') || '0');
  if (resp.body && total > 0) {
    const reader = resp.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        report(0.05 + 0.75 * Math.min(1, received / total));
      }
    }
    const merged = new Uint8Array(received);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }

    if (url.endsWith('.gz')) {
      // Check gzip magic bytes (1f 8b) in case CDN already auto-decompressed it
      if (merged[0] === 0x1f && merged[1] === 0x8b) {
        const ds = new DecompressionStream('gzip');
        const stream = new Blob([merged]).stream().pipeThrough(ds);
        const text = await new Response(stream).text();
        report(1);
        return JSON.parse(text) as WorldData;
      }
    }
    const text = new TextDecoder().decode(merged);
    report(1);
    return JSON.parse(text) as WorldData;
  }

  report(0.75);
  if (url.endsWith('.gz') && resp.body) {
    const buf = new Uint8Array(await resp.arrayBuffer());
    if (buf[0] === 0x1f && buf[1] === 0x8b) {
      const ds = new DecompressionStream('gzip');
      const stream = new Blob([buf]).stream().pipeThrough(ds);
      const text = await new Response(stream).text();
      report(1);
      return JSON.parse(text) as WorldData;
    }
    const text = new TextDecoder().decode(buf);
    report(1);
    return JSON.parse(text) as WorldData;
  }

  const data = (await resp.json()) as WorldData;
  report(1);
  return data;
}
