---
title: Contributing
description: How to help with EdgeFetch, the rules every pull request keeps, and the commands to run before you open one.
---

EdgeFetch combines an **open-source worker, SDKs, and site adapters ([MIT](https://github.com/bartrumb/edgefetch/blob/main/LICENSE))** with a **fair-source hub ([FSL-1.1-MIT](https://github.com/bartrumb/edgefetch/blob/main/hub/LICENSE), MIT after two years)**. Issues and pull requests are triaged weekly. The full guide is
[CONTRIBUTING.md](https://github.com/bartrumb/edgefetch/blob/main/CONTRIBUTING.md), and everyone
follows the [Code of Conduct](https://github.com/bartrumb/edgefetch/blob/main/CODE_OF_CONDUCT.md).

## How contributions work

EdgeFetch is maintainer-driven. **Issues, reproducible bug reports, WAF false-positive samples,
hardware reports and adapter requests are welcome from everyone. Code pull requests are by
invitation:** pull requests from GitHub accounts not listed in `.github/VOUCHED.td` are blocked
before privileged CI runs. To contribute an adapter or fix directly, open an issue first with the
proposed target or approach so the maintainer can coordinate and vouch your account.

## Where help matters most

- **Adapters.** A new site, job board or open-data portal is one declarative YAML manifest and one
  JSON fixture. Request one in an issue with sample public URLs and the site's `robots.txt` rules,
  or see [Write an adapter](/adapters/write/).
- **Bug reports.** `edgefetch bug-report <url>` prints a token-scrubbed diagnostic bundle to paste
  into an issue. See [Troubleshooting](/guides/troubleshooting/).
- **False-positive fixtures.** If EdgeFetch flagged a normal page as a bot challenge, or missed a
  real one, an HTML sample makes the classifier better for everyone
  (`internal/classify/waf_test.go` and `hub/src/waf.ts`).
- **Hardware reports.** Tell us EdgeFetch runs on your router, NAS, Raspberry Pi, FreeBSD box or
  Mac, so a platform can move from "build verified" to "live tested".
- **Docs.** This site lives in [bartrumb/edgefetch-site](https://github.com/bartrumb/edgefetch-site).
  Every page has its source there.

## Rules every pull request keeps

1. **Politeness can't get weaker.** No change may loosen robots.txt handling, `Retry-After` and
   `Crawl-delay`, or the dial-time IP checks.
2. **No ways around site defences (permanently out of scope).** Anti-bot fingerprinting, TLS/HTTP2
   fingerprint spoofing, stealth browser patches, CAPTCHA solvers, and rotating residential proxies
   are permanently out of scope.
3. **Every outbound call has a deadline.** Every network fetch carries a timeout and cancels or
   drains unread bodies; contributed adapters run inside a zero-secret, zero-network bulkhead.
4. **DCO sign-off & contributor vouching.** Sign commits with `git commit -s`; PRs from accounts
   not in `.github/VOUCHED.td` are blocked before privileged workflows run.
5. **Go first, and the supply chain stays small.** Logic is written once, in Go (`cmd/`,
   `internal/`); the Cloudflare hub calls it through the Go WebAssembly module
   (`cmd/edgefetch-wasm`) instead of re-implementing it in TypeScript, and there is no Node.js or
   Deno hub. The Go module keeps strictly one external dependency (`coder/websocket`), and the
   hub's runtime npm dependencies are two pinned packages (`jose` and `oauth4webapi`).
6. **Built-in adapters stay keyless (`MIT`).** All built-in adapters (`internal/extract/manifests/` and `hub/src/extractors/`) are MIT-licensed; paid services belong in operator settings, not in the
   adapter library.
7. **Tests come with changes.** Every fix or adapter includes a fixture or a unit test.
8. **Release files stay out of PRs.** Leave `.github/workflows/release.yml` and `keys/` alone
   unless the maintainer asks.

Invited AI-assisted pull requests are welcome if you've read every line yourself, checked robots.txt on
the live site, and run the tests below.

**Inbound = MIT + DCO (`git commit -s`):** By opening a pull request (whether to the `MIT` worker, SDKs, and adapters or to the `FSL-1.1-MIT` hub), you confirm you have the right to license and do license your contribution inbound under the [MIT License](https://github.com/bartrumb/edgefetch/blob/main/LICENSE) alongside your DCO sign-off. No separate CLA is required.

## Check your work locally

Go worker, CLI and Go hub (Go 1.26 or later):

```bash
gofmt -s -w .
go vet ./...
go test -race ./...
```

TypeScript hub (Node.js 22.5 or later):

```bash
cd hub
npm ci
npm run adapter:check
npm run type-check
npm test
npm run deploy:dry
```

Extraction benchmark:

```bash
node bench/run-bench.mjs
go test -bench=. -benchmem ./...
```

## Security issues

Please don't open a public issue. Report privately through
[GitHub Security Advisories](https://github.com/bartrumb/edgefetch/security/advisories/new).
