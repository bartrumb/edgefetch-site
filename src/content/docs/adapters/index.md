---
title: Site adapters
description: What site adapters do, how they get their data, and how to turn one off.
---

Many sites offer the same content in a cleaner form than their web page: a JSON API, a feed, or structured data inside
the page. An adapter is a small YAML file that tells EdgeFetch where that is and how to turn it into Markdown.

EdgeFetch {{version}} comes with {{adapters}} adapters. Of these, {{platformAdapters}} recognize a platform, such as
Shopify, Discourse or MediaWiki, on any domain. The [directory](/adapters/directory/) lists them all.

For example, `edgefetch scrape https://crates.io/crates/serde` reads the crates.io API instead of a page that needs
JavaScript. To see which adapter handles an address:

```bash
edgefetch adapter-where https://crates.io/crates/serde
```

## What to expect

- An adapter file contains no code. It cannot read your keys or run commands.
- Its requests follow the same [politeness rules](/concepts/politeness/) as any other, including `robots.txt` for the API
  address.
- If a site changes and the adapter finds nothing, EdgeFetch reads the ordinary page instead.

## Where the data comes from

| `auth_mode` | Adapters | Source |
|---|---:|---|
| `pub` | {{auth.pub}} | A public API, feed or Markdown file |
| `html` | {{auth.html}} | The page itself, often because `robots.txt` disallows the site's API |
| `key` | {{auth.key}} | An official API that needs your key. Without one, the ordinary page is read. |
| `page-key` | {{auth.page-key}} | An API that the page itself calls, with the public key found in the page |
| not set | {{auth.unset}} | A public source without a key |

To switch off `page-key` requests, pass `allowPageKeyTwins: false` in a call or set
`EDGEFETCH_ALLOW_PAGE_KEY_TWINS=false` on the hub.

## Categories

| Category | Adapters | Examples |
|---|---:|---|
| `commerce-social` | {{category.commerce-social}} | Shopify, WooCommerce, Hacker News, Bluesky, Wikipedia |
| `public-records` | {{category.public-records}} | Federal Register, Congress.gov, data.gov, EUR-Lex |
| `developer` | {{category.developer}} | npm, PyPI, crates.io, Docker Hub, Stack Exchange |
| `research-health` | {{category.research-health}} | arXiv, PubMed, OpenAlex, ClinicalTrials.gov |
| `jobs` | {{category.jobs}} | Greenhouse, Lever, Workable, USAJOBS |
| `finance` | {{category.finance}} | SEC EDGAR, FRED, FDIC |
| `genai` | {{category.genai}} | Hugging Face, OpenRouter |

## A site is missing or broken

[Request an adapter or report a broken one](https://github.com/bartrumb/edgefetch/issues/new/choose) with a few public
URLs, or [write one](/adapters/write/).
