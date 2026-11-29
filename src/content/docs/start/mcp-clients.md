---
title: Connect an MCP client
description: Use EdgeFetch from Claude Code, Claude Desktop, Cursor and other MCP clients.
---

EdgeFetch speaks the [Model Context Protocol](https://modelcontextprotocol.io) in two ways.

## Local `stdio` (recommended for one machine)

The client starts `edgefetch mcp` as a child process. Nothing listens on a port.

```bash
edgefetch install-mcp   # same as: edgefetch init
```

`install-mcp` always configures Claude Desktop and Cursor, and also Claude Code, Windsurf,
Gemini CLI and Codex when it finds their config. It backs up an existing config file to `.bak`
before changing it. Useful flags:

| Flag | Effect |
|---|---|
| `--dry-run` | Print the config it would write, change nothing |
| `--agent=<name>` | Configure one client only (for example `--agent=codex`), or `--agent=all` for all six |
| `--config=<path>` | Write to a config file you name (`.toml` paths use the Codex format) |

In an interactive terminal it asks once whether to share anonymous adapter and WAF error codes
(no URLs or content). The default is no; `--no-telemetry` skips the question and `DO_NOT_TRACK=1`
turns it off entirely.

The local server exposes five tools: `scrape`, `fetch_url`, `fetch_batch`, `map` and `doctor`.
The full tool set needs a hub (below).

For any other client, add a `stdio` server that runs `edgefetch` with the argument `mcp`. In the
common JSON format:

```json
{
  "mcpServers": {
    "edgefetch": {
      "command": "edgefetch",
      "args": ["mcp"]
    }
  }
}
```

For Claude Code:

```bash
claude mcp add edgefetch -- edgefetch mcp
```

For Codex, `install-mcp` writes a block like this to `~/.codex/config.toml`, with the full path
to the `edgefetch` binary:

```toml
[mcp_servers.edgefetch]
command = "/usr/local/bin/edgefetch"
args = ["mcp"]
```

## Remote hub over HTTP

A deployed hub serves MCP (Streamable HTTP) at `https://hub.example.com/mcp`, and also at the
site root. It uses OAuth 2.1 with `S256` PKCE and dynamic client registration, or a bearer token.
You approve a new client by pasting your `CALLER_TOKEN` once, or by **Sign in with GitHub** on
multi-user hubs. Dynamic client registration accepts loopback redirect URIs by default; allow
additional `https://` hosts with `OAUTH_REDIRECT_ALLOWLIST`.

For Claude Code:

```bash
claude mcp add --transport http edgefetch https://hub.example.com/mcp
```

On first connect, Claude Code registers itself and opens your browser to `/oauth/authorize`. No
raw bearer token is saved in `.claude.json` or your shell history.

The hub exposes 19 MCP tools; see the [tools reference](/reference/tools/). From `/admin`, each
signed-in user can also connect external MCP servers into their encrypted `AES-256-GCM` vault and
call them through `discover_mcps` and `query_mcp`. `discover_mcps` searches the Official MCP
Registry, Smithery and PulseMCP, and Glama when the hub has a `GLAMA_API_KEY`. A connected server can
be shared with everyone or with named users; credentials stay in the owner's vault, and members
never see the URL or keys.

## Container

The worker image can also run the `stdio` server:

```bash
docker run -i --rm ghcr.io/bartrumb/edgefetch-agent:2.8.30 mcp
```

This is the same command the Official MCP Registry entry (`io.github.bartrumb/edgefetch`) runs.
