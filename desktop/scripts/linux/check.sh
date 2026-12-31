#!/usr/bin/env bash
# Everything that has to be true of the app on Linux, in one place: .github/workflows/desktop.yml runs it, and so
# does container.sh on a computer with Docker. It needs Ubuntu or Debian, Node.js 24, the network, and a person who
# may use sudo; it installs the package and removes it again. Do not run it on a computer you care about.
#
# The app is never started with --no-sandbox, so it cannot be root. A step that goes wrong does not hide the others,
# unless they need what it makes. Pictures of the screens go to $PROOF_TO, when it is given.
#
# Exit 0: all as expected. 1: something is not. 2: it could not measure, all of it or one part. On a computer that only
# imitates this kind of processor the sandbox of the page cannot be seen: there the best answer is 2.
# shellcheck disable=SC2329 # the functions are run by `step`
set -uo pipefail
cd "$(dirname "$0")/../.."

unmeasured() { echo "could not measure: $1" >&2; exit 2; }
[ "$(uname -s)" = Linux ] || unmeasured 'this is not Linux'
[ "$(id -u)" -ne 0 ] || unmeasured 'root cannot start the app with its sandbox'
sudo -n true 2>/dev/null || unmeasured 'sudo asks for a password here'

name_of() { node --input-type=module -e "import { APP } from './src/core/identity.mjs'; console.log(APP.$1)"; }
APP_NAME=$(name_of name); APP_SLUG=$(name_of slug); APP_ID=$(name_of id)
if [ -z "$APP_NAME" ] || [ -z "$APP_SLUG" ] || [ -z "$APP_ID" ]; then unmeasured 'Node.js could not read the names'; fi
INSTALLED="/opt/$APP_SLUG"
ENTRY="/usr/share/applications/$APP_ID.desktop"
export DEB_MAINTAINER="${DEB_MAINTAINER:-Local check <check@example.com>}"

# An imitated program is run by another one, which the system shows in its place.
emulated() { [ "$(basename "$(readlink "/proc/$$/exe")")" != bash ]; }

