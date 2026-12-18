---
title: Connect an MCP client
description: Use EdgeFetch from Claude Code, Claude Desktop, Cursor, Codex and other MCP clients.
---

There are two ways to connect. A local server runs on your machine, needs no account and has five tools. A hub serves
the full set over HTTP.

## Local server

```bash
edgefetch init --dry-run       # show the changes
edgefetch init                 # make them
edgefetch init --agent=codex   # one client only
```

`--agent` takes `claude-desktop`, `cursor`, `claude-code`, `windsurf`, `gemini`, `codex` or `all`. Without it, `init`
changes Claude Desktop, Cursor and any of the others it finds. It keeps a `.bak` copy of each file and leaves your other
servers alone. `--config=<file>` names another file. Restart the client afterwards.

:::caution
`--dry-run` prints each configuration file in full, including keys you stored there for other servers. Do not paste its
output into an issue.
:::

In a terminal, `init` asks once whether to send anonymous error reports. The default is no.

To add it to Claude Code by hand:

```bash
claude mcp add edgefetch -- edgefetch mcp
```

For any other client, add this to its MCP configuration:

```json
{ "mcpServers": { "edgefetch": { "command": "edgefetch", "args": ["mcp"] } } }
```

The client starts `edgefetch mcp` itself, and nothing listens on a port. The tools are `scrape`, `map`, `fetch_url`,
`fetch_batch` and `doctor`.

With Docker instead of a binary, use this command:

```bash
docker run -i --rm ghcr.io/bartrumb/edgefetch-agent:{{version}} mcp
```

The [MCP Registry](https://registry.modelcontextprotocol.io/v0/servers?search=edgefetch) entry
`io.github.bartrumb/edgefetch` runs the same image.

## Hub

A [hub](/guides/deploy-hub/) serves MCP at `/mcp`:

```bash
claude mcp add --transport http edgefetch https://<your-hub>/mcp
```

The client opens your browser, where you sign in with the caller token and approve access. A client that cannot do OAuth
can send `Authorization: Bearer <token>` with the caller token or `MCP_TOKEN`.

OAuth clients may only return to a `localhost` address unless you list other hosts in `OAUTH_REDIRECT_ALLOWLIST`.

The Cloudflare hub has {{cloudflareTools}} tools and the Go hub has {{goTools}}. See [MCP tools](/reference/tools/).
