---
title: Politeness rules
description: The rules EdgeFetch always follows when it fetches a page.
---

EdgeFetch fetches pages only when a user or agent asks it to. It is not a web-wide crawler, and it
isn't used to train AI models. These rules are always on: they aren't settings you can turn off.

## robots.txt and Content Signals (100% RFC 9309)

- `robots.txt` is checked following **RFC 9309** (`1 MiB` parse cap, UTF-8 BOM handling, `Allow` and
  `Disallow`, `*` and `$` wildcards, §2.2.1 group combining, §2.2.2 percent-encoding normalization,
  §2.3.1.2 5-redirect handling, §2.4 `Cache-Control: max-age` up to 24h, and `Crawl-delay`, capped
  at 30 s) before the first request **and again on every redirect hop**.
- Each worker caches the `robots.txt` it fetched for its own check. A caller's plain request for a
  site's `/robots.txt` is answered from that copy (`contentSource: "robots-cache"`) instead of
  downloading it a second time.
- Temporary `/robots.txt` network timeouts or `5xx` errors are cached for 60 seconds and reported as
  `blocked: { reason: "robots_unreachable" }` (per RFC 9309 §2.3.1.4), distinct from explicit path
  `Disallow` rules (`reason: "robots"`).
- **Content Signals:** EdgeFetch parses `Content-Signal` lines (`search`, `ai-input`, `ai-train`) in
  the matching `User-agent` group (inheriting global/`*` signals when a specific group omits them).
  When `ai-input=no` is set, EdgeFetch treats the page as disallowed and returns
  `blocked: { reason: "content-signal" }`. EdgeFetch never trains models.
- **Owner-Explicit Partner / Self-Owned Bypass (`ROBOTS_BYPASS_HOSTS` / Admin Console Settings):** `respectRobots: true` is
  locked on by default (`400 robots_required` if set to `false`). Hub owners crawling external public FQDNs they
  operate or hold written partner authorization for can allowlist those hosts via `ROBOTS_BYPASS_HOSTS` or `/admin` Settings
  (and `EDGEFETCH_ROBOTS_BYPASS_HOSTS` / `robots_bypass_hosts` on worker nodes). **Trust boundary:** EdgeFetch does not
  currently perform automated DNS TXT or `/.well-known` proof-of-domain-control — allowlisting relies on Hub owner attestation,
  rejects internal/LAN hosts and IP literals, **never** bypasses SSRF or `strict_robots: true` site adapters, and records every
  bypassed fetch in both the response `trace` (`robots_bypass`) and Hub audit logs (`hub_events`).
- `robots.txt` and `Content-Signal` blocks are never handed to a fallback service.

## Markdown negotiation and HTTP 402

- **Markdown for Agents:** Page scrapes send
  `Accept: text/markdown, text/html;q=0.9, application/xhtml+xml;q=0.8, */*;q=0.7`, saving
  bandwidth on origins that serve Markdown natively (`contentSource: "origin-markdown"`). Hosts
  with a host-specific HTML adapter are fetched as `text/html` so the adapter still applies.
- **HTTP 402 / x402:** When a site answers with `402 Payment Required` (including `x402` payment
  headers or JSON terms), EdgeFetch classifies the response as `outcome: "payment_required"`,
  reports the price and terms to the calling agent, and **never pays automatically**.

## Pacing and rate limits ("3 strikes and you're out")

- **Per origin, across the fleet:** At most 5 calls to one origin are in flight at once across all
  worker nodes, and dispatch starts to that origin stay at least 1 s apart (a caller can ask for a
  longer `pauseMs`, never a shorter one). Each node runs one job at a time, so real parallelism
  per origin is the smaller of 5 and the number of connected nodes.
- **Per node:** Every worker waits at least `pause_ms` (default and minimum `1000`) plus a random
  `pause_jitter_ms` (default `400`) between requests to the same site. A longer `Crawl-delay` wins.
- **Same IP, same node:** An origin stays pinned to one node for 30 minutes, so a site sees one
  consistent IP instead of addresses rotating between calls.
- **HTTP `429`:** When the response is not an anti-bot challenge and `Retry-After` is 30 s or less,
  a node makes **up to 3 attempts**, honouring `Retry-After` (or a `4 s` then `10 s` backoff with
  jitter when it is absent) within the call's remaining deadline. After that, or when `Retry-After`
  is longer, it returns `rate_limited` and the hub cools down that node and its public IP. Before
  any other node or Cloudflare retries the host, the hub waits out the full `Retry-After` (15 s when
  absent); if that exceeds the caller's budget, the `429` goes straight back to the caller.
- **Failing origins:** 5 consecutive transport or `5xx` failures open a 30 s circuit breaker for
  that host.
- `crawl` uses the same per-origin pacing as every other tool, and Shopify `catalog` waits 1 s
  between pages. `Retry-After` and `429` cooldowns still apply.

## Challenges and CAPTCHAs

EdgeFetch recognises challenge pages from Cloudflare, Akamai, DataDome, PerimeterX, AWS WAF,
Imperva and others. When it sees one, it **stops and returns `blocked: true`**. It ships no
stealth plugins, rotating proxies or CAPTCHA solvers.

## Wikipedia & Wikimedia (zero `robots.txt` exceptions)

Wikimedia's `robots.txt` allows reading `/wiki/<Title>` articles and `/w/rest.php/site/v1/sitemap*`, while disallowing `/wiki/Special:` (including `Special:Search`), `/w/api.php`, `/w/rest.php`, and `/api/rest_v1/` for `User-agent: *`. Many scrapers ignore `robots.txt` on those API paths; EdgeFetch **never** carves out `robots.txt` exceptions:

- **Read articles (`/wiki/<Title>`):** `scrape` fetches canonical article pages politely (normal per-origin pacing, `EdgeFetch/2.7 (bot@edgefetch.dev)` User-Agent, 24h default cache with `ETag` / `If-Modified-Since` revalidation, and `mediawiki` adapter cleanup that keeps infobox tables while stripping `[ ]`, `Edit links`, `[edit]`, and `[n]` citation noise).
- **Find articles (`search` with `wikipedia: true` or `site:<lang>.wikipedia.org`):** Resolves canonical `/wiki/<Title>` URLs through the configured search waterfall (with at most one direct `/wiki/<Title>` title guess on fallback) — never touching `Special:Search`, `/w/`, or `/api/`.
- **Bulk & structured data:** After `200` live article requests per caller per Wikimedia host in an hour, EdgeFetch halts crawling with `outcome: "use_bulk_channel"` and directs callers to [Wikimedia Enterprise](https://enterprise.wikimedia.com/) (licensed On-Demand & Snapshot APIs via per-user encrypted vault credentials), [Wikimedia Dumps](https://dumps.wikimedia.org/), or the [`wikimedia/wikipedia`](https://huggingface.co/datasets/wikimedia/wikipedia) dataset.

## Identifying itself

Requests carry an `EdgeFetch/<version>` User-Agent. Operators can sign requests with RFC 9421
HTTP Message Signatures (Ed25519) and publish their key at
`/.well-known/http-message-signatures-directory` on their hub, so a site can check who sent the
traffic. See [For website owners](/site-owners/).
