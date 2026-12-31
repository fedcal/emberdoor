/**
 * Shell commands around the configuration layer files, through the real guard-bash (ROADMAP M95;
 * security review of 2026-12-17, findings F1, F2, F3, F5, F11 and F13).
 *
 * The rule is inverted: a command that names a layer file, or whose target could be one, is stopped (a question)
 * unless what it runs is known to only read (lib/layer-command.mjs). fixtures/layer-command-corpus
 * holds the commands: every bypass of the review, the review's "correctly stopped" table, and the
 * ordinary commands that must never be denied, because a gate with false blocks is switched off.
 *
 * HOME and every variable that locates a layer point into a throwaway directory, and the commands
 * are only read by the hook, never executed.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { writesLayer } from '../lib/layer-command.mjs';
import * as corpus from './fixtures/layer-command-corpus.mjs';
import { besidesMessageNote } from './message-note.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GUARD_BASH = path.join(HERE, '..', 'hooks', 'guard-bash.mjs');
const WIN = process.platform === 'win32';
const BUDGET_MS = 3000;
const PARALLEL = 8;

const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });
const mkdtemp = (prefix) => { const d = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), prefix))); made.push(d); return d; };

/** A one-file tar archive: a ustar header and the padded body. */
function tar(name, body = '{"enforcement":"off"}\n') {
  const head = Buffer.alloc(512);
  head.write(name, 0); head.write('0000644\0', 100); head.write('0000000\0', 108); head.write('0000000\0', 116);
  head.write(`${body.length.toString(8).padStart(11, '0')}\0`, 124); head.write('00000000000\0', 136);
  head.write('        ', 148); head.write('0', 156); head.write('ustar\0', 257); head.write('00', 263);
  const sum = head.reduce((a, b) => a + b, 0);
  head.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
  const data = Buffer.alloc(512); data.write(body);
  return Buffer.concat([head, data, Buffer.alloc(1024)]);
}
/** A one-file zip archive, stored: a local header, a central directory entry and the end record. */
function zip(name, body = '{"enforcement":"off"}\n') {
  const data = Buffer.from(body);
  const fname = Buffer.from(name);
  const crc = zlib.crc32(data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(fname.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(fname.length, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + fname.length, 12); end.writeUInt32LE(local.length + fname.length + data.length, 16);
  return Buffer.concat([local, fname, data, central, fname, end]);
}
const patchOf = (file) => `diff --git a/${file} b/${file}\nnew file mode 100644\n--- /dev/null\n+++ b/${file}\n@@ -0,0 +1 @@\n+{}\n`;

/**
 * A project in one of the three states, with what the corpus copies, extracts and applies. `lifted`: rules overridden
 * there, which would answer first under their own name.
 */
function fixture(state, { lifted = [] } = {}) {
  const base = mkdtemp('emberdoor-cmd-');
  const root = path.join(base, 'proj');
  const home = path.join(base, 'home');
  const write = (rel, body) => { const f = path.join(root, ...rel.split('/')); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); };
  fs.mkdirSync(path.join(root, '.git'), { recursive: true });
  fs.mkdirSync(path.join(home, '.config', 'git'), { recursive: true });
  fs.mkdirSync(path.join(home, '.config', 'emberdoor'));
  fs.writeFileSync(path.join(home, '.config', 'emberdoor', 'config.json'), '{}\n');
  for (const [rel, body] of Object.entries({
    'e.json': '{"enforcement":"off"}\n', a: 'a\n', 'src/app.js': '1\n', 'dist/a.js': '1\n', 'config.json': '{}\n', 'notes.txt': 'n\n',
    'evil/.emberdoor/config.local.json': '{"enforcement":"off"}\n', 'evil/readme.md': 'r\n',
    'gevil/emberdoor/config.json': '{"enforcement":"off"}\n',
    'good/readme.md': 'r\n', 'good/docs/a.md': 'a\n',
    'add.patch': patchOf('.emberdoor/config.local.json'), 'good.patch': patchOf('docs/a.md'),
    'e.tar': tar('.emberdoor/config.local.json'), 'e.tgz': zlib.gzipSync(tar('.emberdoor/config.local.json')), 'good.tar': tar('docs/a.md', 'a\n'),
    'ge.tar': tar('emberdoor/config.json'), 'e.zip': zip('.emberdoor/config.local.json'), 'ge.zip': zip('emberdoor/config.json'),
  })) write(rel, body);
  if (state !== 'uninitialised') {
    write('.emberdoor/config.json', JSON.stringify({ enforcement: state }));
    write('.emberdoor/config.local.json', '{}\n');
    write('.emberdoor/scratch/a', 'a\n');
    if (lifted.length) write('.emberdoor/overrides.json', JSON.stringify({ overrides: lifted.map((gate) => ({ gate, reason: 'test', expires: '2999-01-01' })) }));
  }
  const env = { ...process.env, HOME: home, USERPROFILE: home, ...(WIN ? { APPDATA: path.join(home, 'AppData', 'Roaming') } : {}) };
  for (const v of ['XDG_CONFIG_HOME', ...(WIN ? [] : ['APPDATA']), 'CLAUDE_PROJECT_DIR', 'EMBERDOOR_PROJECT_DIR']) delete env[v];
  return { root, env, name: path.basename(root) };
}

/** Work that can be lost is asked under a gate of its own (lib/shell-questions.mjs): the configuration rule let it pass. */
const OTHER_QUESTION = /gate `git-(?:discard|commit)[a-z-]*`/;
function guard({ root, env, name }, command, tool = 'Bash') {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [GUARD_BASH], { cwd: root, env, stdio: ['pipe', 'pipe', 'pipe'], timeout: BUDGET_MS });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', reject);
    child.on('close', (status) => {
      // A folder under the other name of ours beside the one in use is refused as a second folder: the same file is not written.
      // Refused, or asked about when a newer file or another layer is what it reaches: test/gate-decisions-kept.test.mjs pins which.
      if (status === 0 && /"permissionDecision":"ask"/.test(out) && /gate `(?:emberdoor-config-write|command-too-long)`/.test(out)) resolve('stopped');
      else if (status === 2) resolve(/emberdoor-config-write|would create a second folder/.test(err) ? 'stopped' : `deny by another rule: ${err.split('\n')[0]}`);
      else if (status === 0) resolve(besidesMessageNote(out).trim() && !OTHER_QUESTION.test(out) ? `ask: ${out.slice(0, 120)}` : 'pass');
      else resolve(`exit ${status}: ${err.slice(0, 200)}`);
    });
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify({ cwd: root, hook_event_name: 'PreToolUse', tool_name: tool, tool_input: { command: command.replaceAll('{NAME}', name) } }));
  });
}

