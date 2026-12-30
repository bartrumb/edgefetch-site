---
title: MCP tools
description: The MCP tools of the Cloudflare hub, the Go hub and the local server, with their limits and OAuth scopes.
---

How many tools you get depends on what you connect to:

- The Cloudflare hub has {{cloudflareTools}}, listed below. A tool appears only if the hub has what it needs. For example,
  `search_collection` needs the `SEARCH` database.
- The Go hub (`edgefetch --mode=hub`) has all {{goTools}} tools, the same set as the Cloudflare hub.
- The local server (`edgefetch mcp`) has eight: `scrape`, `extract`, `fetch_url`, `fetch_batch`, `map`, `read_artifact`, `search_artifact` and `doctor`.

Your client shows every parameter with a description. The tables here say what each tool is for and where its limits are.

## Read pages

| Tool | What it does | Limits | Scope |
|---|---|---|---|
| `scrape` | Reads a page, PDF, feed, OpenAPI file or Jupyter notebook as Markdown with title, links, source provenance and freshness headers | 1 to 15 URLs (`url` or `urls`) | `crawl:fetch` |
| `extract` | Returns the passages that match a question | 1 to 20 URLs, up to 10 passages each | `crawl:fetch` |
| `interact` | Clicks, types and scrolls in a browser, then returns the page or a screenshot | 50 actions per call | `crawl:fetch` |
| `fetch_url` | Returns the raw response, for APIs and files | 1 URL | `crawl:fetch` |
| `fetch_batch` | The same for several URLs, with a result for each | 1 to 25 URLs | `crawl:fetch` |
| `read_artifact` | Reads part of a stored result | 262,144 characters per call | `crawl:read` |
| `search_artifact` | Finds text, a pattern or JSON records in a stored result | 100 matches per call | `crawl:read` |

A long result is cut and comes with an `artifactId`. Use `read_artifact` or `search_artifact` with that ID to get the rest
without fetching the page again.

## Whole sites and search

| Tool | What it does | Limits | Scope |
|---|---|---|---|
| `map` | Lists a site's URLs from its sitemaps, `llms.txt` and home page | 5,000 URLs | `crawl:fetch` |
| `crawl` | Follows links and stores the pages in a collection. A crawl of more than 5 pages runs in the background. | 200 pages, depth 5 | `crawl:fetch` |
| `search` | Searches the web or the news through [your providers](/concepts/search/) | 20 results | `crawl:read` |
| `search_collection` | Searches pages you stored | 50 results | `crawl:read` |

With only `crawl:read`, `search` skips the options that fetch pages, such as `includeRawContent`, and names them in
`unhonoredOptions`.

## Structured data

| Tool | What it does | Scope |
|---|---|---|
| `jobs` | Searches companies' official job boards, or checks whether saved job links are still open | `crawl:fetch` |
| `salaries` | Summarizes the pay ranges that employers published for a job title | `crawl:fetch` |
| `company` | Builds a company profile from its website, Wikidata, SEC filings, GitHub, its job board and, if the hub has a key, Google Maps. Each field names its source. | `crawl:fetch` |
| `catalog` | Reads and diffs the product list of a public Shopify or WooCommerce shop, with paging (`cursor`/`offset`) and filtering by `vendor`, `productType`, `tag`, `availableOnly`/`inStockOnly`, `minPrice`/`maxPrice`, and `query` | `crawl:fetch` |
| `find_extractors` | Finds the [adapter](/adapters/) for a site or topic | `crawl:read` |

## Research and other MCP servers

| Tool | What it does | Scope |
|---|---|---|
| `agent` | Answers a question in several steps, or fills in a JSON schema, with a language model you choose | `crawl:fetch` |
| `discover_mcps` | Looks for MCP servers in a list of 26 vendors' servers, the official MCP Registry and the directories Smithery, PulseMCP and Glama (Glama needs a key) | `crawl:read` |
| `query_mcp` | Lists the MCP servers you connected in `/admin`, or calls one of their tools | `crawl:read`; `mcp:call` to list or call tools |
| `list_agents` | Lists the connected nodes | `crawl:read` |

## The same for all tools

- A result says when a page was refused, and why. An empty page and a forbidden page are not the same thing. The reasons
  are in [Troubleshooting](/guides/troubleshooting/#the-result-says-blocked).
- With `visibility: "private"`, only the signed-in user can read the stored result. Results fetched with a key you passed
  in `apiKeys`, or through a connected MCP server, are always private.
- A parameter that a tool does not know is ignored with a warning.
- Scanned PDFs have no text to read. EdgeFetch returns text only if you connect an OCR service with `PDF_OCR_URL` and
  `PDF_OCR_TOKEN`: on a Go hub, set them on the hub; with a Cloudflare hub, set them on your nodes.

The [HTTP API](/reference/http-api/) has the same functions.
