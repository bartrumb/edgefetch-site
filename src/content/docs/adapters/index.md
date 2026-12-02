---
title: Site adapters
description: The 491 built-in declarative YAML adapters that turn known sites, platforms, job boards and open-data portals into clean structured results.
---

Most pages are fetched as HTML and cleaned into Markdown. For sites with a better source,
such as a JSON API, a feed, a `.patch` file or structured data in the page, a **declarative YAML adapter** uses
that instead. You get cleaner results in fewer requests.

## How adapters behave

- **Two clear tiers, zero user-supplied scripting.** Every adapter starts with a YAML manifest compiled into `compiled.json` (no JavaScript, Lua, or plugin code ever runs). **Pure-data** adapters express URL matching, field extraction, and Markdown/record formatting entirely in the linear-time YAML DSL. **Go-backed** adapters and universal platform engines delegate complex payload normalization to named, compiled-in Go functions — every one is linked to its exact Go `file:line` in the [adapter directory](/adapters/directory/) and audited in [`docs/adapters/INVENTORY.md`](https://github.com/bartrumb/edgefetch/blob/main/docs/adapters/INVENTORY.md).
- **They never fetch on their own.** An adapter declares the URL template or HTML selectors it wants, and EdgeFetch fetches it with the usual `robots.txt` checks, dial-time IP checks, per-host pacing and tracing. Some adapters add stricter rules of their own, such as a minimum interval between requests or a `robots.txt` that can never be bypassed.
- **They fail open.** If a site changes its JSON or markup, the adapter returns nothing and EdgeFetch falls back to normal extraction, so the request still succeeds.
- **They're MIT-licensed, and most need no key.** Adapters that use an official API key are marked `key` (see below) and never require a paid one. For private data in your own accounts (GitHub repos, Linear, Notion, Jira), connect an MCP server in `/admin`'s **MCP Registry & Encrypted Connectors** vault instead.

Browse them all in the [adapter directory](/adapters/directory/). To see which adapter would handle a URL, call the
`find_extractors` MCP tool or list them with `GET /v1/extractors` (filter with `?category=jobs`).

## Access modes

Each manifest can declare how it reaches its data with `auth_mode`:

| Mode | Adapters | What it means |
|---|---|---|
| `pub` | 206 | Public, keyless JSON, XML, feed or Markdown endpoints |
| `html` | 111 | Reads the public HTML page only (Schema.org JSON-LD or CSS selectors), usually because the site's API is blocked by `robots.txt` or doesn't exist |
| `key` | 69 | An official API that needs a key, such as an `api.data.gov` key. The key comes from your encrypted per-user vault, the per-call `apiKeys` parameter, or a hub secret (for example `DATA_GOV_API_KEY`). Results that use your key are private and never enter the shared cache. Without a key, a public page falls back to HTML extraction; a direct API URL returns a response saying which key is needed |
| `page-key` | 17 | Calls a front-end API (such as Algolia, Bazaarvoice, PowerReviews or Yext) with the public key embedded in the page. **On by default:** `allowPageKeyTwins` defaults to `true`; pass `allowPageKeyTwins: false` on a call or set `EDGEFETCH_ALLOW_PAGE_KEY_TWINS=false` on the hub to skip page-key API calls and fall back to HTML and JSON-LD |
| `detect-only` | 0 | Supported by the manifest schema for sites that disallow automated access or need an authenticated account: instead of fetching the target, EdgeFetch returns `422` with `outcome: "detect_only"` and points to the official API or an MCP server |

The other 88 manifests don't set `auth_mode`; they use public, keyless sources.

## The catalog

There are **491 declarative YAML manifests** across 7 categories. 160 of them are universal engines that recognise a platform on any
custom domain (Discourse, Mastodon, MediaWiki, Socrata, CKAN, ArcGIS, Shopify and others), so they cover far more sites than their count.

| Category | Adapters | Examples |
|---|---|---|
| `commerce-social` | 189 | Shopify, WooCommerce, BigCommerce, Squarespace, Magento and Shopware, VTEX and other storefront engines; product reviews (Bazaarvoice, PowerReviews, Yotpo, Judge.me, Trustpilot); store locators; Hacker News, Reddit, Bluesky, Mastodon, Discourse and other forums; Wikipedia and MediaWiki; news publishers and newsletter archives; video hosts; events; Open Food Facts |
| `public-records` | 120 | Socrata, CKAN (including data.gov), ArcGIS REST, Legistar, Federal Register, eCFR, U.S. Code, Congress.gov, CourtListener, USAspending, SAM.gov, Census, BLS, NHTSA, FCC ID, USPTO, municipal codes, Library of Congress, EUR-Lex |
| `developer` | 85 | npm, PyPI, crates.io, RubyGems, Packagist, Hex, JSR, Maven Central, NuGet, Homebrew, Docker Hub, Terraform Registry, pkg.go.dev, docs.rs, GitHub Gists, GitLab and Forgejo, Stack Exchange, IETF RFCs, NIST NVD, OSV, the Apple App Store and Google Play, help centres (Zendesk, Intercom, Freshdesk) and status pages, the MCP registries |
| `research-health` | 45 | arXiv, PubMed and PMC, DOI and Crossref, OpenAlex, ClinicalTrials.gov, PubChem, openFDA, DailyMed, MedlinePlus, RxNorm, NPI Registry, weather.gov, NOAA, USGS, NASA, Wikidata and Open Library |
| `jobs` | 28 | Greenhouse and Lever (US and EU), Workable, Rippling, Gem, Pinpoint, Teamtailor, BambooHR, Breezy and Recruitee, JazzHR, iCIMS, SmartRecruiters, Oracle HCM, SAP SuccessFactors and Jibe, UKG, Paylocity, USAJOBS, state workforce boards, public job feeds |
| `finance` | 20 | SEC EDGAR, FRED, BEA, Treasury Fiscal Data, FDIC BankFind, NCUA, CFPB complaints, FINRA BrokerCheck, Y Combinator and Work at a Startup, Polymarket |
| `genai` | 4 | Hugging Face, OpenRouter, Replicate and Civitai, the Internet Archive |

The `jobs` tool searches across the job boards and normalises pay to `{ min, max, currency, period, basis }`, with `basis` set to
`base`, `ote` or `total` so a commission-heavy range never passes for base salary. The `catalog` tool uses the Shopify and WooCommerce
adapters to pull a whole store politely.

Several research sites (SEC EDGAR, OpenAlex, Crossref, NCBI) offer a "polite pool" to clients that identify themselves. Set a contact
address in your User-Agent to join it.

The full per-adapter list, with domains and example URLs, is in `GET /v1/extractors` on your hub. The per-adapter live audit is in
[docs/LIVE-ADAPTER-AUDIT-2026-11.md](https://github.com/bartrumb/edgefetch/blob/main/docs/LIVE-ADAPTER-AUDIT-2026-11.md), and the
manifest reference is in [docs/ADAPTERS.md](https://github.com/bartrumb/edgefetch/blob/main/docs/ADAPTERS.md).

## Missing a site?

[Request an adapter](https://github.com/bartrumb/edgefetch/issues/new/choose) with the extractor
request template, or [write one](/adapters/write/). Each one is a single declarative YAML file.
