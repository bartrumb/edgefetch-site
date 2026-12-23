---
title: Run a hub
description: Run an EdgeFetch hub with Docker, the Go binary, Home Assistant or Cloudflare Workers.
---

A hub takes requests over HTTP and MCP and hands them to nodes, which fetch the pages. There are two hubs: one is part of
the Go binary, the other runs on Cloudflare Workers.

| | Go hub | Cloudflare hub |
|---|---|---|
| Runs on | Your server, a container, Home Assistant | Cloudflare Workers, on the paid plan ($5 a month) |
| Fetches pages itself | Yes, when no node is available. You can turn that off. | No. Without a node, it answers `503 no_agents`. |
| Storage | Pure-Go data directory (file store + BM25, no SQLite) | Durable Object; R2 and D1 are optional |
| MCP tools | {{goTools}} | {{cloudflareTools}} |
| Separate keys per caller, dashboard node tokens, `/admin` provider secrets & connector sharing UI | No (configured via env vars) | Yes |

Both need two secrets of at least 24 characters. `openssl rand -hex 24` makes a good one.

- `CALLER_TOKEN` lets apps use the hub and lets you sign in at `/admin`.
- `AGENT_TOKEN` lets nodes connect. Use `AGENT_TOKENS`, a JSON object such as `{"home-1":"...","desk-1":"..."}`, to give
  each node its own.

Set `VAULT_MASTER_KEY` as well if you want to connect MCP servers or enter provider keys in `/admin`.

## Docker

This image has a hub and one node with Chromium. The seccomp profile lets Chromium use its own sandbox. Without it, the
node runs but does not render pages.

```bash
curl -O https://raw.githubusercontent.com/bartrumb/edgefetch/v{{version}}/deploy/seccomp/chromium-sandbox.json
docker run -d --name edgefetch -p 127.0.0.1:8787:8787 -v edgefetch-data:/data \
  --security-opt seccomp=./chromium-sandbox.json \
  -e CALLER_TOKEN="$CALLER_TOKEN" -e AGENT_TOKEN="$AGENT_TOKEN" \
  ghcr.io/bartrumb/edgefetch:{{version}}
```

The compose file in the repository builds from source and runs a hub with two nodes. The
[quick start](/start/quick-start/#run-a-hub) uses it.

Both listen on `127.0.0.1:8787` only. To reach the hub from elsewhere, put a reverse proxy with HTTPS in front of it. Then
set `EDGEFETCH_PUBLIC_ORIGIN` to the public address and `EDGEFETCH_TRUST_PROXY=1`.

## The binary

```bash
CALLER_TOKEN=... AGENT_TOKEN=... EDGEFETCH_DATA_DIR=./data edgefetch --mode=hub --addr=127.0.0.1:8787
```

Without `EDGEFETCH_DATA_DIR`, nothing survives a restart. `--mode=hub,agent` also connects the same process to another
hub as a node.

## Home Assistant

The add-on can be the hub. See [Home Assistant](/guides/home-assistant/).

## Cloudflare Workers

You need a Cloudflare account on the Workers Paid plan ($5 a month) and a current Node.js. The free plan allows 10 ms of CPU
time per request, which is too little for the WebAssembly engine. Nodes connected to the Cloudflare hub must run version
`2.9.4` or later; without a connected node, requests return `503 no_agents`.

```bash
curl -LO https://github.com/bartrumb/edgefetch/releases/latest/download/edgefetch-hub.tar.gz
tar -xzf edgefetch-hub.tar.gz && cd hub
npm ci
npx wrangler login
npm run deploy
npx wrangler secret put CALLER_TOKEN
```

`npm run deploy` checks the WebAssembly engine in the archive against the release's signed checksums (and downloads it if
it is missing), then deploys the default
environment in `wrangler.toml` (`npm run deploy:production` deploys `-e production`). Wrangler prints the hub's address.
Until you set the caller token, the hub refuses requests.

Open `/admin` on that address, sign in, and create a token for your first node under **Fleet > Node Tokens**. Then
[start a node](/guides/workers/).

The [Deploy to Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/bartrumb/edgefetch/tree/main/hub)
button does the same from a copy of the project in your GitHub account.

This basic deployment keeps its state in a Durable Object. Comments in
[`wrangler.toml`](https://github.com/bartrumb/edgefetch/blob/v{{version}}/hub/wrangler.toml) show how to add more:

| Binding | Type | What it adds |
|---|---|---|
| `ARTIFACTS` | R2 | Stored pages and large downloads |
| `META` | D1 | Crawl and fetch records, users, caller keys |
| `SEARCH` | D1 | Full-text search of crawled pages |
| `INGEST`, `CRAWL` | Workflows | Indexing and large crawls in the background |

To update, update your nodes first, download the new archive, carry over your changes to `wrangler.toml`, and deploy
again. Secrets stay. Since 2.9.4, the OCR, Firecrawl, Crawl4AI and page-key settings belong on the nodes, not the hub;
see [Run nodes](/guides/workers/#settings-you-may-want).

## Add search and a language model

Scraping needs no third-party key. `search` needs at least one provider: `SERPER_API_KEY`, `BRAVE_API_KEY`,
`TAVILY_API_KEY`, or the address of your own SearXNG in `SEARXNG_URL`. The `agent` tool needs a language model.
[Keys and secrets](/reference/api-keys/) lists them all.

## More than one user

Create a GitHub OAuth app and set `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and a `SESSION_SECRET` of at least 24
characters. Set `GITHUB_OWNER_ID` to your numeric GitHub user ID, and list others in `GITHUB_ALLOWED_USERS`, for example
`alice,@my-org`. `SIGNUP_MODE=closed` admits only the owner even when `GITHUB_ALLOWED_USERS` is set; `SIGNUP_MODE=open`
admits anyone with a GitHub account. `CALLER_TOKEN` keeps working.

## Traces

Hubs and nodes send OpenTelemetry traces to any collector that accepts OTLP over HTTP:

```bash
OTEL_EXPORTER_OTLP_ENDPOINT=https://otel.example.com
OTEL_EXPORTER_OTLP_HEADERS=x-api-key=<key>
```

A request has one trace across hub and node. All other settings are in
[docs/USAGE.md](https://github.com/bartrumb/edgefetch/blob/main/docs/USAGE.md).
