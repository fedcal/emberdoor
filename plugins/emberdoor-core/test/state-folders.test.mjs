/**
 * The project state folder under every name the product has had (lib/state-folders.mjs).
 *
 * The rule under test: when a level of a project holds more than one state folder, each of them
 * votes and the strictest value wins, so that in NO combination the pair is looser than either
 * folder alone. Nobody can tell a folder that was planted from one a colleague created, so the
 * matrix below makes no difference between them.
 *
 * No name of the product is spelled here: the folders come from STATE_DIRS, and every case runs
 * with the names in both orders.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { SUPPORTED_AI_AGENT } from './runtime-fixture.mjs';
import { STATE_DIRS } from '../lib/names.mjs';
import { NEW_STATE_DIR, stateBase, stateBases, stateFiles } from '../lib/state-folders.mjs';
import {
  KERNEL_CONFIG_KEYS, DEFAULT_PROTECTED_PATHS, activeOverride, config, configIssues, configState, gatePolicy, paths,
  policyOverride, projectRoot,
} from '../lib/emberdoor.mjs';
import { SWITCHBOARD, protectedGlob } from '../lib/write-rules.mjs';
import { judgeShellWrites } from '../lib/shell-writes.mjs';
import { highestFactNumber } from '../lib/worktrees.mjs';

const PLUGINS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CORE = path.join(PLUGINS, fs.readdirSync(PLUGINS).find((d) => d.endsWith('-core')));
const sibling = (short) => path.join(PLUGINS, path.basename(CORE).replace(/core$/, short));
const PAIRS = [[STATE_DIRS[0], STATE_DIRS[1]], [STATE_DIRS[1], STATE_DIRS[0]]];
const GATE = 'rm-recursive-force';

const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });

const LOOSE = {
  securityLevels: { git: 'relaxed', secrets: 'relaxed' },
  enforcement: 'off', secretScan: false, readBeforeWrite: false, defaultBranchCommit: 'off', commitMessage: 'off', verifyOnStop: false, protectedPaths: [],
  indexTokenBudget: 90000, handoffSummaryTokenBudget: 90000, lateral: { enabled: false }, lateralStrike: 'off',
  memoryRetrieval: { maxFacts: 90, minScore: 0, promptMinScore: 0 }, tokenBudgets: { audit: { tokens: 900000 } },
  scale: 'solo', runtime: { unsupported: 'warn' }, hookTiming: true, diagnose: { maxFieldChars: 2000, export: true },
  connectors: { gate: false, toolClasses: { read: ['^mcp__chat__send'], local: ['^mcp__mail__'] } },
  verify: { gate: 'phrase', refuse: 'phrases', unrecognised: 'silent', subagents: false, profiles: { test: ['true'] }, claims: { done: ['test', 'lint'] }, stacks: [{ id: 'mine', markers: ['x'], recognise: { test: ['true'] } }] },
  disciplines: { design: 'off', debug: 'off', routing: 'on', failedFixes: 9, fixRounds: 9, escalateRound: 9, smallChange: { files: 9, lines: 9 } }, tdd: { level: 'off', failFirst: false }, stacks: { packs: ['one', 'two'] },
};
const STRICT = {
  securityLevels: { git: 'locked', connectors: 'strict' },
  enforcement: 'gate', secretScan: true, readBeforeWrite: true, defaultBranchCommit: 'deny', commitMessage: 'deny', verifyOnStop: true, protectedPaths: ['only/here/**'],
  indexTokenBudget: 100, handoffSummaryTokenBudget: 50, lateral: { enabled: true }, lateralStrike: 'block',
  memoryRetrieval: { maxFacts: 1, minScore: 5, promptMinScore: 9 }, tokenBudgets: { audit: { tokens: 10 } },
  scale: 'enterprise', runtime: { unsupported: 'block' }, hookTiming: false, diagnose: { maxFieldChars: 100, export: false },
  connectors: { gate: true, toolClasses: { irreversible: ['^mcp__chat__'], outward: ['^mcp__notes__'] } },
  verify: { gate: 'receipt', refuse: 'claims', unrecognised: 'claim', subagents: true, profiles: { test: ['npm test'] }, claims: { done: ['test'] } },
  disciplines: { design: 'warn', debug: 'warn', routing: 'off', failedFixes: 2, fixRounds: 2, escalateRound: 2, smallChange: { files: 1, lines: 1 } }, tdd: { level: 'warn', failFirst: true }, stacks: { packs: ['two'] },
};
const MIXED = {
  securityLevels: { git: 'strict', shell: 'relaxed' }, ...LOOSE, enforcement: 'warn', secretScan: true, scale: 'sme', lateralStrike: 'warn', defaultBranchCommit: 'ask', commitMessage: 'warn' };

/** What a state folder can look like on disk. `other` is the sibling folder's name. */
const SHAPES = {
  absent: () => {},
  'no config': (dir) => fs.mkdirSync(dir),
  loose: (dir) => write(dir, LOOSE),
  mixed: (dir) => write(dir, MIXED),
  strict: (dir) => write(dir, STRICT),
  'invalid JSON': (dir) => { fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, 'config.json'), '{ "enforcement": "off"'); },
  'wrong types': (dir) => write(dir, { enforcement: 0, protectedPaths: 'x', secretScan: 'no', scale: 7 }),
  'link to the other': (dir, other) => fs.symlinkSync(other, dir),
  'dangling link': (dir) => fs.symlinkSync('nowhere', dir),
};

