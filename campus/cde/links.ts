import { clean, defineBuilding, surf, type Builder, type Site } from '../../bake/builder.ts';
import { C, Face, coveredWay, faces, facing, linkBridge } from './kit.ts';

/** Two-ended bridges: decks at each level, then the roof. */
const BRIDGES: Record<string, { levels: number[]; roof: number }> = {
  w139978478: { levels: [43.9, 47.8], roof: 51.2 },
  w139979131: { levels: [38.2], roof: 41.4 },
  w140079527: { levels: [35.2], roof: 38.4 },
  w140079311: { levels: [34.7], roof: 38 },
  w140075155: { levels: [50.3, 54.3], roof: 57.6 },
  w140075400: { levels: [46.3, 50.3], roof: 53.5 },
  w139977923: { levels: [45.2], roof: 48.4 },
  w139974600: { levels: [47.8], roof: 51 },
};
const WALKS = ['w139979122', 'w139979121', 'w139979095', 'w139979042', 'w139974601', 'w139978177', 'w140074798'];

export default defineBuilding({
  id: 'cde-links',
  replaces: [...Object.keys(BRIDGES), ...WALKS, 'w139974638', 'w139979278', 'w1162748913'],
  sources: [
    'OSM: outlines of the links between blocks',
    '.audit/dossiers/cde/e4a-01.jpg: E4 to E4A link, grey walls with a row of casements, open below',
    '.audit/dossiers/cde/ew1-04.jpg, e1-01.jpg: white first-floor bridge with a yellow soffit',
    '.audit/dossiers/cde/tlab-e3-lt6-01.jpg: bridges between E3 and T-Lab at two levels',
  ],
  guesses: ['deck levels, set to the floors at either end', 'which ground-level links are open covered ways', 'colours other than the E4 to E4A link'],
  build(b: Builder, site: Site) {
    for (const [id, o] of Object.entries(BRIDGES)) {
      const ring = clean(site.def(id).poly),
        spine = faces(ring).reduce((m, f) => (f.len > m.len ? f : m));
      linkBridge(b, site, ring, o.levels, {
        side: C.white,
        soffit: surf('render', '#dcd3a8'),
        roof: o.roof,
        ends: (f) => Math.abs(f.t[0] * spine.t[0] + f.t[1] * spine.t[1]) < 0.7,
      });
    }

    // E4 to E4A: enclosed grey bridge with casement strips
    const r = clean(site.def('w139974638').poly),
      LV = [45.4, 49.3, 53.2],
      GREY = surf('render', '#7d7f83');
    for (const y of LV) {
      b.prism(r, y - 0.5, y + 3.1, GREY, { bottom: C.offWhite, top: C.deck });
      for (const f of faces(r).filter((q) => !facing(q.n, 199, 30) && !facing(q.n, 19, 30))) {
        const n = Math.max(1, Math.round(f.len / 1.4));
        f.panel(b, 0.4, f.len - 0.4, y + 1.1, y + 2.4, 0.03, C.darkGlass, 'far');
        for (let i = 0; i <= n; i++) f.bar(b, 0.37 + ((f.len - 0.8) * i) / n, 0.43 + ((f.len - 0.8) * i) / n, y + 1.1, y + 2.4, 0.03, 0.1, C.steel, 'near');
      }
    }

    for (const id of WALKS) coveredWay(b, site, clean(site.def(id).poly));
    // the longer ways step down the slope in lengths
    const steps = (f: Face, w: number, n: number) => {
      for (let i = 0; i < n; i++) coveredWay(b, site, f.rect((f.len * i) / n, (f.len * (i + 1)) / n, -w, 0));
    };
    const e4 = clean(site.def('w139979278').poly),
      long = faces(e4).reduce((m, f) => (f.len > m.len ? f : m));
    steps(long, 5, 4);
    steps(new Face([-617.6, -151.5], [-587.9, -156.6]).sub(3, 29), -6, 2);
    steps(new Face([-566.9, -149.4], [-587.9, -156.6]), -6.5, 1);
    steps(new Face([-614.3, -137.3], [-621.8, -115.3]), 6, 2);
  },
});
