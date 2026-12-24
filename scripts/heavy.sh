#!/usr/bin/env bash
# heavy.sh <command...>  run a heavy command (full test suite, site build) when a place is free,
#                        in order of arrival. The exit code is the command's own.
# heavy.sh --status      who holds a place and who waits.
# Operator's guide: .emberdoor/runbooks/run-shell-commands.md
#
# HEAVY_FIRST=1         go to the head of the line (release work only)
# HEAVY_HOME            queue folder; default: one per repository under $TMPDIR or /tmp
# HEAVY_PLACES=2        places that are always usable
# HEAVY_EXTRA=1         further places, usable only while the load is low
# HEAVY_LOAD            "low" is a 1-minute load below this; default: 2.5 x cores
# HEAVY_POLL=2          seconds between two looks at the line
# HEAVY_LOADAVG_FILE    default /proc/loadavg; sysctl is asked when it cannot be read
#
# macOS and Linux, bash 3.2 or newer. Do not call it from inside a command it is already running:
# the inner call waits for a place that the outer one holds.

places=${HEAVY_PLACES:-2}
extra=${HEAVY_EXTRA:-1}
poll=${HEAVY_POLL:-2}
loadfile=${HEAVY_LOADAVG_FILE:-/proc/loadavg}
cores=$(getconf _NPROCESSORS_ONLN 2>/dev/null) || cores=4
limit=${HEAVY_LOAD:-$((cores * 5 / 2))}

default_home() {
  local d common tmp=${TMPDIR:-/tmp}
  # The git directory shared by all worktrees of one repository, so that they share one line.
  if common=$(git rev-parse --git-common-dir 2>/dev/null); then d=$(cd "$common" && pwd -P); else d=$(pwd -P); fi
  printf '%s/heavy-%s-%s' "${tmp%/}" "$(id -u)" "$(printf '%s' "$d" | cksum | cut -d' ' -f1)"
}

home=${HEAVY_HOME:-$(default_home)}
slots=$home/heavy-places
line=$home/heavy-line
# shellcheck disable=SC2174 # -m is meant for the last directory only: the queue folder itself.
mkdir -p -m 700 "$home" 2>/dev/null
mkdir -p "$slots" "$line" || exit 73
if [ -z "$HEAVY_HOME" ] && [ ! -O "$home" ]; then
  echo "[heavy] $home belongs to another user; set HEAVY_HOME" >&2
  exit 73
fi

# kill -0 also fails for a live process we may not signal (another user, a sandbox), so ask ps too.
alive() { kill -0 "$1" 2>/dev/null || ps -p "$1" >/dev/null 2>&1; }
age() { ps -o etime= -p "$1" 2>/dev/null | tr -d ' '; }

# 1-minute load, whole part. Empty when it cannot be read.
load() {
  local l
  if [ -r "$loadfile" ]; then
    read -r l _ <"$loadfile"
  else
    l=$(sysctl -n vm.loadavg 2>/dev/null | awk '{print $2}')
  fi
  l=${l%%[.,]*} # the decimal separator follows the locale
  case $l in '' | *[!0-9]*) return 1 ;; esac
  echo "$l"
}

# Seconds since the epoch with four decimals. perl, else GNU date, else whole seconds.
stamp() {
  local s
  s=$(perl -MTime::HiRes=time -e 'printf "%.4f", time' 2>/dev/null) && [ -n "$s" ] && { echo "$s"; return; }
  s=$(date +%s.%N)
  case $s in
    *[!0-9.]* | *.) echo "$(date +%s).0000" ;;
    *) echo "${s%.*}.$(printf '%.4s' "${s#*.}")" ;;
  esac
}

status() {
  local p t o note l
  l=$(load) || l='?'
  echo "queue: $home (load $l, extra place below $limit)"
  for p in "$slots"/*; do
    [ -d "$p" ] || continue
    o=$(cat "$p/pid" 2>/dev/null)
    if [ -z "$o" ]; then echo "place ${p##*/}: no owner recorded"; continue; fi
    note=
    alive "$o" || note=' (dead, the next in line takes it)'
    echo "place ${p##*/}: pid $o for $(age "$o")$note: $(ps -o command= -p "$o" | head -1 | cut -c1-160)"
  done
  for t in "$line"/*; do
    [ -f "$t" ] || continue
    o=${t##*-}
    note=
    alive "$o" || note=' (dead, will be dropped)'
    echo "waiting: pid $o for $(age "$o")$note: $(head -1 "$t" | cut -c1-160)"
  done
}

if [ "$1" = --status ]; then status; exit 0; fi
if [ $# -eq 0 ]; then echo "usage: heavy.sh <command...> | --status" >&2; exit 64; fi

rank=5
[ -n "$HEAVY_FIRST" ] && rank=1
ticket=$line/$rank-$(stamp)-$$
held=
asked="$*"
echo "$asked" >"$ticket"

# shellcheck disable=SC2329 # called by the EXIT trap
leave() {
  rm -f "$ticket"
  if [ -n "$held" ] && [ "$(cat "$held/pid" 2>/dev/null)" = $$ ]; then
    rm -f "$held/pid"
    rmdir "$held" 2>/dev/null
  fi
}
trap leave EXIT
trap 'exit 130' INT TERM HUP

# True when our ticket is the first one whose owner is alive. Drops the tickets of dead waiters.
first() {
  local t
  for t in "$line"/*; do
    if alive "${t##*-}"; then [ "$t" = "$ticket" ]; return; fi
    rm -f "$t"
  done
  return 1
}

# Frees a place whose holder died, or one left without an owner for more than a minute.
reclaim() {
  local o
  o=$(cat "$1/pid" 2>/dev/null)
  if [ -n "$o" ]; then
    alive "$o" && return
    rm -f "$1/pid"
  elif [ -z "$(find "$1" -maxdepth 0 -mmin +1 2>/dev/null)" ]; then
    return
  fi
  rmdir "$1" 2>/dev/null
}

while :; do
  [ -f "$ticket" ] || echo "$asked" >"$ticket" # a ticket removed by mistake would mean waiting for ever
  if first; then
    n=1
    while [ "$n" -le $((places + extra)) ]; do
      c=$slots/$n
      n=$((n + 1))
      if [ $((n - 1)) -gt "$places" ]; then
        l=$(load) && [ "$l" -lt "$limit" ] || continue
      fi
      if mkdir "$c" 2>/dev/null; then
        held=$c
        echo $$ >"$held/pid"
        rm -f "$ticket"
        echo "[heavy] place $((n - 1))" >&2
        "$@"
        exit $?
      fi
      reclaim "$c"
    done
  fi
  sleep "$poll"
done
