import { LineCounter, parseDocument } from 'yaml';

export const SAME_ORIGIN_WASM_ASSET_PATH = '/wasm/edgefetch-core.wasm.gz' as const;

export interface PlaygroundAdapterEntry {
  id: string;
  name: string;
  category: string;
  domains: string[];
  example?: string;
}

export interface PlaygroundSample {
  name: string;
  url: string;
  body: string;
}

export interface PlaygroundPreRendered {
  markdown: string;
  title: string;
  description: string;
  author: string;
  links: string[];
  records: unknown[];
}

/** public/playground/<id>.json, written by scripts/sync-edgefetch-data.mjs. */
export interface PlaygroundAdapterFile {
  yaml: string;
  samples: PlaygroundSample[];
  errorBody?: string;
  preRendered?: PlaygroundPreRendered;
}

const files = new Map<string, Promise<PlaygroundAdapterFile>>();

export function loadAdapterFile(id: string): Promise<PlaygroundAdapterFile> {
  let file = files.get(id);
  if (!file) {
    file = fetch(`/playground/${encodeURIComponent(id)}.json`).then((r) => {
      if (!r.ok) throw new Error(`The adapter did not load (HTTP ${r.status})`);
      return r.json() as Promise<PlaygroundAdapterFile>;
    });
    file.catch(() => files.delete(id));
    files.set(id, file);
  }
  return file;
}

/** Turns the recipe into JSON for the engine. The engine checks the keys and values; this reports YAML syntax only. */
export function parseRecipe(yaml: string): { json?: string; error?: string } {
  const lineCounter = new LineCounter();
  const doc = parseDocument(yaml, { merge: false, uniqueKeys: true, schema: 'core', lineCounter });
  const first = doc.errors[0];
  if (first) return { error: `Line ${lineCounter.linePos(first.pos[0]).line}: ${first.message.split(' at line ')[0]}` };
  try {
    const recipe: unknown = doc.toJS({ maxAliasCount: 0 });
    if (!recipe || typeof recipe !== 'object' || Array.isArray(recipe)) return { error: 'The recipe is empty.' };
    return { json: JSON.stringify(recipe) };
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
}

/** Adds the line number to an engine message that names an unknown key. */
export function withLineNumber(message: string, yaml: string): string {
  const key = /key "([^"]+)"/.exec(message)?.[1];
  const line = key ? yaml.split('\n').findIndex((l) => l.replace(/^[\s-]*/, '').startsWith(`${key}:`)) + 1 : 0;
  return line ? `Line ${line}: ${message}` : message;
}

