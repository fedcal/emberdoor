---
title: Run shell commands and background tasks without blocking each other
trigger: shell command, background task, stuck command, orphan process, time limit, exit 124, heavy command, test queue, when will it deliver, what is that command, comandi shell, task in background, comando bloccato, quando consegna
owner: maintainer and whoever coordinates the agents
lastVerified: 2026-12-31
risk: medium
---

# Run shell commands and background tasks

How to start a command, how to tell what a running one is doing, and how to leave nothing behind,
when many agents share one machine. Written from the session of 2026-12-24: about 25 agents on one
Mac with 12 cores and 16 GB.

## When to use / when not to use

Use it before starting anything heavy or anything that stays in the background, when someone asks
what a command is or when it delivers, and before an agent hands back.

Not for a short read-only command in the foreground, and not for releases (`publish-release`), whose
steps only borrow the queue described here.

**Heavy** means: the full test suite, the site build, a dependency install, browser or application
tests, mutation or load runs, and anything that starts a worker per core or is expected to take more
than a minute. Heavy commands go through the queue. One test file, `git`, a search or a single
validator run do not.

## Parameters

| Name | Value |
|---|---|
| `scripts/heavy.sh` | the queue, run from the repository root |
| `HEAVY_HOME` | queue folder. Default: one per repository (all worktrees share it) under `$TMPDIR` or `/tmp` |
| `HEAVY_PLACES` / `HEAVY_EXTRA` | places always usable (2) and places usable only under low load (1) |
| `HEAVY_LOAD` | "low" is a 1-minute load below this; default 2.5 x cores (30 on 12 cores) |
| `HEAVY_FIRST=1` | priority lane, release work only |
| `HEAVY_LIMIT` | seconds a command may run, 1800 (30 minutes) by default, the wait in line not counted; `0` for no limit |
| `HEAVY_WAIT` | seconds to wait in line, 14400 (4 hours) by default |
| `HEAVY_STDIN=1` | pass on an open input through which nothing has come yet. Without it such an input is refused |
| `HEAVY_KEEP=1` | the command goes on when the shell that started it goes away or its terminal closes |
| `HEAVY_STUCK` | seconds without processor after which it is "perhaps stuck", 300 by default |
| `scripts/stuck-commands.mjs` | reports the stuck and orphaned processes of this repository; stops nothing |

**Why 30 minutes.** The slowest full suite measured on this Mac took 7 minutes under load (400 s, 2026-12-31;
311 s recorded on 2026-12-25). Set the variable for what is really longer: the checks of the app in a
container (`HEAVY_LIMIT=7200 scripts/heavy.sh desktop/scripts/windows/container.sh <dir> < /dev/null`, the same
for `linux`), mutation and load runs. (**Unverified:** two hours is an estimate, those were not timed.)

Everyone who should wait in one line must see the same folder. Processes with a different `TMPDIR`
(a sandbox), or two repositories on one machine, get separate queues: export one `HEAVY_HOME` for all.

## Preconditions

1. `test -x scripts/heavy.sh; echo $?` prints `0`.
2. You are in the same line as the others. `scripts/heavy.sh --status` prints a `queue:` line with
   your folder, and step 7's command shows the script path others are running. If someone queues with
   another copy or folder (a scratch script, another `TMPDIR`), `export HEAVY_HOME=<their folder>`
   before step 2: an empty queue of your own only jumps the line. Its folder is the `queue:` line of
   that copy's `--status`, run by its full path.
3. Know what your shell rewrites: `type cat ls grep find`. On the maintainer's Mac `cat` is `bat`,
   `ls` is `eza`, `grep` and `find` are shell functions. A stuck `cat` appears in `ps` as `bat`, a stuck
   `ls` as `eza`.

## Steps

### 1. Write the command so that it cannot wait for you

- Add `< /dev/null` to anything that may read input: `cat < /dev/null` returns at once with `exit 0`. Before
  `heavy.sh` it is needed: the assistant's shell leaves an input open, and the queue refuses it (exit `64`).
- List with `/bin/ls`, not `ls`: `eza` with no path and an open input waits for ever.
- Use absolute paths, or `git -C <path> status --short`. A `cd` moves the session itself.
- Quote patterns, or use `find`. In zsh `ls dir/*.nothing` stops with `no matches found`, while
  `find dir -maxdepth 1 -name '*.nothing'` prints nothing and exits 0.
