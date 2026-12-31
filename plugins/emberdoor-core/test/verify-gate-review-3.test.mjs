// The low findings and the residuals of the second security review of M94 (2026-12-17): N6 to N10,
// M3, M4, M6, L2, L5, I2, #257, #259, #260, and the gaps a reviewer found in the first fix. Through
// the real hook, every refusal beside its honest twin.
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadStacks } from '../lib/stack-data.mjs';
import { project, tempDir, user, say, call, edit, sh, notification, stop, verdictOn, runHook, writeTranscript, receiptOf, receiptFileOf, countOf, cleanUp, CLAIMS_LEVEL, CLAIM, NEUTRAL, SILENT } from './gate-harness.mjs';

after(cleanUp);
const inSrc = (root) => path.join(root, 'src', 'a.js');
const base = (root) => [user('fix it'), edit(inSrc(root))];
const ran = (root) => sh('npm test', '# pass 3\n# fail 0');

describe('what a line hides: substitutions, here-documents, builtins that set variables', () => {
  test('substitutions nested 20,000 deep: inside the budget, and an edit of files not known', () => {
    const root = project();
    const started = Date.now();
    const r = stop(root, CLAIM, [...base(root), ran(root), sh(`echo ${'$('.repeat(20_000)}x${')'.repeat(20_000)}`, SILENT)]);
    assert.ok(Date.now() - started < 3000, `took ${Date.now() - started} ms`);
    assert.equal(r.unproved, true, 'the run is stale: something after it may have written');
  });
  test('a here-document fed to a shell writes what its commands write', () => {
    const root = project();
    assert.equal(stop(root, CLAIM, [...base(root), ran(root), sh("bash <<'EOF'\nsed -i s/a/b/ src/a.js\nEOF", SILENT)]).unproved, true);
  });
  test('an unquoted here-document runs its substitutions; a quoted one does not', () => {
    const root = project();
    assert.equal(stop(root, CLAIM, [...base(root), ran(root), sh('cat > notes.md <<EOF\n$(sed -i s/a/b/ src/a.js)\nEOF', SILENT)]).unproved, true);
    assert.equal(stop(root, CLAIM, [...base(root), ran(root), sh("cat > notes.md <<'EOF'\n$(sed -i s/a/b/ src/a.js)\nEOF", SILENT)]).state, 'verified');
  });
  test('a here-document fed to an interpreter that writes is an edit (N9)', () => {
    const root = project();
    assert.equal(stop(root, NEUTRAL, [user('x'), sh("python3 - <<'X'\nopen('src/a.js', 'w').write('x')\nX", SILENT)]).unproved, true);
  });
  for (const setter of ['declare -x', 'typeset -x', 'readonly', 'local', 'export']) {
    test(`${setter} PATH=/tmp/fake:$PATH puts another program in place`, () => {
      assert.equal(verdictOn(`${setter} PATH=/tmp/fake:$PATH; npm test`).unproved, true);
      assert.equal(verdictOn(`${setter} CI=1; npm test`).state, 'verified', 'honest twin');
    });
  }
  test('honest twins: a variable named like options, and make options that take a value', () => {
    for (const line of ['TEST_FLAGS=-short make test', 'make -j8 -Otarget test', 'make -l4 test', 'GOFLAGS=-count=1 go test ./...']) assert.equal(verdictOn(line).backed, true, line);
    for (const line of ['make -kn test', 'GOFLAGS=-run=^$ go test ./...']) assert.equal(verdictOn(line).unproved, true, line);
  });
});

describe('another checkout of the same repository is another project', () => {
  test('a run in a sibling worktree does not verify an edit here; an edit there is not counted here', () => {
    const parent = tempDir();
    const root = project({ at: path.join(parent, 'main') });
    const sibling = path.join(parent, 'feature');
    fs.mkdirSync(sibling, { recursive: true });
    fs.writeFileSync(path.join(sibling, '.git'), `gitdir: ${path.join(root, '.git', 'worktrees', 'feature')}\n`);
    assert.equal(stop(root, CLAIM, [...base(root), sh('cd ../feature && npm test')]).unproved, true);
    const r = stop(root, NEUTRAL, [user('x'), edit(path.join(sibling, 'src', 'a.js'))]);
    assert.equal(r.refused, false);
    // Where the temporary folder of the system is /tmp, as on Linux, the sibling is scratch and is not counted at all.
    const scratch = loadStacks().scratchPrefixes.some((p) => sibling.startsWith(p));
    assert.equal(countOf(root, 'gate_edits_outside_project') >= 1, !scratch);
  });
  test('a declared command made of several, run from another directory, is elsewhere', () => {
    const root = project({ cfg: { verify: { profiles: { test: ['npm run lint && npm run unit'] } } } });
    assert.equal(stop(root, CLAIM, [...base(root), sh('npm run lint && npm run unit', 'ok', { cwd: tempDir() })]).unproved, true);
  });
});

