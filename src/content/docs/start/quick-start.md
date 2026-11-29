---
title: Quick start
description: Get EdgeFetch answering your AI agent's web requests in a few minutes.
---

There are two ways to start. Pick the one that matches what you want.

| You want… | Use |
|---|---|
| Your desktop agent (Claude Code, Claude Desktop, Cursor…) to read the web | **Local binary over `stdio`**: no server, no ports |
| A shared hub with an admin console, worker nodes and search | **Docker hub**: one container, no cloud account |

## Option 1: Local binary for your MCP client

```bash
brew install bartrumb/tap/edgefetch
# or with Go 1.26+: go install github.com/bartrumb/edgefetch/v2/cmd/edgefetch@latest
edgefetch init
edgefetch doctor
```

No Go toolchain? Download a release archive for your OS from
[GitHub Releases](https://github.com/bartrumb/edgefetch/releases/latest) instead.

Then register it with your MCP client:

```bash
edgefetch install-mcp
```

This always writes a `stdio` server entry for Claude Desktop and Cursor, and also for Claude Code,
Windsurf, Gemini CLI and Codex when it finds them installed. `edgefetch init` does the same thing.
For other clients, see [Connect an MCP client](/start/mcp-clients/).

Try a scrape from the terminal:

```bash
edgefetch scrape https://go.dev/doc/effective_go
edgefetch scrape --json --query="concurrency" https://go.dev/doc/effective_go
```

On the desktop, EdgeFetch uses the Chrome, Edge or Brave you already have installed to render
JavaScript pages. It doesn't download its own browser.

## Option 2: Full hub in Docker

```bash
git clone https://github.com/bartrumb/edgefetch.git
cd edgefetch
export CALLER_TOKEN="$(openssl rand -hex 24)"
export AGENT_TOKEN="$(openssl rand -hex 24)"
docker compose up --build -d
```

Compose refuses to start until both tokens are set. Open `http://127.0.0.1:8787/admin` and sign
in with your `CALLER_TOKEN`. `docker-compose.yml` binds the hub to `127.0.0.1:8787` only, so it
is not exposed to your LAN unless you put it behind a TLS reverse proxy.

The stack is the pure-Go hub (`/admin`, `/mcp`, BM25 search collections and artifacts under
`/data`) plus two worker containers, `local-node-1` and `local-node-2`, each with headless
Chromium and Poppler. It needs no cloud account, no Node.js, no Redis and no Postgres.

## Next steps

- [Deploy a hub](/guides/deploy-hub/) on Cloudflare Workers, a VPS or a single container.
- Run a worker on [Home Assistant OS](/start/install/#home-assistant-os) or in Docker.
- [Add worker nodes](/guides/workers/) at home, without opening ports.
- Read the [MCP tools reference](/reference/tools/).