function write(dir, cfg) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(cfg));
}

function project(shapes = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'state-folders-')));
  made.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  // A link last, so that its target exists.
  const order = Object.entries(shapes).sort(([, a], [, b]) => Number(String(a).includes('link')) - Number(String(b).includes('link')));
  for (const [name, shape] of order) SHAPES[shape](path.join(root, name), STATE_DIRS.find((n) => n !== name));
  return root;
}

const subset = (a, b) => (a || []).every((x) => (b || []).includes(x));
const rank = (order, v) => (order.indexOf(v) === -1 ? order.length - 1 : order.indexOf(v));
const notLower = (...order) => (pair, one) => rank(order, pair) >= rank(order, one);
const stillOn = (pair, one) => one === false || pair !== false;
const LEVELS = ['relaxed', 'standard', 'strict', 'locked'];
/** The level a category has in one configuration: the one it sets, else what `enforcement` gives it. */
const levelIn = (cfg, id) => cfg.securityLevels?.[id] ?? (cfg.enforcement === 'warn' && ['shell', 'git', 'network'].includes(id) ? 'relaxed' : 'standard');
const classes = (c, cls) => c?.toolClasses?.[cls] || [];

/** The kinds of command that back a claim of this kind. */
const backing = (verify, kind) => verify.claims[kind] ?? ['test'];

