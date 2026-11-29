---
title: MCP tools
description: The 19 tools an EdgeFetch Hub exposes to MCP clients, their main parameters and the OAuth scope each one needs.
---

An EdgeFetch Hub on Cloudflare Workers exposes **19 MCP tools** over Streamable HTTP at `POST /mcp` (also served at the site root). A tool
is listed only when the hub has what it needs: `search_collection`, `agent` and `query_mcp`, for example, rely on optional hub storage,
an LLM key or the `/admin` connector vault.

Other runtimes expose fewer tools:

- **Go hub (`edgefetch --mode=hub`):** 17 tools. It has no `company` or `salaries`, and lists the federation tools as
  `discover_mcp_servers` and `call_connected_mcp` (it also accepts `discover_mcps` and `query_mcp` as names).
- **Local `edgefetch mcp` over `stdio`:** `scrape`, `fetch_url`, `fetch_batch`, `map` and `doctor` (a local check of the SSRF guard,
  loopback proxy, Chrome/Edge/Chromium binary and `pdftotext`).

## Reading pages

| Tool | Scope | What it does | Main parameters |
|---|---|---|---|
| `scrape` | `crawl:fetch` | Read one public HTTPS page, PDF, RSS/Atom feed, OpenAPI spec or Jupyter notebook as clean Markdown plus metadata (title, word count, canonical URL, links, images) | `url`, `formats`, `renderMode` (`off`/`auto`/`always`/`browser`), `onlyMainContent`, `includeTags`/`excludeTags`, `maxChars`, `query`, `jsonFilter`, `ocr`, `maxAgeMs`, `collectionId`, `visibility`, `waybackFallback`, `allowPageKeyTwins`, `apiKeys` |
| `extract` | `crawl:fetch` | Query-ranked (BM25) Markdown passages across 1 to 20 URLs; returns `noRelevantMatch: true` when no query term appears on a page | `urls`, `query`, `chunksPerSource` (1..10, default 3), `includeRawContent`, `jsonFilter`, `renderMode`, `collectionId`, `allowPageKeyTwins`, `apiKeys` |
| `interact` | `crawl:fetch` | Drive a page in a sandboxed headless browser (`click`, `fill`, `type`, `press`, `select`, `scroll`, `wait`, `navigate`) and return rendered Markdown, per-action telemetry and optional screenshots or video transcripts | `url`, `actions` (up to 25), `formats`, `keepSession`/`sessionId`/`closeSession`, `maxChars`, `offset` |
| `fetch_url` | `crawl:fetch` | Raw, unparsed HTTP body, status, safe headers and timing for one URL. For JSON/XML APIs, raw files and header checks, not HTML pages | `url`, `kind` (`json`/`text`/`feed`/`page`), `accept`, `maxBytes`, `ifNoneMatch`, `ifModifiedSince` |
| `fetch_batch` | `crawl:fetch` | 1 to 25 URLs in one polite batch, with a per-URL outcome (`ok`, `not_found`, `gone`, `dns_not_found`, `blocked`, `rate_limited`) | `urls`, `kind`, `pauseMs`, `pauseJitterMs`, `includeBody`, `previewBytes` |
| `read_artifact` | `crawl:read` | Read a slice of a stored result by `artifactId` (a SHA-256 from `fetch_url`/`fetch_batch`/`scrape`, or an `md:<sha256>` Markdown artifact from `scrape`) | `artifactId`, `format` (`raw`/`markdown`), `offset`, `limit` (up to 262,144) |

## Sites and search

| Tool | Scope | What it does | Main parameters |
|---|---|---|---|
| `map` | `crawl:fetch` | List a site's URLs from sitemaps, `/llms.txt` and homepage links without scraping every page | `url`, `search`, `limit` (up to 5,000), `includeSubdomains`, `includeOutsidePath`, `ignoreSitemap` |
| `crawl` | `crawl:fetch` | Breadth-first crawl that indexes pages into a collection. Crawls with `limit` ≤ 5 wait up to 25 s and return pages; larger ones return a `crawlId` to poll or cancel | `url`, `limit` (1..200), `maxDepth` (0..5), `includePaths`/`excludePaths`, `allowSubdomains`, `collectionId`, `crawlId`, `cancel`, `async` |
| `search` | `crawl:read` | Web and news search (`topic="news"`) plus optional indexed collections. Defaults to `rrf` (Serper and Brave in parallel, rankings fused) when both are configured, otherwise a Serper-first waterfall | `query` (supports `site:`), `maxResults` (1..20), `timeRange`, `includeDomains`/`excludeDomains`, `includeRawContent`, `mode` (`waterfall`/`rrf`/`serper`), `providers` (`serper`, `brave`, `searxng`, `tavily`, `cloudflare`, `ceramic`), `collectionId` |
| `search_collection` | `crawl:read` | BM25-ranked chunks from pages already indexed by `scrape`, `extract` or `crawl` | `collectionId` (default `default`), `query`, `limit` (1..50), `visibility` |

