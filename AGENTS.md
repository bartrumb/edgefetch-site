## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)

## Verification & Accuracy

- Run `npm run build && npm run check` on Windows before committing and inspect the output for zero broken links, zero
  privacy hits, and zero stale adapter counts or version drift in `public/llms-full.txt` and `dist/`.
- Never hand-edit generated files or adapter counts out of lockstep with `bartrumb/edgefetch`; sync from the backing
  sweep/source and regenerate `public/llms-full.txt` via `npm run build`.
- Fix every duplicate or stale copy across `src/`, `public/diagrams/`, and `public/llms-full.txt` in the same change —
  never patch one page and leave sibling pages contradicting it.
