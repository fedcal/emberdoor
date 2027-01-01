#!/usr/bin/env bash
# In a Node container: the .deb of both architectures from the sources on stdin, into /out.
set -euo pipefail
export DEB_MAINTAINER='Dry run <dry-run@example.com>'
cd desktop
npm ci --ignore-scripts --no-audit --no-fund
node node_modules/electron/install.js
for arch in x64 arm64; do
  npm run package -- --arch="$arch"
  node scripts/release/deb.mjs --arch="$arch"
done
for file in out/*.deb; do cp "$file" "/out/$(basename "${file%.deb}")-UNSIGNED.deb"; done
(cd /out && sha256sum -- *.deb > SHA256SUMS && cat SHA256SUMS)
