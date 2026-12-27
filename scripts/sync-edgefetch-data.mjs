// Copies public data from an EdgeFetch checkout, so that pages render from EdgeFetch's own sources. Never edit the
// output by hand. Use a checkout of the released tag: links to source files point at that tag.
//   docs/api-keys.json                        -> src/data/api-keys.json
//   docs/adapters/live-status.json            -> status & checkedAt in src/data/adapters.json + adapterStatus in src/data/edgefetch.json
//   internal/extract/manifests/compiled.json.gz -> src/data/adapters.json (Go functions from internal/extract/go_formatters.go)
//   hub/package.json, hub/src/mcp.ts, internal/hub/mcp_tools.go, cmd/edgefetch/mcp_stdio.go
//                                             -> src/data/edgefetch.json (version, adapter and tool counts)
//   docs/openapi.json                         -> public/openapi.json
//   docs/assets/arch/*.svg                    -> public/diagrams/arch/*.svg (7 SVG architecture diagrams)
//   hub/src/edgefetch-core.wasm               -> public/wasm/edgefetch-core.wasm.gz (gzip level 9 for browser playground)
//   internal/extract/adapters/*/*/{adapter.yaml,fixtures/} -> public/playground/<id>.json (recipe and sample responses)
//   the version                               -> public/.well-known/edgefetch-bot.json
// Usage: EDGEFETCH_REPO=../edgefetch node scripts/sync-edgefetch-data.mjs
import { existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';

const repo = resolve(process.env.EDGEFETCH_REPO || '../edgefetch');
const out = resolve('src/data');
mkdirSync(out, { recursive: true });

const read = (path) => readFileSync(join(repo, path), 'utf8');
const { version } = JSON.parse(read('hub/package.json'));
const changelog = read('CHANGELOG.md');
const releaseDateMatch = new RegExp(`^## \\[${version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\] - (\\d{4}-\\d{2}-\\d{2})\\b`, 'm').exec(changelog);
if (!releaseDateMatch) {
  throw new Error(`CHANGELOG.md does not contain a dated heading for [${version}]`);
}
const releaseDate = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
}).format(new Date(`${releaseDateMatch[1]}T00:00:00Z`));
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

// A route that the adapter language cannot describe names a vetted Go function with `uses: legacy/<name>`;
// internal/extract/go_formatters.go maps each name to its function. Every other adapter is described in YAML only.
const goFormattersFile = 'internal/extract/go_formatters.go';
const goFormatters = new Map(); // legacy name -> { mode, function }
{
  let mode = '';
  for (const line of read(goFormattersFile).split('\n')) {
    if (/^func goTwinFormatter\(/.test(line)) mode = 'API answer';
    else if (/^func goPageReader\(/.test(line)) mode = 'page';
    const c = /^\s*case "([a-z0-9_]+)":/.exec(line);
    if (c && mode) goFormatters.set(c[1], { mode, name: c[1] });
    const r = /^\s*return ([A-Za-z0-9_]+)$/.exec(line);
    if (r && mode) {
      for (const f of goFormatters.values()) if (f.mode === mode && !f.function) f.function = r[1];
    }
    if (/^}/.test(line)) mode = '';
  }
}
const funcLocation = new Map(); // Go function name -> { file, line }
const extractDir = join(repo, 'internal/extract');
for (const f of readdirSync(extractDir).filter((f) => f.endsWith('.go') && !f.endsWith('_test.go'))) {
  read(`internal/extract/${f}`)
    .split('\n')
    .forEach((line, i) => {
      const m = /^func ([A-Za-z0-9_]+)\(/.exec(line);
      if (m && !funcLocation.has(m[1])) funcLocation.set(m[1], { file: `internal/extract/${f}`, line: i + 1 });
    });
}
const formattersFor = (manifest) => {
  const names = [...new Set([...JSON.stringify(manifest).matchAll(/"uses":"legacy\/([a-z0-9_]+)"/g)].map((m) => m[1]))];
  return names.map((n) => {
    const f = goFormatters.get(n);
    const loc = f && funcLocation.get(f.function);
    if (!f || !f.function || !loc) throw new Error(`${manifest.id}: uses legacy/${n}, which ${goFormattersFile} does not map to a function`);
    return { mode: f.mode, function: f.function, kind: n, file: loc.file, url: `${sourceUrl}/${loc.file}#L${loc.line}` };
  });
};

const liveStatus = JSON.parse(read('docs/adapters/live-status.json'));
const liveStatusMap = liveStatus.adapters || {};
const compiledGzPath = join(manifestDir, 'compiled.json.gz');
const compiledText = existsSync(compiledGzPath)
  ? gunzipSync(readFileSync(compiledGzPath)).toString('utf8')
  : readFileSync(join(manifestDir, 'compiled.json'), 'utf8');
const compiled = JSON.parse(compiledText);
const adapters = compiled.manifests
  .map((m) => {
    const twin = Boolean((m.routes && m.routes.length) || m.twin);
    const html = Boolean(m.htmlRoutes && m.htmlRoutes.length);
    const relPath = sourcePathById.get(m.id);
    const formatters = formattersFor(m).sort((a, b) => a.mode.localeCompare(b.mode) || a.function.localeCompare(b.function));
    const pureData = formatters.length === 0;
    const statusEntry = liveStatusMap[m.id];
    if (!statusEntry || !statusEntry.status) {
      throw new Error(`docs/adapters/live-status.json is missing live status for adapter ${m.id}`);
    }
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
      status: statusEntry.status,
      checkedAt: statusEntry.checkedAt || liveStatus.checkedAt,
      source: relPath ? `${sourceUrl}/${relPath}` : null,
      formatters,
    };
  })
  .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));

