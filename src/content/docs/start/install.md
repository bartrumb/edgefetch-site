---
title: Install
description: Homebrew, release archives, go install, container images and the Home Assistant add-on.
---

The current version is {{version}}.

## Homebrew

For macOS and Linux:

```bash
brew install bartrumb/tap/edgefetch
```

## Release archives

Download one from the [latest release](https://github.com/bartrumb/edgefetch/releases/latest), unpack it and put
`edgefetch` on your `PATH`. The binaries are static and need nothing else.

| System | Architectures |
|---|---|
| Linux | `amd64`, `arm64`, `arm`, `mipsle` |
| macOS | `amd64`, `arm64` |
| Windows | `amd64`, `arm64` |
| FreeBSD | `amd64`, `arm64` |

[Verify a release](/guides/verify-release/) shows how to check the signature.

## Go

With Go 1.26 or later:

```bash
go install github.com/bartrumb/edgefetch/v2/cmd/edgefetch@latest
```

## Container images

The images are for `linux/amd64` and `linux/arm64` and need no login.

| Image | Contents |
|---|---|
| `ghcr.io/bartrumb/edgefetch-agent:{{version}}` | A node with Chromium and Poppler |
| `ghcr.io/bartrumb/edgefetch-agent:{{version}}-lite` | A node without a browser, about 10 MB to download |
| `ghcr.io/bartrumb/edgefetch:{{version}}` | A hub and a node in one container |

The tags `latest` and `lite` follow the newest release. [Run nodes](/guides/workers/) and
[Run a hub](/guides/deploy-hub/) have the commands.

## Home Assistant

Add `https://github.com/bartrumb/edgefetch` as an add-on repository. See [Home Assistant](/guides/home-assistant/).

## Update

```bash
edgefetch update --check    # is there a newer version?
edgefetch update            # check its signature and install it
```

Nothing updates by itself. If you installed with Homebrew, use `brew upgrade edgefetch`.

## Check the machine

```bash
edgefetch doctor
```

It reports whether the private-address filter works, which browser it found, and whether `pdftotext` is installed.
`pdftotext` is optional; without it, EdgeFetch uses its own PDF reader.
