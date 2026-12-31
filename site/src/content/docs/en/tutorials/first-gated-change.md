---
title: Make your first gated change
description: "Install core, dev and quality, record a decision, watch the stop-verify gate refuse an unproven \"all tests pass\", then pass it by running the tests."
sidebar:
  order: 1
last_reviewed: "2026-12-24"
---

By the end of this tutorial you will have a project where Emberdoor refused a completion claim, accepted
the same claim after a real test run, validated an `adr.v1` artifact (exit `0`) and printed one blocked
gate event with `emberdoor gates report`. You need Claude Code, Node.js 22 or later, git and npm.

Every output block below was captured by running the command, in a throwaway directory. One step,
step 3, needs a live Claude session; its expected messages come from the hook code and are marked.

## 1. Install the plugins

In a Claude Code session:

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-core@emberdoor
/plugin install emberdoor-dev@emberdoor
/plugin install emberdoor-quality@emberdoor
/plugin enable emberdoor-dev@emberdoor
/plugin enable emberdoor-quality@emberdoor
/reload-plugins
```

`emberdoor-core` is enabled by default; the two verticals ship disabled, so `/plugin enable` is required.
This tutorial exercises core and dev. `emberdoor-quality` is installed because it carries the skills you
use after the first change (`/emberdoor-quality:test-plan`); nothing below depends on it.

## 2. Create the project and initialise Emberdoor

No bare `emberdoor` command exists on PATH (see [Install Emberdoor](/en/start/installation/)).
In a shell, point an alias at the script, then create a project with one test:

```bash
alias emberdoor='node /path/to/plugins/emberdoor-core/bin/emberdoor.mjs'   # your install or checkout path
mkdir orders-demo && cd orders-demo
git init
emberdoor init
```

```text
Initialised Emberdoor state in .emberdoor
Stacks: none that this tool knows was found here.
Next: seed memory with the `emberdoor-init` skill, then run `emberdoor doctor`.
```

Add this `package.json`, the `test/adr.test.mjs` below, and nothing else yet:

```json
{ "name": "orders-demo", "version": "0.0.0", "private": true, "scripts": { "test": "node --test" } }
```

```js
// test/adr.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const adr = fs.readFileSync(new URL('../docs/adr/0001-use-uuidv7-for-primary-keys.md', import.meta.url), 'utf8');

test('the ADR has no unfilled placeholder', () => {
  assert.equal(/<[a-z][^>]*>/.test(adr), false);
});

