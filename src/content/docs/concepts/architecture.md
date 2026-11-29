---
title: Architecture
description: How the Federated EdgeFetch Hub, encrypted MCP connectors, worker nodes and MCP clients fit together.
---

EdgeFetch has two parts: a **federated hub** that your agents talk to, and **workers** that fetch pages.

```
 Claude Code / Cursor ──(MCP: OAuth 2.1 or bearer)──▶ Hub ◀──(WSS, outbound)── Worker (home, arm64)
 Browser (/admin) ─────(GitHub OAuth / token + CSRF)▶  │  ◀──(WSS, outbound)── Worker (Home Assistant)
                                                       ├──(AES-256-GCM vault)▶ Connected MCP servers
                                                       └──(OTLP, optional)───▶ Your trace collector
```

## Go first

EdgeFetch is a Go codebase. Extraction, HTML-to-Markdown conversion, Markdown sanitizing,
`read_artifact` paging, site adapters, `jobs`, `catalog`, the `/v1/agent` loop, MCP federation and
the vault, and the politeness and SSRF checks are written once, in Go. The Go module has one
external dependency (`github.com/coder/websocket`) and builds with `CGO_ENABLED=0`.

On Cloudflare, the hub's TypeScript is a thin layer over Cloudflare's platform: the `AgentHubDO`
Durable Object and its WebSockets, R2, D1, Workflows, the `scheduled()` cron, and HTTP and OAuth
routing. Parsing, sanitizing and adapter work run in the same Go code compiled to WebAssembly
(`cmd/edgefetch-wasm`, embedded as `edgefetch-core.wasm`). The hub's only runtime npm packages are
`jose` and `oauth4webapi`.

## The hub

- Serves MCP at `/mcp` (and at the site root) with 19 tools, the OpenAPI 3.1 REST API (including
  Firecrawl-compatible `/v2/*` routes), and the `/admin` Control Center.
- Supports multi-user **Sign in with GitHub** (`SIGNUP_MODE=invite_only` default + `@org`
  allowlists) alongside `CALLER_TOKEN`, isolating OAuth grants, `/v1/interact` sessions,
  `/v1/agent` runs, search collections, and private caches per user.
- Includes an in-admin **MCP Registry & Encrypted Connectors** vault (`HKDF-SHA256` +
  `AES-256-GCM`) to search MCP registries and connect downstream MCP servers via OAuth 2.1 PKCE
  or write-only secret headers. Connected servers can be shared with everyone or with named
  users without exposing their credentials.
- Applies global and per-user **access policy** to MCP tools and `/v1` routes, and stores
  provider keys set in `/admin` as vault-encrypted overrides.
- Keeps per-host pacing and cooldowns, a result cache, and full-text search over collected pages.
- Runs either on **Cloudflare Workers** (Durable Objects + D1 + R2 + Workflows) or as the
  **Go binary** in `--mode=hub`, which is also what the all-in-one container runs. There is no
  Node.js or Deno hub.

## Workers

- A static Go binary with strictly one external dependency (`github.com/coder/websocket`).
- Connect **out** to the hub over TLS WebSockets, so they need no open ports or VPN.
- Fetch over HTTP/2. When a page needs JavaScript, they render it in a sandboxed headless Chromium
  over Direct Pipe CDP (zero listening TCP ports on Linux, macOS, and Windows).
- Convert HTML, PDFs and feeds to clean Markdown or structured JSON before sending anything back.
- Run one job at a time each, and keep their own per-host pause (1 s by default) and robots.txt
  cache.

## A request, end to end

1. Your agent calls a tool such as `scrape` with a URL.
2. **Tier 1a — Connected MCP server:** If the caller has an enabled MCP connector matching that
   domain in their vault (and opts into MCP routing), the hub queries the MCP server directly over
   Streamable HTTP/SSE and marks the result `visibility: "private"`.
3. **Tier 1b — Site adapter & worker nodes:** Otherwise, the hub checks its cache, `robots.txt`
   and per-host pacing, upgrades matching URLs via the declarative YAML adapters
   (`compiled.json`), and dispatches the fetch to a connected worker node.
4. **Node selection and pacing:** A new origin is assigned to the least-recently-used egress IP
   group (nodes behind one WAN IP share one turn), then pinned to that node for 30 minutes. Up to
   5 calls per origin can be in flight across the fleet, and dispatch starts to one origin stay at
   least 1 s apart (or longer, for `Retry-After`). When the pinned node is busy, the call goes to
   an idle node, or queues on the node with the fewest pending jobs; the pin does not move. Tool
   results report the wait in `stageTimingsMs.hostQueueMs` and `stageTimingsMs.nodeQueueMs`.
5. The worker resolves the host, checks inside the dialer right before `connect()` that the IP is
   public, fetches the page and follows redirects one hop at a time, re-checking `robots.txt` and
   IP safety on each hop.
6. **Tier 2 — Polite Cloudflare fallback:** Only if no worker is connected, or workers hit `429`
   (after waiting out `Retry-After`), the Cloudflare hub fetches directly while still enforcing
   `robots.txt`, `Content-Signal` and pacing.

`crawl` runs through the same router: the crawl Workflow dispatches each page to the worker nodes,
with Cloudflare egress only as the fallback above. One exception to node-first routing: `jobs`
fetches the public ATS JSON APIs (Greenhouse, Lever, Ashby, SmartRecruiters, Workday) from the
Cloudflare edge, at most 3 at once per ATS API host, and retries once via the nodes if that fails
(`JOBS_EDGE_ATS_FETCH=off` turns this off).

## Adapters

285 MIT-licensed declarative YAML manifests (`internal/extract/manifests/*.yaml`) turn known sites
into structured data without executable plugin code: ATS job boards (Greenhouse, Lever and
others), open-data portals and government APIs, research APIs (arXiv, Crossref, OpenAlex, PubMed),
storefronts (Shopify, WooCommerce and other engines), help centers and forums, and developer
registries (npm, PyPI, crates.io, Maven Central, NuGet, Docker Hub and others). The `jobs` engine
covers Greenhouse, Lever, Ashby, SmartRecruiters and Workday directly. See
[Write an adapter](/adapters/write/).

For the wire protocol between hub and workers, see
[docs/PROTOCOL.md](https://github.com/bartrumb/edgefetch/blob/main/docs/PROTOCOL.md).
