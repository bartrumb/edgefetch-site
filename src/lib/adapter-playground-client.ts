import { isAlias, isMap, isPair, isScalar, isSeq, LineCounter, parseDocument } from 'yaml';

export const SAME_ORIGIN_WASM_ASSET_PATH = '/wasm/edgefetch-core.wasm.gz' as const;

export interface PlaygroundPreset {
  id: string;
  label: string;
  summary: string;
  /** One-click edit of the recipe: replaces `find` with `replace` once. `result` says what to look for. */
  tryIt: { button: string; find: string; replace: string; result: string };
  url: string;
  contentType: 'application/json' | 'text/html' | 'text/csv' | 'application/xml';
  yaml: string;
  fixtureBody: string;
  negativeBody?: string;
}

export const PLAYGROUND_PRESETS: readonly PlaygroundPreset[] = [
  {
    id: 'json-twin',
    label: 'Software package',
    summary:
      'You ask for a package page. The recipe sends EdgeFetch to the site\'s own data feed (JSON) instead, which is smaller and more exact than the page.',
    tryIt: {
      button: 'Rename a label',
      find: 'label: Total Downloads',
      replace: 'label: Times installed',
      result: '"Total Downloads" in the result is now "Times installed".',
    },
    url: 'https://rubygems.org/gems/rails',
    contentType: 'application/json',
    yaml: `id: rubygems-v2-demo
name: RubyGems package
category: developer
dsl: 2
description: Reads a gem and its versions from the RubyGems API.
domains:
  - rubygems.org
  - www.rubygems.org
exampleUrls:
  - https://rubygems.org/gems/rails

match:
  exactSegments: false
  pathSegments:
    - gems
    - param: gem
      charset: pkg
      minLen: 1
      maxLen: 80

twin:
  fetchUrl: https://rubygems.org/api/v1/gems/{gem}.json
  kind: json
  accept: application/json

dslV2:
  guard:
    rejectJsonError: true
    requireFields: [name]
  source:
    kind: json
  vars:
    name:
      paths: [name]
    version:
      paths: [version]
    info:
      paths: [info]
      trim: true
    authors:
      paths: [authors]
    licenses:
      paths: [licenses]
      join: ", "
    downloads:
      paths: [downloads]
      steps:
        - op: formatNumber
          number:
            thousandsSep: ","
    published:
      paths: [version_created_at]
      steps:
        - op: formatDate
          date:
            output: isoDate
    repo:
      paths: [source_code_uri, homepage_uri]
      requireHttps: true
    docs:
      paths: [documentation_uri]
      requireHttps: true
  emit:
    titleTemplate: "{name} {version} (RubyGem)"
    descriptionVar: info
    authorVar: authors
    publishedTimeVar: published
    introVar: info
    bullets:
      - label: Install
        template: "\`gem install {name}\`"
      - label: Total Downloads
        template: "{downloads}"
        whenVar: downloads
      - label: License
        template: "{licenses}"
        whenVar: licenses
      - label: Published
        template: "{published}"
        whenVar: published
    linksVars: [repo, docs]
    sections:
      - heading: Recent Releases
        arrayPath: versions
        itemVars:
          num:
            paths: [number]
          date:
            paths: [built_at]
            steps:
              - op: formatDate
                date:
                  output: isoDate
          platform:
            paths: [platform]
        columns:
          - header: Version
            template: "\`{num}\`"
          - header: Released
            template: "{date}"
          - header: Platform
            template: "{platform}"
        recordFields:
          gem: "{name}"
          version: "{num}"
          released: "{date}"
          platform: "{platform}"
`,
    fixtureBody: JSON.stringify(
      {
        name: 'rails',
        version: '8.0.1',
        downloads: 584912300,
        version_created_at: '2025-12-13T18:24:00Z',
        info: 'Ruby on Rails is a full-stack web framework optimized for programmer happiness and sustainable productivity.',
        licenses: ['MIT'],
        authors: 'David Heinemeier Hansson',
        source_code_uri: 'https://github.com/rails/rails',
        documentation_uri: 'https://api.rubyonrails.org/v8.0.1/',
        versions: [
          { number: '8.0.1', built_at: '2025-12-13T18:24:00Z', platform: 'ruby' },
          { number: '8.0.0', built_at: '2025-11-07T16:10:00Z', platform: 'ruby' },
          { number: '7.2.2', built_at: '2025-10-30T14:05:00Z', platform: 'ruby' },
        ],
      },
      null,
      2,
    ),
    negativeBody: JSON.stringify({ error: 'This rubygem could not be found.' }, null, 2),
  },
  {
    id: 'html-page',
    label: 'Product page',
    summary:
      'This site has no data feed, so the recipe picks the name, the specifications and the variants out of the web page (HTML).',
    tryIt: {
      button: 'Rename a heading',
      find: 'heading: Available Drive Variants',
      replace: 'heading: Sizes you can buy',
      result: 'The heading above the variants is now "Sizes you can buy".',
    },
    url: 'https://catalog.example.com/hardware/torque-wrench-pro',
    contentType: 'text/html',
    yaml: `id: hardware-specs-html
name: Hardware catalog
category: commerce-social
dsl: 2
description: Reads the specifications and variants of a product page.
domains:
  - catalog.example.com
exampleUrls:
  - https://catalog.example.com/hardware/torque-wrench-pro

htmlRoutes:
  - id: hardware-specs-html
    match:
      pathPrefix: /hardware/
    mode: dsl_v2
    dslV2:
      guard:
        rejectNegativeShell: true
        requireVars: [title]
      source:
        kind: html
        html:
          jsonLdTypes: [Product]
          tables:
            specs:
              css: "table.spec-sheet"
              mode: kv
          selectAll:
            variants:
              css: "ul.sku-grid > li.sku-card"
              fields:
                sku:
                  cssAttr:
                    selector: ""
                    attr: data-sku
                drive:
                  cssText: [".drive-size"]
                range:
                  cssText: [".torque-range"]
                url:
                  cssAttr:
                    selector: "a.sku-link"
                    attr: href
      vars:
        title:
          jsonLdPaths: [name]
          cssText: [h1]
          trim: true
        summary:
          jsonLdPaths: [description]
          metaKeys: [description]
          trim: true
        brand:
          jsonLdPaths: ["brand.name"]
          trim: true
      emit:
        titleTemplate: "{title}"
        descriptionVar: summary
        authorVar: brand
        introVar: summary
        bullets:
          - label: Manufacturer
            template: "{brand}"
            whenVar: brand
        kvTables:
          - heading: Calibration Specifications
            path: specs
            includeRest: true
        sections:
          - heading: Available Drive Variants
            arrayPath: variants
            itemVars:
              sku:
                paths: [sku]
              drive:
                paths: [drive]
              range:
                paths: [range]
              link:
                paths: [url]
                requireHttps: true
            collectLinkVars: [link]
            columns:
              - header: SKU
                template: "\`{sku}\`"
              - header: Drive
                template: "{drive}"
              - header: Range
                template: "{range}"
            recordFields:
              sku: "{sku}"
              drive: "{drive}"
              torqueRange: "{range}"
              url: "{link}"
`,
    fixtureBody: `<!doctype html>
<html lang="en">
<head>
  <title>Digital Torque Wrench Pro | Precision Workshop Catalog</title>
  <meta name="description" content="ISO 6789-calibrated digital torque wrench with +/- 1.5% clockwise accuracy and peak/track LED telemetry." />
  <script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@type": "Product",
      "name": "Digital Torque Wrench Pro",
      "description": "ISO 6789-calibrated digital torque wrench with +/- 1.5% clockwise accuracy and peak/track LED telemetry.",
      "brand": { "@type": "Brand", "name": "Apex Metrology" }
    }
  </script>
</head>
<body>
  <main>
    <h1>Digital Torque Wrench Pro</h1>
    <table class="spec-sheet">
      <tr><th>Calibration Standard</th><td>ISO 6789-2:2017</td></tr>
      <tr><th>Clockwise Accuracy</th><td>+/- 1.5%</td></tr>
      <tr><th>Head Teeth</th><td>72-tooth sealed ratchet</td></tr>
      <tr><th>Ingress Rating</th><td>IP54 workshop oil/dust resistant</td></tr>
    </table>
    <ul class="sku-grid">
      <li class="sku-card" data-sku="TW-PRO-025">
        <span class="drive-size">1/4 in</span>
        <span class="torque-range">1.5 – 30 Nm</span>
        <a class="sku-link" href="https://catalog.example.com/hardware/torque-wrench-pro/tw-pro-025">Spec sheet</a>
      </li>
      <li class="sku-card" data-sku="TW-PRO-038">
        <span class="drive-size">3/8 in</span>
        <span class="torque-range">10 – 135 Nm</span>
        <a class="sku-link" href="https://catalog.example.com/hardware/torque-wrench-pro/tw-pro-038">Spec sheet</a>
      </li>
      <li class="sku-card" data-sku="TW-PRO-050">
        <span class="drive-size">1/2 in</span>
        <span class="torque-range">20 – 340 Nm</span>
        <a class="sku-link" href="https://catalog.example.com/hardware/torque-wrench-pro/tw-pro-050">Spec sheet</a>
      </li>
    </ul>
  </main>
</body>
</html>`,
    negativeBody: `<!doctype html><html><head><title>Just a moment...</title></head><body><h1>404 Not Found</h1><p>Cloudflare challenge shell</p></body></html>`,
  },
  {
    id: 'csv-feed',
    label: 'Spreadsheet (CSV)',
    summary:
      'The site publishes security warnings as a CSV file. The recipe keeps the active ones and puts the most severe first.',
    tryIt: {
      button: 'Show the least severe first',
      find: 'dir: desc',
      replace: 'dir: asc',
      result: 'The table now starts with the lowest score, 8.2.',
    },
    url: 'https://feeds.example.com/advisories/kev.csv',
    contentType: 'text/csv',
    yaml: `id: advisories-csv-feed
name: Security advisories
category: public-records
dsl: 2
description: Lists the active advisories, most severe first.
domains:
  - feeds.example.com
exampleUrls:
  - https://feeds.example.com/advisories/kev.csv

match:
  pathEquals: [/advisories/kev.csv]

twin:
  fetchUrl: https://feeds.example.com/advisories/kev.csv
  kind: text
  accept: text/plain

dslV2:
  source:
    kind: delimited
    delimited:
      sep: ","
      intoField: rows
  collections:
    activeFindings:
      arrayPath: rows
      filter:
        all:
          - field: status
            op: equals
            value: active
      sort:
        - field: cvss
          dir: desc
          type: num
      limit: 20
  vars:
    activeCount:
      paths: [activeFindings]
      steps:
        - op: count
  emit:
    titleTemplate: "Active Security Advisories ({activeCount})"
    descriptionTemplate: "Active advisories, sorted by severity."
    sections:
      - heading: Active Advisories by CVSS
        arrayPath: activeFindings
        itemVars:
          cve:
            paths: [cve_id]
          vendor:
            paths: [vendor]
          product:
            paths: [product]
          score:
            paths: [cvss]
          due:
            paths: [due_date]
          url:
            paths: [advisory_url]
            requireHttps: true
        collectLinkVars: [url]
        columns:
          - header: CVE
            template: "\`{cve}\`"
          - header: CVSS
            template: "{score}"
          - header: Product
            template: "{vendor} {product}"
          - header: Due Date
            template: "{due}"
        recordFields:
          cve: "{cve}"
          cvss: "{score}"
          vendor: "{vendor}"
          product: "{product}"
          dueDate: "{due}"
`,
    fixtureBody: [
      'cve_id,vendor,product,status,cvss,due_date,advisory_url',
      'CVE-2026-4101,Acme Cloud,Edge Gateway,active,8.2,2026-12-20,https://feeds.example.com/advisories/CVE-2026-4101',
      'CVE-2025-1904,Legacy Corp,Archive Agent,superseded,9.9,2025-09-01,https://feeds.example.com/advisories/CVE-2025-1904',
      'CVE-2026-4412,Northwind,TLS Router,active,9.8,2026-12-10,https://feeds.example.com/advisories/CVE-2026-4412',
      'CVE-2026-4290,Fabrikam,Auth Broker,active,9.1,2026-12-15,https://feeds.example.com/advisories/CVE-2026-4290',
    ].join('\n'),
  },
  {
    id: 'xml-feed',
    label: 'News feed (XML)',
    summary:
      'The site publishes its releases as a feed. The recipe leaves out test versions and sorts the rest by date.',
    tryIt: {
      button: 'Show only the newest',
      find: 'limit: 10',
      replace: 'limit: 1',
      result: 'The table now has one release, v1.4.0.',
    },
    url: 'https://releases.example.com/app/releases.atom',
    contentType: 'application/xml',
    yaml: `id: releases-atom-feed
name: Release feed
category: developer
dsl: 2
description: Lists the stable releases, newest first.
domains:
  - releases.example.com
exampleUrls:
  - https://releases.example.com/app/releases.atom

match:
  pathEquals: [/app/releases.atom]

twin:
  fetchUrl: https://releases.example.com/app/releases.atom
  kind: text
  accept: application/atom+xml

dslV2:
  source:
    kind: xml
    xml:
      itemTags: [entry]
      intoField: entries
      fields:
        title:
          tags: [title]
        updated:
          tags: [updated]
        link:
          tags: ["link[rel=alternate]@href", "link@href", link]
        summary:
          tags: [summary]
  collections:
    stableEntries:
      arrayPath: entries
      filter:
        all:
          - field: title
            op: notSuffix
            value: "-rc1"
            ignoreCase: true
      sort:
        - field: updated
          dir: desc
          type: date
      limit: 10
  vars:
    stableCount:
      paths: [stableEntries]
      steps:
        - op: count
  emit:
    titleTemplate: "Stable Releases ({stableCount})"
    sections:
      - heading: Release Timeline
        arrayPath: stableEntries
        itemVars:
          ver:
            paths: [title]
          date:
            paths: [updated]
            steps:
              - op: formatDate
                date:
                  output: isoDate
          notes:
            paths: [summary]
          href:
            paths: [link]
            requireHttps: true
        collectLinkVars: [href]
        columns:
          - header: Release
            template: "\`{ver}\`"
          - header: Date
            template: "{date}"
          - header: Highlights
            template: "{notes}"
        recordFields:
          release: "{ver}"
          published: "{date}"
          url: "{href}"
`,
    fixtureBody: `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Example App releases</title>
  <entry>
    <title>v1.5.0-rc1</title>
    <updated>2026-12-02T06:00:00Z</updated>
    <link rel="alternate" href="https://releases.example.com/app/tag/v1.5.0-rc1" />
    <summary>A test version. The recipe leaves it out.</summary>
  </entry>
  <entry>
    <title>v1.4.0</title>
    <updated>2026-12-01T18:30:00Z</updated>
    <link rel="alternate" href="https://releases.example.com/app/tag/v1.4.0" />
    <summary>Dark mode and faster search.</summary>
  </entry>
  <entry>
    <title>v1.3.0</title>
    <updated>2026-11-24T15:00:00Z</updated>
    <link rel="alternate" href="https://releases.example.com/app/tag/v1.3.0" />
    <summary>Fixes sign-in on older phones.</summary>
  </entry>
</feed>`,
  },
];

