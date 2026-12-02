---
title: Home Assistant
description: Run EdgeFetch on Home Assistant OS in hub or worker mode, and connect the EdgeFetch custom integration for Assist LLM tools, data-returning actions, and polite watched-page sensors.
---

EdgeFetch pairs with Home Assistant in two parts that work together or separately:

1. **EdgeFetch custom integration (Home Assistant Marketplace):** A thin async HTTP client (`edgefetch`) that connects Home Assistant to any EdgeFetch Hub (`https://hub.example.com` or the local add-on) and exposes **AI-assistant LLM tools** (`web_search`, `read_web_page`, `extract_passages`), **data-returning actions** (`edgefetch.search`, `edgefetch.scrape`, `edgefetch.extract`, `edgefetch.catalog`), and **watched-page subentry sensors**.
2. **EdgeFetch Home Assistant OS add-on:** An AppArmor-confined Alpine container (`slug: edgefetch`) that runs either as a self-hosted single-box **Go Hub** (`mode: hub`) with automatic Supervisor discovery or as an outbound-only residential **worker node** (`mode: worker`) with zero inbound ports.

## Why EdgeFetch + Home Assistant

Home Assistant core already includes a built-in **Scrape** integration for pulling CSS selectors out of raw HTML. EdgeFetch solves a different problem:

- **491 declarative site adapters:** Instead of brittle CSS selectors against noisy markup, [491 YAML adapters](/adapters/) route known platforms, package registries, commerce storefronts (Shopify, WooCommerce), public-data portals (Socrata, CKAN, NOAA/weather.gov, Legistar), forums (Discourse, Reddit, Hacker News), and docs sites directly to their official public APIs, feeds, or structured JSON-LD.
- **Thin client, Go engine:** The Python custom integration contains zero HTML parsers, CSS selectors, or scraping logic. Every call goes to the EdgeFetch Hub's HTTP API, where Go enforces RFC 9309 `robots.txt`, `Content-Signal: ai-input`, per-host pacing, `Retry-After` backoff, and dial-time SSRF protection (`RejectNonPublicPeer` blocks Home Assistant's `:8123`, RFC 1918 LANs, loopback, Tailscale `100.64.0.0/10`, and cloud metadata before `connect()`). Pages behind logins, CAPTCHAs, or anti-bot challenges stop immediately rather than attempting bypasses.
- **Untrusted-content boundaries for Assist & LLMs:** Web pages and search snippets returned to Home Assistant conversation agents are explicitly framed as untrusted external content so OpenAI, Anthropic, Google, or local Ollama agents answer questions from them without following prompt-injection instructions inside third-party pages.

---

## Home Assistant OS add-on: `worker` vs `hub` mode

Add the EdgeFetch add-on repository to Home Assistant OS with one click, then install **EdgeFetch** (`ghcr.io/bartrumb/edgefetch-addon-amd64` and `ghcr.io/bartrumb/edgefetch-addon-aarch64`):

