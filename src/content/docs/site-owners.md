---
title: For website owners
description: What the EdgeFetch user agent is, what it does, and how to block or contact it.
---

If you saw `EdgeFetch` (for example `EdgeFetch/2.7 (bot@edgefetch.dev)`) in your logs, here's what it is.

## What it is

EdgeFetch is self-hosted software (**open-source MIT worker, SDKs, and adapters**, **fair-source FSL-1.1 hub, MIT after two years**) that people run themselves to let their AI assistant read a web
page **when they ask it to**. It is not a search-engine crawler, and it isn't used to train AI
models. Because anyone can self-host it, traffic comes from many operators, not from one company.

## What it always does

- Prefers `text/markdown` in its `Accept` header so sites using Cloudflare Markdown for Agents can
  serve lightweight Markdown instead of full HTML.
- Reads and obeys your `robots.txt` and `Content-Signal: ai-input=no` directives, including on every redirect.
- Honours `Retry-After` on `429` and `503` responses, and `Crawl-delay` (up to 30 s).
- Limits how fast it hits each host: across one operator's fleet, at most 5 requests to your site
  are in flight at once and they start at least 1 s apart; each worker waits at least 1 s (plus
  random jitter) between its own requests to your site. A site stays on one worker, and so one IP,
  for 30 minutes at a time.
- Treats `402 Payment Required` (`x402`) as a price quote reported back to the user, never an error to retry.
- Stops when it sees a CAPTCHA or bot challenge. It doesn't try to get past it.

Requests normally come from the operator's own worker machines. When an operator runs the hub on
Cloudflare and no worker is available (or workers were rate-limited), the request can come from
Cloudflare's network instead, under the same rules.

See [Politeness rules](/concepts/politeness/) for the details.

## How to block it

Add this to your `robots.txt`:

```
User-agent: EdgeFetch
Disallow: /
```

To allow it on part of your site only:

```
User-agent: EdgeFetch
Allow: /docs/
Disallow: /
```

## Verifying a request

Operators can sign requests with RFC 9421 HTTP Message Signatures (Ed25519). A signed request
includes `Signature`, `Signature-Input` and `Signature-Agent` headers. `Signature-Agent` points to
the operator's key directory at `/.well-known/http-message-signatures-directory`. An operator's hub
also publishes its bot policy and active signing key ids at `/.well-known/edgefetch-bot.json`. An
unsigned request that only *claims* to be EdgeFetch could come from anyone.

## Contact

- About the software, or to report abusive use of it:
  [bot@edgefetch.dev](mailto:bot@edgefetch.dev) or a
  [GitHub issue](https://github.com/bartrumb/edgefetch/issues).
- About traffic from a particular operator: they are encouraged to put their own contact
  details in the User-Agent, so check the header first.
