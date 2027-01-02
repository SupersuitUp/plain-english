// The rule-free half of the check: words, markdown to prose, and sentences. Nothing here reads the rules, so every
// checker built by createChecker shares it.

const WORD = /[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu;
/** The words of a piece of text, as STE counts them: runs of letters and digits, apostrophes and hyphens kept inside. */
export const words = (s) => String(s ?? "").match(WORD) ?? [];
export const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/**
 * A file's text as every reader here takes it: no leading byte-order mark (Notepad and some exports add one) and LF line
 * endings, so a pattern anchored at the start of the file or the end of a line finds what it looks for.
 */
export const plainText = (s) => String(s ?? "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
export const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

/**
 * The prose of a markdown or MDX document, one unit per line, with each unit's line number. Frontmatter, fenced
 * code, indented code, import/export lines, MDX and HTML tags, admonition fences, table rules and link targets go;
 * link text, list items, table cells and headings stay. Inline code goes too: in a doc it is the honest way to name
 * a file or a command. Headings come back marked `heading: true`. A unit that had inline code also keeps the line as written, out of sight
 * (a non-enumerable property), so a finding can quote the code its count left out (sentenceQuotes, lineQuote).
 * @returns {{text: string, line: number, heading?: boolean}[]}
 */
export function proseOf(markdown) {
  const lines = plainText(markdown).split("\n");
  const out = [];
  let i = 0;
  if (lines[0]?.trim() === "---") { i = 1; while (i < lines.length && lines[i].trim() !== "---") i++; i++; }
  let fence = null;
  let jsx = 0;
  // An inline code span may wrap onto the next line of its paragraph. `span` is true while one is open: the text up
  // to its closing backtick is code, and a line with no backtick is code throughout.
  let span = false;
  const endsParagraph = (j) => !lines[j].trim() || /^(```|~~~)/.test(lines[j].trim());
  // True when line `j` starts a block of its own inside the paragraph: a list item, a heading, a table's header row.
  // A line that only opens with a pipe is no table, since a wrapped shell command can.
  const startsBlock = (j) => {
    const t = lines[j].replace(/^\s*(?:>\s?)+/, "").trim();
    return /^(#{1,6}\s|[-*+]\s|\d{1,9}[.)]\s)/.test(t) || (t.startsWith("|") && /^\|?\s*:?-{3,}/.test((lines[j + 1] ?? "").trim()));
  };
  // True when the lone backtick on line `at` closes later in the same block, so it opens a span rather than standing as
  // a literal character. A heading and a table row are one line each, so nothing in them wraps (issue
  // 7816 of the product this was extracted from). A fence inside a quote is read as one span to its own close.
  const closesLater = (at) => {
    if (/^\s*(?:>\s?)*\s*(?:\||#{1,6}\s)/.test(lines[at])) return false;
    const quotedFence = /^\s*(?:>\s?)+(```|~~~)/.test(lines[at]);
    for (let j = at + 1; j < lines.length && !endsParagraph(j) && (quotedFence || !startsBlock(j)); j++) if (lines[j].includes("`")) return true;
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
      if (open >= 0 && closesLater(i)) { raw = raw.slice(0, open); span = true; }
    }
    if (/^(import|export)\s/.test(t)) continue;
    if (/^:::/.test(t)) continue;
    if (/^\|?\s*:?-{3,}/.test(t)) continue;
    if (/^ {4,}\S/.test(raw) && !/^\s*([-*+]|\d+[.)])\s/.test(raw)) continue;
    // A multi-line MDX/HTML element: skip from an opening tag that does not close on its line to the close.
    if (jsx > 0) { if (/>\s*$/.test(t) || /^<\//.test(t)) jsx--; continue; }
    if (/^<[A-Za-z][^>]*$/.test(t)) { jsx++; continue; }
    // The counted text, exactly as it always was. Alongside it, the same line with each inline code span taken out FIRST
    // and held as a numbered mark, so no later step (an HTML tag, a link) reaches inside the code; a finding quotes that
    // one with the code put back (#1). The quote is kept only where it reads the same once the marks go.
    // Only a span that looks like code leaves the count (issue 6311 of the product this was extracted from); a prose span counts with its marks off.
    const codes = [];
    const strip = (x, mark) => {
      let y = mark ? x.replace(/`([^`\n]*)`/g, (c, inner) => {
        if (!isCodeSpan(inner)) return inner;
        codes.push(c);
        return `${CODE}${String.fromCharCode(0xe100 + codes.length - 1)}`;
      }) : x.replace(/`([^`\n]*)`/g, (c, inner) => isCodeSpan(inner) ? c : inner);
      y = y
        .replace(/<!--.*?-->/g, " ")
        .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
        .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/\[([^\]]+)\]\[[^\]]*\]/g, "$1")
        .replace(/<\/?[A-Za-z][^>]*>/g, " ")
        .replace(/\{\/\*.*?\*\/\}/g, " ");
      if (!mark) y = y.replace(/`[^`\n]*`/g, " ");
      // An underscore inside a word is part of it, as in CommonMark: only a pair at the word's edges is emphasis.
      return y
        .replace(/https?:\/\/\S+/g, " ")
        .replace(/(\*\*|\*)(?=\S)([^*_]+?)\1|(?<![\p{L}\p{N}_])(__|_)(?=\S)([^*_]+?)\3(?![\p{L}\p{N}_])/gu, (c, a, x, u, y) => x ?? y);
    };
    let s = strip(raw, false);
    const heading = /^\s{0,3}#{1,6}\s/.test(s);
    const lead = (x) => x.replace(/^\s{0,3}#{1,6}\s+/, "").replace(/^\s*>\s?/, "").replace(/^\s*(?:[-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/, "");
    s = lead(s);
    const m = raw.includes("`") ? lead(strip(raw, true)) : null;
    const pieces = s.includes("|") ? s.split("|") : [s];
    const marked = m === null ? [] : s.includes("|") ? m.split("|") : [m];
    pieces.forEach((piece, k) => {
      const text = norm(piece);
      if (!text) return;
      const u = { text, line: i + 1, ...(heading ? { heading } : {}) };
      const w = pieces.length === marked.length ? norm(marked[k]) : "";
      if (w.includes(CODE) && unmark(w) === text) Object.defineProperty(u, "written", { value: { marked: w, codes }, enumerable: false });
      out.push(u);
    });
  }
  return out;
}