/** Reads what a person typed as a web address, with or without https://. */
export function asAddress(text: string): URL | null {
  const t = text.trim();
  if (!t || /\s/.test(t) || !/^(https?:\/\/)?[^/?#]+\.[^/?#]+/i.test(t)) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
    u.protocol = 'https:';
    return u;
  } catch {
    return null;
  }
}

/** Adapters that list this host. It only shortens the list: the engine decides which of them reads the address. */
export function adaptersForHost(index: readonly PlaygroundAdapterEntry[], host: string): PlaygroundAdapterEntry[] {
  const h = host.toLowerCase().replace(/\.$/, '');
  const fits = (rawDomain: string) => {
    const domain = rawDomain.toLowerCase().replace(/\.$/, '');
    if (domain.startsWith('*.')) {
      const bare = domain.slice(2);
      if (!bare.includes('*')) return h.endsWith(`.${bare}`);
      const pattern = bare.split('*').map((part) => part.replace(/[.\\+?^${}()|[\]]/g, '\\$&'));
      return new RegExp(`^.+\\.${pattern.join('.*')}$`).test(h);
    }
    if (!domain.includes('*')) return h === domain || h.endsWith(`.${domain}`);
    const pattern = domain.split('*').map((part) => part.replace(/[.\\+?^${}()|[\]]/g, '\\$&'));
    return new RegExp(`^${pattern.join('.*')}$`).test(h);
  };
  const exact = (a: PlaygroundAdapterEntry) => Number(a.domains.some((d) => d.toLowerCase().replace(/\.$/, '') === h));
  return index.filter((a) => a.domains.some(fits)).sort((a, b) => exact(b) - exact(a));
}

const LIVE_MAX_BYTES = 3_000_000; // the engine takes 4 MiB, and the text box needs some room too
const LIVE_TIMEOUT_MS = 15_000;

/** Fetches a public address from this browser, without cookies. Throws an Error with a message for the reader. */
export async function fetchLive(address: string, accept: string | undefined, cancel: AbortSignal): Promise<string> {
  const url = new URL(address);
  if (url.protocol !== 'https:') throw new Error('Only https addresses can be fetched here.');
  const signal = AbortSignal.any([cancel, AbortSignal.timeout(LIVE_TIMEOUT_MS)]);
  try {
    const res = await window.fetch(url, {
      mode: 'cors',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      headers: accept ? { Accept: accept } : {},
      signal,
    });
    if (!res.ok) throw new LiveError(`${url.hostname} answered with error ${res.status}.`);
    const reader = res.body?.getReader();
    const decoder = new TextDecoder();
    let text = '';
    let size = 0;
    for (let part = await reader?.read(); part && !part.done; part = await reader?.read()) {
      size += part.value.byteLength;
      if (size > LIVE_MAX_BYTES) {
        void reader?.cancel();
        throw new LiveError(`The answer from ${url.hostname} is too large for this page.`);
      }
      text += decoder.decode(part.value, { stream: true });
    }
    text += decoder.decode();
    if (!text.trim()) throw new LiveError(`${url.hostname} sent an empty answer.`);
    return text;
  } catch (err) {
    if (err instanceof LiveError || cancel.aborted) throw err;
    if (signal.aborted) throw new LiveError(`${url.hostname} took too long to answer.`);
    // The browser does not tell a page why: a site that does not allow it looks the same as a lost connection.
    throw new LiveError(`Your browser could not read ${url.hostname}. Most likely that site does not let other web pages read it.`);
  }
}

export class LiveError extends Error {}

function guessContentType(body: string): string {
  const t = body.trimStart();
  if (/^[{[]/.test(t)) return 'application/json';
  if (/^<(\?xml|rss|feed)/i.test(t)) return 'application/xml';
  return t.startsWith('<') ? 'text/html' : 'text/plain';
}

// ── Lazy Same-Origin Gzip WASI Reactor Loader (Same Origin Only) ─────────────────────

interface CoreWasmExports extends WebAssembly.Exports {
  memory: WebAssembly.Memory;
  _initialize: () => void;
  ef_in_ptr: (size: number) => number;
  ef_out_ptr: () => number;
  ef_out_len: () => number;
  ef_call: (inLen: number) => number;
  ef_call_raw: (metaLen: number, totalLen: number) => number;
}

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder();

const WASM_MAX_LINEAR_MEMORY_BYTES = 64 * 1024 * 1024;
let reactorPromise: Promise<{ exports: CoreWasmExports; loadMs: number }> | null = null;
// The load each instance came from, so that a caller can only retire the instance it used.
const reactorLoads = new WeakMap<CoreWasmExports, Promise<unknown>>();

// retireReactor makes the next call load a fresh instance, unless a newer one has already replaced the one used.
function retireReactor(used: CoreWasmExports): void {
  if (reactorPromise && reactorLoads.get(used) === reactorPromise) reactorPromise = null;
}

function createBrowserWasiImports(getMemory: () => WebAssembly.Memory): WebAssembly.Imports {
  const baseWasi: Record<string, (...args: number[]) => number> = {
    args_sizes_get(argcPtr: number, argvBufSizePtr: number): number {
      const dv = new DataView(getMemory().buffer);
      dv.setUint32(argcPtr, 1, true);
      dv.setUint32(argvBufSizePtr, 15, true);
      return 0;
    },
    args_get(argvPtr: number, argvBufPtr: number): number {
      const buf = getMemory().buffer;
      new DataView(buf).setUint32(argvPtr, argvBufPtr, true);
      const name = utf8Encoder.encode('edgefetch-wasm\0');
      new Uint8Array(buf, argvBufPtr, name.byteLength).set(name);
      return 0;
    },
    environ_sizes_get(countPtr: number, bufSizePtr: number): number {
      const dv = new DataView(getMemory().buffer);
      dv.setUint32(countPtr, 0, true);
      dv.setUint32(bufSizePtr, 0, true);
      return 0;
    },
    environ_get: () => 0,
    clock_time_get(_id: number, _precision: number, timePtr: number): number {
      new DataView(getMemory().buffer).setBigUint64(timePtr, BigInt(Math.max(1, Date.now())) * 1_000_000n, true);
      return 0;
    },
    fd_write(_fd: number, iovsPtr: number, iovsLen: number, nwrittenPtr: number): number {
      const dv = new DataView(getMemory().buffer);
      let total = 0;
      for (let i = 0; i < iovsLen; i++) total += dv.getUint32(iovsPtr + i * 8 + 4, true);
      dv.setUint32(nwrittenPtr, total, true);
      return 0;
    },
    fd_read(_fd: number, _iovsPtr: number, _iovsLen: number, nreadPtr: number): number {
      new DataView(getMemory().buffer).setUint32(nreadPtr, 0, true);
      return 0;
    },
    fd_close: () => 0,
    fd_fdstat_get(fd: number, statPtr: number): number {
      if (fd < 0 || fd > 2) return 8;
      const buf = getMemory().buffer;
      new Uint8Array(buf, statPtr, 24).fill(0);
      new DataView(buf).setUint8(statPtr, 2);
      return 0;
    },
    fd_fdstat_set_flags: () => 0,
    fd_prestat_get: () => 8,
    fd_prestat_dir_name: () => 8,
    path_open: () => 44,
    path_filestat_get: () => 44,
    random_get(bufPtr: number, bufLen: number): number {
      const target = new Uint8Array(getMemory().buffer, bufPtr, bufLen);
      let off = 0;
      while (off < bufLen) {
        const chunk = Math.min(65_536, bufLen - off);
        crypto.getRandomValues(target.subarray(off, off + chunk));
        off += chunk;
      }
      return 0;
    },
    sched_yield: () => 0,
    poll_oneoff(_inPtr: number, _outPtr: number, _nsub: number, neventsPtr: number): number {
      new DataView(getMemory().buffer).setUint32(neventsPtr, 0, true);
      return 0;
    },
    proc_exit(code: number): never {
      throw new Error(`edgefetch-core.wasm exited with code ${code}`);
    },
  };

  return {
    wasi_snapshot_preview1: new Proxy(baseWasi, {
      get(target, prop: string) {
        return prop in target ? target[prop] : () => 52;
      },
    }) as unknown as WebAssembly.ModuleImports,
  };
}

export async function loadPlaygroundWasmReactor(): Promise<{ exports: CoreWasmExports; loadMs: number }> {
  // Callers that waited on the same oversized instance share one reload: only the first to see it clears the promise.
  while (reactorPromise) {
    const awaited = reactorPromise;
    const existing = await awaited;
    if (existing.exports.memory.buffer.byteLength <= WASM_MAX_LINEAR_MEMORY_BYTES) {
      return existing;
    }
    if (reactorPromise === awaited) reactorPromise = null;
  }

  const load = (async () => {
    const t0 = performance.now();
    // Strict Security Invariant: ONLY fetch the fixed same-origin static WASM bundle; fetchLive is the only function that asks other sites.
    const assetUrl: string = SAME_ORIGIN_WASM_ASSET_PATH;
    if (assetUrl !== '/wasm/edgefetch-core.wasm.gz') {
      throw new Error('Security invariant violation: unexpected asset path');
    }
    const response = await window.fetch(assetUrl, { credentials: 'same-origin' });
    if (!response.ok || !response.body) {
      throw new Error(`Failed to load ${assetUrl} (HTTP ${response.status})`);
    }

    // Peek first 2 bytes so both raw .wasm.gz streams (0x1f 0x8b -> DecompressionStream('gzip'))
    // and servers that auto-apply Content-Encoding: gzip (0x00 0x61 -> '\0asm') stream cleanly.
    const reader = response.body.getReader();
    const initialChunks: Uint8Array[] = [];
    let bufferedBytes = 0;
    while (bufferedBytes < 2) {
      const part = await reader.read();
      if (part.done) break;
      if (part.value && part.value.byteLength > 0) {
        initialChunks.push(part.value);
        bufferedBytes += part.value.byteLength;
      }
    }
    if (bufferedBytes < 2) {
      throw new Error('Received empty WASM bundle');
    }
    const header = new Uint8Array(2);
    let copied = 0;
    for (const chunk of initialChunks) {
      const take = Math.min(2 - copied, chunk.byteLength);
      header.set(chunk.subarray(0, take), copied);
      copied += take;
      if (copied === 2) break;
    }
    const isGzipStream = header[0] === 0x1f && header[1] === 0x8b;
    const rawStream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of initialChunks) {
          controller.enqueue(chunk);
        }
      },
      async pull(controller) {
        const next = await reader.read();
        if (next.done) controller.close();
        else if (next.value) controller.enqueue(next.value);
      },
      cancel(reason) {
        return reader.cancel(reason);
      },
    });

    const decompressedStream = isGzipStream
      ? rawStream.pipeThrough(new DecompressionStream('gzip'))
      : rawStream;

    const wasmBytes = await new Response(decompressedStream).arrayBuffer();
    let instanceRef: WebAssembly.Instance | null = null;
    const imports = createBrowserWasiImports(() => (instanceRef!.exports as CoreWasmExports).memory);
    const instantiated = await WebAssembly.instantiate(wasmBytes, imports);
    instanceRef = instantiated.instance;
    const exports = instanceRef.exports as CoreWasmExports;
    exports._initialize();
    return { exports, loadMs: performance.now() - t0 };
  })();
  load.then(
    (loaded) => reactorLoads.set(loaded.exports, load),
    () => {
      if (reactorPromise === load) reactorPromise = null;
    },
  );
  reactorPromise = load;
  return load;
}

