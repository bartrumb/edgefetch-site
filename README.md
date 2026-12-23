# edgefetch.dev

Source for [edgefetch.dev](https://edgefetch.dev), the documentation site for
[EdgeFetch](https://github.com/bartrumb/edgefetch), which turns web pages
into Markdown or JSON for AI agents.

Built with [Astro Starlight](https://starlight.astro.build) and served as static assets from a
Cloudflare Worker.

## Run it locally

```bash
npm ci
npm run dev        # http://localhost:4321
```

## Update for a new EdgeFetch release

The version, the adapter list, the tool counts and the OpenAPI file come from an EdgeFetch checkout. Use the released
tag, because links to adapter sources point at it:

```bash
git clone --depth 1 --branch v2.9.7 https://github.com/bartrumb/edgefetch.git ../edgefetch-release
EDGEFETCH_REPO=../edgefetch-release node scripts/sync-edgefetch-data.mjs
```

In Markdown pages, write `{{version}}`, `{{adapters}}`, `{{cloudflareTools}}` or `{{goTools}}` instead of a number. All
names are in `src/lib/data-tokens.mjs`. In MDX, import `src/data/edgefetch.json`.

The script also writes `public/playground/`: the recipe and sample responses of each adapter.

The playground has its own copy of the engine. Build it from the same checkout:

```bash
(cd ../edgefetch-release/hub && npm ci && npm run wasm:build -- --force)
gzip -9 -c ../edgefetch-release/hub/src/edgefetch-core.wasm > public/wasm/edgefetch-core.wasm.gz
```

The sample output on the home page (`src/components/Home.astro`) is copied by hand from a real run.

## Deploy

```bash
npm run deploy     # astro build && wrangler deploy
```

`wrangler.jsonc` attaches the Worker `edgefetch-site` to `edgefetch.dev` and `www.edgefetch.dev`.

## Where things live

| Path | What it is |
|---|---|
| `src/content/docs/` | Every docs page, in Markdown or MDX |
| `src/components/Hero.astro`, `Home.astro` | The custom homepage |
| `src/styles/theme.css` | Brand colours and fonts for Starlight |
| `src/data/` | Data copied from EdgeFetch; do not edit |
| `src/assets/` | Logo artwork |
| `public/` | Favicon, social card, `robots.txt`, `llms.txt`, `.well-known/` |

## Contributing

Fixes to the docs are welcome. Open a pull request against `main`. For changes to EdgeFetch
itself, use the [main repository](https://github.com/bartrumb/edgefetch).

The documentation in this repository is MIT licensed.
