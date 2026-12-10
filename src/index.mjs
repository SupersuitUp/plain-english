// @supersuit/plain-english: check that text follows Simplified Technical English (ASD-STE100).
//
//   import { check } from "@supersuit/plain-english";            // the default checker, shipped rules, no glossary
//   import { createChecker, extendRules, DEFAULT_RULES } from "@supersuit/plain-english";
//   const mine = createChecker({ rules: extendRules(DEFAULT_RULES, { jargon: { words: [{ word: "sku", fix: "say \"item\"" }] } }),
//                                canonFiles: ["glossary.md"], skills: ["send-message"] });
//   mine.check("Tap Save, then open the list.", { kind: "ui" });
import { createChecker } from "./check.mjs";

export { createChecker, canonTermsFrom, describe, maskQuotedMessages, KINDS, RULE_IDS } from "./check.mjs";
export { DEFAULT_RULES, extendRules } from "./rules.mjs";
export { words, proseOf, sentences, endsLikeSentence, sentenceQuotes, lineQuote, isCodeSpan } from "./text.mjs";
export { machineWords, stripTicks, fitLabel } from "./machine-words.mjs";
export { fingerprint, tally, newFindings, fixedCount, shrink } from "./ratchet.mjs";
export { filesUnder } from "./files.mjs";
export { runCli } from "./cli.mjs";

/** The default checker: the shipped rules, no glossary, no known skill names. */
export const defaultChecker = createChecker();
export const { check, isInstruction, passives, secondStep, jargonIn, untaught, appliesTo, loadCanon } = defaultChecker;
