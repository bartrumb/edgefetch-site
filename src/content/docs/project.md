---
title: Status, license and contact
description: Where the project stands, what the MIT license allows, where the documentation is, and how to get in touch.
---

## Status

EdgeFetch started in November 2026. One person maintains it, and AI coding agents write most changes. Automated review
rounds also tested it for vulnerabilities; each confirmed bug and fix is documented in the
[security log](https://github.com/bartrumb/edgefetch/blob/main/docs/SECURITY-LOG.md). There has been **no independent
third-party security audit** yet.

Because GitHub does not let a solo maintainer self-approve pull requests, branch protection relies on automated checks in
[`.github/workflows/ci.yml`](https://github.com/bartrumb/edgefetch/blob/main/.github/workflows/ci.yml) rather than
mandatory human review, and the maintainer can bypass the rules. Releases are signed in CI with a key that only jobs
running from a version tag can use, and published version tags cannot be moved or deleted. The current version is
{{version}}. See the [changelog](https://github.com/bartrumb/edgefetch/blob/main/CHANGELOG.md) for release notes.

## License

The entire repository — CLI, worker nodes, self-hosted Go hub (`internal/hub/`), Cloudflare Workers hub (`hub/`), SDKs,
and site adapters (`internal/extract/adapters/`) — is open source under the
[MIT License](https://github.com/bartrumb/edgefetch/blob/main/LICENSE).

EdgeFetch and its raven logo are trademarks of Brett Bartrum. The license does not cover the name or the logo.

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

EdgeFetch is free and MIT-licensed. You can [sponsor development on GitHub](https://github.com/sponsors/bartrumb).
