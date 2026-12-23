---
title: robots.txt and politeness
description: What EdgeFetch checks before and after each request, how fast it goes, and who can make exceptions.
---

EdgeFetch fetches a page because a person or their agent asked for it. It does not crawl the web on its own, and it does
not collect training data.

## Who can skip robots.txt

Someone who calls a tool or the API cannot turn the `robots.txt` check off. There are two exceptions, and both belong to
the person who runs the software:

- The owner of a hub or node can list hosts they run or have permission to crawl. For those hosts, a request with
  `respectRobots: false` skips `robots.txt`. Each such fetch is recorded in the response's `trace` and in the hub's log.
  EdgeFetch does not check who owns the host.
- The optional [browser extension](https://github.com/bartrumb/edgefetch/tree/v{{version}}/extensions/browser-clipper)
  can act as a node. It does not read `robots.txt` at all. This mode is off until the user turns it on.

To list your own sites, set `ROBOTS_BYPASS_HOSTS` on the hub or add them under **Settings** in `/admin`. The node needs
the same hosts in `EDGEFETCH_ROBOTS_BYPASS_HOSTS` (the Home Assistant add-on calls it `robots_bypass_hosts`). Both accept
exact public host names, `*.example.com` wildcards, or `*` for all external public domains, and explicit entries or `*` also
override `strict_robots` adapters when a caller passes `respectRobots: false`. For any other host, `respectRobots: false`
gets `400 robots_required`. Private-network SSRF checks and per-host pacing always remain enforced.

## robots.txt

Matching follows [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309): the longest rule wins, and a tie goes to `Allow`.
The user agent token is `EdgeFetch`. The check runs before the first request, on every redirect, for each API address an
adapter uses, and for each page a browser opens.

| Answer for `/robots.txt` | Effect |
|---|---|
| 2xx | Parsed, up to 1 MiB, and cached for up to 24 hours |
| 4xx other than 429 | Everything is allowed |
| More than five redirects | Everything is allowed |
| 429 or 5xx | Everything is disallowed for 60 seconds |
| Timeout or network error | Allowed (only rules that arrived apply) |

`Content-Signal: ai-input=no` is treated as a refusal for the user agents it applies to.

A refused page comes back as `blocked`, with the reason `robots`, `robots_unreachable` or `content-signal`. It is not
handed to another node or an outside service.

## Speed

- Each node waits at least 1 second between requests to one host, plus up to 0.4 seconds at random. The owner can make
  this longer, not shorter. A longer `Crawl-delay` wins, up to 30 seconds.
- On the Cloudflare hub, at most 5 calls to one host run at once across all nodes, and they start at least 1 second apart.
- Both hubs keep sending one host to the same node for 30 minutes, so the site sees one address.
- After a `429`, a node tries again only when the wait is 30 seconds or less, and at most three times in total.
  Otherwise the caller gets the `429`. Both hubs wait out `Retry-After` before trying another node for that host and keep
  the first node away from it for five minutes. A node respects `Retry-After` up to 5 minutes.
- Five failures in a row within a minute stop requests to that host for 30 seconds.

## CAPTCHAs, bot checks and payment

When a page turns out to be a CAPTCHA or a bot challenge, EdgeFetch stops and reports it. It does not solve it, and it
does not retry from another address, in a browser or through an outside service. If the site has an official API, the
answer names it.

A `402 Payment Required` is reported with its price and terms. EdgeFetch never pays.

## Wikipedia

Wikimedia's `robots.txt` allows articles and disallows the search page and most API paths, so EdgeFetch reads articles
only. To find one, use `search` with `site:en.wikipedia.org`.

On both hubs, a caller can fetch 200 articles per Wikimedia host in an hour. After that the answer is
`use_bulk_channel`, with links to [Wikimedia Enterprise](https://enterprise.wikimedia.com/) and the
[dumps](https://dumps.wikimedia.org/).

## How it identifies itself

The User-Agent is `EdgeFetch (bot@edgefetch.dev)` unless the operator sets another one. Operators can also
[sign their requests](/guides/workers/#sign-your-requests). [For website owners](/site-owners/) explains how to block
EdgeFetch or check a signature.
