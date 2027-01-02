# Changelog

## Unreleased

- A sentence that ends in the word "no" ends there. "no." was read as the short form of "number" everywhere, so the next
  sentence joined it and could go past the word limit. It is the short form only before a digit, as in "No. 5" (#4).
- A sentence that starts with a name such as macOS, iPhone or iMessage starts there. The splitter wanted a capital letter
  or a digit first, so two short sentences counted as one and could go past the word limit (supersuit-dev#9058).

## 0.1.5

- A baseline names its files with forward slashes on every computer. On Windows the keys had backslashes, so a baseline
  made on a Mac matched nothing there and every old finding read as new.

## 0.1.4

- A stray backtick no longer reaches into a later list item, heading or table row. It opened a code span that closed at the
  next item's first backtick, so correctly quoted code there was read as prose and flagged (supersuit-dev#7816).

## 0.1.3

- A name with two or more underscores (`FREEDOM_EMAIL_ACCOUNT`) keeps them. They were read as italics, so a finding
  quoted a text that is not in the file and the jargon rule never saw the name (supersuit-dev#7346).
- Passive voice is no longer found across punctuation. A code span leaves the counted text, so "is `db-name`, run with"
  read as "is run". A comma, colon, semicolon or dash between the form of "be" and the next word now ends the phrase.
  An adverb in its own pair of commas ("is, finally, sent") is still a passive (#2).
- A file that starts with a byte-order mark (Notepad and some exports add one) is checked like any other. `appliesTo`
  did not see its frontmatter and skipped it, even when it said `plain-english: on`. A glossary with the mark or with
  CRLF line endings now gives all its terms (#3).

## 0.1.2

- A search query or a snake_case name in backticks is code, not prose. A span that holds a `key:value` pair
  (`from:cox newer_than:7d`) or a name with an inner underscore (`newer_than`) now leaves the count like a flag or a
  path does, so its words are no longer flagged as jargon. A long prose sentence in backticks, one with a colon or a
  time in it included, is still checked (supersuit-dev#6896).

## 0.1.1

- A message quoted for sending is no longer checked as prose to rewrite. A double-quoted span (straight or curly)
  after a colon or a verb of saying ("texts the operator:", "says", "writes") is left out of the length, one-step and
  passive-voice rules, and the sentence around it is still checked. A quote after anything else is checked as before.
  `maskQuotedMessages` is exported (supersuit-dev#5725).
- Backticks no longer hide a prose sentence from the check. Only a span that looks like code leaves the count:
  one token, at most four words, or a span with a flag, path, file name, placeholder or operator. A longer span is
  prose and the length and word rules apply to it. `isCodeSpan` is exported (supersuit-dev#6311).
- A finding on a line with inline code now quotes the line as written: a `quote` field holds the sentence with its
  code spans kept, and `describe` shows it, while the word count and `text` (and so the ratchet's fingerprints) stay
  on the stripped line. `sentenceQuotes` and `lineQuote` are exported (#1; the change Supersuit made in its vendored
  copy for supersuit-dev#6015).
- Plain numbers and dates are no longer flagged as machine words. A commit id now needs at least one letter a-f,
  so an invoice number (`1007263`) or a phone number reads as a number, and a date written with slashes
  (`12/04/2026`, `2026/12/05`, `MM/DD/YYYY`) no longer counts as a file path (supersuit-dev#5738).

## 0.1.0

First release, extracted from Supersuit's plain-English check (`supersuit-plain-english.mjs` and
`supersuit-plain-words.mjs`), which the Helm template also vendored. The product's own words (its namespaced skill
names, its jargon, its taught terms, its glossary, its agent's name) became configuration: `createChecker` and
`extendRules`. The default rules are the general Simplified Technical English ones.