wrong=()
unseen=()
# Runs a step to its end or to its first error. `needed` stops everything when it goes wrong.
step() {
  local what=$1 code; shift
  echo "::group::$what"
  ( set -euo pipefail; "$@" ); code=$?
  echo '::endgroup::'
  if [ "$code" -eq 0 ]; then echo "ok    $what"; else echo "FAIL  $what (exit $code)"; wrong+=("$what"); fi
  return "$code"
}
# Not `step … || finish`: bash ignores `set -e` in whatever stands before `||`, and a wrong line would pass unseen.
needed() {
  local before=${#wrong[@]}
  step "$@"
  [ "${#wrong[@]}" -eq "$before" ] || finish
}
finish() {
  echo
  if [ "${#wrong[@]}" -gt 0 ]; then printf 'wrong: %s\n' "${wrong[@]}"; exit 1; fi
  if [ "${#unseen[@]}" -gt 0 ]; then printf 'could not measure on an imitated %s: %s\n' "$(uname -m)" "${unseen[@]}"; exit 2; fi
  echo "all as expected on $(uname -m)"
  exit 0
}

# A display that nobody sees: there the tests show their windows (test/quiet/quiet.cjs). There is no message bus, so
# Chromium writes lines about `dbus` that mean nothing here; on a person's computer there is one.
with_display() { UNSEEN_DISPLAY=1 xvfb-run --auto-servernum "$@"; }
allow_sandbox() { sudo chown root:root "$@" && sudo chmod 4755 "$@"; }

dependencies() { npm ci --ignore-scripts --no-audit --no-fund; node node_modules/electron/install.js; }
rules() { npm run licences; npm run vulnerabilities; npm run test:coverage; npm run test:switches -- --others; }
package() { npm run package; rm -f out/*.deb; node scripts/release/deb.mjs; }

install_package() {
  local closed
  sudo apt-get update -qq
  sudo apt-get install -y ./out/*.deb
  # This person is not root: what they cannot read, they cannot start.
  closed=$(dpkg -L "$APP_SLUG" | while read -r file; do [ -r "$file" ] || echo "$file"; done)
  if [ -n "$closed" ]; then echo 'an ordinary person cannot read these:'; head -5 <<<"$closed"; return 1; fi
  command -v "$APP_SLUG"
  # Before anything else is installed: what the package asks for has to be enough by itself.
  if ldd "$INSTALLED/$APP_NAME" | grep 'not found'; then echo 'the package does not ask for these'; return 1; fi
  [ "$(stat -c '%U %a' "$INSTALLED/chrome-sandbox")" = 'root 4755' ]
  [ "$(readlink "/usr/bin/$APP_SLUG")" = "$INSTALLED/$APP_NAME" ]
  [ -f "$ENTRY" ] && [ -f "/usr/share/icons/hicolor/256x256/apps/$APP_ID.png" ] && [ -f "/usr/share/doc/$APP_SLUG/copyright" ]
}
tools() { sudo apt-get install -y xvfb xauth x11-utils desktop-file-utils procps openssl; desktop-file-validate "$ENTRY"; }
self_check() { with_display "$INSTALLED/$APP_NAME" --self-check; }
# With no box this early on Linux, the reason has to reach the terminal.
refused_start() {
  local said code=0
  said=$(with_display "$INSTALLED/$APP_NAME" "$HOME" 2>&1) || code=$?
  echo "$said"
  [ "$code" -eq 3 ] && grep -qF 'choose the project inside it' <<<"$said"
}

# The two that follow start the installed app as a person does and look at it from outside, inside the virtual display.
see_window() {
  local home pid window='' class icon others
  home=$(mktemp -d)
  HOME=$home XDG_CONFIG_HOME=$home/.config "$APP_SLUG" & pid=$!
  # shellcheck disable=SC2064 # the values of now
  trap "kill $pid 2>/dev/null; wait $pid 2>/dev/null; rm -rf '$home'" EXIT
  for _ in $(seq 120); do
    # The title ends with the name of the app; Electron's own hidden windows have the name alone.
    window=$(xwininfo -root -tree | grep -E -- "- $APP_NAME\"" | grep -oE '^ *0x[0-9a-f]+' | head -1 | tr -d ' ')
    [ -n "$window" ] && break
    sleep 0.5
  done
  if [ -z "$window" ]; then echo 'no window was shown in 60 seconds. What is there:'; xwininfo -root -tree; pgrep -af -- "$APP_NAME|--type="; return 1; fi

  class=$(xprop -id "$window" WM_CLASS); echo "$class"
  [ "$(sed -n 's/^StartupWMClass=//p' "$ENTRY")" = "$APP_ID" ] || { echo 'the entry has another class'; return 1; }
  grep -qF "\"$APP_ID\"" <<<"$class" || { echo "the window does not carry $APP_ID, so the system cannot tell whose it is"; return 1; }
  icon=$(xprop -id "$window" _NET_WM_ICON | head -c 200)
  if grep -q 'not found' <<<"$icon"; then echo 'the window has no icon'; return 1; fi

  [ -d "$home/.config/$APP_ID" ] || { echo "its data are not in .config/$APP_ID:"; ls -A "$home/.config"; return 1; }
  others=$(find "$home" -mindepth 1 -maxdepth 2 ! -path "$home/.config" ! -path "$home/.config/$APP_ID" ! -path "$home/.cache" ! -path "$home/.cache/mesa_shader_cache*" ! -path "$home/.cache/fontconfig" ! -path "$home/.cache/dconf")
  # What imitates the processor keeps a cache too, in the home of whoever it runs for.
  if emulated; then others=$(grep -vxF "$home/.cache/rosetta" <<<"$others"); fi
  if [ -n "$others" ]; then echo 'it left more than its own folder and what the system keeps for every program:'; echo "$others"; return 1; fi
  kill "$pid"
  for _ in $(seq 40); do kill -0 "$pid" 2>/dev/null || return 0; sleep 0.5; done
  echo 'it did not close in 20 seconds'; return 1
}
see_sandbox() {
  local home pid renderer=''
  home=$(mktemp -d)
  HOME=$home XDG_CONFIG_HOME=$home/.config "$APP_SLUG" & pid=$!
  # shellcheck disable=SC2064 # the values of now
  trap "kill $pid 2>/dev/null; wait $pid 2>/dev/null; rm -rf '$home'" EXIT
  for _ in $(seq 120); do
    renderer=$(pgrep -f -- '--type=renderer' | head -1)
    [ -n "$renderer" ] && break
    sleep 0.5
  done
  if [ -z "$renderer" ]; then echo 'nothing drew a page in 60 seconds. What is there:'; pgrep -af -- "$APP_NAME|--type="; return 1; fi
  # The process starts before its filter is in force. Seccomp 2 is a filter in force: the page is inside the sandbox.
  for _ in $(seq 20); do grep -qE '^Seccomp:[[:space:]]+2$' "/proc/$renderer/status" && break; sleep 0.5; done
  grep -E '^(Seccomp|NSpid):' "/proc/$renderer/status"
  grep -qE '^Seccomp:[[:space:]]+2$' "/proc/$renderer/status" || { echo 'the page is outside the sandbox'; return 1; }
  if pgrep -af -- "$APP_SLUG|--type=" | grep -E -- '--no-sandbox( |$)'; then echo 'something was started without the sandbox'; return 1; fi
}

end_to_end() { allow_sandbox node_modules/electron/dist/chrome-sandbox; with_display npm run test:e2e; }
finished_app() { allow_sandbox out/*/chrome-sandbox; with_display node scripts/check-package.mjs; }
screens() {
  local code=0
  with_display node scripts/prove.mjs || code=$?
  if [ -n "${PROOF_TO:-}" ] && [ -d out/proof ]; then mkdir -p "$PROOF_TO"; cp -R out/proof/. "$PROOF_TO/"; fi
  return "$code"
}
remove_package() {
  sudo apt-get remove -y "$APP_SLUG"
  [ ! -e "$INSTALLED/$APP_NAME" ] && [ ! -e "$ENTRY" ] && [ ! -e "/usr/bin/$APP_SLUG" ]
}

case "${1:-}" in --see-window) see_window; exit ;; --see-sandbox) see_sandbox; exit ;; esac

needed 'the locked dependencies, and Electron checked against its checksums' dependencies
step 'licences, known vulnerabilities, unit tests with coverage' rules
needed 'the unsigned app and its .deb' package
needed 'the .deb installs, and asks for all it needs' install_package
needed 'a display, and a valid entry in the menu' tools
step 'the installed app starts with its sandbox, shows its page and leaves' self_check
step 'started with a folder, it does not open and says why' refused_start
step 'its window has the class and the icon of the entry, and its data are where they belong' with_display "$PWD/scripts/linux/check.sh" --see-window
if emulated; then unseen+=('the page is in the sandbox'); else step 'its page is in the sandbox' with_display "$PWD/scripts/linux/check.sh" --see-sandbox; fi
step 'the end-to-end tests, hidden' end_to_end
step 'the hardening of the finished app' finished_app
step 'the finished app, screen by screen' screens
step 'the package is removed whole' remove_package
finish
