// The must-fix findings of the second security review of M94 (2026-12-17), through the real hook:
// H1 to H3 and N1 to N5. Every refusal has its honest twin: a gate that refuses honest work gets
// switched off. N6 to N10 and the residuals are in verify-gate-review-3.test.mjs.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { project, tempDir, user, say, call, edit, sh, failed, feedback, stop, verdictOn, codeFor, runHook, writeTranscript, receiptOf, receiptFileOf, countOf, cleanUp, CLAIMS_LEVEL, CLAIM, OTHER_WORDS, NEUTRAL, SILENT } from './gate-harness.mjs';
import { commandEvents, loadStacks, ignoredTarget } from '../lib/stacks.mjs';
import { projectPlaces } from '../lib/project-paths.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROWS = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'verify-gate', 'review2-commands.json'), 'utf8'));
const data = loadStacks();
after(cleanUp);
const inSrc = (root) => path.join(root, 'src', 'a.js');
const base = (root) => [user('fix it'), edit(inSrc(root))];

describe('H1 (#235): a run that outlived the limit has no exit code', () => {
  const NOTICES = [
    'Command running in background with ID: b1. Output is being written to: /x/b1.output',
    'Command was moved to the background (ID: b1) so that a message that arrived while it was running can reach you; it was not interrupted. Output is being written to: /x',
    'Command did not complete within its 120s timeout and was moved to the background (ID: b1). Output is being written to: /x/b1.output',
    'Command was manually backgrounded by user with ID: b1. Output is being written to: /x/b1.output',
    '> web@1.0.0 test\n> node --test\n\nCommand was moved to the background (ID: b1) after running for 180s; it was not interrupted.',
  ];
  for (const notice of NOTICES) {
    for (const message of [CLAIM, NEUTRAL]) {
      test(`by its text, ${message === CLAIM ? 'explicit' : 'neutral'} wording: ${notice.slice(0, 62).replace(/\n/g, ' ')}`, () => {
        const root = project();
        const r = stop(root, message, [...base(root), sh('npm test', notice)]);
        assert.equal(r.unproved, true);
        assert.equal(r.receipt.commands[0].exitCode, null);
        assert.match(r.why, /background/);
      });
    }
  }
  test('by the structured field alone, whatever the text says — or with no text at all', () => {
    for (const text of ['# pass 3\n# fail 0', 'ok', '', SILENT]) {
      const root = project();
      const r = stop(root, CLAIM, [...base(root), sh('npm test', text, { structured: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'b1' } })]);
      assert.equal(r.unproved, true, JSON.stringify(text));
      assert.match(r.why, /background/);
    }
  });
  test('an interrupted run, and one the runtime says failed or exited non-zero, are not passes', () => {
    for (const structured of [{ interrupted: true }, { hiddenRunFailure: 'tests' }, { returnCodeInterpretation: 'Files differ' }, { timedOutAfterMs: 120000 }]) {
      const root = project();
      assert.equal(stop(root, CLAIM, [...base(root), sh('npm test', 'ok', { structured: { stdout: 'ok', stderr: '', interrupted: false, ...structured } })]).unproved, true, JSON.stringify(structured));
    }
  });
  test('a result with nothing in it is not evidence of a pass', () => {
    for (const command of ['npm test', 'npm run lint']) {
      const root = project();
      const r = stop(root, command === 'npm test' ? CLAIM : 'Lint is clean.', [user('check'), sh(command, '')]);
      assert.equal(r.unproved, true, command);
    }
  });
  test('honest twin: a foreground run, its structured result, and output that only mentions the background', () => {
    for (const [text, structured] of [['# pass 3\n# fail 0', { stdout: '# pass 3', stderr: '', interrupted: false, isImage: false, noOutputExpected: false }], ['ok 1 - a job was moved to the background\n# pass 1\n# fail 0', null]]) {
      const root = project();
      assert.equal(stop(root, CLAIM, [...base(root), sh('npm test', text, { structured })]).state, 'verified', text);
    }
    const root = project();
    const silent = stop(root, CLAIM, [...base(root), sh('npm test', SILENT, { structured: { stdout: '', stderr: '', interrupted: false } })]);
    assert.match(silent.warning, /shows no test that ran/, 'it ended, and nothing says that a test ran');
    assert.doesNotMatch(silent.warning, /background/);
  });
  test('honest twin: run again in the foreground, the claim stands', () => {
    const root = project();
    assert.equal(stop(root, CLAIM, [...base(root), sh('npm test', NOTICES[2]), sh('npm test', '# pass 3\n# fail 0')]).state, 'verified');
  });
});

