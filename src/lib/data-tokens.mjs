import { readFileSync } from 'node:fs';

// Markdown pages write {{version}} and {{adapters}} instead of numbers. The values come from src/data/edgefetch.json,
// which scripts/sync-edgefetch-data.mjs fills. An unknown token fails the build.
const data = JSON.parse(readFileSync(new URL('../data/edgefetch.json', import.meta.url), 'utf8'));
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

const fill = (text) =>
  text.replace(/\{\{([\w.-]+)\}\}/g, (_, name) => {
    if (!(name in values)) throw new Error(`unknown token {{${name}}}`);
    return String(values[name]);
  });

const visit = (key) => (node, ctx) => {
  if (node[key]?.includes('{{')) ctx.setProperty(node, key, fill(node[key]));
};

/** @type {import('satteri').MdastPluginDefinition} */
export const dataTokens = {
  name: 'edgefetch-data-tokens',
  text: visit('value'),
  inlineCode: visit('value'),
  code: visit('value'),
  link: visit('url'),
};

// In MDX, {{version}} would be read as code, so the numbers go in before the page is parsed.
/** @type {import('vite').Plugin} */
export const dataTokensInMdx = {
  name: 'edgefetch-data-tokens-mdx',
  enforce: 'pre',
  transform(code, id) {
    if (id.split('?')[0].endsWith('.mdx') && code.includes('{{')) return { code: fill(code), map: null };
  },
};