// ── YAML 1.2 Core + LineCounter + Levenshtein Client Validator ──────────────────────────────────

const MANIFEST_ROOT_KEYS = [
  'id', 'name', 'category', 'description', 'domains', 'universalEngine', 'hashRoutes', 'exampleUrls',
  'auth_mode', 'requires_page_key_opt_in', 'user_agent_profile', 'min_interval_ms', 'max_cache_ttl_ms',
  'max_concurrent', 'strict_robots', 'dsl', 'dslV2', 'uses', 'params', 'justification',
  'match', 'twin', 'extract', 'routes', 'htmlRoutes', 'catalog',
];

const ROUTE_KEYS = ['match', 'twin', 'extract', 'dslV2', 'uses', 'params', 'justification'];

const TWIN_KEYS = [
  'id', 'fetchUrl', 'rawPathParams', 'overridePathIf', 'setQueryParams', 'defaultQueryParams',
  'kind', 'accept', 'method', 'requestBody', 'contentType', 'headers', 'maxBytes',
  'fallbackFetchUrl', 'companion', 'requires_page_key_opt_in', 'auth_mode',
];

const MATCH_KEYS = [
  'anyOf', 'hosts', 'excludeHosts', 'socrataHost', 'hostSubdomain', 'hostMap',
  'optionalLeadingLocale', 'exactSegments', 'minSegments', 'maxSegments',
  'pathPrefix', 'pathSuffix', 'pathEquals', 'pathContainsSegment',
  'excludeSegmentSuffixes', 'allSegmentsCharset', 'reservedFirstSegment',
  'scanSegment', 'splitOnSegment', 'arcgisRestLayer',
  'pathSegments', 'queryParams', 'derivedParams', 'defaults',
];

