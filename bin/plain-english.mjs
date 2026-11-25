#!/usr/bin/env node
// plain-english: check text against Simplified Technical English (ASD-STE100).
//   plain-english check <file|-> [--kind ui|doc|message] [--json] [--canon glossary.md] [--rules extra.json] [--skills a,b]
//   plain-english ratchet|baseline|count ...   (see --help)
// --rules adds a JSON file of rules to the shipped ones (extendRules); --skills names bare command names that count as jargon.
// Exit codes: 0 clean, 1 findings or refused, 2 usage.
import { readFileSync } from "node:fs";
import { createChecker, extendRules, DEFAULT_RULES, runCli } from "../src/index.mjs";

const argv = process.argv.slice(2);
const take = (name) => { const i = argv.indexOf(name); if (i < 0) return null; const v = argv[i + 1]; argv.splice(i, 2); return v; };
try {
  const rulesFile = take("--rules");
  const skills = take("--skills");
  const rules = rulesFile ? extendRules(DEFAULT_RULES, JSON.parse(readFileSync(rulesFile, "utf8"))) : DEFAULT_RULES;
  const checker = createChecker({ rules, skills: skills ? skills.split(",").map((s) => s.trim()).filter(Boolean) : [] });
  process.exitCode = await runCli(argv, { checker, prog: "plain-english" });
} catch (e) {
  console.error(e?.message ?? e);
  process.exitCode = 1;
}