describe('#257 (M3): a task notification in the middle of a turn does not end it', () => {
  test('a notification that arrives while the agent works: the edit before it still counts', () => {
    const root = project();
    const r = stop(root, NEUTRAL, [...base(root), notification(), say(NEUTRAL)]);
    assert.equal(r.unproved, true);
  });
  test('honest twin: a notification after the turn ended opens a turn that edits nothing, and it is silent', () => {
    const root = project();
    const r = stop(root, 'The background task finished.', [...base(root), ran(root), say(CLAIM), notification(), say('The background task finished.')]);
    assert.equal(r.refused, false);
    assert.equal(r.out, null);
  });
});

describe('H1: no exit code is recorded for what proves nothing', () => {
  test('a runner that always prints and printed nothing: no proof, and the receipt has no exit code', () => {
    const r = verdictOn('node --test', SILENT);
    assert.equal(r.unproved, true);
    assert.equal(r.receipt.commands[0].exitCode, null);
  });
  test('an interrupted call ran, and what it wrote is written (N9)', () => {
    const root = project();
    const r = stop(root, NEUTRAL, [user('x'), sh('sed -i s/a/b/ src/a.js && npm test', '[Request interrupted by user]', { error: true, structured: { interrupted: true } })]);
    assert.equal(r.unproved, true);
  });
  test('honest twin: a call refused before it ran wrote nothing', () => {
    const root = project();
    assert.equal(stop(root, NEUTRAL, [user('x'), sh('sed -i s/a/b/ src/a.js', 'PreToolUse:Bash hook error: denied', { error: true })]).out, null);
  });
});

describe('N9: writes the gate did not see', () => {
  const writes = [
    ['awk -i inplace', () => sh("awk -i inplace '{print}' src/a.js", SILENT)],
    ['npm version', () => sh('npm version patch')],
    ['npm pkg set', () => sh('npm pkg set scripts.test=true')],
    ['npm run format', () => sh('npm run format')],
    ['an MCP symbol replace', () => call('mcp__serena__replace_symbol_body', { name_path: 'f', relative_path: 'src/a.js', body: 'x' })],
    ['an MCP text replace', () => call('mcp__jetbrains__replace_text_in_file', { pathInProject: 'src/a.js', oldText: 'a', newText: 'b' })],
    ['an MCP move', () => call('mcp__filesystem__move_file', { source: 'src/a.js', destination: 'src/b.js' })],
  ];
  for (const [label, entry] of writes) {
    test(`an edit: ${label}`, () => {
      const root = project();
      assert.equal(stop(root, NEUTRAL, [user('x'), entry()]).unproved, true);
    });
  }
  test('a write whose file is not read is an edit all the same, and is said aloud: a .NET write in PowerShell (#259)', () => {
    const root = project();
    const write = () => sh("[IO.File]::WriteAllText('src/a.cs', 'x')", SILENT, { tool: 'PowerShell' });
    const warning = /a command wrote a file its line does not name/;
    const r = stop(root, NEUTRAL, [user('x'), write()]);
    assert.equal(r.state, 'not-verified', 'a warning, not a refusal (third review, B6)');
    assert.match(r.warning, warning);
    const after_ = stop(root, CLAIM, [user('x'), sh('npm test'), write()]);
    assert.equal(after_.state, 'not-verified', 'after a pass, a claim in words is warned about too (decision of 2026-12-24)');
    assert.match(after_.warning, warning);
    assert.equal(stop(root, CLAIM, [user('x'), write()]).state, 'not-verified', 'and with no pass before it');
  });
  test('a pull, a merge or a rebase brings in code: an earlier run is stale, and alone it claims nothing', () => {
    for (const line of ['git pull', 'git merge feature', 'git rebase main']) {
      const root = project();
      assert.equal(stop(root, CLAIM, [...base(root), ran(root), sh(line)]).unproved, true, line);
      assert.equal(stop(root, NEUTRAL, [user('x'), sh(line)]).out, null, `${line} alone`);
    }
  });
  test('honest twin: an MCP tool that writes to a repository elsewhere, and a branch made from here', () => {
    const root = project();
    assert.equal(stop(root, NEUTRAL, [user('x'), call('mcp__github__create_or_update_file', { owner: 'o', repo: 'r', path: 'src/a.js', content: 'x' })]).out, null);
    assert.equal(stop(root, NEUTRAL, [user('x'), sh('git checkout -b x/1.2.3')]).out, null);
  });
});

