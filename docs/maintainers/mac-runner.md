# The maintainer's Mac as a runner, for one job at a time

For maintainers. Prepared on 2026-12-24, when GitHub's macOS machines were not being assigned
(jobs cancelled after 15 minutes, "not acquired by Runner"). **No job has been run this way yet.**

**Order of preference: [the clean clone](#first-choice-a-clean-clone) first; the runner only if a
merge cannot wait.**

## Read this first

GitHub's [secure use reference](https://docs.github.com/en/actions/reference/security/secure-use)
says self-hosted runners "should almost never be used for public repositories", because anyone can
open a pull request. A job on this Mac runs as the maintainer's own account.

## First choice: a clean clone

Run the tests in a fresh clone on this Mac, then wait for GitHub's machines. Replace the branch name.

```bash
SRC=$(git rev-parse --show-toplevel)
DIR=$(mktemp -d) && HOME_EMPTY=$(mktemp -d) &&
git clone --quiet --branch work/your-branch "$SRC" "$DIR/clone" &&
(cd "$DIR/clone" && env -i PATH="$PATH" HOME="$HOME_EMPTY" nice -n 10 node --test --test-timeout=600000 'plugins/*/test/*.test.mjs')
echo "tests exit $?"
find "$DIR" "$HOME_EMPTY" -depth -delete
```

`find` deletes only inside the two folders `mktemp` has just made. If either variable is empty,
`find` reports an error for that empty path and does not fall back to the current folder.

| | Clean clone | Own runner |
|---|---|---|
| Who can make code run here | only you | you, plus anyone who gets past approval or a mistake below |
| Node lines | the one on your `PATH` (repeat per line) | all three |
| Green required check | **no**: the merge still waits | yes, if the open point under [Use](#use) holds |

It gives the same evidence about your code with no door to the outside.

## What protects the Mac, and what does not

| Measure | What it does | What it does not do |
|---|---|---|
| Fork approval for [all external contributors](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository) | a fork's `pull_request` run does not start until approved | stop a run a maintainer approves; cover `pull_request_target`, which always runs (no workflow here uses it) |
| Check before every start (`scripts/mac-runner-check.mjs`) | refuses on a weaker setting, any unfinished fork run, a head commit not written here, another job asking for the label | see what happens after it answers |
| Job-started [hook](https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/run-scripts) on the Mac | kills the runner's worker unless repository, run id, attempt, event and head commit are the checked ones | protect against the code of the expected run itself |
| The condition in `validate.yml` and `desktop.yml` | keeps fork events on GitHub's machine | **protect anything**: a pull request can edit the file and write any `runs-on` |
| A label of its own | routes our jobs | **protect anything**: it is visible in logs, and a fork can write it. It is not a secret |
| [`--ephemeral`](https://docs.github.com/en/actions/reference/runners/self-hosted-runners) | GitHub gives the runner one job, then removes it | clean the machine |

A `pull_request` run works on the merge commit
([events](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)).
The page does not say which copy of the workflow file is used; assume a fork chooses `runs-on` freely.

A runner takes [any queued job whose labels it has](https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/use-in-a-workflow);
it cannot be reserved for a run. The runner is registered with `--no-default-labels`, so only jobs
asking for its one label match.

The hook is built on the runner's source at
[v2.339.1](https://github.com/actions/runner/tree/v2.339.1/src/Runner.Worker): the hook receives no
workflow `env:`, and it runs before every step of the job. A failing hook would still let `always()`
steps run, hence the kill. This was read and tested with a stand-in parent process, not observed on a
live runner.

## Between the check and the job

| What can still happen | Result |
|---|---|
| A push to the same branch | the run is cancelled; the new run's jobs have another run id and the hook refuses them |
| Another run of this repository, or a Dependabot run, asks for the label | the hook refuses it; the one-job runner is used up |
| A fork run arrives | it waits for approval. **Approve nothing while a runner is up**; if something is approved, the hook refuses it |
| Someone re-runs the named run | the attempt number differs and the hook refuses |
| The approval setting is weakened, or a collaborator is added | not detected until the next start; only a repository admin can do either |
| The local branch gets new commits | no effect: the job checks out the commit on GitHub |

"Written here" means: the run's head commit is the tip of the same local branch, and a reflog shows
it was created by a commit, cherry-pick or merge in this clone. Earlier commits of the branch are not
checked one by one: they are whatever you merged. For a `pull_request` run the job executes GitHub's
merge of that commit with the base branch, not the commit alone.

## What a job on this Mac can reach

The environment is built from nothing and `HOME` is an empty folder, so tests do not read your
configuration and no token variable is passed. **This is not a sandbox.** Code running as your user can:

- read and change any file your account can, by absolute path, including SSH keys and this clone;
- use the login keychain as far as it is unlocked and permits, including a `gh` login, by setting
  `HOME` back; find an SSH agent socket;
- reach the network, the local network and any server your keys open;
- install something that stays (a LaunchAgent, a detached process that escapes the time limit);
- use whatever permissions macOS has granted the terminal that started the runner;
- read the runner's own credential files and the job's `GITHUB_TOKEN` (read-only in `validate.yml` and `desktop.yml`).

The clean clone runs under your account too: it differs in **whose** code runs, not in what it reaches.

A **separate standard macOS account** would keep your keychain, keys and home files out of reach,
as far as their permissions deny other accounts (check them; do not assume). It would not isolate the
network. You would have to create the account in System Settings, install Node and git for it, check
your home folder's permissions, and have the script changed: it assumes one account, and your `gh`
login must **not** be copied there. That change is not built. A disposable virtual machine is the
stronger step.

## Use

Run from the clone where the branch was written, on an Apple silicon Mac, with `gh` logged in as a
repository admin. Nothing is installed as a service. Each start serves **one** job: with three Node
lines there are three macOS jobs, so three starts. The branch being run must contain the workflow
change that reads `MAC_RUNNER`.

```bash
REPO=fedcal/emberdoor
BRANCH=work/your-branch
LABEL="mac-$(openssl rand -hex 6)"      # tidy routing, not protection

# 1. Point the macOS legs at the Mac only long enough to queue them.
gh variable set MAC_RUNNER --repo "$REPO" --body "$LABEL"
gh workflow run validate.yml --repo "$REPO" --ref "$BRANCH"
sleep 15
RUN=$(gh run list --repo "$REPO" --workflow validate.yml --branch "$BRANCH" --event workflow_dispatch \
  --limit 1 --json databaseId --jq '.[0].databaseId')
# 2. Wait until the three macOS jobs show as queued, then remove the variable.
gh run view "$RUN" --repo "$REPO" --json jobs --jq '.jobs[] | "\(.status) \(.name)"'
gh variable delete MAC_RUNNER --repo "$REPO"

# 3. Check: 0 allow, 1 refuse, 2 could not check. Start repeats it itself, three times.
node scripts/mac-runner-check.mjs --repo "$REPO" --run "$RUN" --label "$LABEL"

# 4. One job per start. caffeinate keeps the Mac awake; the script runs the job under nice.
for leg in 1 2 3; do
  caffeinate -i node scripts/mac-runner.mjs start --repo "$REPO" --run "$RUN" --label "$LABEL" || break
done
gh run view "$RUN" --repo "$REPO"       # the verdict is GitHub's, not the script's exit code
```

While the variable is set, **every** run of this repository queues its macOS legs for the label, so
do not leave it there. That holds for `validate.yml` and for `desktop.yml`: a desktop run that starts
meanwhile asks for the label too, and the check of step 3 refuses while it does. A job with no runner stays queued for up to 24 hours, then fails.

Limits: five minutes to be given a job, thirty in all, one start at a time.
`Ctrl-C`, or from another terminal:

```bash
node scripts/mac-runner.mjs stop --repo fedcal/emberdoor      # stops, removes runners and the folder
node scripts/mac-runner.mjs status --repo fedcal/emberdoor
```

Not yet verified, to settle at the first use: whether the check of a `workflow_dispatch` run
satisfies the pull request's required check. If it does not, set the variable and re-run the pull
request's cancelled jobs (`gh run rerun RUN --failed`), then use that run id; whether a re-run reads
the variable again is also unverified.

## The way back

1. `gh variable delete MAC_RUNNER --repo fedcal/emberdoor` (an error saying it is absent is fine).
2. `node scripts/mac-runner.mjs stop --repo fedcal/emberdoor`.
3. `status` shows `runners registered: 0`, the folder `~/.ci-mac-runner` absent, no processes.
4. To remove the capability: revert the commit that added it.

If a job you did not expect ran on the Mac, treat the account as compromised: disconnect the network,
revoke the `gh` session and SSH keys from **another** machine, then look for what was left behind.

## The runner program

Downloaded from GitHub's release, pinned with its SHA-256 in `scripts/data/mac-runner.json`, checked
before every unpacking. Automatic update is off (`--disableupdate`); GitHub requires an
[update within 63 days](https://docs.github.com/en/actions/reference/runners/self-hosted-runners) of a
newer release. The registration token
([endpoint](https://docs.github.com/en/rest/actions/self-hosted-runners), valid one hour) is held in
memory and passed by environment variable; the scripts write it nowhere. The runner then stores its
own credential in its folder, which is deleted after the job.

The script deletes folders only inside `~/.ci-mac-runner`, which it marks with a file of its own when
it makes it; a folder of that name without the mark is refused, not removed.
