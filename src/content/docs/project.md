---
title: Status, license and contact
description: Where the project stands, what the licenses allow, where the documentation is, and how to get in touch.
---

## Status

EdgeFetch started in November 2026. One person maintains it, and most changes were written and merged by AI coding agents.
Pull requests to `main` must pass nine automated checks, though no human review is required and the maintainer can bypass
the rules. Releases are signed in CI with a key that only jobs running from a version tag can use, and published version
tags cannot be moved or deleted. The current version is {{version}}. Releases are frequent; the
[changelog](https://github.com/bartrumb/edgefetch/blob/main/CHANGELOG.md) lists them.

## License

The command line, self-hosted Go hub (`internal/hub/`), nodes, SDKs and site adapters (`internal/extract/adapters/`) are
[MIT](https://github.com/bartrumb/edgefetch/blob/main/LICENSE).

The Cloudflare Workers hub (`hub/`) is [FSL-1.1-MIT](https://github.com/bartrumb/edgefetch/blob/main/hub/LICENSE). You can
read, change and run it yourself or inside your organization, but not sell it as a competing service. Each release becomes
MIT two years after it ships. This is not an open source license by the OSI's definition.

EdgeFetch and its raven logo are trademarks of Brett Bartrum. The licenses do not cover the name or the logo.

## Documentation in the repository

- [Usage and all settings](https://github.com/bartrumb/edgefetch/blob/main/docs/USAGE.md)
- [Site adapters](https://github.com/bartrumb/edgefetch/blob/main/docs/ADAPTERS.md)
- [Internals](https://github.com/bartrumb/edgefetch/blob/main/docs/INTERNALS.md) and the
  [hub and node protocol](https://github.com/bartrumb/edgefetch/blob/main/docs/PROTOCOL.md)
- [Security policy](https://github.com/bartrumb/edgefetch/blob/main/SECURITY.md) and
  [security log](https://github.com/bartrumb/edgefetch/blob/main/docs/SECURITY-LOG.md)
- [Benchmarks](https://github.com/bartrumb/edgefetch/tree/main/bench)

## Contact

- Questions: [GitHub Discussions](https://github.com/bartrumb/edgefetch/discussions)
- Bugs and adapter requests: [GitHub Issues](https://github.com/bartrumb/edgefetch/issues/new/choose)
- Anything else: [bot@edgefetch.dev](mailto:bot@edgefetch.dev)

## Support

EdgeFetch is free. You can [sponsor it on GitHub](https://github.com/sponsors/bartrumb) or buy something with the raven on
it from the [merch shop](https://merch.edgefetch.dev).
