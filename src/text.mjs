// The rule-free half of the check: words, markdown to prose, and sentences. Nothing here reads the rules, so every
// checker built by createChecker shares it.

const WORD = /[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu;
/** The words of a piece of text, as STE counts them: runs of letters and digits, apostrophes and hyphens kept inside. */
export const words = (s) => String(s ?? "").match(WORD) ?? [];
export const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

/**
 * The prose of a markdown or MDX document, one unit per line, with each unit's line number. Frontmatter, fenced
 * code, indented code, import/export lines, MDX and HTML tags, admonition fences, table rules and link targets go;
 * link text, list items, table cells and headings stay. Inline code goes too: in a doc it is the honest way to name
 * a file or a command. Headings come back marked `heading: true`.
 * @returns {{text: string, line: number, heading?: boolean}[]}
 */
export function proseOf(markdown) {
  const lines = String(markdown ?? "").split("\n");
  const out = [];
  let i = 0;
  if (lines[0]?.trim() === "---") { i = 1; while (i < lines.length && lines[i].trim() !== "---") i++; i++; }
  let fence = null;
  let jsx = 0;
  // An inline code span may wrap onto the next line of its paragraph. `span` is true while one is open: the text up
  // to its closing backtick is code, and a line with no backtick is code throughout.
  let span = false;
  // True when a backtick closes later in the same paragraph, so a lone one opens a span rather than standing as a
  // literal character.
  const closesLater = (from) => {
    for (let j = from; j < lines.length && lines[j].trim() && !/^(```|~~~)/.test(lines[j].trim()); j++) if (lines[j].includes("`")) return true;
    return false;
  };
  for (; i < lines.length; i++) {
    let raw = lines[i];
    const t = raw.trim();
    const f = /^(```+|~~~+)/.exec(t);
    if (fence) { if (f && t.startsWith(fence)) fence = null; continue; }
    if (f) { fence = f[1]; span = false; continue; }
    if (!t) { span = false; continue; }
    if (span) {
      const close = raw.indexOf("`");
      if (close < 0) continue;
      raw = " " + raw.slice(close + 1);
      span = false;
    }
    {
      const open = raw.replace(/`[^`\n]*`/g, (m) => " ".repeat(m.length)).indexOf("`");
      if (open >= 0 && closesLater(i + 1)) { raw = raw.slice(0, open); span = true; }
    }
    if (/^(import|export)\s/.test(t)) continue;
    if (/^:::/.test(t)) continue;
    if (/^\|?\s*:?-{3,}/.test(t)) continue;
    if (/^ {4,}\S/.test(raw) && !/^\s*([-*+]|\d+[.)])\s/.test(raw)) continue;
    // A multi-line MDX/HTML element: skip from an opening tag that does not close on its line to the close.
    if (jsx > 0) { if (/>\s*$/.test(t) || /^<\//.test(t)) jsx--; continue; }
    if (/^<[A-Za-z][^>]*$/.test(t)) { jsx++; continue; }
    let s = raw
      .replace(/<!--.*?-->/g, " ")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/\[([^\]]+)\]\[[^\]]*\]/g, "$1")
      .replace(/<\/?[A-Za-z][^>]*>/g, " ")
      .replace(/\{\/\*.*?\*\/\}/g, " ")
      .replace(/`[^`\n]*`/g, " ")
      .replace(/https?:\/\/\S+/g, " ")
      .replace(/(\*\*|__|\*|_)(?=\S)([^*_]+?)\1/g, "$2");
    const heading = /^\s{0,3}#{1,6}\s/.test(s);
    s = s.replace(/^\s{0,3}#{1,6}\s+/, "").replace(/^\s*>\s?/, "").replace(/^\s*(?:[-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/, "");
    if (s.includes("|")) {
      for (const cell of s.split("|")) if (norm(cell)) out.push({ text: norm(cell), line: i + 1, ...(heading ? { heading } : {}) });
      continue;
    }
    if (norm(s)) out.push({ text: norm(s), line: i + 1, ...(heading ? { heading } : {}) });
  }
  return out;
}

const ABBREV = /\b(?:e\.g|i\.e|etc|vs|Mr|Mrs|Ms|Dr|St|No|approx|cf|al)\.$/i;
/** A unit of text split into sentences. "e.g.", "v6.31.0" and "1.5" do not end one. */
export function sentences(text) {
  const s = norm(text);
  if (!s) return [];
  const out = [];
  let start = 0;
  const re = /[.!?]+["')\]”’]*(?=\s+["'(“‘]?[A-Z0-9]|$)/g;
  let m;
  while ((m = re.exec(s))) {
    const end = m.index + m[0].length;
    const piece = s.slice(start, end).trim();
    if (ABBREV.test(s.slice(start, m.index + 1))) continue;
    if (piece) out.push(piece);
    start = end;
  }
  const rest = s.slice(start).trim();
  if (rest) out.push(rest);
  return out;
}

/** True when a string ends like a sentence. A UI string that does not is a label or a button. */
export const endsLikeSentence = (s) => /[.!?]["')\]”’]*$/.test(norm(s));
