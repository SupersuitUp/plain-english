// The rule-bound half of the check. createChecker(config) binds the rules, the glossary (canon), the known skill or
// command names and the reader of frontmatter, and returns the functions that judge text. Nothing here names a product:
// every word that belongs to one comes in through the config.
import { readFileSync, existsSync } from "node:fs";
import { machineWords } from "./machine-words.mjs";
import { words, esc, norm, proseOf, sentences, endsLikeSentence, sentenceQuotes, lineQuote } from "./text.mjs";
import { DEFAULT_RULES } from "./rules.mjs";

export const KINDS = ["ui", "doc", "message"];
export const RULE_IDS = ["instruction-length", "description-length", "label-length", "passive-voice", "one-step", "jargon", "canon-untaught"];

const LEAD = /^(?:(?:then|next|first|now|please|so|also|finally|just)\b,?\s+)+/i;
const HYPHENATED = /(?<![\w/:#.-])[a-z][a-z0-9]*(?:-[a-z0-9]+)+(?![\w/:-])/g;
const HUMAN_KINDS = new Set(["draft", "transcript"]);
const fmField = (fm, key) => { const m = new RegExp(String.raw`^${key}:[ \t]*["']?([^"'\n#]*?)["']?[ \t]*(#.*)?$`, "m").exec(fm); return m && m[1].trim() ? m[1].trim().toLowerCase() : null; };

/** A double-quoted span (straight or curly) on one line. */
const QUOTED = /"[^"\n]+"|“[^”\n]+”/g;
/** What comes just before a quoted message: a colon, or a verb of saying and up to three words of its object. */
const SAYS = /(?::|\b(?:text(?:s|ed)?|say(?:s)?|said|writes?|wrote|reads?|repl(?:y|ies|ied)|ask(?:s|ed)?|tell(?:s)?|told|sends?|sent|types?|typed|posts?|posted|emails?|emailed|messages?|answers?)\b(?:\s+[\w'’-]+){0,3}?\s*[,:]?)\s*$/i;

/**
 * The text with each quoted message (a quote after a colon or a verb of saying) replaced by one U+E000 placeholder,
 * and the quotes in order. A quote after anything else is left in place and checked as prose.
 * @param {string} text
 * @returns {{masked: string, said: string[]}}
 */
export function maskQuotedMessages(text) {
  const said = [];
  const masked = String(text ?? "").replace(QUOTED, (q, at, all) => {
    if (!SAYS.test(all.slice(0, at))) return q;
    said.push(q);
    return "";
  });
  return { masked, said };
}

/** Keys a config may never carry: a config is something people paste into chats. */
const SECRET_KEY = /(?:token|secret|api[-_]?key|password|credential)/i;
function refuseSecrets(obj, path = "config") {
  if (!obj || typeof obj !== "object") return;
  for (const [k, v] of Object.entries(obj)) {
    if (SECRET_KEY.test(k)) throw new Error(`${path}.${k}: a plain-English config never holds a secret`);
    if (v && typeof v === "object" && !Array.isArray(v)) refuseSecrets(v, `${path}.${k}`);
  }
}

/**
 * Canon terms from a glossary index: "- word, word: /page" (one page a line), "- [Title](url): a, b", or a paragraph
 * listing twenty or more short terms comma separated. Lowercased, longest first. `isEveryday(term)` drops a listed term
 * that reads as plain English, so it is never taught as a coinage.
 */
export function canonTermsFrom(markdown, { isEveryday = () => false } = {}) {
  const terms = new Set();
  for (const line of String(markdown ?? "").split("\n")) {
    const m = /^\s*-\s*\[[^\]]+\]\([^)]+\):\s*(.+)$/.exec(line);
    if (m) { for (const t of m[1].split(",")) if (t.trim()) terms.add(t.trim().toLowerCase()); continue; }
    const j = /^- (?!say )(.+): (?:\/|https:\/\/)\S*$/.exec(line);
    if (j) for (const t of j[1].split(", ")) if (t.trim()) terms.add(t.trim().toLowerCase());
  }
  if (!terms.size) {
    for (const para of String(markdown ?? "").split(/\n\s*\n/)) {
      const parts = para.split(",").map((x) => x.trim()).filter(Boolean);
      if (parts.length >= 20 && parts.every((x) => x.length <= 60 && !/[.:]$/.test(x))) for (const t of parts) terms.add(t.toLowerCase());
    }
  }
  return [...terms].filter((t) => !isEveryday(t)).sort((a, b) => b.length - a.length);
}

/**
 * A checker bound to one set of rules and one glossary.
 *
 * @param {object} [config]
 * @param {object} [config.rules]        the rule data (default: the shipped STE rules; see extendRules to add to them)
 * @param {string[]} [config.canonFiles] glossary files tried in order for the default canon; the first that exists wins
 * @param {string[]} [config.canon]      the default canon terms themselves, instead of reading a file
 * @param {(term: string) => boolean} [config.isEveryday] a glossary term that reads as plain English is no canon term
 * @param {string[]} [config.skills]     bare skill or command names (send-message) that count as jargon
 * @param {(term: string, fix: string) => string} [config.canonMessage] the fix text of a canon-untaught finding
 * @param {string} [config.passiveFix]   the fix text of a passive-voice finding
 * @param {{name?: string, readers?: string[], voices?: string[]}} [config.agent] who the writer is, for appliesTo
 */
export function createChecker(config = {}) {
  refuseSecrets(config);
  const RULES = config.rules ?? DEFAULT_RULES;
  const L = RULES.limits;
  const VERBS = new Set(RULES.instructionVerbs);
  const P = RULES.passive;
  const BE = new Set(P.be);
  const IRREG = new Set(P.irregular);
  const NOT_PART = new Set(P.notParticiples);
  const ALLOW = P.allow.map((a) => a.toLowerCase());
  const isParticiple = (w) => { const l = w.toLowerCase(); if (NOT_PART.has(l)) return false; return IRREG.has(l) || (/^[a-z]{3,}ed$/.test(l)); };
  const STEP = RULES.stepVerbs.join("|");
  const MORE_STEPS = new RegExp(String.raw`(?:,\s*then|\band then|;\s*(?:then\s+)?|\bthen|,\s*and|\band)\s+(?:${STEP})\b`, "i");
  const JW = RULES.jargon.words.map((j) => ({ ...j, re: new RegExp(String.raw`(?<![\w-])${esc(j.word)}(?![\w-])`, "i") }));
  const JP = RULES.jargon.patterns.map((p) => ({ ...p, re: new RegExp(p.re, p.flags ?? "g") }));
  const NOT_CODE = new Set(RULES.jargon.notCode ?? []);
  const SKILLS = Object.freeze([...(config.skills ?? [])].sort());
  const isEveryday = config.isEveryday ?? (() => false);
  const passiveFix = config.passiveFix ?? "say who does it: \"the app sends it\", not \"it is sent\"";
  const canonMessage = config.canonMessage ?? ((t, fix) => `"${t}" is a defined term the reader may not know: ${fix}`);
  const agent = config.agent ?? {};
  const agentName = agent.name ?? "the agent";
  const READERS = new Set((agent.readers ?? ["agent", "next-session", "the next session", "self"]).map((r) => r.toLowerCase()));
  const VOICES = new Set((agent.voices ?? ["agent"]).map((v) => v.toLowerCase()));

  /** True when a sentence is an instruction: it opens (after "Then", "First", "Please") on an imperative verb. */
  function isInstruction(sentence) {
    const s = norm(sentence).replace(/^["'“(]+/, "").replace(LEAD, "");
    const w = words(s)[0];
    if (!w) return false;
    const lw = w.toLowerCase();
    if (!VERBS.has(lw)) return false;
    // "Set up ..." is a verb; "Run finished" (a past participle after the verb word) is a label.
    const next = (words(s)[1] ?? "").toLowerCase();
    return !/(ed|en)$/.test(next) || next === "then";
  }

  /** Every passive in a sentence: a form of "be" (or "get"), an optional adverb, then a past participle. */
  function passives(sentence) {
    const ws = words(sentence);
    // What stands between each word and the next. Clause punctuation ends the phrase, so a participle after it is not
    // this verb's: a stripped code span leaves "is , run with" from "is `x`, run with" (#2).
    const str = String(sentence ?? "");
    const at = [];
    for (let k = 0, from = 0; k < ws.length; k++) { const p = str.indexOf(ws[k], from); at.push(p); from = p + ws[k].length; }
    const cut = (k) => /[,;:\u2013\u2014]/.test(str.slice(at[k] + ws[k].length, at[k + 1]));
    // "is not turned on" is judged as "is turned on": the allow-list names the plain form once.
    const lower = norm(sentence).toLowerCase().replace(/\b(is|are|was|were|be|been) not\b/g, "$1");
    const found = [];
    for (let i = 0; i < ws.length - 1; i++) {
      if (!BE.has(ws[i].toLowerCase())) continue;
      let j = i + 1;
      if (/ly$/i.test(ws[j]) && ws[j + 1]) j++;
      if (ws[j].toLowerCase() === "not" && ws[j + 1]) j++;
      // A capitalized word here is a name, a rule or a product, never a participle: "is not Unauthorized Persistence".
      if (/^[A-Z]/.test(ws[j]) || !isParticiple(ws[j])) continue;
      // An adverb set off by its own pair of commas ("is, finally, sent") leaves the passive whole.
      const cuts = [];
      for (let k = i; k < j; k++) if (cut(k)) cuts.push(k);
      if (cuts.length && !(cuts.length === 2 && j === i + 2 && /ly$/i.test(ws[i + 1]))) continue;
      const phrase = `${ws[i]} ${ws.slice(i + 1, j + 1).join(" ")}`;
      const short = `${ws[i]} ${ws[j]}`.toLowerCase();
      if (ALLOW.some((a) => short === a || lower.includes(a) && a.startsWith(short))) continue;
      found.push(phrase);
    }
    return found;
  }

  /** The second step inside an instruction ("Tap Save, then open the list"), or null. */
  function secondStep(sentence) {
    if (!isInstruction(sentence)) return null;
    const s = norm(sentence).replace(LEAD, "");
    const m = MORE_STEPS.exec(s.slice(1));
    return m ? norm(m[0]) : null;
  }

  /** Every jargon hit in a piece of text: a machine token (path, file, commit id, backticks), a listed word, a code
   *  shape (an issue number, a file name, a flag, a code name), or a bare skill name the config or `skills` names. */
  function jargonIn(text, { skills = [] } = {}) {
    const s = String(text ?? "");
    const known = new Set([...SKILLS, ...skills]);
    const hits = [];
    const seen = new Set();
    const add = (w, fix) => { if (w && !seen.has(w)) { seen.add(w); hits.push({ words: w, fix }); } };
    // Sentence punctuation off first, so "24/7." stays English and "STATE.md." is still a file name.
    for (const w of machineWords(s.replace(/[.,;:!?)]+(?=\s|$)/g, " "))) add(w, "say what the thing is, not its name on disk");
    for (const j of JW) { const m = j.re.exec(s); if (m) add(m[0], j.fix); }
    for (const p of JP) {
      p.re.lastIndex = 0;
      for (const m of s.matchAll(p.re)) {
        const w = p.group ? m[p.group] : m[0];
        if (p.id === "camel-case" && NOT_CODE.has(w)) continue;
        if (p.allow && p.allow.includes(w.toLowerCase())) continue;
        if ([...seen].some((x) => x.includes(w))) continue;
        add(w, p.fix);
      }
    }
    for (const m of s.matchAll(HYPHENATED)) {
      if (!known.has(m[0]) || [...seen].some((x) => x.includes(m[0]))) continue;
      add(m[0], RULES.jargon.bareSkill?.fix ?? "say what the skill does, not its name");
    }
    return hits;
  }

  let defaultCanon = null;
  /** The canon: a named glossary file, else the config's terms, else the first of its canonFiles that exists. */
  function loadCanon(path = null) {
    if (path) return canonTermsFrom(readFileSync(path, "utf8"), { isEveryday });
    if (defaultCanon) return defaultCanon;
    if (config.canon) return (defaultCanon = [...config.canon].map((t) => t.toLowerCase()).filter((t) => !isEveryday(t)).sort((a, b) => b.length - a.length));
    for (const p of config.canonFiles ?? []) {
      if (existsSync(p)) return (defaultCanon = canonTermsFrom(readFileSync(p, "utf8"), { isEveryday }));
    }
    return (defaultCanon = []);
  }

  /** The canon terms in a piece of text that the reader has not been taught. */
  function untaught(text, { canon = loadCanon(), taught = RULES.canon.taught } = {}) {
    const lower = ` ${String(text ?? "").toLowerCase()} `;
    const ok = new Set([...taught, ...(RULES.canon.ordinary ?? [])].map((t) => t.toLowerCase()));
    const hits = [];
    let rest = lower;
    for (const term of canon) {
      const re = new RegExp(String.raw`(?<![\p{L}\p{N}-])${esc(term)}(?![\p{L}\p{N}-])`, "u");
      if (!re.test(rest)) continue;
      rest = rest.replace(new RegExp(re.source, "gu"), " ");
      if (!ok.has(term)) hits.push(term);
    }
    return hits;
  }

  /**
   * Whether a document is the agent's own writing, so the check runs on it, read from its frontmatter. On when its
   * `audience:` is one of the agent's readers (the next session, or `self` for a note to the person it works for),
   * unless it says it is human writing: a `voice:` that is not the agent's, or `kind: draft` or `kind: transcript`.
   * `plain-english: on|off` decides outright. Off for anything else, a person or a role as the audience above all.
   * @returns {{on: boolean, why: string}}
   */
  function appliesTo(text) {
    const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(String(text ?? ""));
    if (!m) return { on: false, why: "no frontmatter says who wrote it or who reads it" };
    const fm = m[1];
    const forced = fmField(fm, "plain-english");
    if (forced === "on" || forced === "off") return { on: forced === "on", why: `plain-english: ${forced}` };
    const voice = fmField(fm, "voice");
    if (voice && !VOICES.has(voice)) return { on: false, why: `voice: ${voice} is human writing` };
    const kind = fmField(fm, "kind");
    if (kind && HUMAN_KINDS.has(kind)) return { on: false, why: `kind: ${kind} is human writing` };
    const audience = fmField(fm, "audience");
    if (audience && READERS.has(audience)) return { on: true, why: `audience: ${audience} is ${agentName} writing for ${audience === "self" ? "the operator" : "the next session"}` };
    return { on: false, why: audience ? `audience: ${audience} is a person, so this is human writing` : "no audience: declared" };
  }

  // `text` is what was counted (inline code left out), and the ratchet's fingerprint reads it. `quote`, only when it
  // differs, is the same sentence as written, code spans kept, so the author can find the line (#1).
  const finding = (rule, wordsHit, fix, text, line, quote) =>
    ({ rule, words: wordsHit, fix, text, ...(line ? { line } : {}), ...(quote && quote !== text ? { quote } : {}) });

  /** The findings for one unit of prose (a UI string, a message, or one line of a doc). */
  function unitFindings(unit, kind, opts, line) {
    const out = [];
    const text = norm(unit);
    if (!text) return out;
    const isLabel = kind === "ui" && !endsLikeSentence(text);
    if (isLabel) {
      const n = words(text).length;
      if (n > L.label) out.push(finding("label-length", `${n} words`, `cut the label to ${L.label} words or fewer; put the rest in a sentence below it`, text, line));
    } else if (!opts.heading) {
      // A message quoted for sending is words the operator approves, not prose to rewrite: it
      // stands in as one placeholder for the sentence rules, and is put back in the text a finding shows.
      const { masked, said } = maskQuotedMessages(text);
      // The written-form quotes line up with the unmasked split only; with a message masked, the sentence is quoted.
      const quotes = said.length ? [] : opts.quotes ?? [];
      let next = 0;
      sentences(masked).forEach((m, k) => {
        const s = m.replace(//g, () => said[next++] ?? "");
        const q = quotes[k];
        const n = words(m).length;
        const instr = isInstruction(m);
        if (instr && n > L.instruction) out.push(finding("instruction-length", `${n} words`, `split it: an instruction is at most ${L.instruction} words`, s, line, q));
        else if (!instr && n > L.description) out.push(finding("description-length", `${n} words`, `split it: a description is at most ${L.description} words, one idea each`, s, line, q));
        const step = secondStep(m);
        if (step) out.push(finding("one-step", step.replace(//g, "\"…\""), "give each step its own sentence, in the order it happens", s, line, q));
        for (const p of passives(m)) out.push(finding("passive-voice", p, passiveFix, s, line, q));
      });
    }
    for (const j of jargonIn(text, { skills: opts.skills ?? [] })) out.push(finding("jargon", j.words, j.fix, text, line, opts.lineQuote));
    if (kind !== "doc") for (const t of untaught(text, opts)) out.push(finding("canon-untaught", t, canonMessage(t, RULES.canon.fix), text, line, opts.lineQuote));
    return out;
  }

  /**
   * Every finding in a piece of text.
   * @param {string} text
   * @param {{kind?: "ui"|"doc"|"message", canon?: string[], taught?: string[], skills?: string[]}} [opts]
   * @returns {{rule: string, words: string, fix: string, text: string, line?: number}[]}
   */
  function check(text, opts = {}) {
    const kind = opts.kind ?? "doc";
    if (!KINDS.includes(kind)) throw new Error(`kind must be one of ${KINDS.join(", ")}: got ${kind}`);
    if (kind === "doc") return proseOf(text).flatMap((u) => unitFindings(u.text, kind, { ...opts, heading: !!u.heading, quotes: sentenceQuotes(u) ?? [], lineQuote: lineQuote(u) }, u.line));
    return unitFindings(text, kind, opts, null);
  }

  return {
    RULES, SKILLS, isInstruction, passives, secondStep, jargonIn, loadCanon, untaught, appliesTo, check,
    canonTermsFrom: (markdown) => canonTermsFrom(markdown, { isEveryday }),
  };
}

/** One line a person can read for a finding. */
export const describe = (f) => {
  const shown = f.quote ?? f.text;
  return `${f.line ? `${f.line}: ` : ""}${f.rule} (${f.words}): ${f.fix}\n    ${shown.length > 160 ? `${shown.slice(0, 157)}...` : shown}`;
};
