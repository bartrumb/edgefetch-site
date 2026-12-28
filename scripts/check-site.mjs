#!/usr/bin/env node
// Site build verification gate for `bartrumb/edgefetch-site`:
// 1. Validates JSON assets in `dist/` (`openapi.json`, `.well-known/edgefetch-bot.json`).
// 2. Verifies `dist/llms.txt` and `dist/llms-full.txt` exist, meet minimum sizes, and have no unexpanded `{{` tokens.
// 3. Verifies internal `<a href="/...">` links and `#fragment` anchors across all HTML files in `dist/`.
// 4. Enforces local-path / workstation leak guard (`0` hits) across `dist/`.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = join(root, 'dist');
const WORKSTATION_PATH_RE = /(?:file:\/\/\/[A-Za-z]:\/|[A-Z]:[\\/]Users[\\/]|\/mnt\/[a-z]\/|\/Users\/[A-Za-z0-9._-]+\/|(?<![A-Za-z0-9.-])\/home\/(?!runner\b|edgefetch\b)[A-Za-z0-9._-]+\/)/;

if (!existsSync(distDir)) {
  console.error('[check-site] dist/ does not exist; run `npm run build` first.');
  process.exit(1);
}

function walkFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

const errors = [];
const allFiles = walkFiles(distDir);

// 1. JSON validation & cross-surface version lockstep.
const edgefetchMeta = JSON.parse(readFileSync(join(root, 'src', 'data', 'edgefetch.json'), 'utf8'));
const expectedVersion = edgefetchMeta.version;
if (!expectedVersion || !/^\d+\.\d+\.\d+$/.test(expectedVersion)) {
  errors.push(`invalid version in src/data/edgefetch.json: ${JSON.stringify(expectedVersion)}`);
}

const parsedJson = {};
for (const rel of ['openapi.json', '.well-known/edgefetch-bot.json']) {
  const full = join(distDir, rel);
  if (!existsSync(full)) {
    errors.push(`missing JSON asset: dist/${rel}`);
    continue;
  }
  try {
    parsedJson[rel] = JSON.parse(readFileSync(full, 'utf8'));
  } catch (err) {
    errors.push(`invalid JSON in dist/${rel}: ${err.message}`);
  }
}

if (expectedVersion) {
  if (parsedJson['openapi.json']?.info?.version !== expectedVersion) {
    errors.push(`version mismatch: dist/openapi.json info.version=${parsedJson['openapi.json']?.info?.version} != ${expectedVersion}`);
  }
  if (parsedJson['.well-known/edgefetch-bot.json']?.version !== expectedVersion) {
    errors.push(`version mismatch: dist/.well-known/edgefetch-bot.json version=${parsedJson['.well-known/edgefetch-bot.json']?.version} != ${expectedVersion}`);
  }
  if (parsedJson['.well-known/edgefetch-bot.json']?.webBotAuth?.rfc9421Supported !== true) {
    errors.push('schema mismatch: dist/.well-known/edgefetch-bot.json missing webBotAuth.rfc9421Supported === true');
  }
  if (parsedJson['.well-known/edgefetch-bot.json']?.policies?.robotsTxtExceptions !== undefined) {
    errors.push('schema mismatch: dist/.well-known/edgefetch-bot.json contains non-BotDocument field policies.robotsTxtExceptions');
  }
  const indexHtml = existsSync(join(distDir, 'index.html')) ? readFileSync(join(distDir, 'index.html'), 'utf8') : '';
  if (!indexHtml.includes(`Version ${expectedVersion}`)) {
    errors.push(`version mismatch: dist/index.html missing "Version ${expectedVersion}"`);
  }
  const projectHtml = existsSync(join(distDir, 'project', 'index.html')) ? readFileSync(join(distDir, 'project', 'index.html'), 'utf8') : '';
  if (!projectHtml.includes(expectedVersion)) {
    errors.push(`version mismatch: dist/project/index.html missing "${expectedVersion}"`);
  }
  const llmsFull = existsSync(join(distDir, 'llms-full.txt')) ? readFileSync(join(distDir, 'llms-full.txt'), 'utf8') : '';
  if (!llmsFull.includes(`(v${expectedVersion})`)) {
    errors.push(`version mismatch: dist/llms-full.txt missing "(v${expectedVersion})"`);
  }
}

// 2. llms.txt & llms-full.txt validation.
for (const [rel, minBytes] of [
  ['llms.txt', 1000],
  ['llms-full.txt', 20000],
]) {
  const full = join(distDir, rel);
  if (!existsSync(full)) {
    errors.push(`missing dist/${rel}`);
    continue;
  }
  const text = readFileSync(full, 'utf8');
  if (Buffer.byteLength(text, 'utf8') < minBytes) {
    errors.push(`dist/${rel} is unexpectedly small (${Buffer.byteLength(text, 'utf8')} B < ${minBytes} B)`);
  }
  const outsideFences = text.replace(/```[\s\S]*?```/g, '');
  if (/\{\{?(?:version|releaseDate|adapters|platformAdapters|cloudflareTools|goTools|(?:category|auth)\.[\w.-]+)\}?\}/.test(outsideFences)) {
    errors.push(`dist/${rel} contains unexpanded token placeholder`);
  }
}

