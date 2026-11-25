// The rule data: the shipped defaults, and a merge for a caller who wants to add to them rather than replace them.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** The shipped Simplified Technical English rules (rules.json beside this file). */
export const DEFAULT_RULES = Object.freeze(JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "rules.json"), "utf8")));

const keyOf = (x) => (x && typeof x === "object" ? x.id ?? x.word ?? null : x);

/**
 * `base` with `overlay` added. Objects merge key by key; a list grows by the overlay's entries, where an entry with
 * the same `id` or `word` (or the same string) replaces the base's in place, so order is kept; anything else replaces.
 */
export function extendRules(base, overlay) {
  if (Array.isArray(base) && Array.isArray(overlay)) {
    const out = [...base];
    for (const item of overlay) {
      const k = keyOf(item);
      const at = k === null ? -1 : out.findIndex((x) => keyOf(x) === k);
      if (at >= 0) out[at] = item; else out.push(item);
    }
    return out;
  }
  if (base && overlay && typeof base === "object" && typeof overlay === "object" && !Array.isArray(base) && !Array.isArray(overlay)) {
    const out = { ...base };
    for (const [k, v] of Object.entries(overlay)) out[k] = k in base ? extendRules(base[k], v) : v;
    return out;
  }
  return overlay === undefined ? base : overlay;
}