- For scratch space take a new folder, `d=$(mktemp -d)`, instead of emptying an old one.

### 2. Start it: in the background, output in a file, exit code kept

Anything heavy goes through the queue, as a background task of the harness:

```bash
L=$(mktemp -d); scripts/heavy.sh node --test --test-timeout=600000 'plugins/*/test/*.test.mjs' < /dev/null > "$L/suite.log" 2>&1; echo exit $?
```

Expected: the log starts with `[heavy] place N` once a place is free, and the task output ends with
`exit 0`. Another number is the command's own code, except these, which come from the queue and are
explained in the log by a line that starts with `[heavy]`:

| Exit | What happened | What to do |
|---|---|---|
| `124` | it ran for `HEAVY_LIMIT` and was stopped with what it had started (trap 16 says what a stop leaves out) | find what it waited for; raise the limit only if it was really working |
| `75` | it waited for `HEAVY_WAIT` and never started | `--status` shows who holds the places |
| `129`, `130`, `143` | the shell that started it is gone, or it got HUP, INT or TERM; its processes ended with it | start it again if it is still wanted |
| `64`, `73` | wrong use, or an open input that says nothing (nothing ran); a queue folder that cannot be used | read the message: `< /dev/null`, or `HEAVY_STDIN=1` |

Every `node --test` carries `--test-timeout=600000`: it fails, by name, a test that waits for ten minutes (the
slowest test measured takes 4; on Node 22 the option bounds a whole file, and the slowest file takes 3.5).
It does **not** end the run: the process of that test goes on waiting until the limit of the queue. It does not
reach a test that waits inside `spawnSync` or an endless loop either. Never add `--test-force-exit`: it ends the
run and loses results (trap 14).

For several commands pass one shell, and print each code:

```bash
scripts/heavy.sh sh -c 'cd site && npm ci > ci.log 2>&1 && npm run build > build.log 2>&1' < /dev/null; echo exit $?
```

(`ci.log` and `build.log` land in `site/`; point them at your log folder.) Behind a pipe `$?` is the
code of the last program. Read the first one with `${pipestatus[1]}` in zsh and `${PIPESTATUS[0]}`
in bash: after `false | true` both give `1`.

A foreground command that runs long is moved to the background by the harness (seen after 180 s): it is
still running, so do not start a second copy.

Then do not wait in a loop: the harness notifies you when the task ends.

### 3. If you must wait for something, wait on its own process and give the wait an end

```bash
sleep 2 & j=$!; i=0; while kill -0 $j 2>/dev/null && [ $i -lt 60 ]; do sleep 1; i=$((i+1)); done; echo "done after $i"
```

Expected: `done after 2` (or 1). Put your own job in place of `sleep 2`. Never wait on a name
(see the traps). In a test, wait with a helper that has an end and says what it waited for
(`desktop/test/wait.mjs`), never with a bare `while (!ready)`. One watcher per thing, and one watcher for all open pull requests; to look at them:
`gh pr list -R fedcal/emberdoor` and `gh run list -R fedcal/emberdoor --limit 3`.

### 4. Periodic check, one command

```bash
scripts/heavy.sh --status; ps -axo pid,ppid,etime,time,command | grep -E 'heavy\.sh |node --test|astro|sleep [0-9]|(^| |/)(cat|bat)( -|$)|pgrep' | grep -v -e grep -e shell-snapshots | cut -c1-140
```

`--status` says for how long each command has run, and marks one that has used less than 1% of a processor for
five minutes as "perhaps stuck", with its processes. For everything of this repository, in the queue or not:

```bash
node scripts/stuck-commands.mjs < /dev/null; echo exit $?
```

Both name a command by its program and script, never by its arguments: they may hold a secret, and this output
ends in logs. For the whole line, `ps -o command= -p PID`, and do not paste it.

**"Perhaps only repeating"** means that for an hour a command has started only programs that it had already started, and
used almost no processor: a retry that never succeeds, or a loop that is meant to last. Read which, before you stop it.
Two limits. A retry whose arguments change each time (the time in its address) is taken for work, like a build, and
is never reported. In the queue such a loop is not marked at all and ends at `HEAVY_LIMIT`. So a loop of your own gets
an end when you write it (step 3).