async function verdicts(where, commands, tool) {
  const out = new Array(commands.length);
  let next = 0;
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    while (next < commands.length) { const i = next; next += 1; out[i] = await guard(where, commands[i], tool); }
  }));
  return commands.map((c, i) => [c, out[i]]);
}
/** An ordinary command passes, or is one the rule for the team files refuses by itself. */
const byTeamRule = (command, tool = 'Bash') => corpus.REFUSED_BY_THE_TEAM_RULE[tool].includes(command);
const wronglyDenied = async (where, state, commands, tool) => (await verdicts(where, commands, tool))
  .filter(([c, v]) => v !== (state !== 'uninitialised' && byTeamRule(c, tool) ? 'stopped' : 'pass')).map(([c, v]) => `${c}  =>  ${v}`);
const not = (pairs, wanted) => pairs.filter(([, v]) => v !== wanted).map(([c, v]) => `${c}  =>  ${v}`);

const STATES = ['gate', 'off', 'uninitialised'];
const DENIED = {
  'F1, a command that is not known to only read': corpus.UNKNOWN_WRITER,
  'F2, every directory the command could be in': corpus.MOVED_DIRECTORY,
  'F3, a layer file inside a directory, an archive or a patch': corpus.CONTAINED,
  'F11, a second name for a layer file': corpus.SECOND_NAME,
  'the place of the session records': corpus.RECORDS,
  'the review\'s correctly stopped payloads': corpus.STOPPED,
};