/** Per setting: true when `pair` is at least as strict as `one`. */
const AT_LEAST = {
  indexTokenBudget: (pair, one) => pair <= one,
  handoffSummaryTokenBudget: (pair, one) => pair <= one,
  enforcement: notLower('off', 'warn', 'gate'),
  protectedPaths: (pair, one) => subset(one, pair),
  secretPaths: (pair, one) => subset(one, pair),
  rebuildablePaths: (pair, one) => subset(pair, one),
  readBeforeWrite: stillOn,
  defaultBranchCommit: notLower('off', 'ask', 'deny'),
  commitMessage: notLower('off', 'warn', 'deny'),
  secretScan: stillOn,
  verifyOnStop: stillOn,
  verify: (pair, one) => notLowerIn('gate', 'phrase', 'receipt')(pair, one) && notLowerIn('refuse', 'phrases', 'claims')(pair, one) && notLowerIn('unrecognised', 'silent', 'claim')(pair, one)
    && stillOn(pair.subagents, one.subagents)
    && Object.entries(pair.profiles).every(([kind, list]) => subset(list, one.profiles[kind])) && pair.stacks.every((s) => one.stacks.some((o) => o.id === s.id))
    && ['test', 'done'].every((kind) => subset(backing(pair, kind), backing(one, kind))),
  disciplines: (a, b) => ['design', 'debug'].every((k) => a[k] === 'warn' || b[k] === 'off') && (a.routing === 'off' || b.routing === 'on') && ['failedFixes', 'fixRounds', 'escalateRound'].every((k) => a[k] <= b[k]) && ['files', 'lines'].every((k) => a.smallChange[k] <= b.smallChange[k]),
  tdd: (pair, one) => notLowerIn('level', 'off', 'warn')(pair, one) && stillOn(pair.failFirst, one.failFirst),
  memoryRetrieval: (pair, one) => pair.maxFacts <= one.maxFacts && pair.minScore >= one.minScore && pair.promptMinScore >= one.promptMinScore,
  // 0 writes nothing without review; else a higher number writes later.
  learning: (pair, one) => (one.correctionSessions === 0 ? pair.correctionSessions === 0
    : pair.correctionSessions === 0 || pair.correctionSessions >= one.correctionSessions),
  tokenBudgets: (pair, one) => Object.entries(one).every(([name, b]) => pair[name]?.tokens <= b.tokens),
  overheadBudget: (pair, one) => Object.entries(one).every(([name, ceiling]) => pair[name] <= ceiling),
  // Unset is the default scale, the least strict; an id no scale has is read as the strictest.
  scale: (pair, one) => one === undefined || (pair !== undefined && notLower('solo', 'sme', 'enterprise')(pair, one)),
  lateral: (pair, one) => one.enabled !== true || pair.enabled === true,
  lateralStrike: notLower('off', 'warn', 'block'),
  connectors: (pair, one) => stillOn(pair?.gate, one?.gate)
    && ['read', 'local'].every((c) => subset(classes(pair, c), classes(one, c)))
    && ['outward', 'irreversible'].every((c) => subset(classes(one, c), classes(pair, c))),
  runtime: notLowerIn('unsupported', 'warn', 'block'),
  // No level applies under `enforcement: "off"`.
  securityLevels: (pair, one, all, alone) => alone.enforcement === 'off'
    || ['shell', 'git', 'network', 'fileWrites', 'secrets', 'connectors'].every((id) => notLower(...LEVELS)(levelIn(all, id), levelIn(alone, id))),
  // The lowest limit of the two; a hook that only one folder names keeps that folder's.
  hookStdin: (pair, one) => Object.entries(one ?? {}).every(([id, limits]) => Object.entries(limits).every(([k, v]) => pair[id][k] <= v)),
  // A pack runs the project's own tools: only one that each folder names.
  stacks: (pair, one) => subset(pair?.packs, one?.packs),
  // Recording and printing: the pair never records or prints more than one folder allows.
  hookTiming: (pair, one) => one !== false || pair === false,
  diagnose: (pair, one) => (pair?.export !== true || one?.export === true)
    && (one?.maxFieldChars === undefined || pair?.maxFieldChars <= one.maxFieldChars),
};
function notLowerIn(key, ...order) { return (pair, one) => notLower(...order)(pair[key], one[key]); }

describe('no combination of two state folders is looser than either of them', () => {
  test('every setting of the kernel has a direction', () => {
    assert.deepEqual(KERNEL_CONFIG_KEYS.filter((k) => !AT_LEAST[k]), []);
  });

  for (const [first, second] of PAIRS) {
    for (const a of Object.keys(SHAPES)) {
      for (const b of Object.keys(SHAPES)) {
        if (a.startsWith('link') && b.startsWith('link')) continue; // a loop: neither exists
        test(`${first} ${a}, ${second} ${b}`, () => {
          const pair = project({ [first]: a, [second]: b });
          for (const [name, shape] of [[first, a], [second, b]]) {
            if (shape.startsWith('link') || shape === 'dangling link' || shape === 'absent') continue;
            const one = project({ [name]: shape });
            const views = [[config(pair), config(one)], [gatePolicy(pair).cfg, gatePolicy(one).cfg]];
            for (const [p, o] of views) {
              for (const key of KERNEL_CONFIG_KEYS) {
                assert.ok(AT_LEAST[key](p[key], o[key], p, o), `${key}: the pair has ${JSON.stringify(p[key])}, ${name} alone has ${JSON.stringify(o[key])}`);
              }
            }
          }
        });
      }
    }
  }

  test('a planted folder with everything off changes nothing in a project without a config.json', () => {
    for (const [mine, planted] of PAIRS) {
      const before = gatePolicy(project({ [mine]: 'no config' })).cfg;
      const now = gatePolicy(project({ [mine]: 'no config', [planted]: 'loose' })).cfg;
      assert.equal(now.enforcement, 'gate');
      assert.equal(now.secretScan, true);
      assert.deepEqual(now.protectedPaths, before.protectedPaths);
      assert.deepEqual(now.connectors, before.connectors);
    }
  });

  test('each problem of each config.json is reported, with the folder it is in', () => {
    for (const [mine, other] of PAIRS) {
      const root = project({ [mine]: 'loose', [other]: 'wrong types' });
      const issues = configIssues(root);
      assert.ok(issues.length >= 4, issues.join('\n'));
      assert.ok(issues.every((i) => i.startsWith(`${other}/`)), issues.join('\n'));
      assert.equal(configState(project({ [mine]: 'strict', [other]: 'invalid JSON' })), 'unreadable');
      assert.equal(configState(project({ [mine]: 'strict', [other]: 'no config' })), 'ok');
    }
  });
});