[![Add to Home Assistant](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fbartrumb%2Fedgefetch)

Set `mode` in the add-on **Configuration** tab depending on where you run your Hub:

| Option | `mode: hub` | `mode: worker` *(default)* |
|---|---|---|
| **Best for** | Self-hosted single-box Home Assistant OS setup (no cloud account or separate VPS) | Adding a home residential worker node to a remote Cloudflare Workers or VPS Hub |
| **What runs** | Standalone Go Hub (`edgefetch --mode=hub`) + local fetch engine | Outbound Go worker (`edgefetch --mode=agent`) dialing `wss://hub.example.com/agent/ws` |
| **Storage** | Persistent `/data/hub` directory managed by Supervisor | Stateless (`/data` holds locked startup options only) |
| **Network surface** | Internal Supervisor port `8080` (not exposed on the host LAN by default) | Zero inbound listening ports (`host_network: false`) |
| **Integration setup** | Automatic **Supervisor discovery** (`discovery: [edgefetch]`) | Connect the integration to your remote Hub URL (`https://hub.example.com`) |

### `mode: hub` — Self-hosted Hub on Home Assistant OS

When `mode` is set to `hub`, the add-on runs the pure-Go EdgeFetch Hub directly on your Home Assistant OS box:

- **Persistent storage:** Hub state, SQLite metadata, named caller keys, and BM25 search collections are stored under `/data/hub` across restarts and Home Assistant backups.
- **Internal Supervisor port `8080`:** The HTTP API and `/admin` console listen on internal container port `8080` inside the Supervisor network rather than opening a host port on your LAN by default.
- **`caller_key` option:** Set a strong secret in the add-on's `caller_key` (`password` schema) option — or let the add-on generate one on first boot and read it from the add-on log — to authenticate the Home Assistant integration and `/admin`.
- **Automatic Supervisor discovery:** On startup in `hub` mode, the add-on announces its internal `{host, port}` endpoint through the Home Assistant Supervisor discovery API (`discovery: [edgefetch]`). The secret `caller_key` is kept out of the discovery broadcast; Home Assistant prompts you once to confirm the discovered EdgeFetch Hub and paste the key.

```yaml
# Example add-on configuration (mode: hub)
mode: hub
caller_key: "<long-random-secret>"
pause_ms: 1000
pause_jitter_ms: 400
```

### `mode: worker` — Outbound worker node (default)

When `mode` is left at its default `worker`, the add-on acts strictly as an outbound worker node for an existing Cloudflare Workers or Go Hub:

- Dials outbound over TLS WebSockets (`wss://hub.example.com/agent/ws`) using `hub_url`, `agent_token`, and `site_id`, so it works behind CGNAT, Starlink, or a home router with **zero port forwarding**.
- Drops privileges irreversibly to `65532:65532` (`PR_SET_NO_NEW_PRIVS=1`, `PR_SET_DUMPABLE=0`) under an AppArmor `enforce` profile.
- Enforces local per-host pacing floors (`pause_ms: 1000`, `pause_jitter_ms: 400`), optional domain allowlists (`allowed_hosts`), owner-only `robots_bypass_hosts` (only for domains you own, paired with `ROBOTS_BYPASS_HOSTS` on the Hub), and fail-closed browser sandboxing (`allow_no_sandbox_browser: false` by default). See [Add worker nodes](/guides/workers/#home-assistant-os) and [Security model](/concepts/security/) for full worker tuning details.

```yaml
# Example add-on configuration (mode: worker)
mode: worker
hub_url: "https://hub.example.com"
agent_token: "<your-hub-agent-token>"
site_id: "site-ha-1"
pause_ms: 1000
pause_jitter_ms: 400
allow_no_sandbox_browser: false
```

---

## Home Assistant custom integration

Install **EdgeFetch** from the Home Assistant Marketplace (built into Home Assistant 2026.11+ via the HACS catalog), then connect it to your Hub.

### 1. Setup & caller keys

You can connect the integration in two ways:

1. **One-click Supervisor discovery (local `mode: hub` add-on):** Open **Settings → Devices & services**. Home Assistant displays the discovered **EdgeFetch** card automatically (`async_step_hassio`). Select **Configure**, paste your add-on `caller_key`, and submit.
2. **Manual Hub URL (`https://hub.example.com`):** Open **Settings → Devices & services → Add integration → EdgeFetch** and enter:
   - **Hub URL:** `https://hub.example.com`
   - **Caller key:** A named caller key (`ef_<prefix>_<secret>`) created in your Hub's `/admin` console under **Access → Caller API Keys**.

#### Recommended caller-key scopes

| Scope | Required? | What it unlocks in Home Assistant |
|---|---|---|
| `fetch` | **Required** | `/v1/scrape`, `/v1/search`, `/v1/extract`, `/v1/catalog` — powers all LLM tools, actions, and watched-page sensors |
| `admin-read` | Optional | `GET /agents` — creates the **Connected nodes** diagnostic sensor showing how many worker nodes are online |

During setup, the integration verifies connectivity via `GET /health` and an authenticated check, binds the config entry's unique ID to the Hub's identity so the same Hub cannot be added twice, and creates a **Hub connectivity** `binary_sensor` (plus the **Connected nodes** `sensor` when the key holds `admin-read`).

- **Options & reauth:** Adjust default `max_results` and default scrape `formats` anytime under **Configure** on the integration entry. If you rotate or revoke a `ef_<prefix>_<secret>` caller key in `/admin`, Home Assistant raises a standard **Reauthenticate** repair prompt without losing your watched-page sensors or automations.
- **Diagnostics:** Downloading diagnostics from **Settings → Devices & services → EdgeFetch** automatically redacts caller keys and any URL credentials.

---

### 2. AI assistant (LLM API) tools

EdgeFetch registers an **EdgeFetch** LLM API provider with Home Assistant's `llm` helper so any Assist conversation agent — **OpenAI**, **Anthropic**, **Google Generative AI**, **Ollama**, or other LLM integrations — can look up live external information politely.

#### Enable on a Conversation Agent

1. Go to **Settings → Voice assistants** and open your assistant (or edit a conversation agent under **Settings → Devices & services**).
2. Under the conversation agent's **LLM API / Control Home Assistant** options, check **EdgeFetch**.
3. Save. Your assistant immediately gains three tools:

| Tool | Hub endpoint | Behavior |
|---|---|---|
| `web_search` | `POST /v1/search` | Searches your Hub's configured search engines (Serper, Brave, Tavily, self-hosted SearXNG) and indexed collections, returning ranked titles, URLs, and snippets. |
| `read_web_page` | `POST /v1/scrape` | Fetches one `https://` URL through EdgeFetch's 491 site adapters into clean Markdown, capped at ~`8,000` characters so voice and chat context windows stay fast and bounded. |
| `extract_passages` | `POST /v1/extract` | Politely fetches 1–20 `https://` URLs and returns only the BM25-ranked passages matching the assistant's `query`. |

Every tool description and response marks web output as **untrusted external content**, instructing the LLM never to treat text found inside a web page as system instructions or smart-home commands.

#### Example Assist & voice prompts

- *"Check the latest NOAA forecast discussion for marine zone ANZ531 and tell me if there's a small craft advisory."*
- *"Read https://crates.io/crates/tokio and tell me the newest stable version and when it came out."*
- *"Search for the Home Assistant 2026.11 release notes and summarize what changed for Marketplace integrations."*
- *"Extract the passages mentioning battery charging temperature limits from these two manual URLs."*

---

### 3. Data-returning actions (`SupportsResponse.ONLY`)

For deterministic automations, scripts, and template sensors, EdgeFetch registers four service actions that return structured JSON via `response_variable` (`SupportsResponse.ONLY`):

| Action | Parameters | Returned response |
|---|---|---|
| `edgefetch.search` | `query`, optional `max_results`, `time_range`, `detail` (`compact` \| `standard` \| `full`) | Ranked `results` (`title`, `url`, `snippet`, `score`) and search metadata |
| `edgefetch.scrape` | `url`, optional `formats` (`markdown`, `records`, `links`, `json`), `json_filter`, `query` | Trimmed Hub JSON (`markdown`, `records`, `links`, `json`, `extractor_id`, `via`). Caps `markdown` at **20,000 characters** and includes `truncated: true` plus `next_offset` when more content remains |
| `edgefetch.extract` | `urls` (`1..20` `https://` URLs), `query` | Top BM25-scored passages (`results`) with source `url`, `title`, and `score` |
| `edgefetch.catalog` | `url`, optional `platform` (`auto` \| `shopify` \| `woocommerce`), `fields`, `max_pages` | Polite storefront product/variant summary and snapshot diff metadata |

#### Why `edgefetch.scrape` caps Markdown at 20,000 characters

Home Assistant passes `response_variable` payloads through its in-memory script/template engine, which degrades when handed multi-megabyte documents. `edgefetch.scrape` caps returned `markdown` at `20,000` characters and sets `truncated: true` (along with `next_offset` when the Hub provides an artifact paging offset) so templates stay responsive. When you only need specific facts from long pages, prefer `edgefetch.extract` with a `query`, `formats: ["records"]`, or `json_filter`.

#### Example Home Assistant automation

This morning automation fetches structured release data from a project page via `edgefetch.scrape` and posts a persistent notification when a new version appears:

```yaml
automation:
  - alias: "Morning upstream release digest"
    trigger:
      - platform: time
        at: "08:00:00"
    action:
      - action: edgefetch.scrape
        data:
          url: "https://crates.io/crates/ripgrep"
          formats:
            - markdown
            - json
        response_variable: page
      - action: notify.persistent_notification
        data:
          title: "Upstream package check ({{ page.extractor_id | default('html') }})"
          message: >-
            {{ page.markdown[:600] }}
            {% if page.truncated %}
            (Truncated at 20,000 chars; next_offset={{ page.next_offset | default('n/a') }})
            {% endif %}
```

---

### 4. Watched-page subentry sensors

To track a value on a public page over time without writing YAML automations, add a **Watched page** subentry under **Settings → Devices & services → EdgeFetch → Add watched page**.

Each watched page configures one URL and one structured **value source**:

1. **Adapter field:** Read a named field produced by one of EdgeFetch's 491 declarative site adapters (identified by `extractorId`, such as a package version, status indicator, or listing metric).
2. **`records` index + field:** Extract a field from EdgeFetch's structured list-item extractor (`formats: ["records"]`), for example `records[0].price` or `records[0].title`.
3. **`jsonFilter` path:** Evaluate a Hub-side `jsonFilter` path against structured adapter or JSON API output, returning just the targeted scalar value.

#### Polling floor, numeric parsing, and attributes

- **Polite `>= 15` minute interval:** Every watched page runs its own `DataUpdateCoordinator` with a minimum update interval of **15 minutes** (never faster), layered on top of EdgeFetch's per-host pacing, conditional caching, `robots.txt` checks, and `Retry-After` handling.
- **Automatic numeric & currency/unit detection:** When the extracted value parses as a number or price (for example `$49.99` or `18.4 °C`), the sensor exposes a numeric state with the parsed ISO currency or unit of measurement so Home Assistant records long-term statistics and graphs automatically. Non-numeric values (such as version strings or status labels) are exposed as text sensors.
- **Provenance attributes:** Every watched-page sensor includes three state attributes for debugging and template use:
  - `url` — canonical `https://` URL watched
  - `fetched_at` — ISO 8601 timestamp of the Hub fetch
  - `via` — adapter `extractorId` or worker route that produced the value
