// The command line, as a function, so a product that wraps the checker keeps its own command name and config:
//   <prog> check <file|-> [--kind ui|doc|message] [--json] [--canon <terms.md>] [--against <old file>]
//       exit 1 when there are findings (with --against: only findings the old version did not have)
//   <prog> ratchet --baseline <b.json> [--root <dir>] [--kind K] <file|dir>...   exit 1 on a finding not in the baseline
//   <prog> baseline --baseline <b.json> [--kind K] [--init] <file|dir>...
//       rewrite the baseline; it only shrinks, and refuses a new finding unless --init (or no baseline yet)
//   <prog> count [--kind K] [--json] <file|dir>...   findings per file and the total, for a report
// Exit codes: 0 clean, 1 findings or refused, 2 usage.
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import nodePath, { dirname, resolve } from "node:path";
import { KINDS, describe } from "./check.mjs";
import { tally, newFindings, fixedCount, shrink } from "./ratchet.mjs";
import { filesUnder } from "./files.mjs";

const kindFor = (file, given) => given ?? (/\.mdx?$/i.test(file) ? "doc" : "message");

/** The key of a file in a baseline: its path below `root`, with forward slashes on Windows too, so one baseline serves every computer. */
export const baselineKey = (root, file, path = nodePath) => path.relative(root, path.resolve(root, file)).split(path.sep).join("/");

/** Run the CLI on `argv` (without node and the script) with a checker from createChecker. Resolves to an exit code. */
export async function runCli(argv, { checker, prog = "plain-english" }) {
  const [cmd, ...rest] = argv;
  const flags = {};
  const pos = [];
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === "-") { pos.push(a); continue; }
    if (a.startsWith("--")) { const n = a.slice(2); if (["json", "init"].includes(n)) flags[n] = true; else flags[n] = rest[++i]; }
    else pos.push(a);
  }
  const usage = `usage: ${prog} check <file|-> [--kind ui|doc|message] [--json] [--canon F] [--against OLD]\n` +
    `       ${prog} ratchet|baseline --baseline B [--root DIR] [--kind K] [--init] <file|dir>...\n` +
    `       ${prog} count [--kind K] [--json] <file|dir>...`;
  if (!cmd || cmd === "--help" || cmd === "help") { console.log(usage); return 0; }
  if (flags.kind && !KINDS.includes(flags.kind)) { console.error(`--kind must be one of ${KINDS.join(", ")}`); return 2; }
  const opts = flags.canon ? { canon: checker.loadCanon(flags.canon) } : {};
  if (cmd === "check") {
    const src = pos[0];
    if (!src) { console.error(usage); return 2; }
    const text = src === "-" ? readFileSync(0, "utf8") : readFileSync(src, "utf8");
    const kind = kindFor(src === "-" ? "x.md" : src, flags.kind ?? (src === "-" ? "doc" : undefined));
    let fs = checker.check(text, { ...opts, kind });
    if (flags.against) {
      const old = existsSync(flags.against) ? checker.check(readFileSync(flags.against, "utf8"), { ...opts, kind }) : [];
      fs = newFindings({ x: fs }, tally({ x: old })).map(({ file, ...f }) => f);
    }
    if (flags.json) console.log(JSON.stringify(fs, null, 2));
    else if (!fs.length) console.log(flags.against ? "plain English: no new findings" : "plain English: clean");
    else { for (const f of fs) console.log(describe(f)); console.log(`${fs.length} finding${fs.length === 1 ? "" : "s"}`); }
    return fs.length ? 1 : 0;
  }
  if (cmd === "ratchet" || cmd === "baseline" || cmd === "count") {
    if (!pos.length) { console.error(usage); return 2; }
    const base = flags.baseline ? resolve(flags.baseline) : null;
    // --root names what the baseline's file keys are relative to (a repo); else the baseline's own folder.
    const root = flags.root ? resolve(flags.root) : base ? dirname(base) : process.cwd();
    const byFile = {};
    for (const f of filesUnder(pos)) byFile[baselineKey(root, resolve(f))] = checker.check(readFileSync(f, "utf8"), { ...opts, kind: kindFor(f, flags.kind) });
    if (cmd === "count") {
      const counts = Object.fromEntries(Object.entries(byFile).map(([f, x]) => [f, x.length]).filter(([, n]) => n));
      const total = Object.values(counts).reduce((a, b) => a + b, 0);
      console.log(flags.json ? JSON.stringify({ total, files: Object.keys(byFile).length, counts }, null, 2) : `${total} findings in ${Object.keys(counts).length} of ${Object.keys(byFile).length} files`);
      return 0;
    }
    if (!base) { console.error(`${cmd} needs --baseline <file>`); return 2; }
    const old = existsSync(base) ? JSON.parse(readFileSync(base, "utf8")) : null;
    if (cmd === "ratchet") {
      const fresh = newFindings(byFile, old ?? {});
      for (const f of fresh) console.log(`${f.file}:${describe(f)}`);
      const fixed = fixedCount(byFile, old ?? {});
      if (fixed) console.log(`${fixed} baseline finding${fixed === 1 ? " is" : "s are"} fixed: run baseline to lock that in`);
      console.log(fresh.length ? `${fresh.length} new finding${fresh.length === 1 ? "" : "s"} not in the baseline` : "plain English: nothing new");
      return fresh.length ? 1 : 0;
    }
    const { baseline, added } = shrink(old ?? {}, byFile, { init: !!flags.init || old === null, exists: (f) => existsSync(resolve(root, f)) });
    if (added.length) {
      for (const f of added) console.log(`${f.file}:${describe(f)}`);
      console.error(`refused: ${added.length} finding${added.length === 1 ? " is" : "s are"} new, and the baseline only shrinks. Fix ${added.length === 1 ? "it" : "them"}.`);
      return 1;
    }
    writeFileSync(base, `${JSON.stringify(baseline, null, 1)}\n`);
    const n = Object.values(baseline).reduce((a, t) => a + Object.values(t).reduce((x, y) => x + y, 0), 0);
    console.log(`baseline: ${n} findings in ${Object.keys(baseline).length} files`);
    return 0;
  }
  console.error(usage);
  return 2;
}
