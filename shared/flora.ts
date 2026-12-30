/** Tree species: one table for the baker (meshes, distant views) and the app (colours). Metres and linear albedo. */
export interface Species {
  name: string;
  radius: number;
  height: number;
  leaf: readonly [number, number, number];
  bark: readonly [number, number, number];
}

/**
 * Proportions: rain trees are 10 to 12 m high with 12 to 18 m crowns by eye on Lower Kent Ridge Road (docs/sources/
 * grounds.md section 7). `broadleaf` stands for mahogany, tembusu and angsana street trees (planting-05), `forest` for
 * the ridge woodland (planting-02, road-07), `royalpalm` for the UCC and NUH palms (ucc-03). `slim` is the
 * leafy column planted along facades (nuhs-tower-01, pgpr-01, uhall-02). Other sizes are guesses.
 */
export const TREE_SPECIES: readonly Species[] = [
  { name: 'raintree', radius: 9, height: 11.5, leaf: [0.105, 0.15, 0.04], bark: [0.085, 0.062, 0.045] },
  { name: 'palm', radius: 3.2, height: 9, leaf: [0.09, 0.135, 0.035], bark: [0.24, 0.21, 0.17] },
  { name: 'broadleaf', radius: 5, height: 11, leaf: [0.062, 0.1, 0.028], bark: [0.13, 0.105, 0.08] },
  { name: 'shrub', radius: 2.6, height: 4.4, leaf: [0.078, 0.122, 0.033], bark: [0.14, 0.11, 0.09] },
  { name: 'ornamental', radius: 3.4, height: 6.4, leaf: [0.1, 0.145, 0.036], bark: [0.19, 0.16, 0.13] },
  { name: 'forest', radius: 5, height: 15, leaf: [0.055, 0.088, 0.027], bark: [0.1, 0.083, 0.062] },
  { name: 'royalpalm', radius: 3.4, height: 14, leaf: [0.075, 0.12, 0.034], bark: [0.33, 0.32, 0.29] },
  { name: 'slim', radius: 1.9, height: 6.2, leaf: [0.066, 0.106, 0.03], bark: [0.15, 0.12, 0.09] },
];

/** Half-width of the square that holds a species seen from any baked elevation. */
export function treeExtent(s: Species, elevations: readonly number[]): number {
  return (
    1.05 *
    Math.max(
      ...elevations.map((e) => {
        const a = (e * Math.PI) / 180;
        return Math.max(s.radius, s.radius * Math.sin(a) + (s.height / 2) * Math.cos(a));
      }),
    )
  );
}

/**
 * Low planting. Order is the kind stored with every plant. `strap` is the long-leaved planting of lilies and gingers,
 * `bush` a loose shrub half as tall again (planting-04, uhall-01, lt-fass-01). One coarse mesh stands for all of them
 * farther off; it follows them in the mesh file.
 */
export const PLANTS = ['mound', 'hedge', 'fern', 'strap', 'bush'] as const;
export type Plant = (typeof PLANTS)[number];
/** Per plant: x y z size kind yaw tint. Tint 0 to 1 is a shade of green, 1 to 2 lime, 2 to 3 maroon. */
export const PLANT_FLOATS = 7;
