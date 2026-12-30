---
title: Home Assistant
description: Run an EdgeFetch node or hub as a Home Assistant add-on, and connect the EdgeFetch custom integration.
---

There are two separate parts:

- The add-on runs EdgeFetch on your Home Assistant machine, as a node for another hub or as a hub of its own.
- The integration lets Home Assistant use a hub: web tools for a conversation agent, actions for automations, and
  sensors that watch a page. See [below](#the-integration).

## The add-on

It needs Home Assistant OS on `amd64` or `aarch64`.

[Add the repository to Home Assistant](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fbartrumb%2Fedgefetch),
or add `https://github.com/bartrumb/edgefetch` by hand, and install EdgeFetch.

### As a node

This is the default. The node connects out to your hub and needs no open port.

```yaml
mode: worker
hub_url: https://hub.example.com
agent_token: <node token>
site_id: site-ha-1
```

### As a hub

```yaml
mode: hub
caller_key: <at least 24 characters>
```

The add-on does not start in this mode without a `caller_key`. The hub listens on port 8080 of Home Assistant's internal
network, and no port is opened on your home network. Its pure-Go file store and search index live in `/data/hub` (no SQLite)
and are part of Home Assistant backups.

### Options

| Option | Default | Meaning |
|---|---|---|
| `user_agent` | `EdgeFetch (bot@edgefetch.dev)` | How the node names itself to sites |
| `pause_ms` | 1000 | Shortest delay between requests to one host, 1000 to 60000 ms |
| `pause_jitter_ms` | 400 | Random extra delay, up to 30000 ms |
| `max_jobs` | 3 | Jobs at the same time, 1 to 4 |
| `allowed_hosts` | all public hosts | Fetch only from these domains |
| `robots_bypass_hosts` | none | Your own sites, where [`robots.txt` may be skipped](/concepts/politeness/#who-can-skip-robotstxt) |
| `allow_no_sandbox_browser` | `false` | Render pages without Chromium's own sandbox |
| `disable_interact_js` | `false` | Disable `executeJavascript` steps inside `interact` browser sessions |
| `adapter_diagnostics` | `false` | Log adapters that returned nothing |

Pages are not rendered unless you turn on `allow_no_sandbox_browser`, because Home Assistant OS does not let Chromium use
its sandbox. With the option on, the container and its AppArmor profile are what confines the browser.

The add-on calls the Supervisor API to announce itself in hub mode. It has no access to the Home Assistant API and does
not use the host network. It cannot fetch addresses in your home network.

## The integration

Install the custom integration from [bartrumb/edgefetch-homeassistant](https://github.com/bartrumb/edgefetch-homeassistant)
via the Home Assistant Marketplace (or add `https://github.com/bartrumb/edgefetch-homeassistant` as a custom integration
repository). The async HTTP client is bundled directly in the integration with no external package requirements.

It needs Home Assistant 2026.11 or later and a hub. You enter the hub's address and a caller key:
- On the **Cloudflare hub**, create a named caller key (`ef_<prefix>_<secret>`) in `/admin` under **Access** with the
  scope `fetch` (add `admin-read` if you want a sensor with the number of connected nodes).
- On the **Home Assistant add-on (`mode: hub`)** or **self-hosted Go hub**, enter your `caller_key` / `CALLER_TOKEN`. A hub
  running as an add-on is discovered automatically via Supervisor discovery and asks only for its `caller_key`.

### Tools for a conversation agent

| Tool | What it does |
|---|---|
| `web_search` | Searches the web through your hub's providers |
| `read_web_page` | Reads one page, 8,000 characters unless the agent asks for more |
| `extract_passages` | Returns the passages that match a question, from up to 20 pages |

Web pages can contain text that tries to mislead a model. Use these tools with a conversation agent that cannot control
your home: create a second agent, choose EdgeFetch as its API, and leave Assist off.

### Actions

`edgefetch.search`, `edgefetch.scrape`, `edgefetch.extract` and `edgefetch.catalog` return data to a script or automation
in `response_variable`. `edgefetch.scrape` returns at most 20,000 characters of Markdown.

### Watched pages

A watched page is a sensor with one value from a public page, such as a price or a version number. It updates every 15
minutes to 24 hours.

### Limits

The integration makes at most 500 hub calls a day and spends at most $0.01 per search. You can change both in its options.
