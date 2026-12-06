---
title: Why pure-data adapters
description: Why EdgeFetch is moving its built-in site adapters from Go code to bounded, reusable YAML primitives, and what that means for anyone writing or fixing an adapter.
---

EdgeFetch ships about 490 site adapters. Some started life as small Go functions that reshape one site's JSON or HTML into Markdown. We are moving them to **pure-data `dsl: 2` YAML** built from a set of bounded, reusable primitives.

As of December 2026:
- **45% of all routes** (508 of 1,121) are pure data, up from 12% when the work started.
- Go formatter entry points are down from 734 to 463.

CI ratchets both numbers, so they can only move one way.

## What changes for you

### Fixing a site is a YAML edit

When a site changes its JSON shape, the fix is a few lines in `adapter.yaml` plus a fixture. You don't need a Go toolchain, a Go review or a new binary release. A manifest never runs code. It only configures primitives that are already reviewed, fuzzed and capped, so it can't add a crash, a leak or an SSRF hole.

### Feedback in seconds

`npm run adapter:dev <id>` re-runs your fixtures in warm Go WebAssembly on every save and shows a colored diff. The [live playground](/adapters/playground/) runs the same engine in your browser with nothing installed.

### Write once, run everywhere

The same compiled specification runs in the Go worker, the Cloudflare Worker (through Go WASM) and the self-hosted Hub. A fixture that passes locally produces the same Markdown and records in every deployment. Before this, Go and the Worker could disagree about the same page.

### Similar sites reuse the same building blocks

Primitives are designed as **table-driven families with documented extension points**:
- A new date format is one more row in the `date.layouts` table.
- A new JSON-LD shape is an option on the `jsonLd` source.
- A different column order is an option on `autoColumns`.

When a new site is close to one we already support, you extend an existing primitive instead of starting from scratch. A new primitive has to explain why extending the closest one would have been wrong.

### The same safety on every route

Every primitive has hard limits on bytes, depth and rows, and allows only linear-time regex. Each one ships with a fuzz test and one validation case table that the Go engine and the Hub both check. All output goes through the same Markdown and link sanitizer.

## How we migrate without breaking anything

Each built-in adapter moves only when its new YAML route produces **byte-identical** output to the Go code it replaces:

1. Record the current Go output as golden files.
2. Write the YAML route and make the goldens match exactly.
3. Run each entry point against at least 20,000 generated payloads, comparing old and new output. Any difference must be a documented, deliberate improvement, such as stricter dropping of `javascript:` links.
4. Keep the old mode name working, delete the Go function, and raise the CI ratchet.

## Read more

- [Write an adapter](/adapters/write/): scaffold, test and submit a `dsl: 2` adapter.
- [Migration strategy](https://github.com/bartrumb/edgefetch/blob/main/docs/adapters/MIGRATION.md): the full recipe, priorities and current numbers.
- [Primitive reference](https://github.com/bartrumb/edgefetch/blob/main/docs/dsl/PRIMITIVES-RFC.md): every primitive with its limits and extension points.
