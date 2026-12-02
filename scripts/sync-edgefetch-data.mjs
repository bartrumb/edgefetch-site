// Copies public data from an EdgeFetch checkout into src/data/ so the API-keys and adapter-directory pages render
// from EdgeFetch's own sources (never hand-edited here):
//   - docs/api-keys.json                          (Go: internal/mcpfed/hub_secret_info.go)
//   - internal/extract/manifests/compiled.json    (the 491 YAML site adapters)
//   - docs/adapters/INVENTORY.json                (Go AST audit of pure-data vs Go-backed adapters & line links)
// Usage: EDGEFETCH_REPO=../edgefetch node scripts/sync-edgefetch-data.mjs
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const repo = resolve(process.env.EDGEFETCH_REPO || '../edgefetch');
const out = resolve('src/data');
mkdirSync(out, { recursive: true });

const keys = JSON.parse(readFileSync(join(repo, 'docs/api-keys.json'), 'utf8'));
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
    line: ep.startLine,
    endLine: ep.endLine,
    url: `https://github.com/bartrumb/edgefetch/blob/main/${ep.file}#L${ep.startLine}-L${ep.endLine}`,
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
      source: relPath ? `https://github.com/bartrumb/edgefetch/blob/main/${relPath}` : null,
      formatters,
    };
  })
  .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));

const pureDataCount = adapters.filter((a) => a.pureData).length;
const summary = {
  totalAdapters: adapters.length,
  pureDataAdapters: pureDataCount,
  goBackedAdapters: adapters.length - pureDataCount,
  totalRoutes: inventory?.summary?.combinedRoutes?.total ?? null,
  pureDataRoutes: inventory?.summary?.combinedRoutes?.pureData ?? null,
  pureDataRoutesPct: inventory?.summary?.combinedRoutes?.pureDataPct ?? null,
};

writeFileSync(join(out, 'adapters.json'), JSON.stringify({ count: adapters.length, summary, adapters }, null, 1) + '\n');
console.log(
  `synced ${keys.keys.length} keys and ${adapters.length} adapters (${pureDataCount} pure-data, ${adapters.length - pureDataCount} Go-backed) from ${repo}`,
);
