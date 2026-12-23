---
title: Quick start
description: Read a page from the command line, connect an AI agent, or run a hub with Docker.
---

## Read a page

```bash
brew install bartrumb/tap/edgefetch
edgefetch scrape https://go.dev/doc/effective_go
```

Without Homebrew, see [Install](/start/install/). The page is printed as Markdown. These commands cover most uses:

```bash
edgefetch scrape --json --query="channels" https://go.dev/doc/effective_go   # JSON, only the passages that match
edgefetch scrape --render https://example.com                                # load the page in a browser first
edgefetch map --search=tutorial https://go.dev                               # list a site's URLs
edgefetch crawl --limit=20 --out=./pages https://go.dev/doc/                 # save pages as files
edgefetch doctor                                                             # what works on this machine
```

A flag's value goes after `=` or a space. `edgefetch help` lists all commands and flags.

Pages that need JavaScript are rendered with the Chrome, Edge, Brave or Chromium you already have, in a temporary profile.
`--browser=` picks another one, such as Opera or Vivaldi.

## Connect an AI agent

```bash
edgefetch init --dry-run    # show the changes
edgefetch init
```

This adds EdgeFetch to Claude Desktop and Cursor, and to Claude Code, Windsurf, Gemini CLI and Codex if it finds them.
Restart the client afterwards. [Connect an MCP client](/start/mcp-clients/) covers other clients.

## Run a hub

A hub adds search, crawling into collections, an HTTP API, a remote MCP endpoint and an admin page. With Docker:

```bash
git clone https://github.com/bartrumb/edgefetch.git && cd edgefetch
export CALLER_TOKEN="$(openssl rand -hex 24)" AGENT_TOKEN="$(openssl rand -hex 24)"
docker compose up --build -d
```

This starts a hub and two nodes with Chromium. Open `http://127.0.0.1:8787/admin` and sign in with `$CALLER_TOKEN`. The
hub listens on this machine only.

```bash
curl -s http://127.0.0.1:8787/v1/scrape \
  -H "Authorization: Bearer $CALLER_TOKEN" -H 'Content-Type: application/json' \
  -d '{"url":"https://example.com"}'
```

Next: [run a hub elsewhere](/guides/deploy-hub/), [add nodes](/guides/workers/), or see the
[MCP tools](/reference/tools/).
