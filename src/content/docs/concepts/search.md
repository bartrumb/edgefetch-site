---
title: Search
description: Which search providers EdgeFetch can use, how results are merged and reranked, and what a search costs.
---

`search` and `POST /v1/search` send a query to the search providers your hub has keys for, merge the results and return
titles, addresses and snippets. EdgeFetch has no search index of its own. Without a provider, only searches within one
site, Wikipedia and your own collections work.

## Providers

| Provider | Setting | When it is used |
|---|---|---|
| Serper (Google results) | `SERPER_API_KEY` | By default |
| Brave | `BRAVE_API_KEY` | By default. With Serper also set, both are asked at once. |
| SearXNG, your own server | `SEARXNG_URL` | By default |
| Tavily | `TAVILY_API_KEY` | When the others return too little |
| Cloudflare Web Search | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_WEBSEARCH_API_TOKEN` | With its Exa or Linkup engine, by default. With Ceramic, only when a request names it. |
| Ceramic | `CERAMIC_API_KEY` | Only when a request names it |

## How a search runs

1. The query is sorted into news, documentation, academic, reference or general. News goes to the providers with the
   freshest index first.
2. The providers are asked. In mode `rrf` they run at the same time. In mode `waterfall` the next one is asked only if
   there are too few results. `rrf` is the default for a hub that has both Serper and Brave.
3. The lists are merged by rank. The same page from two providers counts as one result, and one site gets at most two of
   the first places.
4. If you set `SEARCH_RERANK_MODEL`, a model on OpenRouter reorders the first 25 results. If that fails, the merged order
   stays.
5. Each provider's answer is cached: 1 hour for news, 7 days for reference questions, 24 hours for the rest. `noCache`
   skips the cache.

A provider that fails five times in a row is left out for a minute. An answer that takes more than 8 seconds counts as a
failure.

## Costs

Providers bill you directly. `SEARCH_BUDGET_<PROVIDER>_USD_MONTH` sets a monthly limit for one provider, and `budgetUsd`
limits one request. `GET /v1/search/spend` shows the spend per provider and day, at list prices.

## Measured results

One run per setting on the 100 public questions of
[OB-Company-News](https://huggingface.co/datasets/openbenchmarks/OB-Company-News), with a hub on version 2.8.49 in
December 2026:

| Reranker | Answer in the first result | Answer in the first five | Median time |
|---|---:|---:|---:|
| None | 90% | 100% | 1.64 s |
| Cohere `rerank-5-fast` | 97% | 100% | 1.87 s |
| Voyage `rerank-2.5` | 94% | 100% | 1.67 s |

Claude graded the answers without seeing which setting they came from. The web changes between runs, so differences of a few points mean
little. The verdict for each question is in
[`bench/compare/search/published`](https://github.com/bartrumb/edgefetch/tree/v{{version}}/bench/compare/search/published).
