// THE RATCHET: today's findings sit in a baseline, only a finding not in it fails, and the baseline only shrinks. This
// lets a check ship on a body of text before every finding in it is fixed, without letting a new one in.
import { norm } from "./text.mjs";

/** A finding's identity in a baseline: its rule, the words that fired it, and the start of its text. No line number,
 *  so moving a line never counts as a new finding. */
export const fingerprint = (f) => `${f.rule}|${norm(f.words).toLowerCase()}|${norm(f.text).toLowerCase().slice(0, 48)}`;

const sortKeys = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, typeof o[k] === "object" && o[k] ? sortKeys(o[k]) : o[k]]));

/** {file: findings[]} -> {file: {fingerprint: count}} */
export function tally(byFile) {
  const out = {};
  for (const [file, fs] of Object.entries(byFile)) {
    if (!fs.length) continue;
    const t = (out[file] = {});
    for (const f of fs) { const k = fingerprint(f); t[k] = (t[k] ?? 0) + 1; }
  }
  return sortKeys(out);
}

/** The findings that are not in the baseline: a fingerprint seen more times in a file than the baseline allows. */
export function newFindings(byFile, baseline = {}) {
  const out = [];
  for (const [file, fs] of Object.entries(byFile)) {
    const allowed = { ...(baseline[file] ?? {}) };
    for (const f of fs) { const k = fingerprint(f); if ((allowed[k] ?? 0) > 0) allowed[k]--; else out.push({ file, ...f }); }
  }
  return out;
}

/** How many baseline entries no longer occur: fixed findings the baseline can drop. Files not scanned are not counted. */
export function fixedCount(byFile, baseline = {}) {
  const now = tally(byFile);
  let n = 0;
  for (const file of Object.keys(byFile)) for (const [k, c] of Object.entries(baseline[file] ?? {})) n += Math.max(0, c - (now[file]?.[k] ?? 0));
  return n;
}

/**
 * The next baseline: today's findings, never more than the old baseline allowed. Files not scanned keep their entries,
 * unless `exists(file)` says the file is gone: a deleted file is never scanned, so without it its findings would stay
 * in the baseline forever. `exists` takes a baseline key; the default treats every file as still there.
 * @returns {{baseline: object, added: object[]}} `added` is every finding the old baseline did not have; a caller
 *  refuses to write when it is not empty, unless this is the first baseline.
 */
export function shrink(oldBaseline, byFile, { init = false, exists = () => true } = {}) {
  const now = tally(byFile);
  const next = { ...oldBaseline };
  for (const file of Object.keys(next)) if (file in byFile || !exists(file)) delete next[file];
  const added = init ? [] : newFindings(byFile, oldBaseline);
  for (const [file, t] of Object.entries(now)) {
    const keep = {};
    for (const [k, c] of Object.entries(t)) { const n = init ? c : Math.min(c, oldBaseline[file]?.[k] ?? 0); if (n > 0) keep[k] = n; }
    if (Object.keys(keep).length) next[file] = keep;
  }
  return { baseline: sortKeys(next), added };
}
