---
title: Troubleshooting
description: Common problems with pages, rendering, nodes and tokens, and how to collect a trace or a bug report.
---

## A page is empty or incomplete

Try `--render`, or `renderMode: "always"` through a hub. If that helps, the page builds its content with JavaScript.
`edgefetch doctor` shows whether a browser was found.

In Docker, rendering needs the [seccomp profile](/guides/workers/#docker). On Linux, EdgeFetch does not start a browser
that has no sandbox unless you set `EDGEFETCH_ALLOW_NO_SANDBOX=1`.

## The result says blocked

| Reason | Meaning |
|---|---|
| `robots` | `robots.txt` disallows the path |
| `robots_unreachable` | `/robots.txt` returned HTTP `429`, `5xx`, or failed mid-stream while reading the body. EdgeFetch caches the refusal for 60 seconds (pre-header timeouts and network errors allow the page and re-check after 60 seconds). |
| `content-signal` | The site sends `Content-Signal: ai-input=no` |
| `challenge` | The site showed a CAPTCHA or bot check |

EdgeFetch stops there by design. Look for an API or a feed, or ask the site. If the site is yours, see
[who can skip robots.txt](/concepts/politeness/#who-can-skip-robotstxt).

## 503 no_agents

The Cloudflare hub has no connected node on version `2.9.4` or later, and it does not fetch pages itself. Look for
`agent_startup` in the node's log. The hub address must start with `https://` or `wss://`. For a hub on the same machine, `EDGEFETCH_ALLOW_INSECURE_HUB=1`
allows `http://localhost`; on a Docker network,
`EDGEFETCH_ALLOW_INSECURE_DOCKER_HUB=1` allows `http://` to `hub`, `edgefetch-hub`, `edgefetch`, `host.docker.internal` or
the name in `EDGEFETCH_INSECURE_HUB_HOST`.

## A node gets 401

The token is wrong or belongs to another site ID. On the Cloudflare hub, set `EDGEFETCH_AGENT_AUTH_LOG=1`, and the Worker
logs the reason:

| Reason | Meaning |
|---|---|
| `unknown_token` | No token in `AGENT_TOKENS` or the dashboard matches |
| `site_mismatch` | The token belongs to another site ID |
| `shared_token_site_reserved` | The node sent the shared `AGENT_TOKEN`, but this site ID has its own token |
| `no_token` | The node sent no token |
| `secrets_malformed` | `AGENT_TOKENS` is not a JSON object |

## A request gets 401

On the Cloudflare hub, a `401` from `/v1/*` has a `reason`: `missing_token`, `token_rejected`, or `grant_revoked` for an
OAuth grant that was withdrawn.

## An MCP client refuses a URL with `PERMISSION_DENIED`

Some hosted MCP clients (for example, Gemini's web MCP wrapper) run an upstream URL preflight before sending the tool call
to EdgeFetch and reject certain script or `.js` asset URLs with `PERMISSION_DENIED`. You can distinguish this from an
EdgeFetch policy block because the response has no EdgeFetch `blocked` reason (`robots`, `challenge`) or `outcome` field
(`blocked`, `dns_not_found`) and no call is recorded in your hub's `/admin` activity log. When that happens, read the parent
HTML page with `scrape` or run the local `edgefetch` CLI/MCP server directly.

## A call is slow

Results from the Cloudflare hub contain `stageTimingsMs`. `hostQueueMs` is the wait behind other calls to the same site,
and `nodeQueueMs` the wait for a free node. If both are small, the time was spent at the site.

## search finds nothing

`search` needs a [provider key](/reference/api-keys/) or your own SearXNG. Without one, only searches within one site,
Wikipedia and your own collections work.

## An adapter returns nothing

```bash
edgefetch adapter-where <url>                       # which adapter handles the URL, and why
edgefetch scrape --adapter-diagnostics <url>        # log an adapter that refused the page
```

## See a trace

This prints the OpenTelemetry spans of one request on stderr, without a collector:

```bash
EDGEFETCH_OTEL_STDOUT=1 edgefetch scrape https://example.com
```

To send traces from a hub or node to a collector, see [Run a hub](/guides/deploy-hub/#traces).

## Report a bug

```bash
edgefetch bug-report https://example.com/page
edgefetch bug-report --render https://example.com/page
```

This prints the version, platform, which settings are present (not their values) and a trace of the request. Query
strings and credentials are removed from the URL. Read the output before you paste it into an
[issue](https://github.com/bartrumb/edgefetch/issues/new?template=bug_report.yml).

## Telemetry

Error reports are off. They are sent only if you set `EDGEFETCH_DEV_TELEMETRY=1` or agree in `init` or `/admin`. A report
contains the version, platform, mode, adapter name, HTTP status and kind of error, and no URL, host name or page content.
`DO_NOT_TRACK=1` overrides the setting.
