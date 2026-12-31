#!/usr/bin/env bash
# In the computer that never had the app: checksum, install with apt, trials 1 to 3 of the Ubuntu guide and the
# restart, remove, and what stays behind. The pages (trials 4, 6 to 12) are driven by pages.sh.
# Exit 0: all as expected. 1: something is not.
set -uo pipefail
export HOME=/home/person LANG=C.UTF-8
cd "$HOME" || exit 2
wrong=0
say() { printf '%-5s%s\n' "$1" "$2"; [ "$1" != FAIL ] || wrong=1; }
check() { local what=$1; shift; if "$@"; then say ok "$what"; else say FAIL "$what"; fi; }
listing() { sudo find / -xdev \( -path /proc -o -path /sys -o -path /out -o -path /tmp -o -path /dev -o -path /var/lib/apt -o -path /var/cache -o -path /var/log -o -path /var/lib/dpkg \) -prune -o -print | sort; }
exec > >(tee /out/trial.log) 2>&1
. /etc/os-release; echo "$PRETTY_NAME, $(uname -m)"
(cd /out && sha256sum -c SHA256SUMS) && say ok 'the checksum of the .deb' || say FAIL 'the checksum of the .deb'
listing > /tmp/never
sudo apt-get update -qq
# As the guide says it: the file in a folder of the person, which only they may enter.
chmod 750 "$HOME"; cp /out/*.deb "$HOME/"
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y ./*.deb > /out/install.log 2>&1 && say ok 'apt installs it' || say FAIL 'apt installs it'
grep -E '^N:|_apt|^W:' /out/install.log | sed 's/^/note apt says: /'
dpkg-query -W -f 'installed: ${Package} ${Version} ${Architecture}\n' emberdoor
missing=$(ldd /opt/emberdoor/Emberdoor | grep 'not found' || true)
check 'the package asks for every library it needs' test -z "$missing"
check 'chrome-sandbox is root, 4755' test "$(stat -c '%U %a' /opt/emberdoor/chrome-sandbox)" = 'root 4755'
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends xvfb xauth openbox xdotool wmctrl x11-utils imagemagick dbus-x11 desktop-file-utils procps xdg-utils git > /out/tools.log 2>&1 || exit 2
check 'the menu entry is valid' desktop-file-validate /usr/share/applications/dev.federicocalo.emberdoor.desktop
export DISPLAY=:99
Xvfb :99 -screen 0 1280x900x24 -nolisten tcp > /tmp/xvfb.log 2>&1 &
sleep 2
eval "$(dbus-launch --sh-syntax)"
openbox > /tmp/openbox.log 2>&1 &
sleep 2
window() { xdotool search --onlyvisible --name ' - Emberdoor$' 2>/dev/null | head -1; }
start_app() {
  emberdoor > /tmp/app.log 2>&1 & pid=$!
  for _ in $(seq 120); do [ -n "$(window)" ] && sleep 3 && return 0; sleep 0.5; done
  return 1
}
close_app() {
  wmctrl -c ' - Emberdoor'
  for _ in $(seq 60); do kill -0 "$pid" 2>/dev/null || return 0; sleep 0.5; done
  return 1
}
shot() { import -window root "/out/$1.png"; }

check '1. the installed app opens a window' start_app
shot 01-open
renderer=$(pgrep -f -- '--type=renderer' | head -1)
grep -E '^(Seccomp|Seccomp_filters|NoNewPrivs):' "/proc/$renderer/status"
grep 'Uid' "/proc/$renderer/status"; echo "user namespace of the page: $(readlink "/proc/$renderer/ns/user") of the test: $(readlink /proc/self/ns/user)"
check '2. the page is under a seccomp filter of its own' grep -qE '^Seccomp_filters:[[:space:]]+([2-9])' "/proc/$renderer/status"
check '2. nothing runs with --no-sandbox' bash -c '! ps -eo args | grep -v grep | grep -q -- "--no-sandbox"'
before=$(window)
timeout 30 emberdoor > /tmp/second.log 2>&1; say note "a second start ended with $?"
check 'a second start opens no second window' test "$(xdotool search --onlyvisible --name ' - Emberdoor$' | wc -l)" -eq 1
check 'closing the window ends the app' close_app
check 'no process is left after closing' bash -c 'sleep 2; ! pgrep -af "[/]opt/emberdoor/"'
timeout 90 /opt/emberdoor/Emberdoor --self-check; code=$?
check "3. --self-check ends with 0 (it ended with $code)" test "$code" -eq 0
cp /tmp/app.log /out/app.log
echo "what the app keeps for the person:"; find "$HOME/.config/dev.federicocalo.emberdoor" -maxdepth 1 | sed 's/^/  /'

if [ -f /trial/pages.sh ]; then . /trial/pages.sh; fi

sudo DEBIAN_FRONTEND=noninteractive apt-get remove -y emberdoor > /out/remove.log 2>&1 && say ok 'apt removes it' || say FAIL 'apt removes it'
check 'no program, entry or command is left' bash -c '[ ! -e /opt/emberdoor ] && [ ! -e /usr/bin/emberdoor ] && [ ! -e /usr/share/applications/dev.federicocalo.emberdoor.desktop ]'
listing > /tmp/after
# What the display tools and the libraries brought is theirs; what names the app is what stayed behind.
echo 'paths that name the app and are still there:'; comm -13 /tmp/never /tmp/after | grep -iE 'emberdoor|foundry' | grep -vE '^/home/person/(emberdoor_|trial-|prova-emberdoor|\.claude|\.npm)' | tee /out/left.txt | head -30
[ "$wrong" -eq 0 ] && echo 'all as expected' || echo 'something is not as expected'
exit "$wrong"