// 3. Collect HTML files, their IDs, and check internal links + fragments.
const htmlFiles = allFiles.filter((f) => f.endsWith('.html'));
const idsByRoute = new Map();

function resolveHtmlForPath(urlPath) {
  const clean = decodeURIComponent(urlPath.split('?')[0]);
  if (clean === '/' || clean === '') return join(distDir, 'index.html');
  const trimmed = clean.replace(/^\/+/, '');
  const candidates = [
    join(distDir, trimmed),
    join(distDir, trimmed, 'index.html'),
    join(distDir, `${trimmed}.html`),
  ];
  for (const c of candidates) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

function getIdsForHtml(filePath) {
  if (idsByRoute.has(filePath)) return idsByRoute.get(filePath);
  const html = readFileSync(filePath, 'utf8');
  const ids = new Set();
  for (const m of html.matchAll(/\bid=(["'])([^"']+)\1/g)) {
    ids.add(m[2]);
  }
  idsByRoute.set(filePath, ids);
  return ids;
}

let checkedLinks = 0;
for (const filePath of htmlFiles) {
  const html = readFileSync(filePath, 'utf8');
  const relSource = filePath.slice(distDir.length + 1).replace(/\\/g, '/');
  for (const m of html.matchAll(/<a\b[^>]*\bhref=(["'])([^"']+)\1/gi)) {
    const href = m[2];
    if (!href || href.startsWith('http://') || href.startsWith('https://') || href.startsWith('mailto:') || href.startsWith('cursor:') || href.startsWith('javascript:')) {
      continue;
    }
    checkedLinks++;
    if (href.startsWith('#')) {
      const frag = decodeURIComponent(href.slice(1));
      if (frag && !getIdsForHtml(filePath).has(frag)) {
        errors.push(`${relSource}: broken same-page anchor ${href}`);
      }
      continue;
    }
    if (!href.startsWith('/')) continue;
    const [pathPart, fragPart] = href.split('#');
    const targetFile = resolveHtmlForPath(pathPart);
    if (!targetFile) {
      errors.push(`${relSource}: broken internal link ${href}`);
      continue;
    }
    if (fragPart && targetFile.endsWith('.html')) {
      const frag = decodeURIComponent(fragPart);
      if (!getIdsForHtml(targetFile).has(frag)) {
        errors.push(`${relSource}: broken anchor #${frag} on ${pathPart}`);
      }
    }
  }
}

// 4. Verify browser playground WASM bundle exists, is non-trivial, and decompresses to valid \x00asm.
const wasmGzPath = join(distDir, 'wasm', 'edgefetch-core.wasm.gz');
if (!existsSync(wasmGzPath)) {
  errors.push('missing dist/wasm/edgefetch-core.wasm.gz');
} else {
  const gzBuf = readFileSync(wasmGzPath);
  if (gzBuf.length < 1_000_000) {
    errors.push(`dist/wasm/edgefetch-core.wasm.gz is unexpectedly small (${gzBuf.length} B < 1000000 B)`);
  } else {
    try {
      const raw = gunzipSync(gzBuf);
      if (raw.length < 4 || raw[0] !== 0x00 || raw[1] !== 0x61 || raw[2] !== 0x73 || raw[3] !== 0x6d) {
        errors.push('dist/wasm/edgefetch-core.wasm.gz does not decompress to a valid WASM magic header');
      } else if (!edgefetchMeta.wasmSha256 || !/^[0-9a-f]{64}$/.test(edgefetchMeta.wasmSha256)) {
        errors.push(`invalid wasmSha256 in src/data/edgefetch.json: ${JSON.stringify(edgefetchMeta.wasmSha256)}`);
      } else {
        const actualSha = createHash('sha256').update(raw).digest('hex');
        if (actualSha !== edgefetchMeta.wasmSha256) {
          errors.push(`WASM SHA-256 mismatch: dist/wasm/edgefetch-core.wasm.gz gunzips to ${actualSha}, edgefetch.json expects ${edgefetchMeta.wasmSha256}`);
        }
      }
    } catch (err) {
      errors.push(`dist/wasm/edgefetch-core.wasm.gz failed gunzip: ${err.message}`);
    }
  }
}

// 5. Privacy scan across all text-like files in dist/.
const TEXT_EXTS = new Set(['.html', '.txt', '.json', '.xml', '.js', '.mjs', '.css', '.svg']);
for (const filePath of allFiles) {
  const dot = filePath.lastIndexOf('.');
  const ext = dot >= 0 ? filePath.slice(dot).toLowerCase() : '';
  if (!TEXT_EXTS.has(ext)) continue;
  const text = readFileSync(filePath, 'utf8');
  const m = WORKSTATION_PATH_RE.exec(text);
  if (m) {
    const rel = filePath.slice(distDir.length + 1).replace(/\\/g, '/');
    errors.push(`workstation path leak "${m[0]}" in dist/${rel}`);
  }
}

if (errors.length > 0) {
  console.error(`[check-site] FAILED with ${errors.length} error(s):`);
  for (const e of errors.slice(0, 50)) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(`[check-site] OK: ${htmlFiles.length} HTML pages, ${checkedLinks} internal links/anchors verified, JSON + llms.txt + llms-full.txt + wasm.gz valid, 0 privacy hits.`);