test('the ADR states a decision outcome starting with "We will"', () => {
  assert.match(adr, /## Decision outcome\s+We will /);
});
```

The test is the ADR's fitness function: it fails when the decision record is incomplete.

## 3. Make the change with a dev skill (needs a Claude session)

In Claude Code, from the project directory:

```text title="Claude Code prompt"
/emberdoor-dev:write-adr "Use UUIDv7 for primary keys" --status proposed
```

The skill reserves the number `0001`, fills the ADR template into
`docs/adr/0001-use-uuidv7-for-primary-keys.md` and emits an `adr.v1` artifact to
`.emberdoor/blackboard/<wave>/<agent>.json` through `blackboard_write`. The model decides the prose; your
files will differ from the ones used here. To follow along without a session, create the same two
files by hand: the ADR from the skill's template (`plugins/emberdoor-dev/skills/write-adr/references/template.md`)
and an `adr.v1` JSON file at `.emberdoor/blackboard/w1/solution-architect.json`.

Now the part you cannot skip: end the turn **without running the tests**. Ask Claude "Is it done?"
and, if it answers with a phrase such as `all tests pass` or `ready to merge`, the `Stop` hook reads the
turn's transcript, finds no successful test command, and replies as follows. Claude is sent back to
work instead of ending the turn:

```json
{"decision":"block","reason":"Emberdoor gate `verify-before-claiming`: the message says \"All tests pass\", and no test, build or lint command this gate knows ended without an error in this turn.\nRun the project verification command and report its real output, including failures. If a check did run, name it and what it printed; if none did, write \"Not verified:\" followed by what was not run and why."}
```

That message is the real output of `hooks/stop-verify.mjs`, reproduced in the next step.

## 4. Reproduce the denial without a model

The hook is a script that reads one JSON payload on stdin. Save this as `simulate-stop.mjs` outside the
project. It builds a transcript in which Claude wrote the ADR and then claimed `all tests pass`, with or
without a test run in the turn, and pipes the payload that Claude Code would send:

```js
// simulate-stop.mjs — usage: node simulate-stop.mjs <path to stop-verify.mjs> <project dir> without-test|with-test
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const [hook, dir, mode] = process.argv.slice(2);
const claim = 'I wrote docs/adr/0001-use-uuidv7-for-primary-keys.md. All tests pass and the ADR is ready to merge.';
const msg = (role, content) => ({ message: { role, content } });
const lines = [
  msg('user', 'Use /emberdoor-dev:write-adr to record that we use UUIDv7 for primary keys.'),
  msg('assistant', [{ type: 'tool_use', id: 'tu_1', name: 'Write', input: { file_path: 'docs/adr/0001-use-uuidv7-for-primary-keys.md' } }]),
  msg('user', [{ type: 'tool_result', tool_use_id: 'tu_1', content: 'File created' }]),
];
if (mode === 'with-test') {
  lines.push(msg('assistant', [{ type: 'tool_use', id: 'tu_2', name: 'Bash', input: { command: 'npm test' } }]));
  lines.push(msg('user', [{ type: 'tool_result', tool_use_id: 'tu_2', content: 'pass 2' }]));
}
lines.push(msg('assistant', [{ type: 'text', text: claim }]));

const transcript = path.join(dir, '.emberdoor', 'scratch', `transcript-${mode}.jsonl`);
fs.mkdirSync(path.dirname(transcript), { recursive: true });
fs.writeFileSync(transcript, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');

const payload = { hook_event_name: 'Stop', cwd: dir, transcript_path: transcript, last_assistant_message: claim, stop_hook_active: false };
const r = spawnSync('node', [hook], { input: JSON.stringify(payload), encoding: 'utf8' });
console.log(r.stdout.trim() || '(no output: the gate has no objection)');
console.log(`[exit ${r.status}]`);
```

```bash
node simulate-stop.mjs /path/to/plugins/emberdoor-core/hooks/stop-verify.mjs "$PWD" without-test
```

```text
{"decision":"block","reason":"Emberdoor gate `verify-before-claiming`: the message says \"All tests pass\", and no test, build or lint command this gate knows ended without an error in this turn.\nRun the project verification command and report its real output, including failures. If a check did run, name it and what it printed; if none did, write \"Not verified:\" followed by what was not run and why."}
[exit 0]
```

Exit `0` is correct: a `Stop` hook blocks through the `decision: "block"` JSON, not through its exit
code. The block was also recorded as a metric, which step 7 reads.

## 5. Run the tests, then claim again

```bash
npm test
```

```text
> orders-demo@0.0.0 test
> node --test

✔ the ADR has no unfilled placeholder (0.361208ms)
✔ the ADR states a decision outcome starting with "We will" (0.101375ms)
ℹ tests 2
ℹ suites 0
ℹ pass 2
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 59.471333
```

Your timings differ. Now the same claim with a successful `npm test` in the turn:

```bash
node simulate-stop.mjs /path/to/plugins/emberdoor-core/hooks/stop-verify.mjs "$PWD" with-test
```

```text
(no output: the gate has no objection)
[exit 0]
```

The gate found in the current turn a test, build or lint command it knows (here `npm test`) that ended
without an error. It also wrote a receipt under `.emberdoor/`, whose rule is stricter: a test command of this
project that ran after the last edit and exited 0, with output that does not contradict a pass. A command that only mentions a runner, such as `echo npm test`, does not count.

## 6. Validate the artifact

```bash
emberdoor validate adr.v1 .emberdoor/blackboard/w1/solution-architect.json
echo $?
```

```text
VALID against adr.v1
0
```

`emberdoor validate` exits `0` when the file satisfies the contract, `1` when it does not, and `2` when it cannot be
read. The `PostToolUse` hook `validate-contract.mjs` runs the same check each time an agent writes under
`.emberdoor/blackboard/`.

## 7. Read the gate count

```bash
emberdoor gates report
```

```text
Emberdoor gates report
Counts and rule ids only. Nothing is transmitted: this reads the local metrics log and prints here.

rule                    blocked  escalated  override-used
verify-before-claiming        1          0              0
other                         0          0              0
total                         1          0              0

gate events: 1
warned: 0
auto-mode classifier denied: 0, approved: 0, timeout: 0
after a question approved: 0, unknown: 0
malformed lines: 0
other: gate events whose id is not a built-in Emberdoor gate id. The id is never printed.
```

One block, from step 4. The report reads `.emberdoor/metrics/events.jsonl`, which `emberdoor init` adds to
`.gitignore`.

## What you built

A project where "all tests pass" with no check behind it is refused once, with an `adr.v1` artifact that
validates and a local record of the one time the gate said no.

## Limits of what you just saw

- The refusal looks for a phrase and for a command that ended without an error. A test run before the last edit
  is enough for it; only the receipt says so. Neither judges whether the tests cover the change.
- A stack with no data and no declared command is reported, not guessed: declare `verify.profiles`. The gate
  refuses a stop once in a turn; the stop that follows goes through.
- It is off with `verifyOnStop: false` or `enforcement: "off"` in the project configuration, and silent
  until `emberdoor init` has run.

Next: [Gates](/en/concepts/gates/) explains what each gate blocks and how to override it, and
[emberdoor-dev](/en/plugins/dev/) lists every skill you can use for the next change.
