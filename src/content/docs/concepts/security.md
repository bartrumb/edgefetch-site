---
title: Security model
description: Dial-time SSRF protection, Direct Pipe CDP sandboxing, per-user AES-256-GCM MCP vault, signed releases and vulnerability reporting.
---

EdgeFetch fetches URLs and federated tool outputs on behalf of AI agents, which makes every target URL and remote response untrusted input.

## SSRF protection at dial time

- Target URLs must use `https`, have a multi-label DNS host, and contain no IP literals, `localhost`
  or `user:pass@`.
- The resolved IP is checked **inside the dialer, right before `connect()`**. This blocks
  DNS-rebinding tricks where a name resolves to a public IP at check time and a private one at
  connect time.
- Blocked ranges include loopback, RFC 1918, CGNAT and Tailscale (`100.64.0.0/10`), link-local
  and cloud metadata (`169.254.0.0/16`), ULA, and IPv6 transition prefixes.
- **Redirect & post-navigation `robots.txt` checks:** HTTP redirects are followed manually, up to 5 hops, re-checking `robots.txt`, `Content-Signal`, and dial-time IP rules on every hop. In Headless Chromium (`scrape` and multi-step `interact`), `robots.txt` is checked before navigation and **re-checked against the final post-action URL** (for example, halting if an action submits a search form to a `Disallow` path such as `/wiki/Special:Search`).

## Direct Pipe CDP, browser sandboxing & VLAN guidance

