---
title: One-click deploys
description: The deploy buttons in the EdgeFetch repository, what each one creates, and what to set afterwards.
---

The README has a deploy button for each hosted platform. Every button starts from the same
public repository, so you can read exactly what gets deployed before you click.

| Button | Creates | Good for |
|---|---|---|
| [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/bartrumb/edgefetch/tree/main/hub) | The hub as a Cloudflare Worker with a hibernating Durable Object, running the Go engine as WebAssembly | A hub that costs $0 while idle |
| [![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/bartrumb/edgefetch) | The all-in-one container from `render.yaml`, with a disk at `/data` | One service with the Go hub, a worker and search together |
| [![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/new/github/bartrumb/edgefetch) | The all-in-one container from `railway.json` | Same as Render, on Railway |
| [![Add to Home Assistant](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fbartrumb%2Fedgefetch) | Adds the EdgeFetch add-on repository to Home Assistant OS | A worker node on the box you already run |

Fly.io has no button, but the repository includes `fly.toml`:

```bash
fly launch --copy-config
```

There is no Deno Deploy button any more: the portable Node and Deno hub was removed in v2.8.0.
Self-hosted hubs run the Go binary (`edgefetch --mode=hub`), which is what the all-in-one
container uses.

## After you click

1. **Set two secrets.** `CALLER_TOKEN` is what your agents and the `/admin` console use.
   `AGENT_TOKEN` is what worker nodes use to connect. Use long random values (at least 24
   characters), for example `openssl rand -hex 24`. You can give each node its own secret instead,
   with `AGENT_TOKENS` as a JSON map (`{"site-1":"<secret-1>","site-2":"<secret-2>"}`).
   The Render blueprint generates both values for you.
2. **Open `/admin`** on your new hub and sign in with the caller token.
3. **Connect your agent** to `https://<your-hub>/mcp`. See
   [Connect an MCP client](/start/mcp-clients/).
4. **Add a worker** if your hub has none built in. See [Add worker nodes](/guides/workers/).

On Cloudflare, a hub with no workers still fetches through Cloudflare's own network, but adding
a worker at home gives you your own IP address and a headless browser for JavaScript pages.

## Optional features to switch on

All of these are off until you configure them:

| Feature | What to set |
|---|---|
| Encrypted MCP Registry vault, shared MCP servers and admin-managed provider keys (`/admin`) | `VAULT_MASTER_KEY` (`>= 24` random chars, e.g. `openssl rand -hex 32`) |
| Multi-user Sign in with GitHub | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_OWNER_LOGIN`, and `GITHUB_ALLOWED_USERS="alice,@my-org"` (`SIGNUP_MODE=invite_only` default) |
| Caller-token rotation | `CALLER_TOKEN_PREVIOUS`, accepted alongside `CALLER_TOKEN` until you remove it |
| Web search | `SERPER_API_KEY`, `BRAVE_API_KEY` or `TAVILY_API_KEY`, or `SEARXNG_URL` for a free self-hosted option. With both Serper and Brave set, direct searches fuse both rankings (`SEARCH_DEFAULT_MODE=waterfall` restores the waterfall) |
| Glama results in `discover_mcps` | `GLAMA_API_KEY` (without it Glama is skipped) |
| The `agent` tool (bring your own LLM) | A provider key such as `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `OPENROUTER_API_KEY` or `GEMINI_API_KEY`; `EDGEFETCH_LLM_MODEL` overrides the default model |
| Headquarters details in `company` | `GOOGLE_MAPS_API_KEY`, or a connected Google Maps MCP |
| Stored artifacts and crawl history | The `ARTIFACTS` R2 bucket and `META` D1 database in `hub/wrangler.toml` (migrations in `hub/migrations/meta/`) |
| Full-text search over what you've collected | The `SEARCH` D1 database |
| Background crawls and ingestion | The `CRAWL` and `INGEST` Workflows in `hub/wrangler.toml` |
| Signed requests (Web Bot Auth) | `BOT_SIGNING_PRIVATE_KEY`, from `edgefetch keygen-bot-auth` |
| Tracing | `OTEL_EXPORTER_OTLP_ENDPOINT` and `OTEL_EXPORTER_OTLP_HEADERS` |
| Heavy single-page apps | `CRAWL4AI_API_URL`, or `FIRECRAWL_API_URL` and `FIRECRAWL_API_KEY`, as a fallback after robots.txt passes |

Provider keys (search, LLM, Maps, Glama) can also be set, rotated and cleared in `/admin` once
`VAULT_MASTER_KEY` is configured. `/admin` shows secret values only as fingerprints, and
bootstrap secrets such as `CALLER_TOKEN`, `AGENT_TOKEN` and `VAULT_MASTER_KEY` stay deploy-only.
