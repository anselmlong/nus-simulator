import { surf } from '../../bake/builder.ts';
import type { GenericSpec } from '../../bake/generic.ts';

/** Buildings of the central ridge that no photo in the dossier shows well enough to model. */
const WHITE = surf('render', '#dddcd8'),
  GLASS = surf('glass', '#2d3134'),
  FRAME = surf('metal', '#3a3b3a');

/** The estate's 1970s language, as on the library beside them (chinese-lib-01, clb-06). */
const banded: GenericSpec = {
  source: 'dossiers/central/chinese-lib-01.jpg: the white banded blocks around the library; OSM levels',
  recipe: {
    kind: 'ribbon',
    wall: WHITE,
    glass: GLASS,
    bay: 1.4,
    sill: 1.1,
    head: 2.9,
    reveal: 0.5,
    mullion: { width: 0.07, depth: 0.06, surface: FRAME },
    ledge: { depth: 0.7, thick: 0.4, at: 0, surface: WHITE },
    endPier: 1.2,
  },
};
export const specs: Record<string, GenericSpec> = {
  w54583488: { ...banded, floors: 4 },
  w139979294: { ...banded, floors: 4 },
  w144351224: { ...banded, floors: 4 },
  w142079837: { ...banded, floors: 4 },
  w163560567: { ...banded, floors: 3 },
};
