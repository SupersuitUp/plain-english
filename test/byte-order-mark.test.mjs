// A file saved by Notepad or an export may start with a byte-order mark. It is not text: the frontmatter behind it still
// says whether the file is checked, and the prose is the same prose.
import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultChecker, proseOf, canonTermsFrom } from "../src/index.mjs";

const crlf = (t) => t.replace(/\n/g, "\r\n");
const FORMS = { plain: (t) => t, crlf, mark: (t) => `\uFEFF${t}`, "mark and crlf": (t) => `\uFEFF${crlf(t)}` };
const ON = "---\nplain-english: on\n---\n\nThe text.\n";
const OFF = "---\nplain-english: off\n---\n\nThe text.\n";

for (const [form, as] of Object.entries(FORMS)) {
  test(`appliesTo reads the frontmatter of the ${form} form`, () => {
    assert.deepEqual(defaultChecker.appliesTo(as(ON)), defaultChecker.appliesTo(ON));
    assert.equal(defaultChecker.appliesTo(as(ON)).on, true);
    assert.equal(defaultChecker.appliesTo(as(OFF)).on, false);
    assert.equal(defaultChecker.appliesTo(as("No header.\n")).on, false);
  });
  test(`proseOf reads the ${form} form as the same prose`, () => {
    for (const t of [ON, "# A heading\n\nThe text.\n", "```\ncode\n```\n\nThe text.\n", "import x from 'y'\n\nThe text.\n"])
      assert.deepEqual(proseOf(as(t)), proseOf(t));
  });
  test(`canonTermsFrom finds every term in the ${form} form`, () => {
    assert.deepEqual(canonTermsFrom(as("- kite, long kite: /kite\n- spool: /spool\n")), ["long kite", "spool", "kite"]);
    assert.deepEqual(canonTermsFrom(as("- [Kite](/kite): kite\n- [Spool](/spool): spool\n")), ["spool", "kite"]);
  });
}