const DSL_V2_KEYS = ['dsl', 'guard', 'variants', 'source', 'collections', 'vars', 'emit', 'fallback'];

const DSL_V2_EMIT_KEYS = [
  'titleTemplate', 'titleWhenVar', 'titleFallbackTemplate', 'allowEmptyTitle',
  'descriptionVar', 'descriptionTemplate', 'authorVar', 'authorTemplate', 'publishedTimeVar',
  'templateMode', 'blockOrder', 'metaLine', 'metaLineItalic', 'metaItalicTemplate', 'metaItalicWhenVar',
  'blockquoteTemplate', 'blockquoteWhenVar', 'introVar', 'bullets', 'objectLinksPath',
  'kvTables', 'bodyVar', 'bodyFallbackHeading', 'footerItalicTemplate', 'footerItalicWhenVar',
  'sections', 'appendCurrentMdDelta', 'codeByPath',
  'linksVars', 'linkTemplates', 'preserveBodyLinksFromVar', 'recordFields', 'pagination',
];

const VALID_CATEGORIES = [
  'developer', 'genai', 'jobs', 'finance', 'public-records', 'research-health', 'commerce-social',
];

function levenshtein(a: string, b: string, maxDist = 3): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  const m = b.length;
  let prev = new Uint16Array(m + 1);
  let curr = new Uint16Array(m + 1);
  for (let j = 0; j <= m; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    const sc = a.charCodeAt(i - 1);
    for (let j = 1; j <= m; j++) {
      const cost = sc === b.charCodeAt(j - 1) ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[m] <= maxDist ? prev[m] : maxDist + 1;
}

function didYouMean(raw: string, candidates: readonly string[]): string {
  const lower = raw.toLowerCase();
  const collapsed = lower.replace(/[_-]/g, '');
  let best: string | null = null;
  let bestScore = 4;
  for (const c of candidates) {
    if (c === raw) continue;
    if (c.toLowerCase() === lower) return ` (did you mean "${c}"?)`;
    if (c.toLowerCase().replace(/[_-]/g, '') === collapsed) {
      best = c;
      bestScore = 1;
      continue;
    }
    const d = levenshtein(lower, c.toLowerCase(), 3);
    if (d < bestScore) {
      bestScore = d;
      best = c;
    }
  }
  return best && bestScore <= 3 ? ` (did you mean "${best}"?)` : '';
}

export interface YamlValidationResult {
  ok: boolean;
  manifestObj?: Record<string, unknown>;
  manifestJson?: string;
  error?: string;
  compileMs: number;
}

export function validatePlaygroundManifestYaml(rawYaml: string): YamlValidationResult {
  const t0 = performance.now();
  const lineCounter = new LineCounter();
  const doc = parseDocument(String(rawYaml ?? ''), {
    maxAliasCount: 0,
    merge: false,
    uniqueKeys: true,
    schema: 'core',
    lineCounter,
  });

  const locAt = (offset?: number | null): string => {
    if (typeof offset === 'number' && offset >= 0) {
      try {
        const lp = lineCounter.linePos(offset);
        return `adapter.yaml:${lp.line}:${lp.col}`;
      } catch {
        // Fallback below
      }
    }
    return 'adapter.yaml';
  };

  if (doc.errors.length > 0) {
    const first = doc.errors[0]!;
    const off = Array.isArray(first.pos) ? first.pos[0] : null;
    return {
      ok: false,
      error: `${locAt(off)}: YAML syntax error: ${first.message}`,
      compileMs: performance.now() - t0,
    };
  }

  const keyLocs = new Map<string, string>();
  const valLocs = new Map<string, string>();

  const checkAstAndIndex = (node: unknown, curPath: string): string | null => {
    if (!node || typeof node !== 'object') return null;
    if (isAlias(node)) {
      const off = Array.isArray((node as { range?: number[] }).range) ? (node as { range: number[] }).range[0] : null;
      return `${locAt(off)}: YAML aliases (*anchor) are forbidden in declarative manifests`;
    }
    const anyNode = node as { anchor?: string; range?: number[] };
    if (anyNode.anchor) {
      return `${locAt(anyNode.range?.[0])}: YAML anchors (&${anyNode.anchor}) are forbidden in declarative manifests`;
    }
    if (curPath && anyNode.range) {
      valLocs.set(curPath, locAt(anyNode.range[0]));
    }
    if (isMap(node)) {
      for (const pair of node.items) {
        if (!isPair(pair)) continue;
        if (!isScalar(pair.key) || typeof pair.key.value !== 'string') {
          const kRange = (pair.key as { range?: number[] } | null)?.range;
          return `${locAt(kRange?.[0])}: all YAML mapping keys must be plain ASCII strings`;
        }
        const k = pair.key.value;
        if (k === '<<') {
          return `${locAt(pair.key.range?.[0])}: YAML merge keys (<<) are forbidden`;
        }
        for (let i = 0; i < k.length; i++) {
          const ch = k.charCodeAt(i);
          if (ch < 0x20 || ch > 0x7e) {
            return `${locAt(pair.key.range?.[0])}: non-ASCII character in key "${k}" is forbidden`;
          }
        }
        const childPath = curPath ? `${curPath}.${k}` : k;
        keyLocs.set(childPath, locAt(pair.key.range?.[0]));
        const err = checkAstAndIndex(pair.value, childPath);
        if (err) return err;
      }
    } else if (isSeq(node)) {
      for (let idx = 0; idx < node.items.length; idx++) {
        const err = checkAstAndIndex(node.items[idx], `${curPath}[${idx}]`);
        if (err) return err;
      }
    }
    return null;
  };

  const astErr = checkAstAndIndex(doc.contents, '');
  if (astErr) {
    return { ok: false, error: astErr, compileMs: performance.now() - t0 };
  }

  const obj = doc.toJS({ maxAliasCount: 0 });
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return {
      ok: false,
      error: 'adapter.yaml:1:1: manifest root must be a YAML mapping',
      compileMs: performance.now() - t0,
    };
  }

  const checkAllowed = (
    target: unknown,
    allowed: readonly string[],
    pathPrefix: string,
    scopeLabel: string,
  ): string | null => {
    if (!target || typeof target !== 'object' || Array.isArray(target)) return null;
    const allowedSet = new Set(allowed);
    for (const k of Object.keys(target)) {
      if (!allowedSet.has(k)) {
        const lookup = pathPrefix ? `${pathPrefix}.${k}` : k;
        const loc = keyLocs.get(lookup) || 'adapter.yaml';
        return `${loc}: unknown or case-mismatched key "${k}" in ${scopeLabel}${didYouMean(k, allowed)}`;
      }
    }
    return null;
  };

  const rootRec = obj as Record<string, unknown>;
  const rootKeyErr = checkAllowed(rootRec, MANIFEST_ROOT_KEYS, '', 'manifest root');
  if (rootKeyErr) return { ok: false, error: rootKeyErr, compileMs: performance.now() - t0 };

  if (typeof rootRec.category === 'string' && !VALID_CATEGORIES.includes(rootRec.category)) {
    const loc = valLocs.get('category') || keyLocs.get('category') || 'adapter.yaml';
    return {
      ok: false,
      error: `${loc}: invalid category "${rootRec.category}"${didYouMean(rootRec.category, VALID_CATEGORIES)}`,
      compileMs: performance.now() - t0,
    };
  }

  const twinKeyErr = checkAllowed(rootRec.twin, TWIN_KEYS, 'twin', 'twin');
  if (twinKeyErr) return { ok: false, error: twinKeyErr, compileMs: performance.now() - t0 };

  const matchKeyErr = checkAllowed(rootRec.match, MATCH_KEYS, 'match', 'match');
  if (matchKeyErr) return { ok: false, error: matchKeyErr, compileMs: performance.now() - t0 };

  if (rootRec.dslV2 && typeof rootRec.dslV2 === 'object' && !Array.isArray(rootRec.dslV2)) {
    const d2 = rootRec.dslV2 as Record<string, unknown>;
    const d2Err = checkAllowed(d2, DSL_V2_KEYS, 'dslV2', 'dslV2');
    if (d2Err) return { ok: false, error: d2Err, compileMs: performance.now() - t0 };
    const emitErr = checkAllowed(d2.emit, DSL_V2_EMIT_KEYS, 'dslV2.emit', 'dslV2.emit');
    if (emitErr) return { ok: false, error: emitErr, compileMs: performance.now() - t0 };
  }

  if (Array.isArray(rootRec.routes)) {
    for (let i = 0; i < rootRec.routes.length; i++) {
      const r = rootRec.routes[i] as Record<string, unknown> | null;
      const rErr =
        checkAllowed(r, ROUTE_KEYS, `routes[${i}]`, `routes[${i}]`) ||
        checkAllowed(r?.twin, TWIN_KEYS, `routes[${i}].twin`, `routes[${i}].twin`) ||
        checkAllowed(r?.match, MATCH_KEYS, `routes[${i}].match`, `routes[${i}].match`);
      if (rErr) return { ok: false, error: rErr, compileMs: performance.now() - t0 };
    }
  }

  return {
    ok: true,
    manifestObj: rootRec,
    manifestJson: JSON.stringify(rootRec),
    compileMs: performance.now() - t0,
  };
}

