---
title: Install
description: Release binaries, built-in self-updater, go install, container images and the Home Assistant add-on.
---

## Release binaries

Each [GitHub release](https://github.com/bartrumb/edgefetch/releases/latest) ships static
`CGO_ENABLED=0` builds:

| OS | Architectures |
|---|---|
| Linux | `amd64`, `arm64`, `arm`, `mipsle` (OpenWrt routers) |
| macOS | `amd64`, `arm64` |
| Windows | `amd64`, `arm64` |
| FreeBSD | `amd64`, `arm64` |

Every release includes `checksums.txt`, an Ed25519 signature over it, and SLSA build
provenance. See [Verify a release](/guides/verify-release/).

Once installed, upgrade in place at any time with Ed25519 + SHA-256 verification. Nothing updates
automatically; `--check` only reports whether a newer release exists:

```bash
edgefetch update --check
edgefetch update
```

## Homebrew (macOS & Linux)

Install from the official [`bartrumb/homebrew-tap`](https://github.com/bartrumb/homebrew-tap) (`arm64` and `amd64` on macOS and Linux, SHA-256 pinned to the signed GitHub release):

```bash
brew install bartrumb/tap/edgefetch
```

## go install

Requires Go 1.26 or later. Note the `/v2` in the module path:

```bash
go install github.com/bartrumb/edgefetch/v2/cmd/edgefetch@latest
```

## Official MCP Registry

EdgeFetch is published on the [Official MCP Registry](https://registry.modelcontextprotocol.io/v0/servers?search=edgefetch) as **`io.github.bartrumb/edgefetch`**.
The registry entry runs the worker image `ghcr.io/bartrumb/edgefetch-agent` over `stdio` with the
argument `mcp`.

## Container images

Images are multi-arch (`linux/amd64`, `linux/arm64`) and pull without logging in. Workers run as
non-root `65532:65532`.

| Image | What it is |
|---|---|
| `ghcr.io/bartrumb/edgefetch-agent:2.8.30` | Full worker: HTTP/2, headless Chromium, Poppler PDF |
| `ghcr.io/bartrumb/edgefetch-agent:2.8.30-lite` | Distroless worker (about 9 MB image, about 15 MiB of RAM), pure-Go PDF |
| `ghcr.io/bartrumb/edgefetch:2.8.30` | All-in-one: pure-Go hub + local worker with Chromium + BM25 search under `/data` |

In the all-in-one image the hub runs as `1000:1000` and the worker and Chromium as `65532:65532`.
Pin an explicit version tag such as `2.8.30` in production instead of `latest`.

To join a worker to an existing hub, the repository ships `compose.agent.yaml`:

```bash
export EDGEFETCH_HUB_URL=https://hub.example.com
export EDGEFETCH_AGENT_TOKEN="<your agent token>"
docker compose -f compose.agent.yaml up -d
```

It defaults to `EDGEFETCH_SITE_ID=node-1`, `EDGEFETCH_PAUSE_MS=1000` and
`EDGEFETCH_PAUSE_JITTER_MS=400`, and runs Chromium under `deploy/seccomp/chromium-sandbox.json`.

## Home Assistant OS

Add the repository with the button in the
[README](https://github.com/bartrumb/edgefetch#readme), install **EdgeFetch**, then set
`hub_url`, `agent_token` and `site_id` and start the add-on. It supports `amd64` and `aarch64`
and keeps Home Assistant Protection Mode on (no Supervisor or Home Assistant API access, no host
network).

| Option | Default |
|---|---|
| `site_id` | `site-ha-1` |
| `pause_ms` | `1000` (allowed range 1000 to 60000) |
| `pause_jitter_ms` | `400` (allowed range 0 to 30000) |
| `allowed_hosts` | empty |
| `robots_bypass_hosts` | empty |
| `allow_no_sandbox_browser` | `false` |

Installs that already saved older values keep them. Since v2.8.25 the defaults are 1000 / 400
(previously 3000 / 1500), so change `pause_ms` and `pause_jitter_ms` yourself to pick them up.

## Check your setup

```bash
edgefetch doctor
```

`doctor` checks the dial-time SSRF guard, the loopback `CONNECT` proxy for browser subresources,
the Chrome, Edge or Chromium binary, and `pdftotext`, and prints what it found.