export interface WasmFixtureEvalResponse {
  ok: boolean;
  validationError?: string;
  adapterId?: string;
  extracted: boolean;
  matchedRoute?: 'twin' | 'html' | '';
  extractorId?: string;
  twinMatched: boolean;
  twin?: {
    id: string;
    adapterId: string;
    fetchUrl: string;
    kind: string;
    accept: string;
    method?: string;
    companionUrl?: string;
    authMode?: string;
  };
  htmlRouteMatch: boolean;
  doc?: {
    title: string;
    description?: string;
    author?: string;
    publishedTime?: string;
    markdown: string;
    links?: string[];
    records?: Array<Record<string, unknown>>;
    total?: number;
    returned?: number;
    truncated?: boolean;
    nextCursor?: string;
  };
  contentState?: string;
}

export async function evaluateFixtureInBrowserWasm(params: {
  manifestJson: string;
  url: string;
  body: string;
}): Promise<{ response: WasmFixtureEvalResponse; wasmMs: number; loadMs: number }> {
  const { exports, loadMs } = await loadPlaygroundWasmReactor();
  const t0 = performance.now();

  const metaBytes = utf8Encoder.encode(
    JSON.stringify({
      op: 'eval_adapter_fixture',
      meta: {
        manifestJson: params.manifestJson,
        url: params.url.trim(),
        contentType: guessContentType(params.body),
        mode: 'auto',
        // A scrape reads the main content by default; the evaluator then adds the page text below a thin card as a scrape does.
        onlyMainContent: true,
      },
    }),
  );
  const bodyBytes = utf8Encoder.encode(params.body);
  const totalLen = metaBytes.byteLength + bodyBytes.byteLength;
  let jsonText = '{}';
  let wasmMs = 0;
  try {
    const inPtr = exports.ef_in_ptr(totalLen) >>> 0;
    if (!inPtr && totalLen > 0) {
      throw new Error(`The sample is too large (${(totalLen / 1_048_576).toFixed(1)} MiB). The limit here is 4 MiB.`);
    }
    const mem = new Uint8Array(exports.memory.buffer);
    mem.set(metaBytes, inPtr);
    if (bodyBytes.byteLength > 0) {
      mem.set(bodyBytes, inPtr + metaBytes.byteLength);
    }
    const outLen = exports.ef_call_raw(metaBytes.byteLength, totalLen) >>> 0;
    const outPtr = exports.ef_out_ptr() >>> 0;
    jsonText = outLen > 0 ? utf8Decoder.decode(new Uint8Array(exports.memory.buffer, outPtr, outLen)) : '{}';
    wasmMs = performance.now() - t0;
    if (exports.memory.buffer.byteLength > WASM_MAX_LINEAR_MEMORY_BYTES) {
      retireReactor(exports);
    }
  } catch (err) {
    if (err instanceof WebAssembly.RuntimeError || exports.memory.buffer.byteLength > WASM_MAX_LINEAR_MEMORY_BYTES) {
      retireReactor(exports);
    }
    throw err;
  }
  const parsed = JSON.parse(jsonText) as WasmFixtureEvalResponse & { error?: string };
  if (parsed.error && !('ok' in parsed)) {
    throw new Error(parsed.error);
  }
  return { response: parsed, wasmMs, loadMs };
}