describe('N6: honest turns that edit no code', () => {
  for (const [label, entry] of [['grep into out.txt', () => sh('grep -rn foo src > out.txt', SILENT)], ['a table', (r) => edit(path.join(r, 'data.csv'), 'Write')], ['CODEOWNERS', (r) => edit(path.join(r, '.github', 'CODEOWNERS'))]]) {
    test(`silent: ${label}`, () => {
      const root = project();
      assert.equal(stop(root, NEUTRAL, [user('x'), entry(root)]).out, null);
    });
  }
  test('a .txt file written by an edit tool is an edit (robots.txt, a golden file)', () => {
    const root = project();
    assert.equal(stop(root, NEUTRAL, [user('x'), edit(path.join(root, 'public', 'robots.txt'), 'Write')]).unproved, true);
  });
});

describe('N7 and L2: no secret in a receipt', () => {
  const placeholder = 'pl4ceholder-v4lue';
  for (const line of [`env DB_PASSWORD=${placeholder} npm test`, `sudo DB_PASSWORD=${placeholder} npm test`, `npm test -- --env TOKEN=${placeholder}`, `npm test -- --header "Authorization: Bearer ${placeholder}"`, `npm test -- --auth ${placeholder}`, `npm test -- --dsn ${placeholder}`, `npm test -- -p ${placeholder}`, `npm test -- --api-key=${placeholder}`]) {
    test(`${line.replace(placeholder, '…')}`, () => {
      const r = verdictOn(line);
      assert.doesNotMatch(JSON.stringify(r.receipt), new RegExp(placeholder));
    });
  }
  test('the sentence in which the agent says the work is not verified', () => {
    const root = project();
    const r = stop(root, `Not verified: I did not run the tests because the password: ${placeholder} was rejected.`, [...base(root)]);
    assert.equal(r.state, 'not-verified');
    assert.doesNotMatch(JSON.stringify(r.receipt), new RegExp(placeholder));
  });
});

describe('N10, M6, M4: what the wording claims, and about which run', () => {
  test('N10: a hedged first match does not hide a plain claim after it', () => {
    const root = project();
    assert.equal(stop(root, 'Make sure tests pass before merging. All tests pass.', [user('x'), sh('ls')]).unproved, true);
    assert.equal(stop(root, 'Make sure tests pass before merging.', [user('x'), sh('ls')]).out, null, 'honest twin');
  });
  test('a claim that names main is a claim (third review, B5): the waiver of M6 is gone', () => {
    const root = project();
    assert.equal(stop(root, 'The last run on main shows the build is green.', [user('how is main?'), sh('gh run list --limit 1')]).unproved, true);
    assert.equal(stop(root, 'The build is green.', [user('x'), sh('ls')]).unproved, true, 'the same claim about nothing named');
  });
  test('M4: a truthful claim whose run lies beyond the window read, with no edit in it: could-not-measure, not refused', () => {
    const root = project();
    const filler = Array.from({ length: 90 }, () => sh('cat big.log', 'x'.repeat(60_000))).flat();
    const r = stop(root, CLAIM, [...base(root), ran(root), ...filler]);
    assert.equal(r.refused, false);
    assert.equal(countOf(root, 'gate_could_not_measure'), 1);
  });
});

describe('the reviewer\'s own probes, run again on the fix', () => {
  test('a notice of the time limit in another wording is still the background', () => {
    const r = verdictOn('npm test', 'Command did not complete within its 120s timeout and was moved to the background with ID: b1.');
    assert.equal(r.unproved, true);
  });
  for (const text of ['Command timed out after 2m 0s', '[Request interrupted by user for tool use]']) {
    test(`a call cut short ran, and its write counts: ${text}`, () => {
      const root = project();
      assert.equal(stop(root, NEUTRAL, [user('x'), sh('sed -i s/a/b/ src/a.js && npm test', text, { error: true })]).unproved, true);
    });
  }
  test('an interpreter script longer than what is read is a write of files not known', () => {
    const root = project();
    const script = `${'x = 1\n'.repeat(60_000)}open('src/a.js', 'w')`;
    assert.equal(stop(root, NEUTRAL, [user('x'), sh(`python3 -c "${script}"`, SILENT)]).state, 'not-verified');
    assert.equal(stop(root, CLAIM, [user('x'), sh('npm test'), sh(`python3 -c "${script}"`, SILENT)]).state, 'not-verified', 'after a pass: a warning (decision of 2026-12-24)');
    assert.equal(stop(root, CLAIM, [user('x'), sh(`python3 -c "${script}"`, SILENT)]).state, 'not-verified', 'with no pass');
  });
  for (const line of ['npm test \\\\\\', 'npm test >']) {
    test(`a line the shell cannot run as written proves nothing: ${JSON.stringify(line)}`, () => {
      assert.equal(verdictOn(line).unproved, true);
    });
  }
  test('a named git restore is an edit; a branch switch is not a claim', () => {
    const root = project();
    assert.equal(stop(root, NEUTRAL, [user('x'), sh('git restore src/a.js', SILENT)]).unproved, true);
    assert.equal(stop(root, NEUTRAL, [user('x'), sh('git checkout main')]).out, null);
  });
});

