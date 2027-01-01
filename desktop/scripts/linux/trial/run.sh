#!/usr/bin/env bash
# The Linux trial of the app in containers, one command:
#
#   desktop/scripts/linux/trial/run.sh <folder for what comes out> [26.04|24.04] [arm64|amd64]
#
# It works on what is committed. With DEB=<file.deb> nothing is built: that very file is installed and tried.
# RELEASE_MARK=1: the package is marked as a release, or the DEB given was; the trial then expects it to look for newer versions.
# Only the output folder is mounted: no login, no home, no Docker socket.
# The sandbox of the app stays on: seccomp.json is Docker's default profile plus the calls Chromium, and the image loader of GTK (bwrap), need
# (where it comes from and what was changed: seccomp.NOTICE).
# systempaths=unconfined lets bwrap mount /proc. No capability is added. Where the computer under Docker has
# AppArmor, its profile for containers refuses the same mounts and is left out too: so this proves nothing of AppArmor.
# Never --privileged, never --no-sandbox. It does not prove what a real desktop, or a person, would have to.
# The people inside are uid 10001. Docker Desktop lets them write to the output folder; on a Linux computer give it to them.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(git -C "$here" rev-parse --show-toplevel)
out=${1:?'say where the results go'}
release=${2:-26.04}
arch=${3:-arm64}
case "$release" in
  26.04) base=ubuntu:26.04@sha256:a8417def3fc37c2d8cf513fe69ef871d415a45a27847779fae461c5047710edd ;;
  24.04) base=ubuntu:24.04@sha256:541f4bc68ba6724c7bbf055e3f8e9fd1be134f690a5521a22e7904249ed82f09 ;;
  *) echo "no such release: $release" >&2; exit 2 ;;
esac
timeout 60 docker info > /dev/null 2>&1 < /dev/null || { echo 'could not measure: Docker is not running' >&2; exit 2; }
mkdir -p "$out/$release-$arch"
out=$(cd "$out/$release-$arch" && pwd)
name=emberdoor-trial-$release-$arch
targets=(clean build)
[ -z "${DEB:-}" ] || targets=(clean)
for target in "${targets[@]}"; do
  timeout 1500 docker build --quiet --platform "linux/$arch" --target "$target" --build-arg "BASE=$base" --tag "$name:$target" "$here" < /dev/null
done
options=(--platform "linux/$arch" --cpus 3 --memory 4g --init --shm-size 1g --security-opt "seccomp=$here/seccomp.json" --security-opt systempaths=unconfined --volume "$out:/out" --env "RELEASE_MARK=${RELEASE_MARK:-}")
if timeout 60 docker info --format '{{.SecurityOptions}}' < /dev/null | grep -q apparmor; then options+=(--security-opt apparmor=unconfined); fi
if [ -n "${DEB:-}" ]; then
  cp -- "$DEB" "$out/"
  (cd "$out" && sha256sum -- "$(basename "$DEB")" > SHA256SUMS)
  # The person inside (uid 10001) writes here.
  if [ "$(uname -s)" = Linux ]; then
    sudo -n chown 10001 "$out"
    # Given back however the trial ends: what the app writes is for its owner alone, and nobody else could read it.
    trap 'sudo -n chown -R "$(id -u):$(id -g)" "$out"' EXIT
  fi
else
git -C "$root" archive HEAD | timeout 3000 docker run --rm --interactive --name "$name-build" "${options[@]}" "$name:build" \
  bash -c 'mkdir w && tar -x -C w && exec bash w/desktop/scripts/linux/trial/build.sh'
fi
timeout 2400 docker run --rm --name "$name-clean" "${options[@]}" --volume "$here:/trial:ro" "$name:clean" bash /trial/inside.sh < /dev/null