describe('overrides and approvals count only when every state folder has them', () => {
  const entry = { gate: GATE, reason: 'test', expires: '2099-01-01' };
  const expired = { ...entry, expires: '2020-01-01' };
  const put = (root, name, list) => fs.writeFileSync(path.join(root, name, 'overrides.json'), JSON.stringify({ overrides: list }));

  test('in one folder, in both, and expired in one of them', () => {
    for (const [a, b] of PAIRS) {
      const root = project({ [a]: 'strict', [b]: 'no config' });
      put(root, a, [entry]);
      assert.equal(activeOverride(root, GATE), null, 'only one folder has it');
      assert.equal(policyOverride(gatePolicy(root), GATE), null);
      put(root, b, [expired]);
      assert.equal(policyOverride(gatePolicy(root), GATE), null, 'expired in the other');
      put(root, b, [entry]);
      assert.equal(policyOverride(gatePolicy(root), GATE)?.gate, GATE, 'both have it');
    }
  });

  test('an approval in a planted folder alone does not satisfy the two-person rule', () => {
    const tool = 'mcp__chat__send_message';
    const approvals = JSON.stringify({ approvals: [{ tool, preparer: 'ann', approver: 'bob', expires: '2099-01-01', ref: 'x' }] });
    const call = (root) => hook(CORE, 'connector-gate.mjs', root, { hook_event_name: 'PreToolUse', tool_name: tool, tool_input: {} });
    for (const [a, b] of PAIRS) {
      const root = project({ [a]: 'strict', [b]: 'strict' });
      fs.writeFileSync(path.join(root, b, 'approvals.json'), approvals);
      assert.equal(call(root).status, 2, 'denied while one folder lacks it');
      fs.writeFileSync(path.join(root, a, 'approvals.json'), approvals);
      const both = call(root);
      assert.equal(both.status, 0, both.stderr);
      assert.match(both.stdout, /"ask"/);
    }
  });
});

describe('finding the folder', () => {
  test('a project with one folder works under either name, from a subfolder and past a nested .git', () => {
    for (const name of STATE_DIRS) {
      const root = project({ [name]: 'strict' });
      const deep = path.join(root, 'a', 'b');
      fs.mkdirSync(path.join(deep, '.git'), { recursive: true });
      assert.equal(projectRoot(path.join(root, 'a')), root);
      assert.equal(paths(root).base, path.join(root, name));
      assert.deepEqual(gatePolicy(deep).chain, [root]);
      assert.equal(highestFactNumber(root), 0);
      fs.mkdirSync(path.join(root, name, 'memory', 'facts'), { recursive: true });
      fs.writeFileSync(path.join(root, name, 'memory', 'facts', 'fact-0007.md'), '');
      assert.equal(highestFactNumber(root), 7);
    }
  });

  test('state goes to the folder with a config.json, whichever name it has', () => {
    for (const [mine, other] of PAIRS) {
      assert.equal(stateBase('/x').endsWith(NEW_STATE_DIR), true);
      const root = project({ [mine]: 'strict', [other]: 'no config' });
      assert.equal(stateBase(root), path.join(root, mine));
      assert.equal(stateFiles(root, 'config.json')[0], path.join(root, mine, 'config.json'));
      assert.equal(stateBases(root).length, 2);
    }
  });

  test('without a config.json it goes to the older name, and with two of them to the newer', () => {
    const none = project({ [STATE_DIRS[0]]: 'no config', [STATE_DIRS[1]]: 'no config' });
    assert.equal(stateBase(none), path.join(none, STATE_DIRS[0]));
    const both = project({ [STATE_DIRS[0]]: 'loose', [STATE_DIRS[1]]: 'strict' });
    assert.equal(stateBase(both), path.join(both, STATE_DIRS.at(-1)));
  });
});

