import { statSync, readdirSync } from "node:fs";
import { join } from "node:path";

const SKIP_DIRS = new Set(["node_modules", ".git", "build", ".docusaurus", "dist", ".next", ".vercel"]);
/** The markdown files under each argument: a file as given, a folder walked for .md and .mdx. */
export function filesUnder(args) {
  const out = [];
  const walk = (p) => {
    const st = statSync(p);
    if (st.isDirectory()) { for (const n of readdirSync(p).sort()) if (!SKIP_DIRS.has(n) && !n.startsWith(".")) walk(join(p, n)); }
    else if (/\.mdx?$/i.test(p)) out.push(p);
  };
  for (const a of args) { if (statSync(a).isFile()) out.push(a); else walk(a); }
  return out;
}
