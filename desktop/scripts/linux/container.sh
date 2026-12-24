#!/usr/bin/env bash
# Runs check.sh in a container of its own, on what is committed: `git archive`, so nothing of this folder is written
# and nothing that is not committed is seen. Docker has to be running already: this does not start it.
#
#   container.sh [folder for the pictures]
#
# On an Apple computer it is Linux for ARM. `DOCKER_DEFAULT_PLATFORM=linux/amd64 container.sh` imitates x64 there: it
# builds and tries the package that people get, slowly, and ends with 2 at best, because the sandbox of the page
# cannot be seen that way. That part, on x64, only the workflow proves. It stops by itself after 40 minutes. The two options let Chromium make its sandbox inside the container; without
# them the app would need --no-sandbox, which it never gets.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(git -C "$here" rev-parse --show-toplevel)
docker info > /dev/null 2>&1 || { echo 'could not measure: Docker is not running' >&2; exit 2; }

image=desktop-linux-check
docker build --quiet --tag "$image" - < "$here/Dockerfile"
options=(--rm --interactive --init --shm-size 1g --cap-add SYS_ADMIN --security-opt seccomp=unconfined)
if [ -n "${1:-}" ]; then
  mkdir -p "$1"
  options+=(--volume "$(cd "$1" && pwd):/proof" --env PROOF_TO=/proof)
fi
git -C "$root" archive HEAD | docker run "${options[@]}" "$image" bash -c 'mkdir work && tar -x -C work && exec timeout --kill-after=10 40m work/desktop/scripts/linux/check.sh < /dev/null'