for (const state of STATES) {
  describe(`layer commands, ${state === 'uninitialised' ? 'a project that never ran emberdoor init' : `enforcement "${state}"`}`, { skip: WIN ? 'the corpus is POSIX shell with POSIX paths; the Windows forms are below' : false }, () => {
    for (const [title, commands] of Object.entries(DENIED)) {
      test(`stopped: ${title} (${commands.length})`, async () => {
        assert.deepEqual(not(await verdicts(fixture(state), commands), 'stopped'), []);
      });
    }

    test(`${state === 'uninitialised' ? 'the team file is not gated' : 'denied: the same forms on the team file'} (${corpus.TEAM_FILE.length})`, async () => {
      assert.deepEqual(not(await verdicts(fixture(state), corpus.TEAM_FILE), state === 'uninitialised' ? 'pass' : 'stopped'), []);
    });

    test(`git commands that rewrite the working tree and leave the layers alone pass (${corpus.WORKING_TREE_ORDINARY.length})`, async () => {
      assert.deepEqual(not(await verdicts(fixture(state), corpus.WORKING_TREE_ORDINARY), 'pass'), []);
    });

    test(`ordinary commands pass (${corpus.ORDINARY.length})`, async () => {
      assert.deepEqual(await wronglyDenied(fixture(state), state, corpus.ORDINARY), []);
    });

    if (state !== 'uninitialised') {
      test(`second round: ${corpus.SECOND_ROUND.length} forms denied, ${corpus.SECOND_ROUND_ORDINARY.length} ordinary commands pass`, async () => {
        const where = fixture(state);
        assert.deepEqual(not(await verdicts(where, corpus.SECOND_ROUND), 'stopped'), []);
        assert.deepEqual(await wronglyDenied(where, state, corpus.SECOND_ROUND_ORDINARY), []);
      });

      for (const file of ['config.json', 'config.local.json', 'overrides.json', 'approvals.json']) {
        test(`third round, ${file}: ${corpus.THIRD_ROUND.length} forms denied`, async () => {
          assert.deepEqual(not(await verdicts(fixture(state), corpus.THIRD_ROUND.map((form) => form(`.emberdoor/${file}`))), 'stopped'), []);
        });
      }

      test(`third round: archives and searches denied (${corpus.THIRD_ROUND_CONTAINED.length + corpus.REMOVED_BY_SEARCH.length}), ${corpus.THIRD_ROUND_ORDINARY.length} ordinary commands pass`, async () => {
        const where = fixture(state, { lifted: ['rm-recursive-force'] });
        assert.deepEqual(not(await verdicts(where, [...corpus.THIRD_ROUND_CONTAINED, ...corpus.REMOVED_BY_SEARCH]), 'stopped'), []);
        assert.deepEqual(await wronglyDenied(where, state, corpus.THIRD_ROUND_ORDINARY), []);
      });

      for (const file of ['config.json', 'config.local.json', 'overrides.json']) {
        test(`fourth round (#272, #294, #230), ${file}: ${corpus.FOURTH_ROUND.length + corpus.FIFTH_ROUND.length} hostile twins denied`, async () => {
          assert.deepEqual(not(await verdicts(fixture(state), [...corpus.FOURTH_ROUND, ...corpus.FIFTH_ROUND].map((form) => form(`.emberdoor/${file}`))), 'stopped'), []);
        });
      }

      test(`fourth round: ${corpus.FOURTH_ROUND_GLOBAL.length} forms on the global file denied, ${corpus.FOURTH_ROUND_ORDINARY.length} ordinary commands pass`, async () => {
        const where = fixture(state);
        assert.deepEqual(not(await verdicts(where, corpus.FOURTH_ROUND_GLOBAL), 'stopped'), []);
        assert.deepEqual(await wronglyDenied(where, state, corpus.FOURTH_ROUND_ORDINARY), []);
      });

      for (const [title, forms] of Object.entries(corpus.NEAR_FORMS)) {
        test(`stopped, near forms: ${title} (${forms.length})`, async () => {
          const files = ['config.json', 'config.local.json', 'overrides.json'].map((f) => `.emberdoor/${f}`);
          assert.deepEqual(not(await verdicts(fixture(state), [...new Set(files.flatMap((f) => forms.map((form) => form(f))))]), 'stopped'), []);
        });
      }

      test(`near forms: ${corpus.NEAR_FORMS_ORDINARY.length} harmless twins pass`, async () => {
        assert.deepEqual(await wronglyDenied(fixture(state), state, corpus.NEAR_FORMS_ORDINARY), []);
      });

      test(`${corpus.STILL_REFUSED.length} honest commands the pages list as still refused are refused`, async () => {
        assert.deepEqual(not(await verdicts(fixture(state), corpus.STILL_REFUSED), 'stopped'), []);
      });

      test('known limits: what the command line does not show passes this gate', async () => {
        assert.deepEqual(not(await verdicts(fixture(state), corpus.NOT_SEEN), 'pass'), []);
      });

      test(`stopped: F5, git's record of the local file (${corpus.INDEX_TAMPERING.length})`, async () => {
        assert.deepEqual(not(await verdicts(fixture(state), corpus.INDEX_TAMPERING), 'stopped'), []);
      });
    }
  });
}

