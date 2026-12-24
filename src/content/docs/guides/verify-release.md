---
title: Verify a release
description: Check the signature, checksum and build attestation of an EdgeFetch release.
---

`edgefetch update` checks the signature and the checksum before it installs anything. To check a download by hand, you
need OpenSSL 3 and the [GitHub CLI](https://cli.github.com).

## Download

```bash
gh release download v{{version}} --repo bartrumb/edgefetch \
  --pattern 'checksums.txt*' --pattern 'edgefetch_{{version}}_linux_amd64.tar.gz'
curl -O https://raw.githubusercontent.com/bartrumb/edgefetch/v{{version}}/keys/release-signing-pub.pem
```

The public key comes from the repository, not from the release, so that the two can be compared. Its SHA-256 in DER form is
`2ed9e6f815d727738d51bc48c176f2b63d5176c92975f52943fefcf0afe03272`:

```bash
openssl pkey -pubin -in release-signing-pub.pem -outform DER | sha256sum
```

## Check

```bash
# checksums.txt is signed with the release key
openssl pkeyutl -verify -pubin -inkey release-signing-pub.pem \
  -rawin -in checksums.txt -sigfile checksums.txt.sig

# the archive matches checksums.txt
sha256sum -c --ignore-missing checksums.txt

# the archive was built by this project's workflow on GitHub
# (the same three checks work for edgefetch-hub.tar.gz, the Cloudflare hub archive)
gh attestation verify edgefetch_{{version}}_linux_amd64.tar.gz --repo bartrumb/edgefetch
```

## Container images

```bash
gh attestation verify oci://ghcr.io/bartrumb/edgefetch-agent:{{version}} --repo bartrumb/edgefetch
gh attestation verify oci://ghcr.io/bartrumb/edgefetch:{{version}} --repo bartrumb/edgefetch
```

Releases are built and signed by GitHub Actions with a key that only jobs running from a version tag can use, and published version tags cannot be moved or deleted.
