---
title: For website owners
description: What EdgeFetch is, how to block it, and who to contact about its traffic.
---

You probably found `EdgeFetch (bot@edgefetch.dev)`, or an older `EdgeFetch/2.x`, in your logs.

EdgeFetch is software that people run on their own machines so that an AI assistant can read a web page when they ask
for it. It is not a search engine's crawler and it does not collect training data. There is no central EdgeFetch
service: the traffic you see comes from whoever runs that copy.

## Block it

Add this to your `robots.txt`:

```
User-agent: EdgeFetch
Disallow: /
```

To allow one part of the site:

```
User-agent: EdgeFetch
Allow: /docs/
Disallow: /
```

`Content-Signal: ai-input=no` works too. Nodes cache `robots.txt` for up to 24 hours, so a change can take a day.

## What it does

- Checks `robots.txt` before each page and on each redirect.
- Waits at least a second between page or API requests from one node (longer if you set `Crawl-delay`, up to 30 seconds,
  or send `Retry-After`). Initial per-origin `/robots.txt` and cached `/llms.txt` metadata checks run once per cache TTL
  without adding an extra second before the requested page unless `Crawl-delay` or `429` applies.
- Stops at a CAPTCHA or bot challenge. It does not try to get past it.
- Asks for `text/markdown` first, so a site that offers Markdown can send less.
- Reports `402 Payment Required` to the user and never pays.

## When `robots.txt` fails or is bypassed

- **`429`, `5xx`, or mid-stream read error:** treated as a full disallow for 60 seconds.
- **`4xx` (other than `429`) or more than 5 redirects:** treated as no rules and cached for up to 24 hours (honoring `Cache-Control`).
- **Connection timeout or network error before headers:** EdgeFetch proceeds and re-checks `/robots.txt` after 60 seconds. Proceeding on pre-header timeouts or network errors is an intentional availability trade-off for user-triggered fetches that deviates from RFC 9309 §2.3.1.4.
- **Operator host exemptions:** someone who runs EdgeFetch can exempt hosts they own or have permission to crawl (logged per request). Operators can also change the User-Agent or the code, so if you need a hard limit, use your firewall.

[robots.txt and politeness](/concepts/politeness/) has the full table and details.

## Check who sent a request

Anyone can copy a User-Agent. Hub operators can sign their requests with
[HTTP Message Signatures](https://www.rfc-editor.org/rfc/rfc9421) (Web Bot Auth). Signing keys are configured per hub
deployment: `edgefetch.dev/.well-known/http-message-signatures-directory`
intentionally serves `{"keys":[]}` because the documentation site sends no crawler traffic, whereas each signing hub
serves its own active Ed25519 JWKS at its own `Signature-Agent` origin. A signed request has the headers `Signature`,
`Signature-Input` and `Signature-Agent`. The last one names the operator's hub, which publishes a bot documentation page
at `/bot`, policy metadata at `/.well-known/edgefetch-bot.json`, and its public key at
`/.well-known/http-message-signatures-directory`. An unsigned request could come from anyone.

## Contact

For the software, or to report abuse of it, write to [bot@edgefetch.dev](mailto:bot@edgefetch.dev) or open a
[GitHub issue](https://github.com/bartrumb/edgefetch/issues). The project cannot see or stop traffic from someone else's
copy. For that, use the contact in the User-Agent if the operator set their own, or the owner of the address.
