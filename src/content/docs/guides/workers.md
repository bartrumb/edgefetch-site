---
title: Run nodes
description: Connect nodes to your hub with Docker, the binary, Home Assistant or Kubernetes, and sign their requests.
---

Nodes fetch and render pages. A node connects out to the hub over TLS and waits for work, so it needs no open port and
works behind a home router or carrier-grade NAT.

Every node needs three settings:

| Setting | Meaning |
|---|---|
| `EDGEFETCH_HUB_URL` | The hub's address, with `https://` |
| `EDGEFETCH_AGENT_TOKEN` | The token for this node |
| `EDGEFETCH_SITE_ID` | A name you choose, different for each node: lowercase letters, digits, `-` and `_`, at most 32 characters |

## Docker

```bash
curl -O https://raw.githubusercontent.com/bartrumb/edgefetch/v{{version}}/deploy/seccomp/chromium-sandbox.json
docker run -d --name edgefetch-agent --restart unless-stopped \
  --security-opt seccomp=./chromium-sandbox.json --security-opt no-new-privileges:true \
  -e EDGEFETCH_HUB_URL=https://<your-hub> \
  -e EDGEFETCH_AGENT_TOKEN=<node token> \
  -e EDGEFETCH_SITE_ID=home-1 \
  ghcr.io/bartrumb/edgefetch-agent:{{version}}
```

Chromium runs in its own sandbox, which needs the seccomp profile. Without the profile, the node runs but does not render
pages. `compose.agent.yaml` in the repository does the same as this command.

The `lite` image has no browser and is much smaller. Name the mode when you start it:

```bash
docker run -d --name edgefetch-lite --restart unless-stopped --read-only \
  -e EDGEFETCH_HUB_URL=https://<your-hub> \
  -e EDGEFETCH_AGENT_TOKEN=<node token> \
  -e EDGEFETCH_SITE_ID=lite-1 \
  ghcr.io/bartrumb/edgefetch-agent:{{version}}-lite --mode=agent
```

## The binary

```bash
EDGEFETCH_HUB_URL=https://<your-hub> EDGEFETCH_AGENT_TOKEN=... EDGEFETCH_SITE_ID=desk-1 edgefetch --mode=agent
```

It renders with the Chromium browser it finds on the machine. Without one, it fetches pages but does not render them.

## Home Assistant

Install the add-on and fill in `hub_url`, `agent_token` and `site_id`. See
[Home Assistant](/guides/home-assistant/#the-add-on).

## Kubernetes

[`deploy/k8s/agent-deployment.yaml`](https://github.com/bartrumb/edgefetch/blob/v{{version}}/deploy/k8s/agent-deployment.yaml)
runs two nodes and a network policy that blocks private addresses. Create the secret `edgefetch-agent-secret` with the
keys `hub-url` and `agent-token`, and check the image tag before you apply it. Each pod uses its name as site ID, so it
needs the shared `AGENT_TOKEN`.

## Settings you may want

| Setting | Default | Meaning |
|---|---|---|
| `EDGEFETCH_MAX_JOBS` | 3, or fewer with little memory | Jobs at the same time, 1 to 4. Two jobs never run for one site, and one slot is kept free of rendering. |
| `EDGEFETCH_PAUSE_MS` | 1000 | Shortest delay between requests to one host, 1000 to 60000 ms |
| `EDGEFETCH_PAUSE_JITTER_MS` | 400 | Random extra delay, up to 30000 ms |
| `EDGEFETCH_ALLOWED_HOSTS` | all public hosts | Fetch only from these domains and their subdomains |
| `EDGEFETCH_ROBOTS_BYPASS_HOSTS` | none | Your own sites, where [`robots.txt` may be skipped](/concepts/politeness/#who-can-skip-robotstxt) |
| `EDGEFETCH_USER_AGENT` | `EdgeFetch (bot@edgefetch.dev)` | How the node names itself. Put your own contact address here. |
| `EDGEFETCH_PROXY_URL` | none | A SOCKS5 proxy for site traffic |
| `EDGEFETCH_HUB_URLS` | none | Several hubs, separated by commas. They share the node's delays. |
| `PDF_OCR_URL`, `PDF_OCR_TOKEN` | none | An OCR service for scanned PDFs |
| `FIRECRAWL_API_URL`, `FIRECRAWL_API_KEY`, `CRAWL4AI_API_URL`, `CRAWL4AI_API_TOKEN` | none | An outside renderer for pages that came back without content |
| `EDGEFETCH_ALLOW_PAGE_KEY_TWINS` | on | `0` stops using the API key some sites put in their public pages |

A node uses these last settings when it answers for a hub. For a Cloudflare hub, the node's settings are the only ones.

All settings are in [docs/USAGE.md](https://github.com/bartrumb/edgefetch/blob/main/docs/USAGE.md).

Some public APIs ask for a contact in the User-Agent. SEC EDGAR requires one, and OpenAlex and Crossref answer more
steadily when they get one:

```bash
EDGEFETCH_USER_AGENT="ExampleOrg-EdgeFetch (ops@example.com)"
```

## Sign your requests

With a signing key, a site can tell your requests from those of someone who copied your User-Agent. A signature proves who
you are. It does not get you past a block.

1. Create a key. This prints the private key, so run it somewhere private.

   ```bash
   edgefetch keygen-bot-auth
   ```

2. Give the hub the private key, so that it can publish the public one. On Cloudflare, in `hub/`, run
   `npx wrangler secret put BOT_SIGNING_PRIVATE_KEY`. On the Go hub, set `EDGEFETCH_BOT_SIGNING_KEY`. Set
   `BOT_CONTACT_URL` to a page or `mailto:` address where site owners can reach you.

3. Give every node the same key in `EDGEFETCH_BOT_SIGNING_KEY`. Nodes make the requests, so without this step nothing is
   signed.

4. Check the key directory. Expect status 200 and a `keys` list that is not empty.

   ```bash
   curl -i https://<your-hub>/.well-known/http-message-signatures-directory
   ```

To be listed by Cloudflare as a verified bot, open **Manage Account > Configurations > Bot Submission Form** in the
Cloudflare dashboard, choose **Request Signature**, and enter the address of that directory. Cloudflare decides on each
request.