/**
 * True when an inline code span holds code: one token, a short name of at most four words, or text with a mark only
 * code uses (a flag, a path, a file extension, a placeholder, an operator). A longer span with none of these is a
 * prose sentence in code marks, and the check counts it like any other prose (issue 6311 of the product this was extracted from).
 */
export function isCodeSpan(inner) {
  const s = String(inner ?? "").trim();
  if (!/\s/.test(s)) return true;
  if (words(s).length <= 4) return true;
  // A snake_case name or a key:value pair (a search query such as `from:cox newer_than:7d`) is code too: words()
  // splits on "_" and ":", so such a span counts long and would otherwise read as prose (issue 6896 of the product
  // this was extracted from).
  return /(^|\s)--?[A-Za-z]|[\/\\<>{}\[\]=$|;~@#*`]|&&|\w\.[A-Za-z]{1,5}\b|\w_\w|\b[A-Za-z]+:\S/.test(s);
}

// One inline code span while a line is read: a private-use character and then its number, as a second private-use
// character. Neither is a letter, digit, space or punctuation, so a mark neither counts as a word nor ends a sentence.
const CODE = "\uE000";
const MARK = /\uE000([\uE100-\uF8FF])/g;
const unmark = (x) => norm(x.replace(MARK, " "));
const restore = (marked, codes) => marked.replace(MARK, (_, n) => codes[n.charCodeAt(0) - 0xe100] ?? "");

/** The unit as written, its inline code back in place. Null when it had no inline code. */
export function lineQuote(unit) {
  const w = unit?.written;
  return w ? norm(restore(w.marked, w.codes)) : null;
}

/**
 * The sentences of a unit as written, one for each of sentences(unit.text) and in the same order, with their inline
 * code back in place: a finding counts the stripped sentence and quotes this one. Null when the unit had no inline
 * code, or when the two splits do not line up (then the caller quotes the stripped sentence, as before).
 */
export function sentenceQuotes(unit) {
  const w = unit?.written;
  if (!w) return null;
  const marked = sentences(w.marked);
  const plain = sentences(unit.text);
  if (marked.length !== plain.length) return null;
  const out = [];
  for (let j = 0; j < marked.length; j++) {
    if (unmark(marked[j]) !== plain[j]) return null;
    out.push(norm(restore(marked[j], w.codes)));
  }
  return out;
}

/** "No. 5" is a number. "They said no. 5 people left." reads the same, and joining it costs less than cutting "No. 5" in two. */
const NUMBER = /\bno\.$/i;
const ABBREV = /\b(?:e\.g|i\.e|etc|vs|Mr|Mrs|Ms|Dr|St|approx|cf|al)\.$/i;
/** A unit of text split into sentences. "e.g.", "v6.31.0" and "1.5" do not end one. A name such as macOS or iPhone starts one. */
export function sentences(text) {
  const s = norm(text);
  if (!s) return [];
  const out = [];
  let start = 0;
  const re = /[.!?]+["')\]”’]*(?=\s+["'(“‘]?(?:[A-Z0-9]|[a-z]{1,3}[A-Z])|$)/g;
  let m;
  while ((m = re.exec(s))) {
    const end = m.index + m[0].length;
    const piece = s.slice(start, end).trim();
    const upTo = s.slice(start, m.index + 1);
    if (ABBREV.test(upTo) || (NUMBER.test(upTo) && /^\s+\d/.test(s.slice(end)))) continue;
    if (piece) out.push(piece);
    start = end;
  }
  const rest = s.slice(start).trim();
  if (rest) out.push(rest);
  return out;
}

/** True when a string ends like a sentence. A UI string that does not is a label or a button. */
export const endsLikeSentence = (s) => /[.!?]["')\]”’]*$/.test(norm(s));
