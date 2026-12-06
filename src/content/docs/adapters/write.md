---
title: Write an adapter
description: Add a new site to EdgeFetch in one declarative YAML manifest and one JSON test fixture.
---

Every built-in adapter (`MIT`-licensed) has a declarative YAML 1.2 Core manifest and a recorded JSON test fixture, compiled into `internal/extract/manifests/compiled.json` so both the Cloudflare Hub (via WebAssembly) and the native Go binary run the exact same rules.

New site adapters should be **pure data** (YAML DSL rules only — zero Go or TypeScript code needed, and manifests never execute scripts or call `fetch()` directly). Built-in universal platform engines and multi-shape protocols that genuinely need custom parsing use compiled-in Go formatters listed explicitly in the manifest and audited in [`docs/adapters/INVENTORY.md`](https://github.com/bartrumb/edgefetch/blob/main/docs/adapters/INVENTORY.md). Built-in Go-backed adapters are being moved to pure data too; [Why pure-data adapters](/adapters/why-pure-data/) explains why that makes them easier to write and fix.

Code pull requests are by invitation. Open an issue with the site, sample URLs and its `robots.txt` rules first, so the maintainer
can coordinate. See [Contributing](/contributing/).

## Before you write a manifest

Open `https://<the-site>/robots.txt` and check that `User-agent: *` allows the path you want to
use. This matters more than anything else in the adapter.

Some sites allow their public pages but block their API. For example, `export.arxiv.org` and Open Food Facts' `/api/` disallow
crawlers, while the ordinary web pages are allowed. For those sites, use `htmlRoutes` to read JSON-LD or CSS selectors out of the
allowed HTML page instead of calling the API.

## 1. Scaffold it

```bash
git clone https://github.com/bartrumb/edgefetch.git
cd edgefetch/hub
npm ci
npm run adapter:new developer/my-registry          # JSON/XML/Markdown twin manifest
npm run adapter:new jobs/my-board --html           # HTML (CSS selectors / JSON-LD) manifest
```

This scaffolds `internal/extract/manifests/<slug>.yaml` and `hub/test/fixtures/adapters/<slug>.json`.

Categories are `developer`, `genai`, `jobs`, `finance`, `public-records`, `research-health` and
`commerce-social`.

To get a first draft from a live page, `npm run adapter:propose -- <https-url>` looks for same-origin JSON or feed links,
Schema.org JSON-LD types, framework hydration data and repeating cards, and prints a proposed manifest and fixture. It checks
`robots.txt` first, and writes files only with `--write`.

## 2. Pick the approach

| Use | When |
|---|---|
| `match` + `twin` + `extract` (or `routes`) | The site has a public, `robots.txt`-allowed JSON, Markdown, XML, RSS or `.patch` version of the page. One request, no HTML parsing |
| `htmlRoutes` | The API is blocked by `robots.txt` or doesn't exist, and the public HTML page carries Schema.org JSON-LD or clean CSS-selectable fields |

A JSON twin manifest looks like this:

```yaml
id: rubygems
name: RubyGems Registry
category: developer
description: Upgrades rubygems.org gem pages to /api/v1/gems/<gem>.json metadata.
domains:
  - rubygems.org
  - www.rubygems.org
exampleUrls:
  - https://rubygems.org/gems/rails

match:
  exactSegments: false
  pathSegments:
    - gems
    - param: gem
      charset: pkg
      minLen: 1
      maxLen: 80

twin:
  fetchUrl: https://rubygems.org/api/v1/gems/{gem}.json
  kind: json
  accept: application/json

extract:
  requireFields: [name]
  vars:
    name:
      paths: [name]
    version:
      paths: [version]
    info:
      paths: [info]
      trim: true
  titleTemplate: "{name} {version} (RubyGem)"
  titleWhenVar: version
  titleFallbackTemplate: "{name} (RubyGem)"
  introVar: info
  bullets:
    - label: Install
      template: "`gem install {name}`"
      whenVar: version
```

Whenever required fields are missing or a URL doesn't match, EdgeFetch falls back cleanly to
standard extraction instead of returning a broken result. Any `regexExtract` pattern is validated
and executed with linear-time `RE2`.

### Access mode and politeness fields

A manifest (or an individual `twin`) can set `auth_mode` to `pub`, `html`, `key`, `page-key` or `detect-only`. The
[adapter overview](/adapters/#access-modes) explains what each one does. In short:

- `key` adapters call an official API with a key the hub supplies at request time (from the user's vault, the call's `apiKeys`, or a
  hub secret). Never put a key in a manifest.
- `page-key` twins call a front-end API with a public key embedded in the page. They are **on by default** (`allowPageKeyTwins: true`);
  passing `allowPageKeyTwins: false` on a call or setting `EDGEFETCH_ALLOW_PAGE_KEY_TWINS=false` on the hub disables them and falls back to HTML and JSON-LD.
- `detect-only` adapters declare a `detect_only` block (`official_api`, `recommended_mcp`, `reason`, `guidance`, and optionally
  `handoff_adapter` and `allow_json_ld_fallback`) instead of fetching the site.

Optional per-site limits are `min_interval_ms`, `max_concurrent`, `max_cache_ttl_ms`, `strict_robots` (never bypass
`robots.txt`) and `user_agent_profile`.

## 3. Compile, record the fixture, and test

Compile `compiled.json`, record a fixture from the live page, and run the adapter test harness:

```bash
npm run adapter:compile
npm run adapter:test rubygems https://rubygems.org/gems/rails --record
npm run adapter:dev rubygems
npm run adapter:test
npm test
```

`--record` checks `robots.txt` and `Content-Signal` first, previews the Markdown and writes the fixture JSON. While iterating on `titleTemplate`, `bullets`, or `dsl: 2` pipelines, `npm run adapter:dev <id>` watches the YAML manifest and fixture JSON with warm Go WebAssembly in memory (printing colored unified diffs on every save with zero Go rebuilds), or you can prototype offline in the [Live WASM playground](/adapters/playground/). A bare `npm run adapter:test` compiles every manifest, validates the schema and every fixture, and runs a linear-time fuzzer (50 ms budget per payload) across all adapters. Because the Go binary embeds the same `compiled.json`, also run `go test ./internal/extract/...` from the repository root.

## Rules a reviewer will check

- The path is allowed by `robots.txt`, and you checked it on the live site.
- No broad eTLD wildcards (`*`, `*.com`, `*.org`), YAML anchors/aliases, or non-443 ports.
- No paid API keys or account logins. Official keys go through `auth_mode: key`, never into the manifest.
- No CAPTCHA solving, fingerprint spoofing or other ways around a site's defences. Sites that disallow automated access get a
  `detect-only` entry, not a workaround.
- `npm run adapter:check` and `npm test` pass, and commits carry DCO sign-off (`git commit -s`).

See [docs/ADAPTERS.md](https://github.com/bartrumb/edgefetch/blob/main/docs/ADAPTERS.md) for the full manifest schema reference and [Contributing](/contributing/) for the pull request checklist.
