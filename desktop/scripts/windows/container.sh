#!/usr/bin/env bash
# Runs check.sh in a container of its own, on what is committed: `git archive`, so nothing of this folder is written
# and nothing that is not committed is seen. Docker has to be running already: this does not start it.
#
#   container.sh <folder for the logs and the pictures>
#
# It is Debian for x64 with Wine: it is NOT Windows, and no result of it says how the app behaves on Windows. No
# window opens on this computer. The app is never given --no-sandbox, and the container gets no extra rights.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(git -C "$here" rev-parse --show-toplevel)
[ -n "${1:-}" ] || { echo 'usage: container.sh <folder for the logs and the pictures>' >&2; exit 2; }
docker info > /dev/null 2>&1 < /dev/null || { echo 'could not measure: Docker is not running' >&2; exit 2; }

image=desktop-windows-check
docker build --quiet --platform linux/amd64 --tag "$image" - < "$here/Dockerfile" || { echo 'could not measure: the image was not built' >&2; exit 2; }
mkdir -p "$1"
options=(--rm --interactive --init --platform linux/amd64 --cpus 4 --memory 5g --shm-size 1g --name "$image-$$"
  --volume "$(cd "$1" && pwd):/proof" --env PROOF_TO=/proof)
# The limit is inside: it holds even when this shell is gone.
git -C "$root" archive HEAD | docker run "${options[@]}" "$image" \
  bash -c 'mkdir work && tar -x -C work && exec timeout -k 30 3000 work/desktop/scripts/windows/check.sh < /dev/null'
