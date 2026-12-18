// Copies public data from an EdgeFetch checkout, so that pages render from EdgeFetch's own sources. Never edit the
// output by hand. Use a checkout of the released tag: links to source files point at that tag.
//   docs/api-keys.json                        -> src/data/api-keys.json
//   internal/extract/manifests/compiled.json  -> src/data/adapters.json (with docs/adapters/INVENTORY.json, if present)
//   hub/package.json, hub/src/mcp.ts, internal/hub/mcp_tools.go, cmd/edgefetch/mcp_stdio.go
//                                             -> src/data/edgefetch.json (version, adapter and tool counts)
//   docs/openapi.json                         -> public/openapi.json
//   the version                               -> public/.well-known/edgefetch-bot.json
// Usage: EDGEFETCH_REPO=../edgefetch node scripts/sync-edgefetch-data.mjs
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const repo = resolve(process.env.EDGEFETCH_REPO || '../edgefetch');
const out = resolve('src/data');
mkdirSync(out, { recursive: true });

const read = (path) => readFileSync(join(repo, path), 'utf8');
const { version } = JSON.parse(read('hub/package.json'));
const sourceUrl = `https://github.com/bartrumb/edgefetch/blob/v${version}`;

const keys = JSON.parse(read('docs/api-keys.json'));
writeFileSync(join(out, 'api-keys.json'), JSON.stringify(keys, null, 2) + '\n');

const sourcePathById = new Map();
const adaptersDir = join(repo, 'internal/extract/adapters');
if (existsSync(adaptersDir)) {
  for (const cat of readdirSync(adaptersDir)) {
    const catDir = join(adaptersDir, cat);
    if (!statSync(catDir).isDirectory()) continue;
    for (const slug of readdirSync(catDir)) {
      const yamlPath = join(catDir, slug, 'adapter.yaml');
      if (!existsSync(yamlPath)) continue;
      const m = /^id:\s*["']?([A-Za-z0-9._-]+)/m.exec(readFileSync(yamlPath, 'utf8'));
      const id = m ? m[1] : slug;
      sourcePathById.set(id, `internal/extract/adapters/${cat}/${slug}/adapter.yaml`);
    }
  }
}

const manifestDir = join(repo, 'internal/extract/manifests');
if (existsSync(manifestDir)) {
  for (const f of readdirSync(manifestDir).filter((f) => f.endsWith('.yaml'))) {
    const m = /^id:\s*["']?([A-Za-z0-9._-]+)/m.exec(readFileSync(join(manifestDir, f), 'utf8'));
    if (m && !sourcePathById.has(m[1])) {
      sourcePathById.set(m[1], `internal/extract/manifests/${f}`);
    }
  }
}

const inventoryPath = join(repo, 'docs/adapters/INVENTORY.json');
const inventory = existsSync(inventoryPath) ? JSON.parse(readFileSync(inventoryPath, 'utf8')) : null;
const pureDataIds = new Set((inventory?.pureDataAdapters || []).map((a) => a.adapterId));
const formattersByAdapter = new Map();

for (const ep of inventory?.entryPoints || []) {
  const formatter = {
    id: ep.id,
    mode: ep.mode,
    function: ep.function,
    kind: ep.kind,
    file: ep.file,
    url: `${sourceUrl}/${ep.file}`,
  };
  for (const ad of ep.adapters || []) {
    let list = formattersByAdapter.get(ad.adapterId);
    if (!list) {
      list = new Map();
      formattersByAdapter.set(ad.adapterId, list);
    }
    list.set(ep.id, formatter);
  }
}

const compiled = JSON.parse(readFileSync(join(manifestDir, 'compiled.json'), 'utf8'));
const adapters = compiled.manifests
  .map((m) => {
    const twin = Boolean((m.routes && m.routes.length) || m.twin);
    const html = Boolean(m.htmlRoutes && m.htmlRoutes.length);
    const relPath = sourcePathById.get(m.id);
    const formatters = Array.from((formattersByAdapter.get(m.id) || new Map()).values())
      .map(({ id: _id, ...rest }) => rest)
      .sort((a, b) => a.kind.localeCompare(b.kind) || a.mode.localeCompare(b.mode) || a.function.localeCompare(b.function));
    const pureData = inventory ? pureDataIds.has(m.id) : formatters.length === 0 && !m.universalEngine;
    return {
      id: m.id,
      name: m.name || m.id,
      category: m.category || 'other',
      description: (m.description || '').trim(),
      domains: m.domains || [],
      examples: (m.exampleUrls || []).slice(0, 2),
      kind: twin && html ? 'api+html' : twin ? 'api' : html ? 'html' : 'other',
      engine: Boolean(m.universalEngine),
      pureData,
      source: relPath ? `${sourceUrl}/${relPath}` : null,
      formatters,
    };
  })
  .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));

const pureDataCount = adapters.filter((a) => a.pureData).length;
writeFileSync(join(out, 'adapters.json'), JSON.stringify({ count: adapters.length, adapters }, null, 1) + '\n');

const countBy = (key) => {
  const counts = {};
  for (const m of compiled.manifests) {
    const k = key(m);
    counts[k] = (counts[k] || 0) + 1;
  }
  return counts;
};

// Tool names come from the code that answers tools/list. A pattern that stops matching must fail here, not publish a
// wrong count.
const names = (text, pattern) => [...new Set([...text.matchAll(pattern)].map((m) => m[1]))];
const between = (text, from, to) => {
  const start = text.indexOf(from);
  const end = text.indexOf(to, start);
  if (start < 0 || end < 0) throw new Error(`cannot find ${from}`);
  return text.slice(start, end);
};
const tools = {
  cloudflare: names(
    between(read('hub/src/mcp.ts'), 'export function buildCanonicalMcpToolSchemas', '\n}\n'),
    /^ {6}name: '([a-z_]+)',$/gm,
  ),
  go: names(between(read('internal/hub/mcp_tools.go'), 'var CanonicalMCPToolNames = []string{', '\n}'), /"([a-z_]+)"/g),
  local: names(read('cmd/edgefetch/mcp_stdio.go'), /^\t+"name": +"([a-z_]+)",$/gm),
};
for (const [where, list] of Object.entries(tools)) {
  if (list.length < 5 || !list.includes('scrape')) throw new Error(`unexpected ${where} tool list: ${list}`);
}

const data = {
  version,
  adapters: adapters.length,
  platformAdapters: compiled.manifests.filter((m) => m.universalEngine).length,
  categories: countBy((m) => m.category),
  authModes: countBy((m) => m.auth_mode || 'unset'),
  tools,
};
writeFileSync(join(out, 'edgefetch.json'), JSON.stringify(data, null, 2) + '\n');
writeFileSync(resolve('public/openapi.json'), read('docs/openapi.json'));
const botFile = resolve('public/.well-known/edgefetch-bot.json');
writeFileSync(botFile, JSON.stringify({ ...JSON.parse(readFileSync(botFile, 'utf8')), version }, null, 2) + '\n');

console.log(
  `synced v${version}: ${keys.keys.length} keys, ${adapters.length} adapters (${pureDataCount} pure data), ` +
    `tools ${tools.cloudflare.length} Cloudflare / ${tools.go.length} Go / ${tools.local.length} local`,
);
