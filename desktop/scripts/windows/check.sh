#!/usr/bin/env bash
# What can be learnt of the Windows app without Windows. container.sh runs it in a container with Wine, on what is
# committed. WINE IS NOT WINDOWS: every result below is to be read so, and none of it says that the app works on
# Windows. Each step has its own result, and a later step is tried when an earlier one goes wrong.
#
# Exit 0: all as expected. 1: something is wrong. 2: something could not be measured.
# shellcheck disable=SC2329 # the functions are run by `step`
set -uo pipefail
cd "$(dirname "$0")/../.."
APP_DIR=$PWD
PROOF=${PROOF_TO:-$APP_DIR/out/proof}
mkdir -p "$PROOF"

unmeasured() { echo "could not measure: $1" >&2; exit 2; }
command -v wine > /dev/null || unmeasured 'there is no Wine here: use container.sh'
[ "$(id -u)" -ne 0 ] || unmeasured 'run it as a person, not as root'

results=()
status=0
# A step ends with 0 (ok), 1 (wrong) or 2 (could not measure); anything else is read as not measured.
step() {
  local name=$1 code word; shift
  echo; echo "== $name"
  ( "$@" ) 2>&1 | tee "$PROOF/${name%% *}.log"; code=${PIPESTATUS[0]}
  case $code in
    0) word=ok ;;
    1) word=wrong; status=1 ;;
    *) word='could not measure'; [ "$status" -eq 1 ] || status=2 ;;
  esac
  results+=("$word: $name (exit $code)")
}


build() {
  timeout 600 npm ci --ignore-scripts --no-audit --no-fund || return 2
  timeout 600 npm run package -- --platform=win32 --arch=x64 || return 2
}
package_and_inspect() {
  build || return 2
  # The archive that container.sh sends has no history: this one says which files were committed.
  (cd .. && git init -q && git add -A) || return 2
  timeout 300 node scripts/windows/inspect.mjs
}

