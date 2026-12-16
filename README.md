# @supersuit/plain-english

Check that text follows Simplified Technical English (ASD-STE100), the plain-language standard written for aircraft
maintenance manuals: short sentences, active voice, one step at a time, and no jargon.

It is for the words a product or an agent writes for a person: interface labels, notices, messages, help pages and
specs. It reads text and returns findings. It never rewrites anything.

## 30 seconds

```bash
npm install @supersuit/plain-english
echo "Tap Save, then open the list." | npx plain-english check - --kind ui
npx plain-english check README.md
```

The first check prints a `one-step` finding and exits 1. A clean text prints `plain English: clean` and exits 0.

## The rules

| Rule | What it finds |
| --- | --- |
| `instruction-length` | An instruction (a sentence that opens on a verb such as "Open" or "Tap") longer than 20 words |
| `description-length` | Any other sentence longer than 25 words |
| `label-length` | A UI label or button (a `ui` string with no sentence end) longer than 6 words |
| `passive-voice` | "is sent", "was written", "gets copied", with an allow-list for states such as "is done" and "is signed in" |
| `one-step` | A second step inside an instruction: "Tap Save, then open the list" |
| `jargon` | File names, paths, commit ids, flags, environment variables, code names, issue numbers, package names, and listed words such as "repo" and "config" |
| `canon-untaught` | A term from your glossary that the reader has not been taught (only in `ui` and `message` text) |

Each finding names its rule, the words that fired it, and a plain fix.

The three kinds of text:

- `ui`: one interface string. A label or button is at most 6 words; a sentence follows the sentence rules.
- `message`: a notice or a text. The sentence rules apply.
- `doc`: markdown or MDX. Frontmatter, code, inline code, components and link targets are skipped; link text is kept.
  Inline code is skipped only when it looks like code: one token, at most four words, or a flag, path, file name,
  placeholder, snake_case name or key:value pair (a search query such as `from:cox newer_than:7d`). A longer prose
  sentence in backticks is still checked (`isCodeSpan` decides).

## Library

```js
import { check, createChecker, extendRules, DEFAULT_RULES } from "@supersuit/plain-english";

check("Tap Save, then open the list.", { kind: "ui" });
// [{ rule: "one-step", words: ", then open", fix: "give each step its own sentence, in the order it happens", text: "..." }]

const mine = createChecker({
  rules: extendRules(DEFAULT_RULES, { jargon: { words: [{ word: "sku", fix: "say \"item\"" }] } }),
  canonFiles: ["docs/glossary.md"],      // terms your product defines; "- term, term: /page" one page a line
  isEveryday: (term) => term === "home", // a glossary term that reads as plain English is not taught
  skills: ["send-message"],              // bare command names that count as jargon
  agent: { name: "Ada", readers: ["ada", "self"], voices: ["ada"] }, // for appliesTo
});
mine.check("Pick the sku.", { kind: "message" });
mine.appliesTo(markdownWithFrontmatter); // { on, why }: is this document the agent's own writing?
```

A finding's `text` is what was counted: inline code is left out of the word count. When the line had inline code, the
finding also carries `quote`, the same sentence as written with its code kept, so the author can find the line;
`describe(finding)` shows the quote. The ratchet reads `text`, so a baseline does not move.

A config never holds a secret: `createChecker` refuses a key named like a token, a secret or an API key.

## The ratchet

A body of text rarely starts clean. The ratchet lets the check run on it now and stops new findings: today's findings
go in a baseline, only a finding not in the baseline fails, and the baseline only shrinks.

```bash
npx plain-english baseline --baseline plain-english.baseline.json docs/   # first run writes it
npx plain-english ratchet --baseline plain-english.baseline.json docs/    # exit 1 on a new finding
npx plain-english count docs/                                             # findings per file and the total
```

`check <new> --against <old>` reports only what the new version added.

## Command line

```
plain-english check <file|-> [--kind ui|doc|message] [--json] [--canon glossary.md] [--against old] [--rules extra.json] [--skills a,b]
plain-english ratchet|baseline --baseline B [--root DIR] [--kind K] [--init] <file|dir>...
plain-english count [--kind K] [--json] <file|dir>...
```

`--rules` adds a JSON file of rules to the shipped ones. Exit codes: 0 clean, 1 findings or refused, 2 usage.

## Where it came from

Extracted from Supersuit, where it checks the agent's own writing, and from the Helm template, which vendored a copy.
Both now use this package. Supersuit passes its own rules file, glossary and skill names through `createChecker`.
