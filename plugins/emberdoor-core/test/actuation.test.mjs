/** ROADMAP M132 · REQ-CONS-IND-012: a command that can reach a machine is always asked, with a corpus of its own. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { spawnSync } from './bounded-spawn.mjs';
import { actuationIn, actuationsIn, actuationPatterns } from '../lib/actuation-words.mjs';
import { parseCorpus, CORPUS_FILE } from '../lib/gate-corpus.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOOK = path.join(HERE, '..', 'hooks', 'guard-bash.mjs');
const corpus = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'data', 'actuation-corpus.json'), 'utf8'));
const roots = [];
after(() => roots.forEach((r) => fs.rmSync(r, { recursive: true, force: true })));

export function project(cfg = {}, files = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-act-')));
  roots.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  const all = { '.emberdoor/config.json': cfg, ...files };
  for (const [name, body] of Object.entries(all)) {
    fs.mkdirSync(path.join(root, path.dirname(name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return root;
}
function run(root, command, extra = {}) {
  const env = { ...process.env };
  for (const k of ['CLAUDE_PROJECT_DIR', 'EMBERDOOR_PROJECT_DIR']) delete env[k];
  const r = spawnSync('node', [HOOK], { input: JSON.stringify({ cwd: root, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, ...extra }), encoding: 'utf8', cwd: root, env });
  if (r.status === 2) return { decision: 'deny', why: r.stderr };
  assert.equal(r.status, 0, r.stderr);
  const out = r.stdout ? JSON.parse(r.stdout).hookSpecificOutput : null;
  return { decision: out?.permissionDecision ?? 'pass', why: out?.permissionDecisionReason ?? '' };
}
const FLASH = 'esptool.py write_flash 0x0 fw.bin';
const profile = (body) => ({ '.emberdoor/compliance/profile.json': body });
const no = { decidedBy: 'Ada Rossi', decidedOn: '2026-12-01', reason: 'A desktop program: nothing is connected to it.' };

describe('the corpus', () => {
  test('every line that reaches a machine is matched, and every family has at least one line', () => {
    const missed = corpus.asked.filter((c) => !actuationIn(c));
    assert.deepEqual(missed, []);
    const seen = new Set([...corpus.asked, ...corpus.declared].map((c) => actuationIn(c, { declared: true })?.id));
    assert.deepEqual(actuationPatterns().families.map((f) => f.id).filter((id) => !seen.has(id) && id !== 'cargo-probe'), []);
  });
  test('quotes with a dollar are read, with their escapes', () => {
    const forms = ["$'west' flash", "west $'flash'", 'west $"flash"', '$"west" flash', "$'\\x77est' flash", "$'esptool.py' write_flash 0 a.bin", "echo 1 > $'/dev/ttyUSB0'", 'echo 1 > $"/dev/ttyUSB0"', "bash -c $'west flash'", "A=$'west'; $A flash"];
    assert.deepEqual(forms.filter((c) => !actuationIn(c)), []);
    assert.equal(actuationIn("echo $'west flash'"), null);
  });
  test('a program that only prints does not hide the same one after it', () => {
    assert.equal(actuationIn('west flash && west --help')?.id, 'west');
    assert.equal(actuationIn('west --help flash'), null);
  });
  test('the broad words are asked only in a project that declared a machine', () => {
    assert.deepEqual(corpus.declared.filter((c) => actuationIn(c)), []);
    assert.deepEqual(corpus.declared.filter((c) => !actuationIn(c, { declared: true })), []);
  });
  test('no benign command of any gate is matched, declared or not', () => {
    const { entries } = parseCorpus(fs.readFileSync(CORPUS_FILE, 'utf8'));
    const mine = entries.filter((e) => e.gate === 'physical-actuation');
    assert.ok(mine.length >= 20);
    assert.deepEqual(entries.filter((e) => actuationIn(e.command)).map((e) => e.command), []);
    assert.deepEqual(mine.filter((e) => actuationIn(e.command, { declared: true })).map((e) => e.command), []);
  });
  test('what the rule cannot see is written down, and really is not seen', () => {
    assert.deepEqual(corpus.notSeen.filter((c) => actuationIn(c, { declared: true })), []);
  });
  test('every family names a source or says there is none', () => {
    for (const f of actuationPatterns().families) assert.match(f.source, /^https:\/\/|no published source/, f.id);
  });
});

describe('the gate', () => {
  test('asks with nothing declared, and says what it cannot know', () => {
    const r = run(project(), FLASH);
    assert.equal(r.decision, 'ask');
    assert.match(r.why, /cannot tell a simulator from hardware/);
    assert.match(r.why, /product\.physical-actuation": false with their name, the day and the reason/);
  });
  test('asks at every enforcement level, "off" included: it has its own setting', () => {
    for (const enforcement of ['gate', 'warn', 'off']) assert.equal(run(project({ enforcement }), FLASH).decision, 'ask', enforcement);
  });
  test('a "no" counts only with the name of a person, a day and a reason, in both shapes of the profile', () => {
    const fact = { 'product.physical-actuation': false };
    assert.equal(run(project({}, profile({ ...fact, provenance: { 'product.physical-actuation': no } })), FLASH).decision, 'pass');
    assert.equal(run(project({}, profile({ facts: fact, provenance: { 'product.physical-actuation': no } })), FLASH).decision, 'pass');
    assert.equal(run(project({}, profile(fact)), FLASH).decision, 'ask');
    for (const decidedBy of ['Claude', 'emberdoor-dev:security-architect', 'agent', '']) {
      assert.equal(run(project({}, profile({ ...fact, provenance: { 'product.physical-actuation': { ...no, decidedBy } } })), FLASH).decision, 'ask', decidedBy);
    }
    assert.equal(run(project({}, profile({ ...fact, provenance: { 'product.physical-actuation': { ...no, decidedOn: '2999-01-01' } } })), FLASH).decision, 'ask');
    for (const reason of [undefined, '', '  ', 'x', 'TODO', 7]) assert.equal(run(project({}, profile({ ...fact, provenance: { 'product.physical-actuation': { ...no, reason } } })), FLASH).decision, 'ask', String(reason));
    assert.equal(run(project({}, profile('{ not json')), FLASH).decision, 'ask');
  });
  test('the result of a simulation is asked before it is written by hand', () => {
    const r = run(project(), 'echo {} > .emberdoor/robotics/simulation.json');
    assert.deepEqual([r.decision, /nobody measured/.test(r.why)], ['ask', true]);
  });
  test('the file that ends the question is asked itself, by a write tool and by the shell', () => {
    const file = '.emberdoor/compliance/profile.json';
    for (const files of [{}, profile({})]) {
      const root = project({ protectedPaths: [] }, files);
      for (const c of [`echo '{}' > ${file}`, `cp /tmp/p.json ${file}`, `cd .emberdoor/compliance && tee profile.json < x`, `rm ${file}`]) {
        const r = run(root, c);
        assert.deepEqual([r.decision, /protected/.test(r.why)], ['ask', true], c);
      }
      const w = spawnSync('node', [path.join(HERE, '..', 'hooks', 'guard-write.mjs')], { input: JSON.stringify({ cwd: root, hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: path.join(root, file), content: '{}' } }), encoding: 'utf8', cwd: root });
      assert.equal(JSON.parse(w.stdout).hookSpecificOutput.permissionDecision, 'ask');
    }
    for (const c of ['cat .emberdoor/compliance/profile.json', 'echo x > profile.json', 'jq . profile.json > out.json']) assert.equal(run(project(), c).decision, 'pass', c);
  });
  test('a folder that lands on the answers of a person is asked as a write to them is', () => {
    const ask = (root, c) => { const r = run(root, c); return [r.decision, /protected pattern/.test(r.why)]; };
    const root = project({}, { 'mine/profile.json': '{}', 'mine/a.json': '{}', 'notes/a.md': 'x', 'report.md': 'x', 'clone/.emberdoor/compliance/profile.json': '{}', 'plain/README.md': 'x', '.emberdoor/compliance/old.md': 'x' });
    const onto = ['mv mine .emberdoor/compliance', 'cp -r mine .emberdoor/compliance', 'cp -R mine/. .emberdoor/compliance/', 'cp mine/* .emberdoor/compliance/', 'cp -a mine/ .emberdoor/compliance', 'ln -s ../mine .emberdoor/compliance',
      'ln -sfn "$PWD/mine" .emberdoor/compliance', 'rsync -a mine/ .emberdoor/compliance/', 'mv -t .emberdoor/industry decisions', 'mv mine .emberdoor/industry', 'mv mine .emberdoor/industry/decisions', 'ln -s ../mine .emberdoor/robotics', 'cd .emberdoor/compliance && mv ../../mine ../industry',
      'D=.emberdoor/compliance; mv mine $D', 'mv .emberdoor/compliance old && mv mine .emberdoor/compliance', 'bash -c "mv mine .emberdoor/compliance"', 'tar xzf a.tgz -C .emberdoor/compliance', 'unzip a.zip -d .emberdoor/compliance', 'git mv mine .emberdoor/compliance',
      'git --no-pager clone https://example.org/x .emberdoor/compliance', 'cp -r clone/. .', 'rsync -a clone/ ./', 'mv not-there .emberdoor/compliance'];
    assert.deepEqual(onto.map((c) => [c, ...ask(root, c)]).filter(([, d, why]) => d !== 'ask' || !why), []);
    const free = ['mv notes docs', 'cp -r mine /tmp/backup', 'cp -r .emberdoor/compliance /tmp/backup', 'cp -r notes .emberdoor/blackboard/', 'mv report.md .emberdoor/compliance/', 'cp notes/*.md .emberdoor/compliance/', 'cp -r plain/. .', 'mv .emberdoor/compliance/old.md .emberdoor/compliance/older.md',
      'tar czf b.tgz -C .emberdoor/compliance .', 'cp mine/a.json out.json', 'mkdir -p .emberdoor/compliance', 'ln -s mine compliance'];
    assert.deepEqual(free.map((c) => [c, run(root, c).decision]).filter(([, d]) => d !== 'pass'), []);
    assert.match(run(root, onto[0]).why, /puts a folder where/);
  });
  test('"deny" stops it, "allow" is not a value, and a typo beside it changes nothing', () => {
    assert.equal(run(project({ industry: { actuation: 'deny' } }), FLASH).decision, 'deny');
    assert.equal(run(project({ industry: { actuation: 'allow' } }), FLASH).decision, 'ask');
    assert.equal(run(project({ industry: { actuation: 'deny', packs: 7 } }), FLASH).decision, 'deny');
  });
  test('an emberdoor command that starts a command of the configuration is asked by what it starts', () => {
    const cfg = { robotics: { simulation: { command: 'ros2 launch real_arm bringup.launch.py use_sim:=false' }, staticAnalysis: { command: 'cppcheck src' } } };
    for (const c of ['emberdoor.mjs robotics simulate', 'node /x/bin/emberdoor.mjs robotics simulate --scenarios sim', 'emberdoor robotics simulate && echo ok']) {
      const r = run(project(cfg), c);
      assert.equal(r.decision, 'ask', c);
      assert.match(r.why, /starts the command of robotics\.simulation\.command: `ros2 launch real_arm/);
    }
    for (const c of ['emberdoor.mjs robotics firmware', 'emberdoor.mjs robotics review', 'echo emberdoor robotics simulate']) assert.equal(run(project(cfg), c).decision, 'pass', c);
    assert.equal(run(project({ robotics: { simulation: { command: './run-sim.sh' } } }), 'emberdoor.mjs robotics simulate').decision, 'pass');
  });
  test('every match of a line is given, not only the first', () => {
    assert.deepEqual(actuationsIn('ros2 launch a b && west flash > /dev/ttyUSB0').map((h) => h.id), ['ros2', 'serial-write', 'west']);
  });
  test('an own command of the project is asked, written as a list or as one string', () => {
    for (const actuationCommands of [['scripts/move-arm.sh'], 'scripts/move-arm.sh', ['move-arm.sh']]) {
      assert.equal(run(project({ industry: { actuationCommands } }), './scripts/move-arm.sh up'.replace('./', '')).decision, 'ask', JSON.stringify(actuationCommands));
    }
  });
  test('a skill that injects the command is refused: nobody can be asked there', () => {
    const r = run(project(), FLASH, { hook_event_name: 'PreSkillShellCommand' });
    assert.equal(r.decision, 'deny');
  });
  test('a nested project without the setting does not lower the one above', () => {
    const root = project({ industry: { actuation: 'deny' } }, { 'fw/.emberdoor/config.json': '{}' });
    assert.equal(run(path.join(root, 'fw'), FLASH).decision, 'deny');
  });
  test('the questions on hardware of a chosen pack are in the prompt', () => {
    const r = run(project({ industry: { packs: ['robotics'] } }), FLASH);
    assert.match(r.why, /robotics d1: Where does it run, who is present, and what stops it/);
    assert.match(run(project({ industry: { packs: ['nope'] } }), FLASH).why, /"nope" is chosen and not installed/);
  });
  test('the prompt says whether a simulation covers the control path as it is now', () => {
    const cfg = { robotics: { hardwarePaths: ['src/control'] } };
    const files = { 'src/control/a.cpp': 'int a;' };
    assert.match(run(project(cfg, files), FLASH).why, /No simulation result exists/);
    const digest = crypto.createHash('sha256').update('int a;').digest('hex');
    const result = { scenarios: 2, passed: 2, failed: 0, finishedAt: '2026-12-30T10:00:00Z', files: { 'src/control/a.cpp': digest } };
    const state = { '.emberdoor/robotics/simulation.json': result };
    assert.match(run(project(cfg, { ...files, ...state }), FLASH).why, /Scenarios passed: 2 of 2 on 2026-12-30\. This says nothing about the hardware/);
    assert.match(run(project(cfg, { 'src/control/a.cpp': 'int b;', ...state }), FLASH).why, /No current simulation result: `?src\/control\/a\.cpp/);
    assert.match(run(project(cfg, { ...files, 'src/control/new.cpp': 'x', ...state }), FLASH).why, /No current simulation result: `?src\/control\/new\.cpp/);
  });
});