unit_tests() {
  local copy=$HOME/win-tree control=$PROOF/tap-linux under=$PROOF/tap-wine file name
  rm -rf "$copy" "$control" "$under"; mkdir -p "$copy" "$control" "$under"
  (cd .. && tar -c --exclude=./desktop/node_modules --exclude=./desktop/out --exclude=./.git .) | tar -x -C "$copy" || return 2
  # The same locked packages, with the native parts for Windows.
  (cd "$copy/desktop" && timeout 600 npm ci --ignore-scripts --no-audit --no-fund --os=win32 --cpu=x64) || return 2
  for file in test/unit/*.test.mjs; do
    name=$(basename "$file" .test.mjs)
    timeout 180 node --test --test-reporter=tap "$file" < /dev/null > "$control/$name.tap" 2>&1
    # Under an emulator, Wine sometimes dies with no word of the test: a file that did not finish is run once more.
    for attempt in first second; do
      (cd "$copy/desktop" && timeout -k 10 240 wine /opt/node-win/node.exe --test --test-reporter=tap "$file" < /dev/null > "$under/$name.tap" 2> "$under/$name.err")
      grep -q '^# tests' "$under/$name.tap" && break
      echo "$name did not finish under Wine, $attempt time: $(grep -m 1 'rosetta error' "$under/$name.err")"
    done
    echo "ran $name"
  done
  wineserver -k 2> /dev/null
  node scripts/windows/units.mjs "$control" "$under"
}

probes() {
  local dir; dir=$(mktemp -d)
  cp scripts/windows/probe.mjs "$dir/"
  local code
  # To a file: Node for Windows under Wine cannot open a pipe as its output.
  (cd "$dir" && timeout -k 10 120 wine /opt/node-win/node.exe probe.mjs < /dev/null > said.txt 2>&1); code=$?
  cat "$dir/said.txt"
  [ "$code" -eq 0 ] || return 2
}

# The same Electron as Microsoft Windows would get, with a page of one line and none of our code: what it does under
# Wine is Wine's doing, and the emulator's.
bare_electron() {
  local dir zip code
  dir=$(mktemp -d)
  zip=$(find "$HOME/.cache/electron" -name 'electron-v*-win32-x64.zip' 2> /dev/null | head -1)
  [ -n "$zip" ] || { echo 'the downloaded Electron is not here'; return 2; }
  mkdir "$dir/electron" "$dir/app"
  unzip -q "$zip" -d "$dir/electron" || return 2
  printf '{"name":"bare","main":"main.js"}\n' > "$dir/app/package.json"
  cat > "$dir/app/main.js" << 'JS'
const { app, BrowserWindow } = require('electron');
app.whenReady().then(async () => {
  const window = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  await window.loadURL('data:text/html,<h1>bare</h1>');
  app.exit(0);
});
JS
  (cd "$dir/electron" && timeout -k 10 200 wine ./electron.exe "Z:${dir//\//\\}\\app" < /dev/null > "$PROOF/bare-electron.txt" 2>&1); code=$?
  wineserver -k 2> /dev/null
  echo "Electron without our code ended with exit $code (0: it showed its page). The last lines it wrote:"
  grep -v '^ALSA' "$PROOF/bare-electron.txt" | tail -n 8
}

# Runs inside the virtual display. It never adds a switch beyond the app's own --self-check: the app refuses others.
see_the_app() {
  local out code pid seen='' name
  name=$(node --input-type=module -e "import { APP } from './src/core/identity.mjs'; console.log(APP.file)") || return 2
  out=$APP_DIR/out/$name-win32-x64
  [ -f "$out/$name.exe" ] || { echo 'there is no package to start'; return 2; }
  export WINEDEBUG=err+all,fixme-all ELECTRON_ENABLE_LOGGING=1
  (cd "$out" && timeout -k 10 240 wine "./$name.exe" --self-check < /dev/null > "$PROOF/self-check.txt" 2>&1); code=$?
  echo "--self-check ended with exit $code. The last lines it wrote:"; tail -n 25 "$PROOF/self-check.txt"
  wineserver -k 2> /dev/null; sleep 3

  (cd "$out" && exec timeout -k 10 200 wine "./$name.exe" < /dev/null > "$PROOF/start.txt" 2>&1) & pid=$!
  for _ in $(seq 90); do
    seen=$(xwininfo -root -tree | grep -F -- "$name\"" | head -1)
    case $seen in *"- $name\""*) break ;; esac
    kill -0 "$pid" 2> /dev/null || break
    sleep 2
  done
  sleep 10
  echo "window: ${seen:-none}"
  import -window root "$PROOF/window.png" && echo "picture of the virtual display: window.png"
  echo 'started without arguments, it wrote at the end:'; tail -n 25 "$PROOF/start.txt"
  wineserver -k 2> /dev/null; wait "$pid" 2> /dev/null
  echo "folders in the person's roaming data after the starts:"
  /bin/ls "${WINEPREFIX:-$HOME/.wine}"/drive_c/users/*/AppData/Roaming
  bare_electron
  # The app's own answers are 0, 1 (the page is not as expected) and 3 (refused). Anything else did not measure it.
  case $code in
    0) return 0 ;;
    1 | 3) return 1 ;;
    *) return 2 ;;
  esac
}
start_app() { timeout -k 10 600 xvfb-run --auto-servernum --server-args='-screen 0 1280x900x24' "$APP_DIR/scripts/windows/check.sh" --see; }

if [ "${1:-}" = --see ]; then see_the_app; exit; fi

# Step 1 needs no Wine: when Wine does not run, it is still made, and the others say why they were not.
wine_runs() {
  [ -f "${WINEPREFIX:-$HOME/.wine}/system.reg" ] || timeout 300 wineboot -i < /dev/null > "$PROOF/wineboot.log" 2>&1 || return 1
  wineserver -w
  timeout 120 wine /opt/node-win/node.exe -p 'process.version + " " + process.platform + " " + require("os").release()' < /dev/null > "$PROOF/wine-node.txt" 2>&1
}
if wine_runs; then WINE_RUNS=1; else WINE_RUNS=; fi
if [ -n "$WINE_RUNS" ]; then said="runs: $(tail -n 1 "$PROOF/wine-node.txt" | tr -d '\r')"; else said='does NOT run'; fi
echo "$(wine --version), on $(uname -m). Node for Windows under it $said"
# Gives a step its result when Wine does not run.
under_wine() { if [ -n "$WINE_RUNS" ]; then "$@"; else echo 'Wine does not run here:'; cat "$PROOF/wineboot.log"; return 2; fi; }

step '1 the unsigned win32-x64 package, built and inspected without running it' package_and_inspect
step '2 the unit tests with Node for Windows under Wine' under_wine unit_tests
step '2b small programs without our code, for what Wine itself does' under_wine probes
step '3 the packaged app, started under Wine on a virtual display' under_wine start_app

echo; echo 'Under Wine, which is not Windows:'
printf '  %s\n' "${results[@]}"
exit "$status"