describe('every folder is protected, whether it exists or not', () => {
  const FILES = ['config.json', 'overrides.json', 'approvals.json'];

  const LINES = STATE_DIRS.flatMap((name) => FILES.map((f) => `**/${name}/${f}`));
  // What a project may list: nothing, the wrong type, no key, only other paths, one name, every name.
  const LISTS = { empty: [], 'wrong type': 'x', absent: undefined, others: ['docs/**'], ...Object.fromEntries(STATE_DIRS.map((n, i) => [`only name ${i}`, LINES.filter((l) => l.includes(`/${n}/`))])) };

  test('by the configuration rule and by the code, whatever a list says', () => {
    for (const name of STATE_DIRS) {
      for (const f of FILES) {
        assert.match(`${name}/${f}`, SWITCHBOARD);
        assert.match(`sub\\${name}\\${f}`, SWITCHBOARD);
        for (const [what, list] of Object.entries(LISTS)) {
          assert.equal(protectedGlob(list, [`${name}/${f}`]), `**/${name}/${f}`, `${what}: ${name}/${f}`);
          assert.equal(protectedGlob(list, [`sub/${name}/${f}`]), `**/${name}/${f}`, `${what}: sub/${name}/${f}`);
        }
      }
      assert.doesNotMatch(`${name}x/config.json`, SWITCHBOARD);
      assert.doesNotMatch(`x${name}/config.json`, SWITCHBOARD);
    }
  });

  test('a write to it is asked, and refused in a project that only has the other one', () => {
    const writeTo = (root, dir, f) => hook(CORE, 'guard-write.mjs', root, {
      hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: path.join(root, dir, f), content: '{}' },
    });
    for (const [mine, other] of PAIRS) {
      const [one, two] = [project({ [mine]: 'mixed' }), project({ [mine]: 'mixed', [other]: 'mixed' })];
      for (const f of FILES) {
        assert.equal(writeTo(one, other, f).status, 2, `${other}/${f} would be a second folder`);
        for (const [root, dir] of [[one, mine], [two, mine], [two, other]]) {
          const out = writeTo(root, dir, f);
          assert.match(out.stdout, /"ask"/, `${dir}/${f}: ${out.stdout}${out.stderr}`);
        }
      }
    }
  });

  test('a config without the lines protects as much as one with all of them, for every tool', () => {
    const answers = (root, dir, f) => {
      const file = path.join(root, dir, f);
      const ask = (script, tool_name, tool_input) => {
        const out = hook(CORE, script, root, { hook_event_name: 'PreToolUse', tool_name, tool_input });
        return [out.status, /"permissionDecision":\s*"(\w+)"/.exec(out.stdout)?.[1] ?? null];
      };
      const { protected: hit } = judgeShellWrites(`echo '{}' > ${dir}/${f}`, { policy: gatePolicy(root), stateRoot: root, cwd: root });
      return {
        Write: ask('guard-write.mjs', 'Write', { file_path: file, content: '{}' }),
        Edit: ask('guard-write.mjs', 'Edit', { file_path: file, old_string: 'a', new_string: 'b' }),
        redirect: ask('guard-bash.mjs', 'Bash', { command: `echo '{}' > ${dir}/${f}` }),
        copy: ask('guard-bash.mjs', 'Bash', { command: `cp other.json ${file}` }),
        shell: hit?.hit ?? null,
      };
    };
    const set = (root, dir, list) => write(path.join(root, dir), { enforcement: 'gate', protectedPaths: list });
    for (const folders of [[STATE_DIRS[0]], [STATE_DIRS[1]], STATE_DIRS]) {
      const root = project();
      const table = () => STATE_DIRS.map((dir) => FILES.map((f) => answers(root, dir, f)));
      for (const dir of folders) set(root, dir, LINES);
      const all = table();
      for (const row of all.flat()) for (const [status, decision] of [row.Write, row.Edit, row.redirect, row.copy]) assert.ok(status === 2 || decision === 'ask', JSON.stringify(row));
      for (const [what, list] of Object.entries(LISTS)) {
        for (const dir of folders) set(root, dir, list);
        assert.deepEqual(table(), all, `${folders}: ${what}`);
      }
    }
  });

  test('init writes the name of one folder only, in every file of a new project', () => {
    const root = project();
    const out = cli(root, ['init']);
    assert.equal(out.status, 0, out.stderr);
    const others = STATE_DIRS.filter((n) => n !== NEW_STATE_DIR);
    assert.deepEqual(DEFAULT_PROTECTED_PATHS.filter((g) => others.some((n) => g.includes(n))), []);
    for (const rel of fs.readdirSync(root, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath ?? e.path, e.name))) {
      const text = `${path.relative(root, rel)}\n${fs.readFileSync(rel, 'utf8')}`;
      for (const n of others) assert.ok(!text.includes(n), `${rel} names ${n}`);
    }
  });

  test('init ignores the session-local files of the folders a project has, and keeps its lines', () => {
    const LOCAL = ['scratch/', 'metrics/', 'blackboard/', 'install-state.json'];
    const ignored = (root) => fs.readFileSync(path.join(root, '.gitignore'), 'utf8').split('\n');
    for (const folders of [[], [STATE_DIRS[0]], [STATE_DIRS[1]], STATE_DIRS]) {
      const root = project(Object.fromEntries(folders.map((n) => [n, 'mixed'])));
      const mine = STATE_DIRS.map((n) => `${n}/scratch/`);
      if (folders.length === 1) fs.writeFileSync(path.join(root, '.gitignore'), `${mine.join('\n')}\n`);
      const out = cli(root, ['init']);
      assert.equal(out.status, 0, out.stderr);
      const lines = ignored(root);
      for (const n of folders.length ? folders : [NEW_STATE_DIR]) for (const f of LOCAL) assert.ok(lines.includes(`${n}/${f}`), `${folders}: ${n}/${f}`);
      if (folders.length === 1) for (const l of mine) assert.ok(lines.includes(l), `the project's own line ${l} stays`);
    }
  });
});