- **Zero listening browser ports:** Headless Chromium communicates with the Go worker strictly over anonymous OS pipes (**Direct Pipe CDP**, `--remote-debugging-pipe` on Linux, macOS, and Windows via `CreateProcessW` FD 3/4 inheritance + Job Object kill-on-close) — Chromium opens **zero** TCP debugging sockets.
- **OS process sandbox (`browserSandbox: "on" | "off"`):** On Windows, macOS, and Docker containers running [`deploy/seccomp/chromium-sandbox.json`](https://github.com/bartrumb/edgefetch/blob/main/deploy/seccomp/chromium-sandbox.json), Headless Chromium runs with its **native OS process sandbox enabled** (`browserSandbox: "on"`). On **Home Assistant OS**, Supervisor container policies block nested Linux user namespaces (`CLONE_NEWUSER`), so the add-on defaults to `allow_no_sandbox_browser: false` (fail-closed, no `browser-v1`). When an operator explicitly opts in via `allow_no_sandbox_browser: true`, Chromium launches with `--no-sandbox` inside the add-on container and transparently reports `browserSandbox: "off"` in `list_agents` while **outer container and network confinement remain enforced** (AppArmor `enforce` profile, non-root `65532:65532`, `PR_SET_NO_NEW_PRIVS=1`, `PR_SET_DUMPABLE=0`, Direct Pipe CDP, and the loopback SSRF `CONNECT` proxy). On other Linux hosts where the sandbox can't start, rendering fails closed unless the operator sets `EDGEFETCH_ALLOW_NO_SANDBOX=1`. Setting `EDGEFETCH_REQUIRE_BROWSER_SANDBOX=1` unconditionally forbids `--no-sandbox`.
- **Subresource proxy, WebRTC guard & initiator-proven headers:** Every browser subresource is forced through an in-process SSRF-checked loopback proxy (`--host-resolver-rules="MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"`, `--webrtc-ip-handling-policy=disable_non_proxied_udp`). Caller custom headers are attached via CDP `Fetch.requestPaused` strictly to the initiator-proven initial navigation request and never leak to subresources or cross-origin redirects.
- **Home network isolation:** Place home `browser-v1` / `pdf-v1` nodes on an **isolated VLAN or guest network** (and a standard non-admin account on Windows). Child processes run with a scrubbed environment, `O_NOFOLLOW`-verified `/data` permissions, and `PR_SET_DUMPABLE=0`.

## Multi-user isolation & `AES-256-GCM` MCP vault

- **Per-user tenant boundaries:** On multi-user hubs using GitHub OAuth (`SIGNUP_MODE=invite_only` default), OAuth grants, `/v1/interact` session HMACs, `/v1/agent` runs, search collections, and private R2 cache objects are bound to `user_id`.
- **Encrypted credential vault:** Downstream MCP server tokens and headers, per-user API keys, and provider keys set in `/admin` require `VAULT_MASTER_KEY` (`>= 24` chars, fail-closed). Each secret is sealed with `HKDF-SHA256` + `AES-256-GCM`, and its AAD binds it to where it belongs (for an MCP connector: the user, the server's origin and the stored server row; for an API key: the user and the provider), so a sealed value can't be replayed onto another user or server. Decrypted secrets are write-only, never returned to `/admin` (which shows only fingerprints), and never forwarded across cross-origin redirects. Bootstrap secrets such as `CALLER_TOKEN` and `VAULT_MASTER_KEY` can't be overridden from `/admin`.
- **Keys stay with their vendor:** API keys injected into official-API requests are redacted from the upstream response body (raw, URL-encoded and form-encoded) before it reaches the caller or the cache. Virtual OAuth MCPs (Strava, Trailforks and Garmin) always call the vendor's own API base, never a user-supplied URL, so a vaulted token can only reach that vendor. Stored key hints never reveal the last 4 characters of keys shorter than 16 characters.
- **Shared MCP servers:** An owner can share a connected MCP server with everyone or with named users. Members see its name and tools, never its URL or credentials.
- **Access policy:** Global and per-user allow and deny rules cover MCP tools and `/v1` routes (including the `/v2` and compat aliases). Owners bypass tool and route policy so the hub can't be locked out; members fail closed if the policy store is unavailable.
- **Token scopes and rotation:** `search` with a `crawl:read` token only reads stored collections and search providers; options that fetch caller-chosen sites need `crawl:fetch`. An optional `CALLER_TOKEN_PREVIOUS` is accepted during a caller-token rotation, and every use is logged. `/v1/*` 401 responses say why (`missing_token`, `token_rejected` or `grant_revoked`), and rejections are logged with a short token-hash fingerprint, never the token.
- **Untrusted MCP servers:** Remote MCP tool lists and responses are sanitized, schemas are capped at 16 KiB (128 KiB for exact first-party preset origins), and closed-API or community-blocked MCP targets are refused up front.
- **Prompt-injection & Markdown defences:** Extracted Markdown syncs CommonMark fence state, neutralises bare URLs adjacent to code spans, strips bidi/zero-width smuggling characters, and runs linear-time prompt-injection scanning across web pages and federated MCP responses.

## Least privilege & supply chain

- Containers run as non-root `65532:65532` with `no-new-privileges` and an AppArmor profile in the Home Assistant add-on. The all-in-one container runs the Go hub as UID `1000` and the worker and Chromium as `65532`.
- **Small, audited dependency surface:** The Go module keeps strictly **1 external dependency** (`github.com/coder/websocket`, zero transitive dependencies). Site adapters carry zero dynamic or user-supplied scripting: every adapter is a checked YAML manifest (`compiled.json`) executed either by the bounded linear-time YAML DSL or by compiled-in Go formatters. The Cloudflare hub has two runtime npm packages (`jose` and `oauth4webapi`) and runs EdgeFetch's own parsing, sanitizing and vault logic as Go compiled to WebAssembly.
- Releases are signed with Ed25519 in a human-gated GitHub `release` environment and attested with GitHub SLSA build provenance; `edgefetch update` verifies Ed25519 + SHA-256 before replacing binaries. See [Verify a release](/guides/verify-release/).

## Reporting a vulnerability

Please report privately through
[GitHub Security Advisories](https://github.com/bartrumb/edgefetch/security/advisories/new),
not in a public issue. The full threat model is in
[SECURITY.md](https://github.com/bartrumb/edgefetch/blob/main/SECURITY.md).