// ── Lazy Same-Origin Gzip WASI Reactor Loader (Zero External Network Calls) ─────────────────────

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

let reactorPromise: Promise<{ exports: CoreWasmExports; loadMs: number }> | null = null;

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
  if (reactorPromise) return reactorPromise;

  reactorPromise = (async () => {
    const t0 = performance.now();
    // Strict Security Invariant: ONLY fetch the fixed same-origin static WASM bundle; never fetch user URLs.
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
    const first = await reader.read();
    if (first.done || !first.value || first.value.byteLength < 2) {
      throw new Error('Received empty WASM bundle');
    }
    const isGzipStream = first.value[0] === 0x1f && first.value[1] === 0x8b;
    const rawStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(first.value!);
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
  })().catch((err) => {
    reactorPromise = null;
    throw err;
  });

  return reactorPromise;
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
  contentType: string;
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
        contentType: params.contentType,
        mode: 'auto',
      },
    }),
  );
  const bodyBytes = utf8Encoder.encode(params.body);
  const totalLen = metaBytes.byteLength + bodyBytes.byteLength;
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
  const jsonText = outLen > 0 ? utf8Decoder.decode(new Uint8Array(exports.memory.buffer, outPtr, outLen)) : '{}';
  const wasmMs = performance.now() - t0;
  const parsed = JSON.parse(jsonText) as WasmFixtureEvalResponse & { error?: string };
  if (parsed.error && !('ok' in parsed)) {
    throw new Error(parsed.error);
  }
  return { response: parsed, wasmMs, loadMs };
}
