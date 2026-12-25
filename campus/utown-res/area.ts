import type { GenericSpec } from '../../bake/generic.ts';

/**
 * All UTown residential colleges, UTown Residence, and NUS College (former Yale-NUS) blocks are
 * modelled directly in modules under campus/utown-res/. The remaining unnamed blocks in
 * .audit/areas/utown-res.json are off-campus landed houses with no dossier photos and keep the
 * generic landed-house typology.
 */
export const specs: Record<string, GenericSpec> = {};
