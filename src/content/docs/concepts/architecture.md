---
title: Architecture
description: What the command line, the hub and the nodes do, and what happens to one request.
---

EdgeFetch is one Go program with several roles.

- On its own it is a command-line tool and a local MCP server. It needs no hub.
- A hub takes requests over HTTP and MCP, keeps the stored pages and the users, and hands the fetching to nodes.
- A node fetches pages, renders them when needed, and turns them into Markdown or JSON. It connects out to the hub over a
  WebSocket, so it needs no open port.

```
 Claude Code, Cursor, scripts ── HTTP or MCP ──▶  hub  ◀── WebSocket, outbound ── node at home
                                                       ◀── WebSocket, outbound ── node on a server
```

There is a second hub for Cloudflare Workers. It is a thin TypeScript layer around the same Go code, compiled to
WebAssembly, so both hubs convert a page the same way. It does not fetch pages. Only nodes do that. The Cloudflare hub
itself calls the services you connect: search providers, language models, MCP servers, and official APIs used by
`company` and `catalog`.

## One request

1. An agent calls `scrape` with a URL.
2. The hub returns a stored copy if it has a fresh one.
3. If an [adapter](/adapters/) knows the site, it turns the page URL into a request to the site's API or feed.
4. The hub picks a node. One host stays with one node for a while, so the site sees one address.
5. The node checks `robots.txt`, waits for its turn, looks up the name, and connects only if the address is public. Each
   redirect goes through the same steps.
6. If the page needs JavaScript, a node with Chromium renders it.
7. The content is cleaned and converted to Markdown. A long result is stored, and the answer has an `artifactId` to read
   the rest with.

If no node is available, the Go hub fetches the page itself unless you turned that off. The Cloudflare hub answers
`503 no_agents`.

## Limits

| Limit | Value |
|---|---|
| Jobs on one node | 1 to 4, never two for one site |
| Calls to one host at once, all nodes of a Cloudflare hub | 5 |
| Response body | 8 MiB by default, 16 MiB at most |
| PDF | 64 MiB by default |

## More

[docs/INTERNALS.md](https://github.com/bartrumb/edgefetch/blob/main/docs/INTERNALS.md) explains the code, and
[docs/PROTOCOL.md](https://github.com/bartrumb/edgefetch/blob/main/docs/PROTOCOL.md) the messages between hub and node.