const pureDataCount = adapters.filter((a) => a.pureData).length;
writeFileSync(
  join(out, 'adapters.json'),
  JSON.stringify(
    {
      count: adapters.length,
      statusCheckedAt: liveStatus.checkedAt,
      statusSummary: liveStatus.summary,
      adapters,
    },
    null,
    1,
  ) + '\n',
);

// The playground loads one file per adapter: its recipe, up to four sample responses, and one error response. The samples
// are the adapter's own test fixtures.
const playgroundDir = resolve('public/playground');
const maxSampleBytes = 150_000;
const featuredPresets = new Set([
  'hackernews',
  'npm-registry',
  'stackexchange-qa',
  'weather-gov',
  'sec-edgar',
  'github-repo',
  'crates-io',
  'arxiv',
]);
rmSync(playgroundDir, { recursive: true, force: true });
mkdirSync(playgroundDir, { recursive: true });
let withSamples = 0;
for (const { id } of adapters) {
  const relPath = sourcePathById.get(id);
  if (!relPath) continue;
  const fixtureDir = join(repo, relPath, '..', 'fixtures');
  const files = existsSync(fixtureDir) ? readdirSync(fixtureDir).filter((f) => f.endsWith('.json')) : [];
  files.sort((a, b) => Number(b === 'default.json') - Number(a === 'default.json') || a.localeCompare(b));
  const samples = [];
  let errorBody;
  for (const f of files) {
    const fx = JSON.parse(readFileSync(join(fixtureDir, f), 'utf8'));
    if (typeof fx.mockPayload !== 'string' || !fx.inputUrl) continue;
    errorBody ??= (fx.negativeCases || []).find((c) => (c.status ?? 200) === 200 && !c.finalUrl && c.payload?.trim())?.payload;
    if (samples.length === 4 || (samples.length && fx.mockPayload.length > maxSampleBytes)) continue;
    samples.push({ name: f.replace(/\.json$/, ''), url: fx.inputUrl, mode: fx.mode, body: fx.mockPayload });
  }
  const payload = { yaml: read(relPath), samples, errorBody };
  if (featuredPresets.has(id) && samples.length) {
    const goldenPath = join(repo, 'internal/extract/testdata/adapter_goldens', `${id}.golden.json`);
    if (existsSync(goldenPath)) {
      const goldens = JSON.parse(readFileSync(goldenPath, 'utf8'));
      const firstFile = `${samples[0].name}.json`;
      const hit = goldens.find((g) => g.case === 'positive' && g.ok && g.doc && g.fixture === firstFile)
        ?? goldens.find((g) => g.case === 'positive' && g.ok && g.doc);
      if (hit?.doc) {
        const d = hit.doc;
        payload.preRendered = {
          markdown: d.markdown || '',
          title: d.title || '',
          description: d.description || '',
          author: d.author || '',
          links: d.links || [],
          records: d.records || [],
        };
      }
    }
  }
  if (samples.length) withSamples++;
  writeFileSync(join(playgroundDir, `${id}.json`), JSON.stringify(payload) + '\n');
}

const countBy = (key) => {
  const counts = {};
  for (const m of compiled.manifests) {
    const k = key(m);
    counts[k] = (counts[k] || 0) + 1;
  }
  return counts;
};

