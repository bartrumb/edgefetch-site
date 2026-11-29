---
title: Deploy a hub
description: Every way to run the EdgeFetch hub, from Cloudflare Workers to one container to the Go binary on a VPS.
---

The hub is the only part of EdgeFetch that faces the internet. It serves `/mcp`, the REST API,
the `/admin` console and OAuth 2.1, keeps per-host pacing and cooldowns, and hands work to
connected workers. Worker nodes never accept inbound connections.

Pick one place to run it. For the click-and-go versions, see [One-click deploys](/deploy/one-click/).

| Option | Runtime | Storage | Idle cost | Workers built in? |
|---|---|---|---|---|
| Cloudflare Workers | Thin TypeScript Worker on a hibernating Durable Object, with the Go engine as WebAssembly | Durable Object SQLite, optional R2, D1 and Workflows | $0 on the free plan | No. Cloudflare egress is a fallback only |
| All-in-one container | Go hub (`--mode=hub`) + Go worker + Chromium | Files and BM25 search under `/data` | Whatever the host charges | Yes |
| Go binary, `--mode=hub` | One static Go binary | Local disk (`EDGEFETCH_DATA_DIR`) | One small VPS | Add `,agent` to run both |

Earlier releases also had a portable Node and Deno hub (`hub/portable/`). It was removed in
v2.8.0: every self-hosted hub now runs the Go binary.

## Cloudflare Workers

```bash
git clone https://github.com/bartrumb/edgefetch.git
cd edgefetch/hub
npm ci
npx wrangler secret put CALLER_TOKEN       # >= 24 random chars (owner/CI API token)
npx wrangler secret put AGENT_TOKEN        # >= 24 random chars (outbound worker secret)
npx wrangler secret put VAULT_MASTER_KEY   # >= 24 random chars (AES-256-GCM MCP vault key)
npm run deploy
```

`npm run deploy` compiles the adapters and the Go WebAssembly engine, then deploys the
`production` environment in `hub/wrangler.toml`. That environment names an R2 bucket, two D1
databases and two Workflows: point them at resources in your own account first (or deploy the
storage-free top-level config with `npx wrangler deploy` and add bindings later). Instead of one
shared `AGENT_TOKEN`, you can set `AGENT_TOKENS` to a JSON map of one secret per node
(`{"site-1":"<secret-1>","site-2":"<secret-2>"}`).

The Durable Object hibernates between requests, and idle worker pings are answered by
Cloudflare's auto-response without waking it, so a quiet hub costs nothing. R2 (artifacts) and
two D1 databases (`META` for crawl metadata, multi-user accounts & agent runs via `hub/migrations/meta/*.sql`, and `SEARCH` for FTS5 full-text search) are optional bindings in
`hub/wrangler.toml`, as are the `CRAWL` and `INGEST` Workflows. `crawl` dispatches every page
through your worker nodes and uses Cloudflare egress only when no node is connected or nodes hit
`429`.

To enable multi-user **Sign in with GitHub** on `/admin` and `/oauth/authorize` (`SIGNUP_MODE=invite_only` by default), set `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_OWNER_LOGIN`, and `GITHUB_ALLOWED_USERS="alice,@your-org"`. Headless `CALLER_TOKEN` bearer auth continues to work alongside GitHub OAuth.

Forks can also enable automated Ed25519-verified upstream release syncing (`.github/workflows/upstream-sync.yml` with repository variable `ENABLE_UPSTREAM_AUTO_SYNC=true`) and automatic tag deploys (`.github/workflows/deploy-hub.yml`).

## All-in-one container

The simplest self-hosted setup: one image with the Go hub, a Go worker with headless Chromium,
and BM25 full-text search over files in `/data`. No Node.js, Redis or Postgres. Inside the
container the hub runs as UID `1000` and the worker and Chromium as `65532`.

```bash
git clone https://github.com/bartrumb/edgefetch.git && cd edgefetch
export CALLER_TOKEN="$(openssl rand -hex 24)" \
       AGENT_TOKEN="$(openssl rand -hex 24)" \
       VAULT_MASTER_KEY="$(openssl rand -hex 24)"
docker compose up --build -d
# open http://127.0.0.1:8787/admin and sign in with $CALLER_TOKEN
```

`docker-compose.yml` runs the hub and two separate worker containers (with the Chromium seccomp
profile), and binds to `127.0.0.1` only. Put TLS in front of it before you expose it, and set
`EDGEFETCH_TRUST_PROXY=1` only behind a trusted reverse proxy. The same image runs on Render
(`render.yaml`), Railway (`railway.json`) and Fly.io (`fly.toml`), where it starts its own worker.
Give it a persistent volume at `/data`.

## Go binary on a VPS

The Go binary can be the hub itself, serving `/agent/ws`, the REST API, `/fetch`, `/mcp` and
`/admin`:

```bash
EDGEFETCH_CALLER_TOKEN="<32-char-secret>" \
EDGEFETCH_AGENT_TOKEN="<32-char-secret>" \
  edgefetch --mode=hub --addr=0.0.0.0:8080
```

Use `--mode=hub,agent` to make one box both the hub and a worker, for example a mini PC on your
tailnet. Set `EDGEFETCH_DATA_DIR` to keep artifacts and search collections on disk.

## High availability

These layers stack, and none needs an external broker:

- **Several hubs per worker.** Give a worker `EDGEFETCH_HUB_URLS="wss://hub.example.com,wss://standby.example.com"`
  and it holds a connection to each, sharing one per-host politeness state.
- **Durable Object shards.** Set `HUB_SHARDS="global,standby"` on the Cloudflare hub and connect
  workers to `?shard=global` and `?shard=standby`.
- **Client failover.** The TypeScript and Python SDKs take a list of `baseUrls` and move to the
  next hub on network errors or `502`, `503` and `504`.

## Tracing

The hub and workers export OpenTelemetry over OTLP/HTTP and pass W3C `traceparent` across the
WebSocket, so the hub's dispatch and the worker's DNS, connect, TLS and first-byte timings show
up as one trace in Honeycomb, Grafana Tempo, Axiom, SigNoz or Jaeger. On Cloudflare, the same spans
also appear in Workers native tracing.

```bash
OTEL_EXPORTER_OTLP_ENDPOINT="https://api.honeycomb.io"
OTEL_EXPORTER_OTLP_HEADERS="x-honeycomb-team=<YOUR_API_KEY>"
OTEL_SERVICE_NAME="edgefetch-hub"
```

See also [Troubleshooting and traces](/guides/troubleshooting/).
