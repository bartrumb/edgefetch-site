---
title: Security
description: What EdgeFetch protects against when an agent picks the URLs, and what it leaves to you.
---

An agent or a web page chooses the addresses EdgeFetch fetches, and strangers write the pages. EdgeFetch treats both as
hostile.

## Your network

Only `https` addresses with a public host name are fetched. The resolved address is checked at the moment of connecting,
after DNS, for each redirect too. Private ranges, loopback, carrier-grade NAT (so also Tailscale), link-local addresses
and cloud metadata are refused. A name that points to a public address first and to your router later does not get
through.

A page in the browser is held to the same rule: Chromium has no DNS of its own, and all its traffic goes through a local
proxy that checks the address.

Two settings weaken this, and both are off. `--allow-private` opens your local network for a node you run.
With a `socks5h://` proxy, the proxy looks up the names, so EdgeFetch cannot check the address.

## The browser

Chromium runs in its own sandbox with a temporary profile, without your cookies or logins. If Linux does not allow the
sandbox, pages are not rendered unless you set `EDGEFETCH_ALLOW_NO_SANDBOX=1` or, in Home Assistant,
`allow_no_sandbox_browser`. EdgeFetch controls Chromium through a pipe and opens no debugging port.

## What reaches the model

Scripts, comments, hidden elements and invisible characters are removed, and raw HTML is escaped before the Markdown
leaves EdgeFetch. `checkPromptInjection` also flags text that looks like instructions to a model.

This lowers the risk and does not remove it. Visible text can still mislead a model. Do not give an agent that reads the
web the power to do something you cannot undo.

## Hubs and tokens

- A hub on any address other than loopback does not start without a token, unless you pass `--allow-unauthenticated`
  (`EDGEFETCH_ALLOW_UNAUTHENTICATED=1`). Use that only inside an isolated container network.
- Each node can have its own token, bound to its name. A hub accepts a result only for a job that node holds.
- Private results, collections and connected services are stored per user.
- Credentials for connected MCP servers and provider keys are encrypted with `VAULT_MASTER_KEY`. `/admin` shows only a
  fingerprint of them.
- OAuth refresh tokens change on each use. Using an old one ends the grant.

## Adapters and dependencies

Site adapters are YAML. They contain no code and never see your secrets. The Go program has one external dependency, and
the Cloudflare hub has two at run time. [Releases are signed](/guides/verify-release/).

## What robots.txt is not

`robots.txt` is a courtesy to sites, not a protection for you. [Who can skip it](/concepts/politeness/#who-can-skip-robotstxt)
is described with the politeness rules.

## Browser extension

The optional browser extension can act as a node. It sends no cookies, but a browser does not tell an extension which
address a name resolved to, so it cannot check for private addresses the way a node does. It also does not read
`robots.txt`.

## Report a vulnerability

Please do not open a public issue. Use the
[private form on GitHub](https://github.com/bartrumb/edgefetch/security/advisories/new) or write to
[bot@edgefetch.dev](mailto:bot@edgefetch.dev). The full threat model is in
[SECURITY.md](https://github.com/bartrumb/edgefetch/blob/main/SECURITY.md), and the bugs found so far are in the
[security log](https://github.com/bartrumb/edgefetch/blob/main/docs/SECURITY-LOG.md).
