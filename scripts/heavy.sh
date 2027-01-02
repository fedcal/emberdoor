#!/usr/bin/env bash
# heavy.sh <command...>  run a heavy command (full test suite, site build) when a place is free,
#                        in order of arrival. The exit code is the command's own.
# heavy.sh --status      who holds a place, who waits, and which command is perhaps stuck.
# Operator's guide: .emberdoor/runbooks/run-shell-commands.md
#
# A command that runs longer than HEAVY_LIMIT is stopped with what it had started, and the exit code
# is 124. The same happens, with another code, when this script gets INT, TERM or HUP (130, 143, 129) or
# when the shell that started it goes away (129). A command that is killed takes with it what it started;
# one that ends by itself and leaves processes behind is only reported. Waiting longer than HEAVY_WAIT ends with 75: the
# command never started. Other codes of this script: 64 a wrong use or an unclear input, 73 a queue folder it cannot use.
# Not stopped: a container, which its client only asked for, and a process that left the group of its parent
# and lost that parent between two looks. At a terminal the command shares the group of this script: an orphan
# there is stopped when nobody else was in the group, and otherwise named as "perhaps started by it".
# A loop that starts a program each turn is not "perhaps stuck": it ends at the limit.
# Input: a file, a here-document, a pipe with something in it and a terminal reach the command. An open
# input with nothing in it is refused (64) before anything runs, because it may be the one that whoever
# started the shell left open: add `< /dev/null`, or HEAVY_STDIN=1 to pass it on.
# Commands are named by program and script; their arguments, which may hold a secret, are never shown.
#
# HEAVY_LIMIT=1800      seconds a command may run, the wait in line not counted; 0: no limit
# HEAVY_WAIT=14400      seconds to wait in line; 0: no limit
# HEAVY_STDIN=1         pass the input on, also when nothing has come through it yet
# HEAVY_KEEP=1          go on when the shell that started this goes away, or its terminal closes (HUP)
# HEAVY_STUCK=300       seconds without use of the processor after which a command is "perhaps stuck"
# HEAVY_GRACE=10        seconds between the polite stop and the forced one
# HEAVY_TICK=5          seconds between two looks at the running command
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

