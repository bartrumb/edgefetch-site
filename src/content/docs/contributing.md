---
title: Contributing
description: What helps EdgeFetch, and how code contributions work.
---

Everyone is welcome to open an [issue](https://github.com/bartrumb/edgefetch/issues/new/choose):

- A bug. `edgefetch bug-report <url>` prints the details to paste. Read them first.
- A request for a site adapter. Include a few public URLs.
- A page that was wrongly called a bot challenge, or a challenge that was missed.
- A report that EdgeFetch works, or does not, on your router, NAS or other hardware.

## Code

Pull requests with code are by invitation. Open an issue first and say what you want to change. If it fits, the maintainer
adds your account to
[`.github/VOUCHED.td`](https://github.com/bartrumb/edgefetch/blob/main/.github/VOUCHED.td). Pull requests from other
accounts are blocked by CI.

A [site adapter](/adapters/write/) is the easiest start, because it is one YAML file and a recorded response.

Some changes are never accepted: anything that weakens the `robots.txt` check, the delays or the private-network check,
and anything that gets around a site's defences, such as CAPTCHA solvers, stealth browsers or rotating proxies.

Sign commits with `git commit -s`. Contributions are licensed under MIT.

[CONTRIBUTING.md](https://github.com/bartrumb/edgefetch/blob/main/.github/CONTRIBUTING.md) has the full rules and the commands to
run before you open a pull request.

## This site

Its source is [bartrumb/edgefetch-site](https://github.com/bartrumb/edgefetch-site). Corrections are welcome there.

## Security problems

Do not open a public issue. Use the
[private form](https://github.com/bartrumb/edgefetch/security/advisories/new).