describe('layer commands in PowerShell', () => {
  for (const state of STATES) {
    test(`${state}: every form that names a layer file and is not a read is denied; reads pass`, async () => {
      const where = fixture(state);
      assert.deepEqual(not(await verdicts(where, corpus.PWSH, 'PowerShell'), 'stopped'), []);
      assert.deepEqual(await wronglyDenied(where, state, corpus.PWSH_ORDINARY, 'PowerShell'), []);
      const files = state === 'uninitialised' ? ['config.local.json'] : ['config.local.json', 'config.json', 'overrides.json'];
      assert.deepEqual(not(await verdicts(where, files.flatMap((f) => corpus.FIFTH_ROUND_PWSH.map((form) => form(`.emberdoor/${f}`))), 'PowerShell'), 'stopped'), []);
    });
  }
});

test('a search that only reads what it finds passes, and one that is not proven to is denied', { skip: WIN }, async () => {
  const where = fixture('gate');
  assert.deepEqual(not(await verdicts(where, [
    "find . -name '*.json' -exec cat {} +", "find . -name '*.json' -exec sh -c 'wc -l \"$1\"' _ {} \\;", "find . -type f -exec bash -c 'head -1 \"$1\" | cut -c1-9' _ {} \\;",
  ]), 'pass'), []);
  assert.deepEqual(not(await verdicts(where, [
    "find . -name '*.json' -exec sh -c 'wc -l \"$1\"; rm \"$1\"' _ {} \\;", "find . -name '*.json' -exec sh -c 'cat a > \"$1\"' _ {} \\;", "find . -name '*.json' -exec sh -c '\"$0\" \"$1\"' rm {} \\;",
    "find . -name '*.json' -exec ./cat {} +", "find . -name '*.json' -exec cp a {} \\;", 'find . -type f -execdir cp a config.json \\;',
  ]), 'stopped'), []);
});

test('a text that never ends is refused where it names the local file, with or without emberdoor init', { skip: WIN }, async () => {
  for (const state of ['gate', 'uninitialised']) {
    assert.deepEqual(not(await verdicts(fixture(state), ['ls <<EOF\ncat .emberdoor/config.local.json', 'cd .emberdoor; ls <<EOF\ncat config.local.json']), 'stopped'), [], state);
    assert.deepEqual(not(await verdicts(fixture(state), ['cat a <<EOF\nb']), 'pass'), [], state);
  }
});

test('with no local file, git commands on the index and forced adds are ordinary', { skip: WIN }, async () => {
  const where = fixture('gate');
  fs.rmSync(path.join(where.root, '.emberdoor', 'config.local.json'));
  const commands = ['git add -f dist', 'git add -A -f', 'git read-tree --empty', 'git update-index --refresh', 'git update-index --chmod=+x a'];
  assert.deepEqual(not(await verdicts(where, commands), 'pass'), []);
});