`0`: measured, nothing found. `1`: a line for each orphan or idle command. `2`: could not measure, or
"not judged yet": idle time needs two looks, so repeat it after five minutes. It never stops anything.
A command that keeps the processor busy for ever is not seen by either: it ends at its limit.

`etime` is how long the process has existed, `time` the processor time it used. The minutes in
`--status` are the process age, waiting included.

| What you see | State | What to do |
|---|---|---|
| `place N: pid P`, and a child of P gaining `time` between two looks | running | Nothing. |
| `waiting: pid P` | waiting in line | Nothing. Do not start the command a second time outside the queue. |
| a `sleep N` child of a shell | asleep, or a watcher | Find the owner (step 5). If the notification would do the same job, stop the task. |
| `cat` or `bat`, `time` `0:00.0x`, `etime` of minutes | stuck on input | Steps 5 and 6. |
| `perhaps stuck` in `--status` or in the log | no processor used for minutes | Read its processes: which one waits, and for what. Waiting for the network is legitimate. Then step 6. |
| `ppid` is `1` | orphan: its shell is gone, it goes on | Step 6, "An orphan". |
| `(dead, ...)` in `--status` | the owner has died | Nothing: the next in line clears it. |

The work of a place holder is in its children, not in the `heavy.sh` process, whose `time` stays
near zero: `ps -axo pid,ppid,etime,time,command | awk -v p=PID '$2==p'` (put the pid for `PID`).

### 5. Find the task behind a process

```bash
ps -o pid,ppid,etime,time,command -p PID; lsof -a -p PID -d 0,1
```

Expected for a command stuck on input (seen on a throwaway `sleep 240 | cat`): descriptor `0` is a
`PIPE`, and descriptor `1` is a file ending in `tasks/<task id>.output`. That file name is the background task. If `1` is another file,
the command was redirected: ask `ps -o command= -p PPID` with the parent's pid.

### 6. Stop a stuck task

1. Read the whole command of the parent shell first. Commands after the stuck one run as soon as it
   ends, on files that may have moved on since.
2. Stop the **task**, by its id, with the harness's stop-task tool (`TaskStop`). Do not kill the
   inner process: the shell would carry on with the next command.
3. Expected: `Successfully stopped task: <id>`, and the step 4 command no longer lists it. Look for
   an orphan (`ppid` 1) afterwards.

**An orphan** has no task to stop any more. `heavy.sh` ends its command within seconds when its shell goes away,
so an orphan comes from outside the queue, from a copy of the script older than 2026-12-31, or from a program that
left the group of its parent.

1. Whose is it? `ps -o pid,ppid,pgid,lstart,time,command -p PID; lsof -a -p PID -d cwd`: the folder says which
   worktree, the start time which session.
2. Not yours: write to its owner and leave it alone.
3. Yours: what does it still have under it? `ps -axo pid,ppid,pgid,command | awk -v g=PGID '$3==g'`.
4. Compare the start time once more, because a pid is given again to later processes. Then `kill -STOP` for each,
   parents first, `kill` for each, `kill -CONT` for each, and `kill -9` ten seconds later for what is still there.
5. Expected: `node scripts/stuck-commands.mjs` does not name it any more.

### 7. Answer "what is that command from 15:09?"

```bash
LC_ALL=C ps -axo pid,ppid,lstart,etime,time,command | grep 'heavy\.sh ' | grep -v -e grep -e shell-snapshots
```

Expected: one line per process with its start date and time. For a command outside the queue replace
`'heavy\.sh '` with a word of it, or with the start time (`'15:09'`). Then step 5 for the task.
Answer with these five things, in this order:

1. **Who**: which agent or session started it (from the task id).
2. **What for**: the purpose, in one sentence, not the command line.
3. **Since when**: start time and minutes elapsed.
4. **Stuck or not**: running, waiting in line, asleep or stuck, and what shows it.
5. **What it blocks**: the places it holds, who waits behind it, which delivery waits for it. If
   nothing, say so. Give a time only if there is a measured one.

### 8. An agent close to its turn limit with a job still running

Before the last turns, hand back: task id, pid, the command, the log file, where it stands in
`--status`, and what to do with the result. Then the coordinator checks with step 4 and reads the
log. Do not start the job again while its pid is alive. **Unverified:** whether the harness keeps a
background task alive after the agent that started it ends.

