// The playground replaces its WASM instance once the instance's memory has grown past the limit. Calls that arrive
// together must share that one replacement: each extra one is another 7 MB download and another instance.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const wasmGz = readFileSync(new URL('../public/wasm/edgefetch-core.wasm.gz', import.meta.url));
let downloads = 0;
globalThis.window = {
  fetch: async () => {
    downloads++;
    return new Response(wasmGz);
  },
};
let instantiations = 0;
const instantiate = WebAssembly.instantiate;
WebAssembly.instantiate = (...args) => {
  // Count the playground's own loads, which pass bytes. Node's HTTP parser instantiates a compiled module of its own.
  if (!(args[0] instanceof WebAssembly.Module)) instantiations++;
  return instantiate(...args);
};

const { evaluateFixtureInBrowserWasm, loadPlaygroundWasmReactor } = await import('../src/lib/adapter-playground-client.ts');

const MEMORY_LIMIT_BYTES = 64 * 1024 * 1024;
const sample = {
  manifestJson: JSON.stringify({
    id: 'demo-thin',
    name: 'Demo',
    category: 'developer',
    dsl: 2,
    description: 'Reads the heading.',
    domains: ['thin.example.com'],
    exampleUrls: ['https://thin.example.com/item/1'],
    htmlRoutes: [
      {
        id: 'demo-thin',
        match: { pathPrefix: '/item/' },
        mode: 'dsl_v2',
        dslV2: { source: { kind: 'html' }, vars: { title: { cssText: ['h1'], trim: true } }, emit: { titleTemplate: '{title}' } },
      },
    ],
  }),
  url: 'https://thin.example.com/item/1',
  body: '<!doctype html><html><body><h1>Widget</h1></body></html>',
};

async function growPastLimit() {
  const { exports } = await loadPlaygroundWasmReactor();
  const missing = MEMORY_LIMIT_BYTES + 65_536 - exports.memory.buffer.byteLength;
  if (missing > 0) exports.memory.grow(Math.ceil(missing / 65_536));
  return exports;
}

test('calls that find the instance over its memory limit share one replacement', async () => {
  const oversized = await growPastLimit();
  assert.equal(instantiations, 1);
  assert.equal(downloads, 1);

  const results = await Promise.all([
    evaluateFixtureInBrowserWasm(sample),
    evaluateFixtureInBrowserWasm(sample),
    evaluateFixtureInBrowserWasm(sample),
  ]);

  assert.deepEqual(
    results.map((r) => r.response.ok),
    [true, true, true],
  );
  assert.equal(instantiations, 2, 'one replacement instance for three concurrent calls');
  assert.equal(downloads, 2, 'one download for the replacement');
  const { exports } = await loadPlaygroundWasmReactor();
  assert.notEqual(exports, oversized);
  assert.ok(exports.memory.buffer.byteLength <= MEMORY_LIMIT_BYTES);
  assert.equal(instantiations, 2, 'a later call keeps the replacement');
});

test('a single call over the limit is answered by a fresh instance', async () => {
  const before = instantiations;
  const oversized = await growPastLimit();
  const { response } = await evaluateFixtureInBrowserWasm(sample);
  assert.equal(response.ok, true);
  assert.equal(instantiations, before + 1);
  assert.notEqual((await loadPlaygroundWasmReactor()).exports, oversized);
});