# seconds NAME DEFAULT: the value of a variable that holds a whole number of seconds.
seconds() {
  local v=${!1:-$2}
  case $v in
    *[!0-9]*) echo "[heavy] $1 is a whole number of seconds, not $v" >&2; return 1 ;;
  esac
  echo $((10#$v))
}
run_limit=$(seconds HEAVY_LIMIT 1800) || exit 64
wait_limit=$(seconds HEAVY_WAIT 14400) || exit 64
stuck_after=$(seconds HEAVY_STUCK 300) || exit 64
grace=$(seconds HEAVY_GRACE 10) || exit 64
tick=$(seconds HEAVY_TICK 5) || exit 64
[ "$tick" -gt 0 ] || tick=1

default_home() {
  local d common tmp=${TMPDIR:-/tmp}
  # The git directory shared by all worktrees of one repository, so that they share one line.
  if common=$(git rev-parse --git-common-dir 2>/dev/null); then d=$(cd "$common" && pwd -P); else d=$(pwd -P); fi
  printf '%s/heavy-%s-%s' "${tmp%/}" "$(id -u)" "$(printf '%s' "$d" | cksum | cut -d' ' -f1)"
}

home=${HEAVY_HOME:-$(default_home)}
slots=$home/heavy-places
line=$home/heavy-line
# One folder per running copy of this script, by its pid: when it started (born), what its command
# started (tree), for how long it has run and been idle (state), why it was stopped (why).
runs=$home/heavy-runs
# shellcheck disable=SC2174 # -m is meant for the last directory only: the queue folder itself.
mkdir -p -m 700 "$home" 2>/dev/null
mkdir -p "$slots" "$line" "$runs" || exit 73
if [ -z "$HEAVY_HOME" ] && [ ! -O "$home" ]; then
  echo "[heavy] $home belongs to another user; set HEAVY_HOME" >&2
  exit 73
fi

# kill -0 also fails for a live process we may not signal (another user, a sandbox), so ask ps too.
alive() { kill -0 "$1" 2>/dev/null || ps -p "$1" >/dev/null 2>&1; }
age() { ps -o etime= -p "$1" 2>/dev/null | tr -d ' '; }

# When a process started. With the pid it names one process; the pid alone is given again to later ones.
if [ -r /proc/self/stat ]; then
  born() {
    local s
    { read -r s <"/proc/$1/stat"; } 2>/dev/null || return 1
    # The name comes second, in brackets, and may hold spaces: count from after it.
    # shellcheck disable=SC2086 # split on purpose
    set -- ${s##*) }
    echo "${20}"
  }
else
  born() {
    # shellcheck disable=SC2046 # split on purpose
    set -- $(LC_ALL=C TZ=UTC0 ps -o lstart= -p "$1" 2>/dev/null)
    [ $# -eq 5 ] && echo "$1_$2_$3_$4_$5"
  }
fi

# True when the copy of this script that wrote the pid down is still there, and not a later process.
owner_alive() {
  local was='' now
  alive "$1" || return 1
  { read -r was <"$runs/$1/born"; } 2>/dev/null
  now=$(born "$1")
  [ -z "$was" ] || [ -z "$now" ] || [ "$was" = "$now" ]
}

# True while this script ($$, also in its background part) runs and still has the parent that started it.
# What cannot be read counts as true: nothing is stopped on a guess.
attended() {
  local s=
  if [ -r /proc/self/stat ]; then
    { read -r s <"/proc/$$/stat"; } 2>/dev/null
    s=${s##*) }
  else
    s=$(ps -o stat=,ppid= -p $$ 2>/dev/null)
  fi
  # shellcheck disable=SC2086 # split on purpose
  set -- $s
  if [ $# -lt 2 ]; then kill -0 $$ 2>/dev/null; return; fi
  case $1 in Z*) return 1 ;; esac
  [ -n "$HEAVY_KEEP" ] || [ "$2" = "$PPID" ]
}

# Looks at the processes once and rewrites $known, a list of pid=born=hundredths of a second of processor:
# those of the list that are still there, all that descend from them, and the process group of the
# command. One that was seen once stays in the list when its parent ends; one that leaves the group AND
# loses its parent between two looks is not seen (stuck-commands.mjs reports it as an orphan). $gain is the
# processor time used since the last look. Fails when the processes cannot be listed.
#
# With a terminal ($shared, the group of this script) an orphan in that group may be ours or of another program
# started beside us. Not in the group when the command started ($before) and without a parent in it: it is
# taken for ours when this script was $alone there, and otherwise listed in $loose.
known='' gain=0 job='' shared='' before='' alone='' loose=''
look() {
  local rows
  rows=$(LC_ALL=C TZ=UTC0 ps -axo pid=,ppid=,pgid=,stat=,time=,lstart=,comm= 2>/dev/null) && [ -n "$rows" ] || return 1
  # LC_ALL for awk too: where the decimal separator is a comma it reads "2.77" as 2.
  rows=$(echo "$rows" | LC_ALL=C awk -v known="$known" -v job="$job" -v shared="$shared" -v before=" $before " \
    -v alone="$alone" -v me=$$ -v shell="$PPID" -v proc="$([ -r /proc/self/stat ] && echo 1)" '
    function hundredths(t,  d, p, n, i, s) {
      d = 0
      if (split(t, p, "-") == 2) { d = p[1]; t = p[2] }
      n = split(t, p, ":"); s = 0
      for (i = 1; i <= n; i++) s = s * 60 + p[i]
      return int((d * 86400 + s) * 100 + 0.5)
    }
    function start(p,  l, f) {
      if (!proc) return at[p]
      l = ""; if ((getline l < ("/proc/" p "/stat")) < 1) return ""
      close("/proc/" p "/stat"); sub(/^.*[)] /, "", l); split(l, f, " ")
      return f[20]
    }
    $4 !~ /^Z/ { up[$1] = $2; group[$1] = $3; cpu[$1] = hundredths($5); at[$1] = $6 "_" $7 "_" $8 "_" $9 "_" $10; name[$1] = $11 }
    END {
      n = split(known, k, " ")
      for (i = 1; i <= n; i++) {
        split(k[i], q, "=")
        if ((q[1] in up) && start(q[1]) == q[2]) { mine[q[1]] = 1; was[q[1]] = q[3] }
      }
      # The group is that of the command unless its number belongs to a later process.
      if (!(job in up) || (job in mine)) for (p in up) if (group[p] == job) mine[p] = 1
      do {
        more = 0
        for (p in up) if (!(p in mine) && (up[p] in mine)) { mine[p] = 1; more = 1 }
      } while (more)
      loose = ""
      if (shared != "") for (p in up) {
        if (group[p] != shared || (p in mine) || p == me || p == shell || up[p] == shell || index(before, " " p " ")) continue
        if ((up[p] in up) && group[up[p]] == shared) continue
        if (alone) mine[p] = 1; else loose = loose " " p
      }
      gain = 0; list = ""
      for (p in mine) {
        if ((s = start(p)) == "") continue
        # The time of a child that has ended is lost, so a new one counts as work. Not a `sleep`: a loop waits with it.
        # Asked first: reading was[p] would create it.
        fresh = !(p in was)
        used = cpu[p] - was[p]; if (used > 0) gain += used
        if (fresh && name[p] !~ /(^|\/)sleep$/) gain += 100
        list = list " " p "=" s "=" cpu[p]
      }
      print gain list "|" loose
    }') || return 1
  loose=${rows#*|} rows=${rows%%|*}
  gain=${rows%% *}
  known=${rows#"$gain"}
}

# tell SIGNAL ENTRY: signals one process of $known. Its start time is read again first: a process that took
# over a number is not touched.
tell() {
  local p=${2%%=*} s=${2#*=}
  [ "$(born "$p")" = "${s%=*}" ] && kill -s "$1" "$p" 2>/dev/null
}

# Halts every process of $known, and looks again until there is no new one. A shell whose command ends first
# would go on to the next line of its script; halted, it cannot. Fails when the processes cannot be listed.
freeze() {
  local e new halted=' ' round=0
  while [ "$round" -lt 50 ]; do
    round=$((round + 1)) new=
    look || return 1
    for e in $known; do
      case $halted in *" ${e%=*} "*) continue ;; esac
      halted="$halted${e%=*} " new=1
      tell STOP "$e"
    done
    [ -n "$new" ] || return 0
  done
}

# The same for the group of the command, or for the command alone when it has no group of its own.
group() { kill -s "$1" -- "-$job" 2>/dev/null || kill -s "$1" "$job" 2>/dev/null; }

# Ends every process of $known, politely and then by force. TERM reaches all of them while they are halted, so
# it is the first thing each one finds when it goes on.
stop_tree() {
  local e from told=' ' round=0
  trap '' PIPE
  if ! freeze; then
    # The processes cannot be listed (a sandbox).
    group STOP && group TERM && group CONT || return 0
    sleep "$grace"
    group KILL
    return 0
  fi
  for e in $known; do tell TERM "$e" && told="$told${e%=*} "; done
  for e in $known; do tell CONT "$e"; done
  from=$SECONDS
  while look && [ -n "${known// /}" ]; do
    if [ $((SECONDS - from)) -ge "$grace" ]; then
      round=$((round + 1))
      [ "$round" -gt 20 ] && return 1
      freeze
      for e in $known; do tell KILL "$e"; done
    else
      for e in $known; do
        case $told in *" ${e%=*} "*) continue ;; esac
        tell TERM "$e" && told="$told${e%=*} "
      done
    fi
    sleep 0.2
  done
}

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

# An awk function that names a command by its program and script. The rest may hold a secret, and is an ellipsis.
# The same rules as nameOf() in stuck-commands.mjs.
naming='
  function base(p) { sub(/^.*\//, "", p); return p }
  function short(line,  w, n, i, out, used, at) {
    at = match(line, /^([^ ]*\/)?((ba|z|da)?sh ([^ ]*\/)?)?heavy[.]sh /)
    if (at) return "heavy.sh: " short(substr(line, RSTART + RLENGTH))
    n = split(line, w, /[ \t\n]+/); out = base(w[1]); used = 1
    if (out ~ /^(npm|npx|pnpm|yarn|bun|git|gh|docker|cargo|go|make|gradle|mvn|dotnet)$/ && w[2] ~ /^[a-z][a-z-]*$/) {
      out = out " " w[2]; used = 2
      if (w[2] == "run" && out !~ /^docker/ && w[3] ~ /^[a-z][a-z0-9:_-]*$/) { out = out " " w[3]; used = 3 }
    } else if (out == "sleep" && w[2] ~ /^[0-9.]+$/) { out = out " " w[2]; used = 2 }
    else {
      if (w[2] ~ /^(--test|-c|-e)$/) { out = out " " w[2]; used = 2 }
      if (w[2] !~ /^-[ce]$/) for (i = used + 1; i <= n; i++) if (w[i] ~ /^[A-Za-z0-9_.\/@*+][A-Za-z0-9_.\/@*+-]*[.](mjs|cjs|js|ts|sh|py|rb|pl)$/) { out = out " " base(w[i]); used++; break }
    }
    return out (n > used ? " \342\200\246" : "")
  }'
short() { printf '%s' "$*" | tr '\n' ' ' | LC_ALL=C awk "$naming"' { sub(/ +$/, ""); print short($0) }'; }

# The processes under a pid, indented, with age and processor time.
show_tree() {
  LC_ALL=C ps -axww -o pid=,ppid=,etime=,time=,command= 2>/dev/null | LC_ALL=C awk -v root="$1" "$naming"'
    { p = $1; kids[$2] = kids[$2] " " p; row = $1 " " $3 " " $4; $1 = $2 = $3 = $4 = ""; sub(/^ +/, ""); text[p] = row " " short($0) }
    function show(p, pad,  k, n, i) {
      n = split(kids[p], k, " ")
      for (i = 1; i <= n; i++) { print pad text[k[i]]; show(k[i], pad "  ") }
    }
    END { show(root, "    ") }'
}

minutes() { if [ "$1" -lt 120 ]; then echo "$1 s"; else echo "$(($1 / 60)) min"; fi; }

status() {
  local p t o note l ran idle most
  l=$(load) || l='?'
  echo "queue: $home (load $l, extra place below $limit)"
  for p in "$slots"/*; do
    [ -d "$p" ] || continue
    o=$(cat "$p/pid" 2>/dev/null)
    if [ -z "$o" ]; then echo "place ${p##*/}: no owner recorded"; continue; fi
    note=
    ran='' idle='' most=''
    if owner_alive "$o"; then
      { read -r ran idle most <"$runs/$o/state"; } 2>/dev/null
      [ "$most" = 0 ] && most='no limit'
      case $most in [0-9]*) most=$(minutes "$most") ;; esac
      [ -n "$ran" ] && note=" (command: $(minutes "$ran") of $most)"
      [ "${idle:-0}" -ge "$stuck_after" ] && note="$note, perhaps stuck: no processor used for $(minutes "$idle")"
    else
      note=' (dead, the next in line takes it)'
    fi
    echo "place ${p##*/}: pid $o for $(age "$o")$note: $(short "$(ps -ww -o command= -p "$o")")"
    case $note in *'perhaps stuck'*) show_tree "$o" ;; esac
  done
  for t in "$line"/*; do
    [ -f "$t" ] || continue
    o=${t##*-}
    note=
    owner_alive "$o" || note=' (dead, will be dropped)'
    echo "waiting: pid $o for $(age "$o")$note: $(short "$(head -1 "$t")")"
  done
}

if [ "$1" = --status ]; then status; exit 0; fi
if [ $# -eq 0 ]; then echo "usage: heavy.sh <command...> | --status" >&2; exit 64; fi

# Is there something to read, or an end? Bash 3.2 cannot tell, and macOS, which ships it, has perl.
readable() {
  if [ "${BASH_VERSINFO[0]}" -ge 4 ]; then read -r -t 0; else
    perl -e 'my $r = ""; vec($r, 0, 1) = 1; exit(select($r, undef, undef, 0) > 0 ? 0 : 1)' 2>/dev/null
  fi
}
if [ ! -e /dev/stdin ]; then
  exec </dev/null # it was closed; a redirection that only tries it would open another file in its place
elif [ -z "$HEAVY_STDIN" ] && { [ -p /dev/stdin ] || [ -S /dev/stdin ]; }; then
  tries=0
  until readable; do
    tries=$((tries + 1))
    if [ "$tries" -gt 30 ]; then
      echo '[heavy] not started: the input is open and nothing has come through it in 3 s, so it may be one that nobody writes to.' >&2
      echo '[heavy] Add < /dev/null when the command needs no input, or HEAVY_STDIN=1 to pass it on. Exit 64.' >&2
      exit 64
    fi
    sleep 0.1
  done
fi

# Folders of copies that ended without tidying up.
for old in "$runs"/*; do
  [ -d "$old" ] || continue
  o=${old##*/}
  owner_alive "$o" && continue
  # Its place and its ticket first: without the start time in the folder, a later process with the same
  # number would pass for the owner.
  for p in "$slots"/*; do
    [ "$(cat "$p/pid" 2>/dev/null)" = "$o" ] && rm -f "$p/pid" && rmdir "$p"
  done
  rm -f "$line"/*-"$o" "$old"/*
  rmdir "$old" 2>/dev/null
done
me=$runs/$$
mkdir -p "$me" || exit 73
rm -f "$me"/*
born $$ >"$me/born"

rank=5
[ -n "$HEAVY_FIRST" ] && rank=1
ticket=$line/$rank-$(stamp)-$$
held='' watcher=''
asked=$(short "$*")
echo "$asked" >"$ticket"

# shellcheck disable=SC2329 # called by the EXIT trap
leave() {
  rm -f "$ticket" "$me"/*
  rmdir "$me" 2>/dev/null
  if [ -n "$held" ] && [ "$(cat "$held/pid" 2>/dev/null)" = $$ ]; then
    rm -f "$held/pid"
    rmdir "$held" 2>/dev/null
  fi
}
trap leave EXIT
trap 'ended INT 130' INT
trap 'ended TERM 143' TERM
# Ignored rather than caught with HEAVY_KEEP, so that the command ignores it too, as under nohup.
if [ -n "$HEAVY_KEEP" ]; then trap '' HUP; else trap 'ended HUP 129' HUP; fi

say() { echo "[heavy] $*" >&2; }

# Names what may be left after a stop: it is not stopped on a guess, and not passed over either.
say_loose() {
  local p list=
  for p in $loose; do list="$list, $p ($(short "$(ps -ww -o command= -p "$p")"))"; done
  [ -z "$list" ] || say "still running, perhaps started by it: ${list#, }; to end one: kill <pid>"
}

# A signal: the command ends first. The watcher is left alone meanwhile: if this script is now killed by
# force, it finds the reason written down and goes on.
# shellcheck disable=SC2329 # called by the traps
ended() {
  trap '' INT TERM HUP PIPE
  if [ -n "$job" ]; then
    echo "got $1" >"$me/why"
    { read -r known <"$me/tree"; } 2>/dev/null
    { stop_tree; } 2>/dev/null
    dismiss
    say "stopped by $1, with what it had started: $asked"
    say_loose
  fi
  exit "$2"
}

# Ends the watcher, which has no more to do, with its `sleep`.
dismiss() {
  [ -n "$watcher" ] || return
  { kill -KILL -- "-$watcher" || kill -KILL "$watcher"; wait "$watcher"; } 2>/dev/null
}

# Runs beside the command, so that it can act when this script is killed. Counts the time the command has
# run, in steps of at most six ticks: a computer that was asleep did not run it. Says once when the command
# seems stuck: less than 1% of a processor used for $stuck_after seconds. Stops it when it has to.
watch() {
  local ran=0 idle=0 used=0 step last now why='' warned=
  set +m
  trap '' PIPE
  last=$SECONDS
  while [ -z "$why" ]; do
    # Two looks in each turn, and what either of them finds counts.
    look && used=$((used + gain)) && { echo "$known" >"$me/tree.new" && mv "$me/tree.new" "$me/tree"; } 2>/dev/null
    step=$tick
    [ "$run_limit" -gt 0 ] && [ $((run_limit - ran)) -lt "$step" ] && step=$((run_limit - ran))
    sleep "$step"
    now=$((SECONDS - last)) last=$SECONDS
    [ "$now" -lt "$step" ] && now=$step
    [ "$now" -gt $((tick * 6)) ] && now=$((tick * 6))
    ran=$((ran + now)) idle=$((idle + now))
    look && used=$((used + gain))
    if [ "$used" -ge 50 ] && [ "$used" -ge "$idle" ]; then idle=0 used=0 warned=; fi
    { echo "$ran $idle $run_limit" >"$me/state.new" && mv "$me/state.new" "$me/state"; } 2>/dev/null
    if [ "$idle" -ge "$stuck_after" ] && [ -z "$warned" ]; then
      warned=1
      say "perhaps stuck: no processor used for $(minutes "$idle"): $asked"
    fi
    if [ -s "$me/why" ]; then why=known
    elif ! attended; then why=gone
    elif [ "$run_limit" -gt 0 ] && [ "$ran" -ge "$run_limit" ]; then why="limit $ran"
    fi
  done
  [ "$why" = known ] || echo "$why" >"$me/why"
  { stop_tree; } 2>/dev/null
  kill -0 $$ 2>/dev/null || leave
}

# run COMMAND...: starts it, waits for it and leaves with its code, or with that of what stopped it.
run() {
  local code e p why='' own=1 rows
  # `set -m` gives what is started next a group of its own. Only for that moment: left on, bash hands the
  # terminal to other groups and Ctrl-C does not reach this script. With a terminal the command stays in our
  # group: the system halts a program of any other group that asks something there (sudo, ssh, git).
  if { : </dev/tty; } 2>/dev/null; then
    own=
    shared=$(ps -o pgid= -p $$ 2>/dev/null | tr -d ' ')
    # Without the processes that this very line starts, which are our children. Not read: then we are not alone.
    rows=$(ps -axo pid=,ppid=,pgid= 2>/dev/null)
    before=$(echo "$rows" | awk -v g="$shared" -v me=$$ '
      $3 == g { up[$1] = $2 } END { for (p in up) if (p != me && up[p] != me && !((up[p] in up) && up[up[p]] == me)) printf "%s ", p }') || rows=
    [ -n "$shared" ] && [ -n "$rows" ] && [ -z "$before" ] && alone=1
  fi
  [ -n "$own" ] && set -m
  (trap - INT QUIT; exec "$@") <&0 &
  job=$!
  set +m
  known="$job=$(born "$job")=0"
  echo "$known" >"$me/tree"
  set -m
  watch </dev/null >/dev/null &
  watcher=$!
  set +m
  { wait "$job"; } 2>/dev/null
  code=$?
  [ -s "$me/why" ] || dismiss
  { read -r why <"$me/why"; } 2>/dev/null
  if [ -z "$why" ]; then
    { read -r known <"$me/tree"; } 2>/dev/null
    { look; } 2>/dev/null
    if [ -n "${known// /}" ]; then
      # A command that was killed could not end what it had started: the workers of a test runner go on alone.
      # 129 to 192 are signals; 255 is an ordinary code, that ssh uses.
      if [ "$code" -gt 128 ] && [ "$code" -le 192 ]; then
        { stop_tree; } 2>/dev/null
        say "the command was killed (exit $code); what it had started has been stopped too"
        say_loose
      else
        p=
        for e in $known; do p="$p ${e%%=*}"; done
        say "the command has ended and left these processes running:$p"
      fi
    fi
    exit "$code"
  fi
  { wait "$watcher"; } 2>/dev/null
  trap '' PIPE
  # Nothing to do when the watcher came to its end; it may have been dismissed in the middle.
  { read -r known <"$me/tree"; } 2>/dev/null
  { stop_tree; } 2>/dev/null
  case $why in
    limit*)
      say "stopped after $(minutes "${why#limit }"), with what it had started: the limit of $run_limit s for a command"
      say "command: $asked"
      say_loose
      say 'to give it longer: HEAVY_LIMIT=<seconds>, 0 for no limit; to see where it waits: scripts/heavy.sh --status while it runs'
      exit 124
      ;;
  esac
  say "stopped with what it had started, because the shell that started it is gone (HEAVY_KEEP=1 lets it go on): $asked"
  say_loose
  exit 129
}

# True when our ticket is the first one whose owner is alive. Drops the tickets of dead waiters.
first() {
  local t
  for t in "$line"/*; do
    if owner_alive "${t##*-}"; then [ "$t" = "$ticket" ]; return; fi
    rm -f "$t"
  done
  return 1
}

# Frees a place whose holder died, or one left without an owner for more than a minute.
reclaim() {
  local o
  o=$(cat "$1/pid" 2>/dev/null)
  if [ -n "$o" ]; then
    owner_alive "$o" && return
    rm -f "$1/pid"
  elif [ -z "$(find "$1" -maxdepth 0 -mmin +1 2>/dev/null)" ]; then
    return
  fi
  rmdir "$1" 2>/dev/null
}

waited=0 seen=$SECONDS
while :; do
  # As for the command, time asleep is not counted: a step is at most half a minute.
  step=$((SECONDS - seen)) seen=$SECONDS
  [ "$step" -gt 30 ] && step=30
  [ "$step" -gt 0 ] && waited=$((waited + step))
  if [ "$wait_limit" -gt 0 ] && [ "$waited" -ge "$wait_limit" ]; then
    trap '' PIPE
    say "waited $(minutes "$waited") for a place and never started: $asked"
    say 'to wait longer: HEAVY_WAIT=<seconds>, 0 for no limit; who holds the places: scripts/heavy.sh --status'
    exit 75
  fi
  attended || exit 129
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
        run "$@"
      fi
      reclaim "$c"
    done
  fi
  sleep "$poll"
done