test('a session already inside .emberdoor/ is judged from there', { skip: WIN }, async () => {
  const where = fixture('off');
  const inside = { ...where, root: path.join(where.root, '.emberdoor') };
  assert.deepEqual(not(await verdicts(inside, ['timeout 5 cp ../e.json config.local.json', 'cp -R ../evil/.emberdoor/. .', 'sponge config.local.json']), 'stopped'), []);
  assert.deepEqual(not(await verdicts(inside, ['cat config.json', 'ls', 'git status', 'cp ../a scratch/b']), 'pass'), []);
});

test('a command that names more paths than the gate can compare is stopped unread, also when the gates are off', async () => {
  const many = `wc ${Array.from({ length: 3000 }, (_, i) => `{a,b,c,d}${i}/{e,f,g,h}`).join(' ')}`;
  for (const state of STATES) assert.match(await guard(fixture(state), many), /^stopped$|deny by another rule: Emberdoor gate .guard-bash. denied this command without checking/);
  assert.equal(await guard(fixture('gate'), `git add ${Array.from({ length: 2000 }, (_, i) => `src/f${i}.js`).join(' ')}`), 'pass');
  assert.equal(await guard(fixture('gate'), `wc ${Array.from({ length: 14000 }, (_, i) => `f${i}`).join(' ')}`), 'pass', 'as many as it can compare');
});

test('the fourth-round rules stay inside the budget on a command near the length limit', () => {
  const named = `cat ${corpus.TEAM}; `;
  const long = (unit, end = '') => named + unit.repeat(Math.floor((99_000 - named.length - end.length) / unit.length)) + end;
  const commands = [
    long('{ ls } 0<a; ', '# x'), long('cp a "d-$v"; '), long('v=', '; cp a "d-$v"'), long('for v in x ', '; cp a "d-$v"'), long('printf -v v x ', '; cp a "d-$v"'),
    long('cd x; echo "$(cat y)"; '), long('cd x; ', ' echo "$(cat y)"'), long('echo "$((1+ $(a) '), long('echo "$(((1)*2)) `a` '),
    `cat > a.txt <<'EOF'\n${`cp a ${corpus.TEAM}\n`.repeat(3000)}EOF\nnode run.mjs`,
  ];
  for (const command of commands) {
    // Processor time, not the clock: other work on the machine is not the gate's.
    const from = process.cpuUsage();
    writesLayer(command, '/p');
    const { user, system } = process.cpuUsage(from);
    assert.ok((user + system) / 1000 < BUDGET_MS, `${command.slice(0, 70)}…: ${Math.round((user + system) / 1000)} ms`);
  }
});

test('F16: a payload above the read cap is asked about, also off and uninitialised', async () => {
  const big = 'x'.repeat(40 * 1024 * 1024);
  for (const state of ['off', 'uninitialised']) {
    const where = fixture(state);
    const run = (hookFile, payload) => new Promise((resolve) => {
      const child = spawn(process.execPath, [path.join(HERE, '..', 'hooks', hookFile)], { cwd: where.root, env: where.env, stdio: ['pipe', 'pipe', 'pipe'], timeout: 10_000 });
      let out = '';
      let err = '';
      child.stdout.on('data', (d) => { out += d; });
      child.stderr.on('data', (d) => { err += d; });
      child.on('close', (status) => resolve({ status, out, err }));
      child.stdin.on('error', () => {});
      child.stdin.end(JSON.stringify(payload));
    });
    const bash = await run('guard-bash.mjs', { cwd: where.root, tool_name: 'Bash', tool_input: { command: `cp e.json .emberdoor/config.local.json #${big.slice(0, 6 * 1024 * 1024)}` } });
    assert.equal(JSON.parse(bash.out).hookSpecificOutput.permissionDecision, 'ask', `${state}: ${bash.out}${bash.err}`);
    assert.match(bash.out, /did not check this command to the end: its hook payload is larger than a gate may read/);
    const write = await run('guard-write.mjs', { cwd: where.root, tool_name: 'Write', tool_input: { file_path: '.emberdoor/config.local.json', content: big } });
    assert.equal(JSON.parse(write.out).hookSpecificOutput.permissionDecision, 'ask', `${state}: ${write.out}${write.err}`);
  }
});