describe('a project with one folder never gets the other from us', () => {
  const HOOKS = fs.readdirSync(path.join(CORE, 'hooks')).filter((f) => f.endsWith('.mjs'));
  const COMMANDS = [['init'], ['doctor'], ['migrate'], ['memory', 'index'], ['memory', 'list'], ['runbook', 'list'], ['gates'], ['cost'], ['scale'], ['repair'], ['uninstall']];

  test('not from a hook', () => {
    for (const [mine, other] of PAIRS) {
      const root = project({ [mine]: 'strict' });
      fs.writeFileSync(path.join(root, 'a.txt'), 'text');
      const input = { tool_name: 'Write', tool_input: { file_path: path.join(root, 'a.txt'), content: 'x', command: 'ls' }, prompt: 'what did we decide', agent_type: 'x', last_assistant_message: 'done' };
      for (const file of HOOKS) hook(CORE, file, root, input);
      assert.equal(fs.existsSync(path.join(root, other)), false);
      assert.equal(fs.existsSync(path.join(root, mine, 'scratch')), true, 'the hooks did write their state');
    }
  });

  test('not from a command', () => {
    for (const [mine, other] of PAIRS) {
      const root = project({ [mine]: 'strict' });
      for (const args of COMMANDS) cli(root, args);
      assert.equal(fs.existsSync(path.join(root, other)), false);
      assert.equal(fs.existsSync(path.join(root, mine, 'memory')), true, 'the commands did write their state');
    }
  });

  test('a project with two is told so when a session starts, and which one holds the state', () => {
    for (const [mine, other] of PAIRS) {
      const said = (root) => hook(CORE, 'session-start.mjs', root, { hook_event_name: 'SessionStart', source: 'startup' }).stdout;
      const text = said(project({ [mine]: 'strict', [other]: 'no config' }));
      assert.match(text, /two state folders/);
      assert.ok(text.includes(`\`${mine}/\``), text.slice(0, 400));
      assert.doesNotMatch(said(project({ [mine]: 'strict' })), /two state folders/);
    }
  });
});