// Tool names come from the shared MCP tool schema used by both hubs (docs/mcp-tools.json) and the local stdio server.
const names = (text, pattern) => [...new Set([...text.matchAll(pattern)].map((m) => m[1]))];
const hubTools = JSON.parse(read('docs/mcp-tools.json')).map((t) => t.name);
const goSwitchTools = names(read('internal/hub/mcp_tools.go'), /"([a-z_]+)"/g).filter((n) => hubTools.includes(n));
const tools = {
  cloudflare: hubTools,
  go: goSwitchTools.length === hubTools.length ? hubTools : goSwitchTools,
  local: names(read('cmd/edgefetch/mcp_stdio.go'), /^\t+"name": +"([a-z_]+)",$/gm),
};
for (const [where, list] of Object.entries(tools)) {
  if (list.length < 5 || !list.includes('scrape')) throw new Error(`unexpected ${where} tool list: ${list}`);
}

const data = {
  version,
  releaseDate,
  adapters: adapters.length,
  platformAdapters: compiled.manifests.filter((m) => m.universalEngine).length,
  adapterStatus: {
    checkedAt: liveStatus.checkedAt,
    summary: liveStatus.summary,
  },
  categories: countBy((m) => m.category),
  authModes: countBy((m) => m.auth_mode || 'unset'),
  tools,
};
writeFileSync(join(out, 'edgefetch.json'), JSON.stringify(data, null, 2) + '\n');
writeFileSync(resolve('public/openapi.json'), read('docs/openapi.json'));

// Architecture SVG diagrams generated in bartrumb/edgefetch (docs/assets/arch/*.svg).
const archSrcDir = join(repo, 'docs/assets/arch');
if (!existsSync(archSrcDir)) {
  throw new Error(`missing architectural diagrams directory: ${archSrcDir}`);
}
const archFiles = readdirSync(archSrcDir)
  .filter((f) => f.endsWith('.svg'))
  .sort((a, b) => a.localeCompare(b));
if (archFiles.length < 7) {
  throw new Error(`expected at least 7 architectural SVGs in ${archSrcDir}, found ${archFiles.length}`);
}
const archOutDir = resolve('public/diagrams/arch');
rmSync(archOutDir, { recursive: true, force: true });
mkdirSync(archOutDir, { recursive: true });
for (const file of archFiles) {
  const svg = readFileSync(join(archSrcDir, file), 'utf8').replace(/\r\n/g, '\n');
  writeFileSync(join(archOutDir, file), svg, 'utf8');
}

const botFile = resolve('public/.well-known/edgefetch-bot.json');
writeFileSync(botFile, JSON.stringify({ ...JSON.parse(readFileSync(botFile, 'utf8')), version }, null, 2) + '\n');

// Browser playground WASM bundle built by `npm --prefix hub run wasm:build` (gitignored in bartrumb/edgefetch).
let wasmSummary = 'wasm skipped';
const wasmSrc = join(repo, 'hub/src/edgefetch-core.wasm');
if (!existsSync(wasmSrc)) {
  if (process.env.EDGEFETCH_SKIP_WASM_SYNC === '1') {
    console.warn(`[sync-edgefetch-data] WARN: ${wasmSrc} not found; skipping WASM sync (EDGEFETCH_SKIP_WASM_SYNC=1).`);
  } else {
    throw new Error(
      `missing ${wasmSrc} — run "npm --prefix hub run wasm:build" in EDGEFETCH_REPO first (or set EDGEFETCH_SKIP_WASM_SYNC=1 to skip)`,
    );
  }
} else {
  const rawWasm = readFileSync(wasmSrc);
  const magic = rawWasm.subarray(0, 4);
  if (magic.length < 4 || magic[0] !== 0x00 || magic[1] !== 0x61 || magic[2] !== 0x73 || magic[3] !== 0x6d) {
    throw new Error(`invalid WASM magic header in ${wasmSrc}`);
  }
  const gzWasm = gzipSync(rawWasm, { level: 9 });
  const wasmOutDir = resolve('public/wasm');
  mkdirSync(wasmOutDir, { recursive: true });
  writeFileSync(join(wasmOutDir, 'edgefetch-core.wasm.gz'), gzWasm);
  const rawMiB = (rawWasm.length / (1024 * 1024)).toFixed(2);
  const gzMiB = (gzWasm.length / (1024 * 1024)).toFixed(2);
  wasmSummary = `wasm ${rawMiB} MiB raw / ${gzMiB} MiB gz`;
}

console.log(
  `synced v${version}: ${keys.keys.length} keys, ${adapters.length} adapters (${pureDataCount} pure data, ${withSamples} with samples), ` +
    `${archFiles.length} arch diagrams, tools ${tools.cloudflare.length} Cloudflare / ${tools.go.length} Go / ${tools.local.length} local, ${wasmSummary}`,
);
