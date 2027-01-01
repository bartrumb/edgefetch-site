#!/usr/bin/env node
/**
 * Generates `public/llms-full.txt` from all Starlight documentation pages in sidebar reading order,
 * expanding `{{token}}` placeholders identically to `src/lib/data-tokens.mjs`.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const data = JSON.parse(readFileSync(join(root, 'src/data/edgefetch.json'), 'utf8'));

const values = {
  version: data.version,
  releaseDate: data.releaseDate,
  adapters: data.adapters,
  platformAdapters: data.platformAdapters,
  adapterWorks: data.adapterStatus?.summary?.works ?? 0,
  adapterCheckedAt: data.adapterStatus?.checkedAt ?? '',
  cloudflareTools: data.tools.cloudflare.length,
  goTools: data.tools.go.length,
  localTools: data.tools.local.length,
};
for (const [name, count] of Object.entries(data.categories)) values[`category.${name}`] = count;
for (const [name, count] of Object.entries(data.authModes)) values[`auth.${name}`] = count;

function fillTokens(text) {
  return text.replace(/\{\{([\w.-]+)\}\}/g, (_, name) => {
    if (!(name in values)) throw new Error(`generate-llms-full: unknown token {{${name}}}`);
    return String(values[name]);
  });
}

// Sidebar reading order matching astro.config.mjs.
const pages = [
  { slug: 'start/quick-start', url: 'https://edgefetch.dev/start/quick-start/' },
  { slug: 'start/install', url: 'https://edgefetch.dev/start/install/' },
  { slug: 'start/mcp-clients', url: 'https://edgefetch.dev/start/mcp-clients/' },
  { slug: 'guides/deploy-hub', url: 'https://edgefetch.dev/guides/deploy-hub/' },
  { slug: 'guides/workers', url: 'https://edgefetch.dev/guides/workers/' },
  { slug: 'guides/admin-console', url: 'https://edgefetch.dev/guides/admin-console/' },
  { slug: 'guides/home-assistant', url: 'https://edgefetch.dev/guides/home-assistant/' },
  { slug: 'guides/verify-release', url: 'https://edgefetch.dev/guides/verify-release/' },
  { slug: 'guides/troubleshooting', url: 'https://edgefetch.dev/guides/troubleshooting/' },
  { slug: 'adapters/index', url: 'https://edgefetch.dev/adapters/' },
  { slug: 'adapters/directory', url: 'https://edgefetch.dev/adapters/directory/' },
  { slug: 'adapters/write', url: 'https://edgefetch.dev/adapters/write/' },
  { slug: 'adapters/playground', url: 'https://edgefetch.dev/adapters/playground/' },
  { slug: 'concepts/architecture', url: 'https://edgefetch.dev/concepts/architecture/' },
  { slug: 'concepts/politeness', url: 'https://edgefetch.dev/concepts/politeness/' },
  { slug: 'concepts/search', url: 'https://edgefetch.dev/concepts/search/' },
  { slug: 'concepts/security', url: 'https://edgefetch.dev/concepts/security/' },
  { slug: 'reference/tools', url: 'https://edgefetch.dev/reference/tools/' },
  { slug: 'reference/http-api', url: 'https://edgefetch.dev/reference/http-api/' },
  { slug: 'reference/api-keys', url: 'https://edgefetch.dev/reference/api-keys/' },
  { slug: 'site-owners', url: 'https://edgefetch.dev/site-owners/' },
  { slug: 'contributing', url: 'https://edgefetch.dev/contributing/' },
  { slug: 'project', url: 'https://edgefetch.dev/project/' },
];

function resolveDocFile(slug) {
  for (const ext of ['.mdx', '.md']) {
    const p = join(root, 'src/content/docs', `${slug}${ext}`);
    if (existsSync(p)) return p;
  }
  throw new Error(`generate-llms-full: missing doc page for slug "${slug}"`);
}

function parseFrontmatter(raw) {
  const normalized = raw.replace(/\r\n/g, '\n');
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(normalized);
  if (!m) return { title: '', description: '', body: normalized };
  const fm = m[1];
  const body = m[2];
  const readField = (key) => {
    const fmMatch = new RegExp(`^${key}:\\s*(.+)$`, 'm').exec(fm);
    if (!fmMatch) return '';
    return fmMatch[1].trim().replace(/^['"]|['"]$/g, '');
  };
  return { title: readField('title'), description: readField('description'), body };
}

function stripMdxComponents(body) {
  const lines = body.split('\n');
  const out = [];
  let inFence = false;
  let skippingTag = null;
  let waitingForCloseTag = false;
  let tagNestDepth = 0;
  let tagDepth = 0;

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      out.push(line);
      continue;
    }
    if (inFence) {
      out.push(line);
      continue;
    }
    if (/^\s*import\s+.+\s+from\s+['"].+['"];?\s*$/.test(line)) {
      continue;
    }
    if (skippingTag) {
      const trimmed = line.trim();
      const closeRe = new RegExp(`</${skippingTag}>\\s*$`);
      if (!waitingForCloseTag) {
        for (const ch of line) {
          if (ch === '{') tagDepth++;
          else if (ch === '}') tagDepth = Math.max(0, tagDepth - 1);
        }
        if (tagDepth === 0) {
          if (/\/>\s*$/.test(trimmed) || closeRe.test(trimmed)) {
            skippingTag = null;
          } else if (/>\s*$/.test(trimmed)) {
            waitingForCloseTag = true;
            tagNestDepth = 1;
          }
        }
      } else {
        const nestedOpenRe = new RegExp(`<${skippingTag}\\b[^>]*>(?!.*</${skippingTag}>)`);
        if (nestedOpenRe.test(trimmed) && !/\/>\s*$/.test(trimmed)) {
          tagNestDepth++;
        }
        if (closeRe.test(trimmed)) {
          tagNestDepth--;
          if (tagNestDepth <= 0) {
            skippingTag = null;
            waitingForCloseTag = false;
            tagNestDepth = 0;
          }
        }
      }
      continue;
    }
    const openMatch = /^\s*<([A-Z][A-Za-z0-9]*)\b/.exec(line);
    if (openMatch) {
      const tagName = openMatch[1];
      const trimmed = line.trim();
      if (tagName === 'Endpoints') {
        out.push('> The generated HTTP endpoint table is omitted from this text extract. See https://edgefetch.dev/reference/http-api/ or https://edgefetch.dev/openapi.json for the full list.');
      } else if (tagName === 'AdapterDirectory') {
        out.push('> The interactive table of {{adapters}} built-in adapters is omitted from this text extract. See https://edgefetch.dev/adapters/directory/ or https://github.com/bartrumb/edgefetch/tree/main/internal/extract/adapters.');
      }
      if (/\/>\s*$/.test(trimmed)) continue;
      if (new RegExp(`</${tagName}>\\s*$`).test(trimmed)) continue;
      skippingTag = tagName;
      tagDepth = 0;
      for (const ch of line) {
        if (ch === '{') tagDepth++;
        else if (ch === '}') tagDepth = Math.max(0, tagDepth - 1);
      }
      waitingForCloseTag = tagDepth === 0 && />\s*$/.test(trimmed);
      tagNestDepth = waitingForCloseTag ? 1 : 0;
      continue;
    }
    out.push(line.replace(/<a\s+href="(cursor:[^"]+)"[^>]*>([^<]+)<\/a>/g, '$2: `$1`'));
  }
  return out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const sections = [
  `# EdgeFetch — Complete Documentation (v${data.version})`,
  '',
  '> Single-file Markdown documentation extract generated from https://edgefetch.dev/ for AI agents (interactive tables and diagrams are omitted; see the linked pages or /openapi.json for full listings).',
  '> Summary index: https://edgefetch.dev/llms.txt · OpenAPI: https://edgefetch.dev/openapi.json',
];

for (const page of pages) {
  const filePath = resolveDocFile(page.slug);
  const raw = readFileSync(filePath, 'utf8');
  const { title, description, body } = parseFrontmatter(raw);
  const cleanBody = fillTokens(stripMdxComponents(body));
  sections.push('', '---', '', `# ${fillTokens(title || page.slug)}`, '', `Source: ${page.url}`);
  if (description) sections.push('', `> ${fillTokens(description)}`);
  if (cleanBody) sections.push('', cleanBody);
}

const output = sections.join('\n').replace(/\r\n/g, '\n') + '\n';
const outPath = join(root, 'public/llms-full.txt');
writeFileSync(outPath, output, 'utf8');
console.log(`[generate-llms-full] Wrote public/llms-full.txt (${Buffer.byteLength(output, 'utf8')} bytes, ${pages.length} pages)`);
