/** node tools/guesses.ts: writes docs/GUESSES.md from the `guesses` of every building module. */
import { readdirSync, writeFileSync } from 'node:fs';
import type { BuildingModule } from '../bake/builder.ts';

const campus = new URL('../campus/', import.meta.url);
const areas = new Map<string, BuildingModule[]>();
for (const f of readdirSync(campus, { recursive: true, encoding: 'utf8' }).sort()) {
  if (!f.endsWith('.ts')) continue;
  const m = (await import(new URL(f, campus).href)) as { default?: BuildingModule },
    area = f.split('/')[0];
  if (m.default?.guesses.length) areas.set(area, [...(areas.get(area) ?? []), m.default]);
}

const lines = ['# What is still a guess', '', 'Written by `node tools/guesses.ts` from the building modules. Guesses about streets, levels and generic buildings are open items in `docs/BACKLOG.md`.'];
for (const [area, mods] of areas) {
  lines.push('', `## ${area}`, '');
  for (const m of mods) lines.push(`- **${m.id}**: ${m.guesses.join('; ')}`);
}
writeFileSync(new URL('../docs/GUESSES.md', import.meta.url), lines.join('\n') + '\n');
