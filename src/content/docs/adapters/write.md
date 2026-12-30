---
title: Write an adapter
description: Add a site to EdgeFetch with one YAML file and one recorded response.
---

An adapter is a YAML file and a recorded response to test it with. You can write and test one for yourself at any time. To
contribute it, open an issue first, because [pull requests are by invitation](/contributing/#code).

Adapters are data, not code. That makes them quick to review and to repair: a wrong field is a one-line change, and an
adapter can do nothing except pick values and format them. A few adapters, for formats YAML cannot describe, call a
vetted Go function instead; the [directory](/adapters/directory/) marks them "YAML and Go".

## 1. Check robots.txt

Open `https://<site>/robots.txt`. The path you want to use must be allowed for all user agents, including the API path.
Some sites allow their pages and disallow their API. Then read the page instead.

If the site does not allow automated access at all, do not write an adapter.

## 2. Create the files

You need Git, Go and Node.js.

```bash
git clone https://github.com/bartrumb/edgefetch.git
cd edgefetch/hub
npm ci
npm run adapter:new developer/my-registry       # reads a JSON, XML or CSV address
npm run adapter:new jobs/my-board --html        # reads the page itself
```

This creates `internal/extract/adapters/<category>/<id>/` with `adapter.yaml` and `fixtures/default.json`. The categories
are `developer`, `genai`, `jobs`, `finance`, `public-records`, `research-health` and `commerce-social`.

## 3. Fill in the YAML

This example turns a package page into a request to the registry's API:

```yaml
id: my-registry
name: My Registry
category: developer
dsl: 2
auth_mode: pub
description: Reads package pages from the registry's JSON API.
domains:
  - registry.example.org
exampleUrls:
  - https://registry.example.org/pkg/edgefetch

match:                       # which addresses
  exactSegments: true
  pathSegments:
    - pkg
    - param: pkg
      charset: pkg
      minLen: 1
      maxLen: 80

twin:                        # what to request instead
  fetchUrl: https://registry.example.org/api/v1/packages/{pkg}.json
  kind: json
  accept: application/json

dslV2:
  guard:                     # give up on anything else
    rejectJsonError: true
    requireFields: [name]
  source:
    kind: json
  vars:                      # values to pick
    name:
      paths: [name]
    version:
      paths: [latest_version, version]
    summary:
      paths: [description, summary]
      trim: true
  emit:                      # the Markdown
    titleTemplate: "{name} {version}"
    titleWhenVar: version
    titleFallbackTemplate: "{name}"
    introVar: summary
    bullets:
      - label: Install
        template: "`my-pkg add {name}`"
```

If a required field is missing, the adapter returns nothing and EdgeFetch reads the ordinary page. Make the guard strict,
so that an error page never comes out as a result.

Never put a key in the file. For an official API that needs one, set `auth_mode: key`. `strict_robots: true` prevents
ordinary callers from bypassing `robots.txt` (though an operator can still override it for hosts explicitly listed in
`ROBOTS_BYPASS_HOSTS`), and `min_interval_ms` sets a longer delay.

You can try ideas in the [playground](/adapters/playground/). All fields are in
[docs/ADAPTERS.md](https://github.com/bartrumb/edgefetch/blob/main/docs/ADAPTERS.md).

## 4. Record and test

```bash
npm run adapter:compile
npm run adapter:test -- my-registry https://registry.example.org/pkg/edgefetch --record
npm run adapter:dev my-registry       # shows the difference each time you save
npm run adapter:check
npm run adapter:test                  # all adapters
```

`--record` checks `robots.txt`, fetches the page once and saves the response. Look at the Markdown before you keep it, and
remove personal data from the recording.

Then record what the adapter returns, from the repository root:

```bash
UPDATE_ADAPTER_GOLDENS=1 go test ./internal/extract -run TestAdapterGoldens
```

Commit only `adapter.yaml`, the files in `fixtures/` and the adapter's file in `internal/extract/testdata/adapter_goldens`.
Compiling changes other files too, but CI creates those again.

## With an AI coding agent

An agent can do steps 2 to 4. Give it
[docs/ADAPTER-AGENT-PROMPT.md](https://github.com/bartrumb/edgefetch/blob/main/docs/ADAPTER-AGENT-PROMPT.md) and the site's
URL. Check `robots.txt` yourself, and compare the result with the live page. An agent can write an adapter that passes its
own recording and still reads the wrong field.
