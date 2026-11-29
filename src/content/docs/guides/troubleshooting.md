---
title: Troubleshooting & OpenTelemetry traces
description: Capture sanitized OpenTelemetry traces and diagnostic bundles without leaking tokens.
---

EdgeFetch emits vendor-agnostic W3C `traceparent` headers and OpenTelemetry OTLP/HTTP JSON spans across both the Go worker/CLI and the TypeScript hub.

## One-command diagnostic bundle (`edgefetch bug-report`)

When filing a [GitHub bug report](https://github.com/bartrumb/edgefetch/issues/new?template=bug_report.yml), run:

```bash
# HTTP/2 + SSR extraction trace
edgefetch bug-report https://example.com/docs/page

# Headless Chromium render trace
edgefetch bug-report --render https://example.com/spa-page
```

`edgefetch bug-report` prints a ready-to-paste Markdown block containing:

- OS, CPU architecture, Go runtime, and detected capabilities (`browser-v1`, `pdf-v1`)
- Boolean-only configuration presence (`set (redacted)` vs `unset` — **never** secret values)
- Sanitized URL (credentials, query strings, and `#fragments` stripped)
- W3C `traceparent` + collapsible OTLP/JSON span (`dnsMs`, `connectMs`, `tlsMs`, `ttfbMs`, `robotsMs`, HTTP protocol, WAF vendor, and Markdown length)

## Print OTLP spans locally without a collector

Set `EDGEFETCH_OTEL_STDOUT=1` (or `OTEL_EXPORTER_OTLP_ENDPOINT=stdout`) to write OTLP/JSON span batches to `stderr`:

```bash
EDGEFETCH_OTEL_STDOUT=1 edgefetch scrape https://example.com/docs/page
```

## Export to Grafana Tempo, Jaeger or Honeycomb

Set standard OpenTelemetry environment variables on your hub or worker nodes:

```bash
OTEL_EXPORTER_OTLP_ENDPOINT="https://otel.example.com"
OTEL_EXPORTER_OTLP_HEADERS="Authorization=Bearer%20<your-ingest-token>"
OTEL_SERVICE_NAME="edgefetch"
```

## Cloudflare native tracing

On the Cloudflare hub, EdgeFetch's own spans (search providers, the search cache, the agent router,
MCP federation, dispatch and the rest) are also re-emitted into Workers native tracing, so they
show up in the Cloudflare dashboard even without an OTLP endpoint. They follow the same sampling
rules as OTLP and are capped at 128 per request. Native spans start when they are emitted, so read
the real timing from the `edgefetch.span.start_ms` and `edgefetch.span.duration_ms` attributes.
Set `EDGEFETCH_CF_NATIVE_SPANS=off` to turn this off.

## Slow calls: queueing or a slow site?

Fetch-backed tool results report where the time went:

- `stageTimingsMs.hostQueueMs`: time spent waiting behind other calls to the same origin (pacing).
- `stageTimingsMs.nodeQueueMs`: time spent waiting for the chosen worker node to free up.

The `edgefetch.dispatch` span carries the same values as `edgefetch.queue.host_ms` and
`edgefetch.queue.node_ms`. If both are small, the time was spent at the site itself.

## Auth failures

On the Cloudflare hub, a `401` from `/v1/*` keeps `error: "unauthorized"` and adds a `reason`:

| `reason` | Meaning |
|---|---|
| `missing_token` | No bearer token was sent |
| `token_rejected` | The token didn't match any accepted token |
| `grant_revoked` | The OAuth grant behind the token was revoked |

Each `token_rejected` or `grant_revoked` also logs a `caller_auth_rejected` line with the path and a
10-character token-hash fingerprint (`tokenFp`), never the token itself. During a caller-token
rotation, uses of `CALLER_TOKEN_PREVIOUS` are logged as `caller_token_previous_used`, so you can see
when it is safe to remove.

MCP `tools/call` also warns about arguments a tool doesn't declare: the call still runs, and the
result suggests the closest valid name.

## Opt-in structural error telemetry (default OFF)

Unattended EdgeFetch installs send **zero** telemetry (`EDGEFETCH_DEV_TELEMETRY` defaults to `off` across the Go binary, containers, Home Assistant OS add-on, and Hub).

If you want to help catch broken site adapters and new WAF regressions, hub owners can opt in from `/admin` (or during interactive `edgefetch init`, or via `EDGEFETCH_DEV_TELEMETRY=1`). When enabled:

- Reports go to `https://telemetry.edgefetch.dev/v1/dev-errors`, at most 8 events per request.
- Only failed (`ERROR`) or WAF/adapter-failure spans are reported, scrubbed to **11 fixed structural fields**: `schemaVersion`, `version`, `runtime`, `os`, `arch`, `mode`, `spanName`, `adapterId`, `wafVendor`, `httpStatus`, and `errorClass`.
- **Zero** URLs, hostnames, paths, query strings, page content, stack messages, or tokens are ever transmitted.
- Setting `DO_NOT_TRACK=1` acts as an unconditional hard override that disables error telemetry even if opted in elsewhere.
