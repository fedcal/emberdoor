#!/usr/bin/env bash
# In the build computer: the .deb and its checksum, as the release workflow makes them in a dry run; then `prove`.
# It works on the sources it is in (run.sh copies them in). Everything that is kept goes to /out.
set -uo pipefail
cd "$(dirname "$0")/../../.." || exit 2
export DEB_MAINTAINER='Dry run <dry-run@example.com>'
# RELEASE_MARK: the package is marked as the release workflow marks it, so the app in it looks for newer versions.
# For a trial only: it is signed with nothing and is never published.
{ npm ci --ignore-scripts --no-audit --no-fund && node node_modules/electron/install.js \
  && { [ -z "${RELEASE_MARK:-}" ] || node scripts/release/mark.mjs direct; } \
  && npm run package && node scripts/release/deb.mjs; } || exit 2
for file in out/*.deb; do mv "$file" "${file%.deb}-UNSIGNED${RELEASE_MARK:+-TRIAL-ONLY}.deb"; done
(cd out && sha256sum -- *.deb) | tee /out/SHA256SUMS
cp out/*.deb /out/
npm run package -- --distribute > /out/distribute.log 2>&1; echo "package --distribute: exit $?" | tee -a /out/distribute.log
# prove needs a display and the sandbox helper of the engine that drives the app.
sudo apt-get update -qq && sudo apt-get install -y -qq xvfb xauth libgtk-3-0t64 libnss3 libasound2t64 libgbm1 libxss1 libxtst6 libatk-bridge2.0-0t64 > /dev/null || exit 2
npm run window > /dev/null || exit 2
sudo chown root:root node_modules/electron/dist/chrome-sandbox && sudo chmod 4755 node_modules/electron/dist/chrome-sandbox
UNSEEN_DISPLAY=1 xvfb-run --auto-servernum npm run prove > /out/prove.log 2>&1
code=$?
echo "npm run prove: exit $code" | tee -a /out/prove.log
mkdir -p /out/proof && cp out/proof/*.png /out/proof/ 2>/dev/null
exit 0
