// Copies public data from an EdgeFetch checkout into src/data/ so the API-keys and adapter-directory pages render
// from EdgeFetch's own sources (never hand-edited here):
//   - docs/api-keys.json                          (Go: internal/mcpfed/hub_secret_info.go)
//   - internal/extract/manifests/compiled.json    (the 486 YAML site adapters)
// Usage: EDGEFETCH_REPO=../edgefetch node scripts/sync-edgefetch-data.mjs
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const repo = resolve(process.env.EDGEFETCH_REPO || '../edgefetch');
const out = resolve('src/data');
mkdirSync(out, { recursive: true });

const keys = JSON.parse(readFileSync(join(repo, 'docs/api-keys.json'), 'utf8'));
writeFileSync(join(out, 'api-keys.json'), JSON.stringify(keys, null, 2) + '\n');

const manifestDir = join(repo, 'internal/extract/manifests');
const fileById = new Map();
for (const f of readdirSync(manifestDir).filter((f) => f.endsWith('.yaml'))) {
  const m = /^id:\s*["']?([A-Za-z0-9._-]+)/m.exec(readFileSync(join(manifestDir, f), 'utf8'));
  if (m) fileById.set(m[1], f);
}
const compiled = JSON.parse(readFileSync(join(manifestDir, 'compiled.json'), 'utf8'));
const adapters = compiled.manifests
  .map((m) => {
    const twin = Boolean((m.routes && m.routes.length) || m.twin);
    const html = Boolean(m.htmlRoutes && m.htmlRoutes.length);
    const file = fileById.get(m.id);
    return {
      id: m.id,
      name: m.name || m.id,
      category: m.category || 'other',
      description: (m.description || '').trim(),
      domains: m.domains || [],
      examples: (m.exampleUrls || []).slice(0, 2),
      kind: twin && html ? 'api+html' : twin ? 'api' : html ? 'html' : 'other',
      engine: Boolean(m.universalEngine),
      source: file ? `https://github.com/bartrumb/edgefetch/blob/main/internal/extract/manifests/${file}` : null,
    };
  })
  .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
writeFileSync(join(out, 'adapters.json'), JSON.stringify({ count: adapters.length, adapters }, null, 1) + '\n');
console.log(`synced ${keys.keys.length} keys and ${adapters.length} adapters from ${repo}`);
