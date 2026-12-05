// Machine words: the tokens that do not belong in a sentence written for a person (a file name, a path, a commit id,
// a backticked span), and a label fitter that never cuts a word.
//
// A detector, not a rewriter. Prose with a path in it cannot be repaired by deleting the path, because the sentence was
// built around it; the writer has to write it again. The only mechanical edit offered is stripTicks, because a backtick
// renders as code and carries no meaning a person needs.

/** File name with an extension a workspace actually contains: `STATE.md`, `homework.mjs`. */
const FILE = /\b[\w.-]+\.(?:md|mjs|cjs|js|ts|jsx|tsx|json|jsonl|sh|zsh|py|ya?ml|txt|csv|html?|css|toml|lock|sql|sqlite|plist)\b/gi;
/** A path: two or more segments joined by `/`, or one slash with a dot, hyphen, tilde or
 *  underscore somewhere in it. "and/or", "24/7" and "yes/no" pass; `projects/foo`,
 *  `owner/repo-name`, `~/x` and `.agents/state` do not. */
const PATH = /(?:^|[\s("'])((?:~|\.{1,2})?\/?[\w.~-]+(?:\/[\w.~-]+)+\/?)/g;
/** A date written with slashes, or its pattern: 12/04/2026, 12/05/26, 2026/12/05, MM/DD/YYYY,
 *  YYYY/MM/DD. It has the shape of a path and is a date. */
const DATE = /^(?:\d{1,2}\/\d{1,2}\/(?:\d{2}|\d{4})|\d{4}\/\d{1,2}\/\d{1,2}|(?:MM|DD)\/(?:MM|DD)\/(?:YY|YYYY)|YYYY\/MM\/DD)$/;
/** A commit id: 7 to 40 hex characters with at least one digit, so "defaced" and "effaced"
 *  are still English, and at least one letter a-f, so an invoice or phone number is still a
 *  number. */
const SHA = /\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b/g;
const TICK = /`[^`\n]*`/g;

/**
 * Every machine token in a piece of prose, in order of appearance, deduplicated.
 * @param {string} text
 * @returns {string[]}
 */
export function machineWords(text) {
  const s = String(text ?? "");
  const found = [];
  const add = (w) => { if (w && !found.includes(w)) found.push(w); };
  for (const m of s.matchAll(TICK)) add(m[0]);
  for (const m of s.matchAll(FILE)) add(m[0]);
  for (const m of s.matchAll(PATH)) {
    const p = m[1];
    if (DATE.test(p.replace(/\.+$/, ""))) continue;
    const slashes = (p.match(/\//g) || []).length;
    if (slashes >= 2 || /[.~_-]/.test(p)) add(p);
  }
  for (const m of s.matchAll(SHA)) add(m[0]);
  return found;
}

/** Backticks render as code on the card; the words inside them stay. */
export function stripTicks(text) {
  return String(text ?? "").replace(/`([^`\n]*)`/g, "$1");
}

/**
 * Fit a label to a line without cutting a word. A label longer than `max` splits at the
 * first clause boundary inside the limit (colon, open paren, comma, semicolon), else at the
 * last space; the remainder is returned as `rest`, so the walk can show it as the option's
 * detail rather than losing it. Before this, `slice(0, 80)` shipped "write the one senten".
 * @returns {{ label: string, rest: string }}
 */
export function fitLabel(label, max = 60) {
  const s = String(label ?? "").trim().replace(/\s+/g, " ");
  if (s.length <= max) return { label: s, rest: "" };
  const head = s.slice(0, max + 1);
  let cut = -1;
  for (const sep of [": ", " (", "; ", ", ", " - "]) {
    const i = head.indexOf(sep);
    if (i > 0 && (cut < 0 || i < cut)) cut = i;
  }
  if (cut < 0) cut = head.lastIndexOf(" ");
  if (cut <= 0) cut = max; // one unbroken token: nothing better than a hard cut exists
  const first = s.slice(0, cut).replace(/[\s:;,(-]+$/, "").trim();
  let rest = s.slice(cut).replace(/^[\s:;,(-]+/, "").trim();
  if (s[cut + 1] === "(" && rest.endsWith(")") && !rest.includes("(")) rest = rest.slice(0, -1);
  return { label: first || s.slice(0, max).trim(), rest };
}
