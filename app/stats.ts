/** Everything the game remembers, in one JSON object that several features share. Write only the fields you own. */
const KEY = 'nus-sim-stats-v1';

export function readStats(): Record<string, unknown> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
/** Merge into whatever is stored now, so fields written by others in the meantime survive. */
export function writeStats(own: Record<string, unknown>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readStats(), ...own }));
  } catch {
    // Private windows and full storage: play on without saving.
  }
}
export const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