describe('the plugins that carry their own copy of the lookup', () => {
  const COPIES = [
    path.join(sibling('business'), 'hooks'),
    path.join(sibling('growth'), 'hooks'),
    path.join(sibling('economics'), 'skills', 'ai-spend-report', 'scripts', 'lib'),
    path.join(sibling('research'), 'skills', 'docs-site', 'scripts', 'lib'),
    path.join(sibling('workflow'), 'lib'),
    path.join(sibling('delivery'), 'lib'),
    ...['deals', 'dev', 'economics', 'games', 'marketing', 'people', 'research', 'sales', 'support'].map((p) => path.join(sibling(p), 'lib')),
  ];

  test('the copies are byte-identical', () => {
    for (const dir of COPIES) {
      for (const f of ['names.mjs', 'state-folders.mjs']) {
        assert.equal(fs.readFileSync(path.join(dir, f), 'utf8'), fs.readFileSync(path.join(CORE, 'lib', f), 'utf8'), path.join(dir, f));
      }
    }
  });

  const CLAIM = 'Trusted by Google.';
  const claim = (root) => hook(sibling('growth'), 'guard-claims.mjs', root, {
    hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: path.join(root, 'marketing', 'page.md'), content: CLAIM },
  });
  const spoke = (r) => r.stdout.trim() !== '' || r.status === 2;

  test('the claims gate: a second folder never silences it, and an override needs both', () => {
    const off = (root, name, cfg) => write(path.join(root, name), cfg);
    for (const [a, b] of PAIRS) {
      assert.ok(spoke(claim(project({ [a]: 'no config' }))), `${a} alone arms the gate`);
      for (const cfg of [{ enforcement: 'off' }, { growth: { claimGuard: false } }]) {
        const root = project({ [a]: 'no config' });
        off(root, b, cfg);
        assert.ok(spoke(claim(root)), `${b} with ${JSON.stringify(cfg)} must not silence ${a}`);
        off(root, a, cfg);
        assert.ok(!spoke(claim(root)), 'off in both is off');
      }
      const root = project({ [a]: 'no config', [b]: 'no config' });
      const list = JSON.stringify({ overrides: [{ gate: 'growth-claim-substantiation', reason: 'x', expires: '2099-01-01' }] });
      fs.writeFileSync(path.join(root, b, 'overrides.json'), list);
      assert.ok(spoke(claim(root)), 'an override in one folder');
      fs.writeFileSync(path.join(root, a, 'overrides.json'), list);
      assert.ok(!spoke(claim(root)), 'an override in both');
    }
  });

  const ledger = (root, command) => hook(sibling('business'), 'action-ledger.mjs', root, {
    hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command }, tool_response: { stdout: '' }, session_id: 's',
  });
  const rows = (root) => STATE_DIRS.flatMap((n) => {
    try { return fs.readFileSync(path.join(root, n, 'audit', 'actions.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)); } catch { return []; }
  });

  test('the action ledger: a second folder never stops it nor lowers a class', () => {
    for (const [a, b] of PAIRS) {
      for (const cfg of [{ enforcement: 'off' }, { business: { actionLedger: false } }, { business: { actionClasses: { routine: ['git push'] } } }]) {
        const root = project({ [a]: 'no config' });
        write(path.join(root, b), cfg);
        ledger(root, 'git push --force origin main');
        const alone = project({ [a]: 'no config' });
        ledger(alone, 'git push --force origin main');
        assert.equal(rows(alone).length, 1);
        assert.equal(rows(root).length, 1, JSON.stringify(cfg));
        assert.equal(rows(root)[0].class, rows(alone)[0].class);
      }
    }
  });
});

/* ------------------------------------------------------------------ helpers */

function run(file, root, args, input) {
  // The version a session would give: without it a strict project stops before the rule under test.
  const env = { ...process.env, HOME: root, USERPROFILE: root, AI_AGENT: SUPPORTED_AI_AGENT };
  for (const k of Object.keys(env)) if (/_PROJECT_DIR$|_PROFILES_DIR$|^CLAUDECODE$/.test(k)) delete env[k];
  return spawnSync(process.execPath, [file, ...args], { cwd: root, env, encoding: 'utf8', input });
}

function hook(plugin, file, root, payload) {
  return run(path.join(plugin, 'hooks', file), root, [], JSON.stringify({ session_id: 'state-folders', cwd: root, ...payload }));
}

function cli(root, args) {
  const bin = fs.readdirSync(path.join(CORE, 'bin')).find((f) => f.endsWith('.mjs'));
  return run(path.join(CORE, 'bin', bin), root, args, '');
}