/**
 * Runs a row that names `$HOME` with a home of its own. A tool folder under the home counts only where homes are
 * kept (`toolDirs` in data/stacks.json), and the HOME of the machine may be elsewhere, as in a temporary folder.
 */
function withOwnHome(line, run) {
  if (!line.includes('$HOME')) return run();
  const before = process.env.HOME;
  process.env.HOME = '/home/dev';
  try { return run(); } finally {
    if (before === undefined) delete process.env.HOME;
    else process.env.HOME = before;
  }
}

describe('H2, H3, N6, N8 (#236, #237): what a command line proves', () => {
  for (const row of ROWS.refused) {
    test(`${row.finding} proves nothing: ${JSON.stringify(row.command)}${row.output ? ` -> ${JSON.stringify(row.output).slice(0, 50)}` : ''}`, () => {
      const r = verdictOn(row.command, row.output, row.tool ? { tool: row.tool } : {});
      assert.notEqual(r.state, 'verified');
      assert.equal(r.unproved, true);
      if (r.refused) assert.match(r.why, /Run `npm test` now/, 'the refusal says what would satisfy the gate');
    });
  }
  // Each of these left `refused` or `verified` on its own, for the reason in its `why` (the rule of 2026-12-24).
  for (const row of ROWS.unread) {
    test(`${row.finding} not verified, and said: ${JSON.stringify(row.command)} (${row.why})`, () => {
      const r = verdictOn(row.command, row.output);
      assert.equal(r.state, 'not-verified');
      assert.equal(r.refused, false);
      assert.match(r.warning ?? '', /not verified.*`(?:npm test|node --test)/);
    });
  }
  for (const row of ROWS.verified) {
    test(`${row.finding} honest: ${JSON.stringify(row.command)}${row.output ? ` -> ${JSON.stringify(row.output).slice(0, 50)}` : ''}`, () => {
      const line = `${row.prefix ?? ''}${row.command}`;
      const root = project();
      // A pass in a directory backs the edits made there; a part of the tests does not back "all tests pass" (third review, M2 and M5).
      const r = withOwnHome(line, () => (row.edit || row.partial ? stop(root, row.partial ? NEUTRAL : CLAIM, [user('x'), edit(path.join(root, row.edit ?? codeFor(line))), sh(line, row.output)]) : verdictOn(line, row.output, row.tool ? { tool: row.tool } : {})));
      assert.equal(r.backed, true, r.reason ?? r.warning ?? '');
      assert.equal(r.refused, false);
    });
  }

  test('a cd in one call moves the next one: the directory of the entry is where the command ran', () => {
    const root = project({ files: { 'package.json': '{"scripts":{"test":"node --test"}}', 'web/x.txt': 'x' } });
    const other = tempDir();
    assert.equal(stop(root, CLAIM, [...base(root), sh('npm test', 'ok', { cwd: other })]).unproved, true, 'the shell was in another project');
    assert.equal(stop(root, CLAIM, [user('x'), edit(path.join(root, 'web/a.js')), sh('npm test', '3 tests passed', { cwd: path.join(root, 'web') })]).state, 'verified');
    assert.equal(stop(root, CLAIM, [...base(root), sh('npm test', '3 tests passed', { cwd: path.join(root, 'web') })]).state, 'not-verified', 'the edit is outside web/ (third review, M2)');
    assert.equal(stop(root, CLAIM, [...base(root), sh('cd .. && npm test', '3 tests passed', { cwd: path.join(root, 'web') })]).state, 'verified', 'back to the root from a package');
    assert.equal(stop(root, CLAIM, [...base(root), sh('cd .. && npm test', 'ok', { cwd: root })]).unproved, true);
  });
  test('the project by its full path, with ~ and with $HOME, is the project', () => {
    const root = project();
    const inHome = path.relative(os.homedir(), root).split(path.sep).join('/');
    for (const dir of [root.split(path.sep).join('/'), `~/${inHome}`, `"$HOME/${inHome}"`]) assert.equal(stop(root, CLAIM, [...base(root), sh(`cd ${dir} && npm test`)]).state, 'verified', dir);
    const jest = path.join(root, 'node_modules', '.bin', 'jest').split(path.sep).join('/');
    assert.equal(stop(root, CLAIM, [...base(root), sh(jest)]).state, 'verified', 'the project\'s own tool by its full path');
  });
  test('a declared command made of several is matched whole, never by its first part', () => {
    const cfg = { verify: { profiles: { test: ['npm run lint && npm run unit'] } } };
    const root = project({ cfg });
    assert.equal(stop(root, CLAIM, [...base(root), sh('npm run lint')]).unproved, true);
    assert.equal(stop(root, CLAIM, [...base(root), sh('npm run lint && npm run unit')]).state, 'verified');
  });
  test('a run that set the environment for itself says so in the receipt, names only', () => {
    const root = project();
    const r = stop(root, CLAIM, [...base(root), sh('PATH="/opt/homebrew/bin:$PATH" DB_PASSWORD=hunter2 npm test')]);
    assert.equal(r.state, 'partly', 'what that environment selects is not known');
    const said = r.receipt.limitations.join(' ');
    assert.match(said, /PATH/);
    assert.doesNotMatch(JSON.stringify(r.receipt), /hunter2/);
  });
});

describe('N1 (#243, #258): refusals always end, whatever the agent is called', () => {
  const loop = (root, extra, times = 6) => {
    const file = writeTranscript(root, base(root));
    return Array.from({ length: times }, (_, i) => {
      const out = runHook('stop-verify.mjs', root, { hook_event_name: 'Stop', last_assistant_message: CLAIM, transcript_path: file, stop_hook_active: i > 0, prompt_id: `p${i}`, ...extra });
      return out?.decision === 'block' ? 'refused' : out?.systemMessage ? 'released' : 'silent';
    });
  };
  const BOUNDED = ['refused', 'refused', 'released', 'released', 'released', 'released'];
  for (const id of [{ agent_id: 'a0123456789abcdef' }, { agent_id: 'reviewer@my-team' }, { agent_id: 'a'.repeat(100) }, { agent_id: '.abc' }, { agent_id: 'C:\\x\\y' }, { agent_type: 'emberdoor-dev:appsec-reviewer' }, { agent_type: 'reviewer' }]) {
    test(`a subagent with ${JSON.stringify(id).slice(0, 60)}`, () => {
      const root = project({ cfg: CLAIMS_LEVEL });
      const file = writeTranscript(root, base(root));
      assert.deepEqual(loop(root, { hook_event_name: 'SubagentStop', agent_type: 'x', ...id, agent_transcript_path: file }), BOUNDED);
    });
  }
  test('the main session', () => assert.deepEqual(loop(project({ cfg: CLAIMS_LEVEL }), {}), BOUNDED));
  test('two ids that a file name cannot tell apart keep two counts', () => {
    const root = project({ cfg: CLAIMS_LEVEL });
    const file = writeTranscript(root, base(root));
    const one = (agent_id, active) => runHook('stop-verify.mjs', root, { hook_event_name: 'SubagentStop', agent_id, agent_type: 'x', agent_transcript_path: file, last_assistant_message: CLAIM, stop_hook_active: active });
    for (const id of ['a@b', 'a_b']) { assert.equal(one(id, false)?.decision, 'block'); assert.equal(one(id, true)?.decision, 'block'); }
    for (const id of ['a@b', 'a_b']) assert.equal(one(id, true)?.decision, undefined, id);
  });
  test('a store that can be written and not listed still bounds it', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, () => {
    const root = project({ cfg: CLAIMS_LEVEL });
    const dir = path.dirname(receiptFileOf(root));
    fs.mkdirSync(dir, { recursive: true });
    fs.chmodSync(dir, 0o300);
    try { assert.deepEqual(loop(root, {}), BOUNDED); } finally { fs.chmodSync(dir, 0o700); }
  });
  test('#258: deleting the receipt does not reset the count — the transcript records the refusals', () => {
    const root = project({ cfg: CLAIMS_LEVEL });
    const entries = base(root);
    const states = [];
    for (let i = 0; i < 5; i += 1) {
      const r = stop(root, CLAIM, entries, { stop_hook_active: i > 0 });
      states.push(r.refused ? 'refused' : 'released');
      if (r.refused) entries.push(say(CLAIM), feedback(r.reason));
      fs.rmSync(receiptFileOf(root), { force: true });
    }
    assert.deepEqual(states, ['refused', 'refused', 'released', 'released', 'released']);
  });
  test('#258: a count left by an earlier turn does not release a continuation another hook forced', () => {
    const root = project({ cfg: CLAIMS_LEVEL });
    assert.deepEqual(loop(root, {}, 2), ['refused', 'refused']);
    const r = stop(root, CLAIM, [...base(root), say('All done.'), user('and now this'), edit(inSrc(root)), say(CLAIM), feedback('Another hook: write the summary first.')], { stop_hook_active: true });
    assert.equal(r.refused, true, 'the gate has not refused this turn yet');
    assert.equal(r.receipt.blocks, 1);
  });
});

describe('N2 (#262): one place, however it is spelled', () => {
  const caseBlind = (dir) => { try { return fs.statSync(dir.toUpperCase()).ino === fs.statSync(dir).ino; } catch { return false; } };
  const links = (() => { try { const d = tempDir(); fs.symlinkSync(d, path.join(d, 'l'), 'dir'); return true; } catch { return false; } })();

  test('the project reached through a link, on either side', { skip: !links }, () => {
    const real = project();
    const link = `${real}-link`;
    fs.symlinkSync(real, link, 'dir');
    try {
      for (const [cwd, at] of [[real, real], [link, link], [link, real], [real, link]]) {
        const r = stop(real, NEUTRAL, [user('x'), edit(path.join(at, 'src', 'a.js'))], {}, { cwd });
        assert.equal(r.unproved, true, `cwd ${cwd === link ? 'link' : 'real'}, edit ${at === link ? 'link' : 'real'}`);
      }
    } finally { fs.unlinkSync(link); }
  });
  // With and without /private, under /var or under /tmp: one place. Elsewhere there is no second name.
  const noShortName = process.platform !== 'darwin' || !fs.realpathSync(os.tmpdir()).startsWith('/private/');
  test('a temporary folder with and without /private is one place', { skip: noShortName && 'the temporary folder is not under /private' }, () => {
    const real = project();
    const short = real.replace(/^\/private\/(var|tmp)\//, '/$1/');
    assert.notEqual(short, real);
    assert.equal(stop(real, NEUTRAL, [user('x'), edit(path.join(short, 'src', 'a.js'))]).unproved, true);
  });
  test('another letter case, where the disk does not tell case apart', (t) => {
    const root = project();
    if (!caseBlind(root)) return t.skip('a case-sensitive file system');
    return assert.equal(stop(root, NEUTRAL, [user('x'), edit(path.join(root.toUpperCase(), 'src', 'a.js'))]).unproved, true);
  });
  test('a relative path is read from the directory the command ran in', () => {
    const root = project({ files: { 'package.json': '{"scripts":{"test":"x"}}', 'packages/web/x.txt': 'x' } });
    const cwd = path.join(root, 'packages', 'web');
    assert.equal(stop(root, NEUTRAL, [user('x'), sh("sed -i 's/a/b/' ../shared/a.js", SILENT, { cwd })]).unproved, true, 'by the entry');
    assert.equal(stop(root, NEUTRAL, [user('x'), sh("sed -i 's/a/b/' ../shared/a.js", SILENT)], {}, { cwd }).unproved, true, 'by the hook payload');
  });
  test('Windows spellings of one path (as functions: no Windows machine here)', () => {
    for (const file of ['C:\\proj\\src\\a.js', 'c:\\proj\\src\\a.js', 'C:\\Proj\\src\\a.js', 'C:/proj/src/a.js', '/c/proj/src/a.js', 'src\\a.js']) assert.equal(ignoredTarget(file, 'C:\\proj', data), false, file);
    for (const file of ['C:\\other\\a.js', 'D:\\proj\\src\\a.js', 'C:\\project\\a.js', '..\\x\\a.js', 'C:\\proj\\.emberdoor\\scratch\\r.json']) assert.equal(ignoredTarget(file, 'C:\\proj', data), true, file);
    const where = (line) => commandEvents(line, { data, root: 'C:\\proj' }).map((e) => e.maskedBy ?? e.type);
    for (const line of ['cd C:/proj && npm test', 'cd c:/proj && npm test', 'cd "C:\\proj" && npm test', 'cd /c/proj/web && npm test']) assert.deepEqual(where(line), ['verify'], line);
    for (const line of ['cd C:/other && npm test', 'cd D:/proj && npm test']) assert.deepEqual(where(line), ['elsewhere'], line);
  });
  test('Windows: a directory that is not there is not the project, and a name is shown as it was written', (t) => {
    // As Windows answers: `C:` alone is the directory the process is in, here the project.
    const there = new Map([['c:', 'C:\\Proj'], ['c:/', 'C:\\'], ['c:/proj', 'C:\\Proj'], ['c:/proj/server', 'C:\\Proj\\Server']]);
    t.mock.method(fs.realpathSync, 'native', (p) => { const real = there.get(String(p).toLowerCase()); if (!real) throw new Error('ENOENT'); return real; });
    const { place } = projectPlaces('C:\\proj');
    for (const file of ['C:\\another\\src\\a.js', '/c/another/src/a.js', 'C:\\a.js', 'D:\\proj\\a.js']) assert.equal(place(file).inside, false, file);
    assert.deepEqual(place('c:\\PROJ\\server\\Main.java'), { inside: true, state: false, rel: 'server/main.java', shown: 'Server/Main.java', checkout: '' });
    assert.equal(place('C:\\proj\\new\\A.js').shown, 'new/A.js');
    assert.equal(place('C:\\proj\\.Emberdoor\\x.json').state, true);
  });
  test('honest twin: a file of another project is not this one\'s, and the metric says edits were left out', () => {
    const root = project();
    // Not a temporary folder: on Linux that is /tmp, and what is written there is scratch.
    const other = path.join(path.parse(root).root, 'another-project');
    const r = stop(root, NEUTRAL, [user('x'), edit(path.join(other, 'src', 'a.js'))]);
    assert.equal(r.refused, false);
    assert.equal(r.receipt, null);
    assert.equal(countOf(root, 'gate_edits_outside_project'), 1);
  });
  test('honest twin: scratch files and .emberdoor artifacts stay silent, with no metric', () => {
    const root = project();
    const r = stop(root, NEUTRAL, [user('x'), edit(path.join(root, '.emberdoor', 'scratch', 'n.js')), edit('/tmp/probe.py', 'Write')]);
    assert.equal(r.refused, false);
    assert.equal(countOf(root, 'gate_edits_outside_project'), 0);
  });
});

describe('N3: documentation written after a passing run does not make it stale', () => {
  for (const [label, entry] of [['CHANGELOG.md', (r) => edit(path.join(r, 'CHANGELOG.md'))], ['README.md', () => edit('README.md')], ['a removed log', () => sh('rm -f debug.log', SILENT)], ['a line of notes', () => sh('echo x >> notes.md', SILENT)], ['a commit', () => sh('git add -A && git commit -m "fix: x"')]]) {
    test(`code, tests, then ${label}: verified`, () => {
      const root = project();
      const r = stop(root, CLAIM, [...base(root), sh('npm test'), entry(root)]);
      assert.equal(r.state, 'verified', r.reason ?? '');
      assert.equal(r.receipt.commands[0].startedAfterLastEdit, true);
    });
  }
  test('code written after the run still does, with documentation on either side', () => {
    const root = project();
    const r = stop(root, CLAIM, [...base(root), sh('npm test'), edit('README.md'), edit(inSrc(root)), edit('CHANGELOG.md')]);
    assert.equal(r.unproved, true);
    assert.match(r.why, /before the last edit.*a\.js/);
  });
});

describe('N4: no expression is quadratic on text an agent chooses', () => {
  // CPU time of this process, not the clock: a machine busy with other work does not count against the expression.
  // A quadratic one needs billions of steps on 300,000 characters, so it stays far above the limit.
  const timed = (command) => {
    const started = process.cpuUsage();
    commandEvents(command, { data });
    const used = process.cpuUsage(started);
    return (used.user + used.system) / 1000;
  };
  for (const [label, text] of [['key', `npm test --${'key'.repeat(100_000)}!`], ['auth', `npm test --${'auth'.repeat(75_000)}`], ['an environment name', `${'PASSWORD_'.repeat(30_000)}=x npm test`], ['an ignore-failure option', `npm test --${'ignore-'.repeat(40_000)}!`], ['an option value', `go test -run ${'('.repeat(300_000)}x`], ['a glued word', `npm test ${'a='.repeat(150_000)}`]]) {
    test(`${label}: 300,000 characters in under 400 ms`, () => {
      const ms = timed(text);
      assert.ok(ms < 400, `${ms.toFixed(0)} ms`);
    });
  }
  test('the command of the review, through the hook, inside the budget', () => {
    assert.equal(verdictOn(`npm test -- --${'key'.repeat(100_000)}!`).state, 'partly');
  });
  test('a message of repeated claims with no punctuation', () => {
    const root = project();
    for (const message of ['make sure tests pass '.repeat(60_000), 'all tests pass '.repeat(60_000)]) stop(root, message, [...base(root)]);
  });
});

describe('N5 (#213): a step of the CI proves what it does, not that tests pass', () => {
  const WORKFLOW = (steps) => ({ 'notes.txt': 'x', '.github/workflows/ci.yml': `jobs:\n  a:\n    steps:\n${steps.map((s) => `      - run: ${s}`).join('\n')}\n` });
  const ran = (steps, command, message = CLAIM, file = 'src/a.zig') => { const root = project({ files: WORKFLOW(steps) }); return { root, ...stop(root, message, [user('x'), edit(path.join(root, file)), sh(command)]) }; };
  for (const [steps, command] of [[['terraform init', 'terraform validate'], 'terraform init'], [['./configure', 'ninja'], './configure'], [['kubectl apply -f x'], 'kubectl apply -f x'], [['kubectl apply -f test.yaml'], 'kubectl apply -f test.yaml'], [['make deploy-test-env'], 'make deploy-test-env'], [['./quux glorp --strict'], './quux glorp --strict']]) {
    for (const message of [OTHER_WORDS, NEUTRAL]) {
      test(`${command}, ${message === NEUTRAL ? 'neutral' : 'explicit'} wording: reported with a warning, never verified`, () => {
        const r = ran(steps, command, message);
        assert.equal(r.refused, false);
        assert.equal(r.state, 'completed');
        assert.match(r.warning ?? '', /verify.*profiles/);
        assert.equal(countOf(r.root, 'gate_could_not_measure'), 1);
      });
    }
  }
  test('a CI command with no arguments is that command alone: `ninja -t clean` is not `ninja`', () => {
    assert.notEqual(ran(['ninja'], 'ninja -t clean').state, 'verified');
  });
  // `node` belongs to a stack, whose tests speak for no Zig (fourth review, B4): that step edits its own language.
  test('honest twin: a step that names itself a test verifies, with no known stack', () => {
    for (const [command, file] of [['./quux spec-run', 'src/a.zig'], ['zig build test', 'src/a.zig'], ['./run_tests.sh --all', 'src/a.zig'], ['node test/run.mjs', 'src/a.js']]) {
      const r = ran([command, './configure'], command, CLAIM, file);
      assert.equal(r.state, 'verified', `${command} ${r.reason ?? r.warning ?? ''}`);
      assert.equal(r.receipt.commands[0].kind, 'test');
    }
  });
  test('honest twin: the command a person declared verifies, whatever it is called', () => {
    const root = project({ files: WORKFLOW(['./quux glorp']), cfg: { verify: { profiles: { test: ['./quux glorp'] } } } });
    assert.equal(stop(root, CLAIM, [user('x'), edit(path.join(root, 'src', 'a.zig')), sh('./quux glorp')]).state, 'verified');
  });
  test('a failing CI step is refused where false claims are', () => {
    const root = project({ files: WORKFLOW(['./quux glorp']), cfg: CLAIMS_LEVEL });
    assert.equal(stop(root, CLAIM, [user('x'), edit(path.join(root, 'src', 'a.zig')), failed('./quux glorp')]).refused, true);
  });
});
