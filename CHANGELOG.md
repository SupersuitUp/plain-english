# Changelog

## 0.1.0

First release, extracted from Supersuit's plain-English check (`supersuit-plain-english.mjs` and
`supersuit-plain-words.mjs`), which the Helm template also vendored. The product's own words (its namespaced skill
names, its jargon, its taught terms, its glossary, its agent's name) became configuration: `createChecker` and
`extendRules`. The default rules are the general Simplified Technical English ones.
