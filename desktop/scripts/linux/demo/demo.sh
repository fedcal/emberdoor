#!/usr/bin/env bash
# The app with the plugins really installed, in a container that stays up for a trial or for filming.
#
#   desktop/scripts/linux/demo/demo.sh deb   <folder>                        # the .deb of both architectures
#   desktop/scripts/linux/demo/demo.sh up    <folder> <plugin version> [arm64|amd64]
#   desktop/scripts/linux/demo/demo.sh press <folder> [arm64|amd64] [project] # presses the button, pictures
#                   project: progetto-di-esempio (empty, as given) or progetto-pronto (after `emberdoor init`)
#
# <folder> keeps the .deb files and, in <folder>/<arch>-<version>/, the pictures. Another .deb of the app (the
# released one): put it in <folder> in place of the built one of that architecture.
# Half of this computer's processors at most. The sandbox of the app stays on (../trial/seccomp.json).
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(git -C "$here" rev-parse --show-toplevel)
what=${1:?'deb, up or press'}
mkdir -p "${2:?'say which folder'}"
out=$(cd "$2" && pwd)
cpus=${CPUS:-6}
seccomp=$here/../trial/seccomp.json
case "$what" in
  deb)
    git -C "$root" archive HEAD | timeout 1500 docker run --rm -i --name emberdoor-demo-deb --cpus "$cpus" --volume "$out:/out" \
      node:24 bash -c 'mkdir /w && tar -x -C /w && cd /w && exec bash desktop/scripts/linux/demo/build-deb.sh'
    ;;
  up)
    version=${3:?'say which version of the plugins'}
    arch=${4:-arm64}
    context=$(mktemp -d)
    trap 'rm -rf "$context"' EXIT
    cp "$here/Dockerfile" "$here/session.sh" "$here/press.sh" "$here/../trial/find.py" "$context/"
    cp "$out"/*_"$arch"*.deb "$context/"
    timeout 2400 docker build --platform "linux/$arch" --build-arg "PLUGIN_VERSION=$version" --tag "emberdoor-demo:$arch-$version" "$context" < /dev/null
    mkdir -p "$out/$arch-$version"
    docker rm -f "emberdoor-demo-$arch" > /dev/null 2>&1 || true
    docker run -d --name "emberdoor-demo-$arch" --hostname demo --platform "linux/$arch" --cpus "$cpus" --memory 4g --init --shm-size 1g \
      --security-opt "seccomp=$seccomp" --security-opt systempaths=unconfined --security-opt apparmor=unconfined \
      --volume "$out/$arch-$version:/out" "emberdoor-demo:$arch-$version"
    ;;
  press)
    arch=${3:-arm64}
    timeout 600 docker exec "emberdoor-demo-$arch" press.sh "${4:-progetto-di-esempio}" < /dev/null
    ;;
  *) echo "no such step: $what" >&2; exit 2 ;;
esac