A `crawl:read` token gets `search` results from providers and stored collections only. The options that fetch sites live (`site:` crawl,
Wikipedia title lookup, `includeRawContent`) need `crawl:fetch` and are listed in `unhonoredOptions` when skipped.

## Structured data

| Tool | Scope | What it does | Main parameters |
|---|---|---|---|
| `jobs` | `crawl:fetch` | Search official job boards (Greenhouse, Ashby, Lever, Workday, Workable, Gem, Rippling, SmartRecruiters, career-page discovery and Built In) or batch-verify saved job links, with normalised pay, `workplaceType`, locations and posting status | `query`, `company`, `domains`, `remote`, `locations`, `minBase`, `minBaseMode`, `strictPay`, `postedWithinDays`, `limit`, `cursor`, `includePublicFeeds`, `mode: "verify"` with `verify` (up to 50 URLs) |
| `salaries` | `crawl:fetch` | Employer-posted pay ranges for a job title, aggregated from job postings EdgeFetch has seen (p10, p25, median, p75, p90, by seniority, location and company, with sample postings) | `title`, `location`, `seniority`, `company`, `currency`, `basis` (`base`/`total`/`ote`/`all`), `maxAgeDays`, `refresh` |
| `company` | `crawl:fetch` | A sourced company profile from the company website, Wikidata, SEC EDGAR, GitHub, its official job board and, when a Google Maps MCP is connected, Google Maps place details. Every field carries its source | `name`, `domain`, `includeHiring`, `includePlaces` |
| `catalog` | `crawl:fetch` | Normalised product, variant, price, SKU and availability records from a public Shopify or WooCommerce store, or page and filter an earlier run by `catalogId` | `url`, `platform` (`auto`/`shopify`/`woocommerce`), `fields` (`full`/`lean`), `maxPages`, `pauseMs`, `sync`, `catalogId`, `vendor`, `productType`, `availableOnly`, `query` |
| `find_extractors` | `crawl:read` | Search the [built-in site adapters](/adapters/) by provider, domain or topic | `query`, `category`, `limit` |

## Research and MCP federation

| Tool | Scope | What it does | Main parameters |
|---|---|---|---|
| `agent` | `crawl:fetch` | Multi-step LLM-guided research and JSON-Schema extraction, with the hub's LLM or your own (OpenAI, Anthropic, Gemini, OpenRouter, Ollama or Workers AI) | `prompt`, `urls`, `strictConstrainToURLs`, `schema`, `effort`, `maxSteps`, `maxPages`, `threadId`, `zeroDataRetention`, `llm`, `agentId` with `trace` or `cancel` |
| `discover_mcps` | `crawl:read` | Find MCP servers in the curated catalog of 26 official vendor remote MCPs, the official MCP Registry, Smithery, PulseMCP and Glama. See [Registries](/registries/#where-discover_mcps-looks) | `query`, `remoteOnly`, `limit` (1..100) |
| `query_mcp` | `crawl:read`, plus `mcp:call` for `list_tools` and `call_tool` | List your connected MCP servers, inspect their tools, or call one | `action` (`list_connected`/`list_tools`/`call_tool`), `server`, `tool`, `arguments`, `allowedMcpTools`, `writeConsent`, `refresh` |
| `list_agents` | `crawl:read` | Connected worker nodes, their capabilities (HTTP or headless browser, PDF), CPU architecture, job counts and host pins | none |

## Behaviour shared by every tool

- Every result reports whether the page was **blocked** (by `robots.txt`, `Content-Signal: ai-input=no`, or a challenge), so your agent
  can tell "no content" apart from "not allowed".
- `visibility: "private"` keeps cached content, collections and run state to the signed-in user. Results fetched with your own API key
  (`apiKeys`) or through a connected MCP server are always private and never enter the shared cache.
- Arguments a tool's schema doesn't declare don't fail the call. The result carries a warning that suggests the closest valid name.
- Fetch-backed results report queueing in `stageTimingsMs.hostQueueMs` and `stageTimingsMs.nodeQueueMs`, so a call that waited behind
  others can be told apart from a slow site.

The same schemas back the [REST API](/reference/http-api/). For full parameter lists, see `tools/list` on your hub or
[docs/USAGE.md](https://github.com/bartrumb/edgefetch/blob/main/docs/USAGE.md).
