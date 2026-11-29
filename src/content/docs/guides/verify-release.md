---
title: Verify a release
description: Check the Ed25519 checksum signature and the SLSA build provenance of an EdgeFetch release, or self-update with automatic verification.
---

Every release has four things you can check yourself:

1. `checksums.txt`, the SHA-256 of every archive
2. `checksums.txt.sig`, an Ed25519 signature over that file
3. `release-manifest.json` and `release-manifest.json.sig`, a signed record of the tag, the commit
   it was built from, and the SHA-256 of `checksums.txt`
4. A GitHub SLSA build-provenance attestation for each archive, the checksum and manifest files,
   and each container image

Releases are built by the repository's GitHub Actions release workflow. Signing runs only in a
human-gated `release` environment, and the workflow refuses to publish an unsigned release.

## Automatic verified self-update (`edgefetch update`)

From `v2.7.0` onwards, the Go binary includes a built-in self-updater that downloads `checksums.txt` and `checksums.txt.sig`, verifies the Ed25519 signature against the embedded release public key (`crypto/ed25519`), checks the archive's SHA-256 hash before extracting, and atomically replaces the binary:

```bash
edgefetch update --check   # check whether a newer release exists
edgefetch update           # verify Ed25519 + SHA-256 and upgrade in place
```

## Manual verification

### 1. Download

```bash
gh release download v2.8.30 --repo bartrumb/edgefetch \
  --pattern 'checksums.txt*' \
  --pattern 'release-manifest.json*' \
  --pattern 'edgefetch_2.8.30_linux_amd64.tar.gz'
```

Archives are named `edgefetch_<version>_<os>_<arch>`: `.tar.gz` for Linux, macOS and FreeBSD, and
`.zip` for Windows. The `arch` part is `amd64`, `arm64`, `arm` (32-bit ARMv7, Linux only) or
`mipsle` (32-bit softfloat, Linux only).

### 2. Check the key and Ed25519 signatures

Fetch [`keys/release-signing-pub.pem`](https://github.com/bartrumb/edgefetch/blob/main/keys/release-signing-pub.pem)
from the repository and verify its SPKI DER SHA-256 fingerprint (`2ed9e6f815d727738d51bc48c176f2b63d5176c92975f52943fefcf0afe03272`). Official releases deliberately omit the public key from release assets so verifiers never rely on a key downloaded from the same bundle.

```bash
openssl pkey -pubin -in keys/release-signing-pub.pem -outform DER | sha256sum

openssl pkeyutl -verify -pubin -inkey keys/release-signing-pub.pem \
  -rawin -in checksums.txt -sigfile checksums.txt.sig
# Signature Verified Successfully

openssl pkeyutl -verify -pubin -inkey keys/release-signing-pub.pem \
  -rawin -in release-manifest.json -sigfile release-manifest.json.sig
# Signature Verified Successfully
```

`release-manifest.json` names the tag and commit; its `checksumsSha256` should equal
`sha256sum checksums.txt`.

### 3. Check the archive hash

```bash
sha256sum --ignore-missing -c checksums.txt
```

### 4. Check GitHub SLSA provenance

```bash
gh attestation verify edgefetch_2.8.30_linux_amd64.tar.gz --repo bartrumb/edgefetch
```

This confirms the archive was built by the repository's GitHub Actions release workflow from the
immutable `v2.8.30` tag.

Container images carry SLSA attestations too: the browser worker (`edgefetch-agent:<version>`),
the lite worker (`edgefetch-agent:<version>-lite`), the all-in-one image (`edgefetch:<version>`),
and the Home Assistant add-on images (`edgefetch-addon-amd64` and `edgefetch-addon-aarch64`):

```bash
gh attestation verify oci://ghcr.io/bartrumb/edgefetch-agent:2.8.30 --repo bartrumb/edgefetch
gh attestation verify oci://ghcr.io/bartrumb/edgefetch-agent:2.8.30-lite --repo bartrumb/edgefetch
gh attestation verify oci://ghcr.io/bartrumb/edgefetch:2.8.30 --repo bartrumb/edgefetch
```

v2.8.29 has no release archives or `edgefetch-agent:2.8.29` image: its 32-bit `arm` and `mipsle`
builds failed. Use v2.8.30 or later.