### 9. End of work: no leftovers

1. Run the step 4 command. Every line that is yours has ended or been stopped.
2. Stop only what you or your agents started. Leave the harness's long-lived `git for-each-ref`
   helpers and the MCP servers alone.
3. `git -C <your worktree> status --short` shows only files you mean to leave.

### Replacing a script that is running

bash reads its script while it runs. Never edit one in use: write a new file and move it over.

```bash
cp NEW scripts/heavy.sh.new && mv scripts/heavy.sh.new scripts/heavy.sh
```

(`NEW` is the new version's path.) `command ls -i` shows a new inode, and running processes keep the
old one open: `lsof -a -p PID -d 255`.

### GitHub jobs that never start

macOS runners were scarce on 2026-12-24 and jobs ended "not acquired". Rerun only the failed jobs,
for one pull request at a time: `gh run rerun <run-id> --failed`. (**Unverified:** this exact line
was not run while writing; `gh run list` was.)

### Write a watcher that can be believed

- **Exit 0 without having measured is a failure.** Keep three answers apart: nothing found, found, could not
  measure. On 2026-12-31 a watcher written for zsh was run with bash, failed at its first line and ended with
  exit 0: "nothing wrong".
- Prove that it measured: `stuck-commands.mjs` must find itself in the list of processes, or it exits 2.
- Name the shell in the first line of the file and start it by that name. Try it once on a case that must be
  found, before trusting its silence. For `stuck-commands.mjs` (a `sleep` will not do: it is given an hour):

  ```bash
  S=$(mktemp -d); node -e 'setTimeout(() => {}, 300000)' < /dev/null & j=$!
  node scripts/stuck-commands.mjs --minutes 1 --state "$S/state" < /dev/null; sleep 70
  node scripts/stuck-commands.mjs --minutes 1 --state "$S/state" < /dev/null; echo exit $?; kill $j
  ```

  Expected: `perhaps stuck: ... node -e …` with the pid of `$j` in the second answer, and `exit 1`.
- Give it an end, and make it say that it has ended.

## Gates

- **G1.** A heavy command runs in the queue, **once**. A failure under load is reported with its
  log, not repeated until green.
- **G2.** When the harness or a hook refuses a command, stop and report. Do not reach the same
  result another way.
- **G3.** Nothing is stopped before its whole command has been read and its owner is known to be you
  or your agents.
- **G4.** No application or browser test opens a visible window on the maintainer's Mac.

## Rollback

There is nothing to restore in the queue: removing a waiter is stopping its task, and it can be
queued again. **Stopping a running command is irreversible**: what it already wrote stays written.
Check the files it touches (`git -C <path> status --short`) before running it again. Never use
`git stash`, `reset`, `clean` or `checkout` on files you did not write.

## Known traps

1. **30 minutes on a bare `cat`.** A damaged substitution (`$=1 2>/dev/null`) left a command waiting
   for standard input from 15:09. Symptom: long `etime`, `time` `0:00.00`, descriptor `0` a pipe.
   Fix: `< /dev/null`; read the rest of the command; stop the task, not the process.
2. **Loops that never end.** `while pgrep -f "name"; do sleep ...; done` found the other waiting
   shells, whose command line contains the name. `pgrep -f` also matches the harness's shell
   wrappers. Fix: wait on the pid or the notification, with an upper bound.
3. **A queue that drew lots.** The first queue had two places and gave them at random: about 20
   waited, some over 12 minutes. Fix: `scripts/heavy.sh` serves in order of arrival, has a priority
   lane, a third place under low load, and `--status`.
4. **Green by repetition.** A full run repeated up to four times outside the queue slowed everyone
   and made time-limited tests fail. Fix: gate G1.
5. **Watchers that only sleep.** `sleep 600; ls` duplicates the notification, and two of them
   overlapped on the same pull requests. Fix: step 3.
6. **`cd` moved the main session** into another worktree. Fix: absolute paths or `git -C`.
7. **zsh and the gate.** An unmatched pattern stops the command; `rm -rf` is refused. Fix: quote or
   `find`; `mktemp -d`; gate G2.
8. **Aliases hide processes.** `cat` shows as `bat --paging=never --style=plain`; `ls -i` through
   `eza` showed no inode. Fix: search for both names, use `command ls`.
9. **A command outlives its shell.** Until 2026-12-31 a queued command whose parent was gone (`ppid` 1) went on:
   one for 100 minutes, another took a place afterwards. Fix: `heavy.sh` now ends it and leaves the line. A
   command that must outlive its shell needs `HEAVY_KEEP=1`.
10. **The queue inside the queue.** `heavy.sh` called by a command that already holds a place waits
    for another one, until the limit of the outer one if there is none. Put it only on the outer command.
    (**Unverified:** read from the code, not reproduced.)
11. **28 minutes for a press that nobody made.** A test with `while (!press) await sleep(10)` held a place of
    the queue, and nobody was told, because a notification only comes when a command ends. Fix: the limits of
    step 2, a wait that has an end (step 3), and `stuck-commands.mjs`.
12. **A time limit that kills only the runner.** `perl -e 'alarm 110; exec @ARGV' node --test ...` ended the runner
    and left its worker blocked in `spawnSync`, with parent 1. Fix: `heavy.sh`, which ends the whole tree, or
    `node scripts/run-box-tests.mjs --limit <seconds> <files>` for a few files.
13. **An input taken for an empty one.** The first version of the limits gave the command `/dev/null` in place of a
    pipe. Bash 5.1 and later make a short here-document a pipe, so `heavy.sh bash <<X` ran nothing and ended with 0.
    Fix: what has something in it is passed on, and an open silent input is refused with `64`, never replaced.
14. **`--test-force-exit` loses results in silence.** On 24 files with 36,001 tests it reported 92 to 217 fewer, on
    Node 22, 24 and 26, and at times no summary at all; a full run of this suite with it counted 112 tests too few
    and ended with exit 0. Fix: do not use it; compare the number of tests with the last run.
15. **Ending a script lets it go on.** When the command inside `npm test; git push` is ended first, the shell goes on to
    `git push`. `heavy.sh` halts the whole tree before it ends it. By hand, `kill -STOP` the shell first (step 6).
16. **What a stop leaves out.** At a terminal the command shares the group of the shell or script that called the queue.
    A child of it that lost its parent is stopped only when nobody else is in that group; otherwise the log names it,
    `still running, perhaps started by it: <pid>`, and you decide (step 6, "An orphan"). A container goes on when its `docker run` is ended: `docker ps`. A
    daemon that the command started and others now use (Gradle, adb) ends with it: start it outside the queue. Copies
    of `heavy.sh` from before 2026-12-31 in other worktrees share the line and have no limits until they are updated.
17. **An exit 124 of the command's own** (`timeout` gives it) looks like that of the queue: only the `[heavy]` line
    `stopped after` tells them apart.

## Definition of done

- Every command you started has ended, or is named in your report with task id, pid and log.
- Each exit code that matters is written down as printed.
- `scripts/heavy.sh --status` shows no place or ticket of yours.
- The step 4 command shows no `sleep`, `cat` or watcher of yours.

## Changelog

- 2026-12-31 - Limits, stopping with the whole tree, refused silent input and "perhaps stuck" in `heavy.sh`;
  `stuck-commands.mjs`; time limit on every `node --test`; orphans and watchers. Executed: the two scripts and
  their tests on macOS (bash 5.3 and 3.2) and on Linux in a container; the orphan of trap 16 at a terminal, stopped
  and only named; the full suite with the time limit, through the queue, on an earlier state of the branch; the self-test of the watcher; finding and ending an orphan of our own (without the
  `STOP` of step 6). **Not verified:** the container checks under `HEAVY_LIMIT=7200`, `sudo` and `ssh` prompts (a
  plain prompt on the terminal was), the container and the daemon of trap 16, and what of 2026-12-24 was not verified then, except Linux.

- 2026-12-24 - Created, with `scripts/heavy.sh` and its tests. Executed on macOS: the queue and its
  status, the check, `ps` and `lsof` on a throwaway stuck task, stopping it by task id, the shell
  behaviours of steps 1 to 3; the full suite and the site build ran through the queue. **Not verified:**
  anything on Linux, `gh run rerun`, step 8, trap 10, and the two commands of step 2 exactly as
  written (they were run with another `HEAVY_HOME` and another wrapped command).
