# Changelog

## Unreleased

- Plain numbers and dates are no longer flagged as machine words. A commit id now needs at least one letter a-f,
  so an invoice number (`1007263`) or a phone number reads as a number, and a date written with slashes
  (`12/04/2026`, `2026/12/05`, `MM/DD/YYYY`) no longer counts as a file path (supersuit-dev#5738).

## 0.1.0

First release, extracted from Supersuit's plain-English check (`supersuit-plain-english.mjs` and
`supersuit-plain-words.mjs`), which the Helm template also vendored. The product's own words (its namespaced skill
names, its jargon, its taught terms, its glossary, its agent's name) became configuration: `createChecker` and
`extendRules`. The default rules are the general Simplified Technical English ones.