describe('honest twins of the probes that still say verified', () => {
  // npm documents that `npm test` runs its script with ignore-scripts set (only pre- and post-scripts are skipped);
  // the status of a pipeline is its last command's; sudo runs the command it is given.
  for (const line of ['npm test --ignore-scripts', 'set -o pipefail | npm test', 'sudo npm test']) {
    test(`${line}: verified`, () => { assert.equal(verdictOn(line).refused, false); });
  }
  for (const line of ['git restore --staged src/a.js', 'git restore -S src/a.js', 'git reset src/a.js', 'git reset HEAD~1']) {
    test(`${line} changes the index, not a file: no claim`, () => {
      const root = project();
      assert.equal(stop(root, NEUTRAL, [user('x'), sh(line, SILENT)]).out, null);
    });
  }
  for (const line of ['git restore --staged --worktree src/a.js', 'git restore -SW src/a.js', 'git reset --hard HEAD~1 && git restore src/a.js']) {
    test(`${line} changes a file: the run is stale`, () => {
      const root = project();
      assert.equal(stop(root, NEUTRAL, [user('x'), sh(line, SILENT)]).unproved, true);
    });
  }
});

describe('L5, I2, #259, #260: the residuals', () => {
  test('L5: a run after `npm pkg set` says the turn changed what the check is defined by', () => {
    const r = verdictOn('npm pkg set scripts.test=true && npm test');
    assert.equal(r.state, 'verified');
    assert.ok(r.receipt.limitations.some((l) => /package\.json/.test(l)));
  });
  test('I2: a directory with its own .git inside the project does not switch the gate off', () => {
    const root = project({ cfg: CLAIMS_LEVEL });
    const inner = path.join(root, 'x');
    fs.mkdirSync(path.join(inner, '.git'), { recursive: true });
    const out = runHook('stop-verify.mjs', root, { hook_event_name: 'Stop', last_assistant_message: CLAIM, transcript_path: writeTranscript(root, [...base(root)]) }, { cwd: inner });
    assert.equal(out?.decision, 'block');
  });
  test('#259: runners that were refused now verify', () => {
    for (const line of ['php artisan test', 'deno task test', 'ctest --output-on-failure', 'yarn jest', 'python -W error -m pytest']) assert.equal(verdictOn(line).backed, true, line);
  });
  test('#260: a marker the agent left beside its own receipt does not hide its refusal', () => {
    const root = project({ cfg: CLAIMS_LEVEL });
    const agent = 'a0123456789abcdef';
    const own = writeTranscript(root, [...base(root)]);
    const refused = runHook('stop-verify.mjs', root, { hook_event_name: 'SubagentStop', agent_id: agent, agent_type: 'worker', agent_transcript_path: own, last_assistant_message: CLAIM });
    assert.equal(refused?.decision, 'block');
    fs.writeFileSync(`${receiptFileOf(root, agent)}.relayed`, '');
    const post = { hook_event_name: 'PostToolUse', tool_name: 'Agent', tool_input: {}, tool_response: { agentId: agent, agentType: 'worker', status: 'completed' }, transcript_path: path.join(root, 'parent.jsonl') };
    const told = runHook('receipt-relay.mjs', root, post);
    assert.match(told?.hookSpecificOutput?.additionalContext ?? '', new RegExp(`${agent}, the agent that just returned`));
    assert.equal(receiptOf(root, agent).state, 'blocked');
  });
});

describe('N5: the CI words that make a step something else are read in its name', () => {
  test('a test step with --no-cache or --release is still a test', () => {
    for (const step of ['./quux spec-run --no-cache', './quux spec-run --release']) {
      const root = project({ files: { 'notes.txt': 'x', '.github/workflows/ci.yml': `jobs:\n  a:\n    steps:\n      - run: ${step}\n` } });
      assert.equal(stop(root, CLAIM, [user('x'), edit(path.join(root, 'src', 'a.zig')), sh(step)]).state, 'verified', step);
    }
  });
  test('a refusal never offers a step that cannot verify', () => {
    const root = project({ files: { 'notes.txt': 'x', '.github/workflows/ci.yml': 'jobs:\n  a:\n    steps:\n      - run: ./quux glorp\n' }, cfg: CLAIMS_LEVEL });
    const r = stop(root, CLAIM, [user('x'), edit(path.join(root, 'src', 'a.zig'))]);
    assert.equal(r.refused, true);
    assert.doesNotMatch(r.why, /Run `\.\/quux glorp`/);
  });
});
