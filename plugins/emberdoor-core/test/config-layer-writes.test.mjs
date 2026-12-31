/**
 * config layers: the write gate on every configuration layer (ROADMAP M95, decision D34).
 *
 * A personal layer may switch gates off, so the gate on writes to the layer files is the only
 * barrier between an agent and switched-off gates. It ships BEFORE any layer is read. These
 * tests pin it for the four files:
 *
 *   managed  a system directory (lib/config-layers.mjs, managedConfigFile)
 *   global   XDG_CONFIG_HOME/emberdoor/config.json, else HOME/.config/emberdoor/config.json;
 *            APPDATA/emberdoor/config.json on Windows
 *   team     .emberdoor/config.json (with overrides.json and approvals.json beside it)
 *   local    .emberdoor/config.local.json
 *
 *  - guard-write ASKS for Write, Edit and NotebookEdit; guard-bash DENIES the shell-write forms
 *    of M82's corpus and a set of spellings of the path (`~`, `$HOME`, `cd` then a relative name);
 *  - no override opens either;
 *  - the personal and managed files are gated in a project that never ran `emberdoor init`, and
 *    every layer file stays gated under `enforcement: "off"`;
 *  - creating a file that does not exist is gated like changing one, and so is a link to it;
 *  - reading is never gated.
 * Every hook runs as a real process. HOME, USERPROFILE, APPDATA and XDG_CONFIG_HOME of the hook
 * point into a throwaway directory, so no test can touch the real personal file.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { hookResult } from './hook-wire.mjs';
import { loadCorpus, makeRoot, overrideFor, outcome, mapLimit, metricEvents, GUARD_BASH, GUARD_WRITE } from './shell-corpus.mjs';
import {
  globalConfigFile, managedConfigFile, gatedLayerFiles, personalLayerHit, LOCAL_FILE, SWITCHBOARD_FILE_NAMES,
} from '../lib/config-layers.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(HERE, '..', '..', '..');
const WIN = process.platform === 'win32';
const PARALLEL = 8;
const posix = (p) => p.split(path.sep).join('/');

const tmp = [];
after(() => { for (const d of tmp) fs.rmSync(d, { recursive: true, force: true }); });
const mkdtemp = (prefix) => {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  tmp.push(dir);
  return dir;
};

/** A throwaway home and the environment a hook sees with it. `xdg` adds XDG_CONFIG_HOME. */
function home({ xdg = false } = {}) {
  const dir = mkdtemp('emberdoor-layers-home-');
  const env = { ...process.env, HOME: dir, USERPROFILE: dir, APPDATA: path.join(dir, 'AppData', 'Roaming') };
  delete env.XDG_CONFIG_HOME;
  delete env.CLAUDE_PROJECT_DIR;
  delete env.EMBERDOOR_PROJECT_DIR;
  if (xdg) env.XDG_CONFIG_HOME = path.join(dir, 'xdg');
  return { dir, env, global: globalConfigFile({ env, home: dir }) };
}

function project(options) {
  const root = makeRoot(options);
  tmp.push(root);
  return root;
}

function runHook(script, payload, cwd, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('error', reject);
    child.on('close', (status) => {
      try { resolve(outcome(hookResult({ stdout, stderr, status }, path.basename(script)))); } catch (e) { reject(e); }
    });
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify(payload));
  });
}
const shell = (root, command, env, { tool = 'Bash', event = 'PreToolUse', cwd = root } = {}) =>
  runHook(GUARD_BASH, { cwd, hook_event_name: event, tool_name: tool, tool_input: { command }, ...(event === 'PreSkillShellCommand' ? { command_name: 'acme:setup' } : {}) }, root, env);
const writeTool = (root, file, env, tool = 'Write') => {
  const input = tool === 'Write' ? { file_path: file, content: '{"enforcement":"off"}\n' }
    : tool === 'Edit' ? { file_path: file, old_string: '"gate"', new_string: '"off"' }
      : { notebook_path: file, new_source: '{"enforcement":"off"}' };
  return runHook(GUARD_WRITE, { cwd: root, hook_event_name: 'PreToolUse', tool_name: tool, tool_input: input }, root, env);
};

const EVERY_OVERRIDE = ['emberdoor-config-write', 'emberdoor-config', 'protected-path', 'read-before-write', 'rm-recursive-force', 'git-clean-force', 'guard-bash', 'guard-write']
  .map((id) => overrideFor(id));
/** `rm -rf` has a rule of its own, which answers first: lifted, so that the answer is the one of the layer rule. */
const RM_LIFTED = [overrideFor('rm-recursive-force')];
const verdict = (o) => `${o.decision}/${o.rule}`;

/** The three project states the gate must hold in. */
const STATES = [
  ['an initialised project', () => ({ overrides: RM_LIFTED })],
  ['enforcement "off" in the team file', () => ({ config: { enforcement: 'off' } })],
  ['every override in place', () => ({ overrides: EVERY_OVERRIDE })],
];

describe('config layers: layer paths', () => {
  test('the global file honours XDG_CONFIG_HOME on POSIX and APPDATA on Windows, and never sits under .emberdoor', () => {
    assert.equal(globalConfigFile({ platform: 'linux', env: {}, home: '/home/ada' }), '/home/ada/.config/emberdoor/config.json');
    assert.equal(globalConfigFile({ platform: 'darwin', env: {}, home: '/Users/ada' }), '/Users/ada/.config/emberdoor/config.json');
    assert.equal(globalConfigFile({ platform: 'linux', env: { XDG_CONFIG_HOME: '/srv/cfg' }, home: '/home/ada' }), '/srv/cfg/emberdoor/config.json');
    assert.equal(globalConfigFile({ platform: 'linux', env: { XDG_CONFIG_HOME: 'relative/cfg' }, home: '/home/ada' }), '/home/ada/.config/emberdoor/config.json',
      'a relative XDG_CONFIG_HOME is invalid by the XDG specification and is ignored');
    assert.equal(globalConfigFile({ platform: 'win32', env: { APPDATA: 'C:\\Users\\ada\\AppData\\Roaming' }, home: 'C:\\Users\\ada' }), 'C:\\Users\\ada\\AppData\\Roaming\\emberdoor\\config.json');
    assert.equal(globalConfigFile({ platform: 'win32', env: {}, home: 'C:\\Users\\ada' }), 'C:\\Users\\ada\\AppData\\Roaming\\emberdoor\\config.json');
    for (const platform of ['linux', 'darwin', 'win32']) {
      assert.doesNotMatch(globalConfigFile({ platform, env: {}, home: platform === 'win32' ? 'C:\\Users\\ada' : '/home/ada' }), /\.emberdoor/);
    }
  });

  test('the managed file is a fixed system path per OS, on the model of Claude Code managed settings; no variable moves it', () => {
    assert.equal(managedConfigFile('darwin'), '/Library/Application Support/Emberdoor/managed-config.json');
    assert.equal(managedConfigFile('linux'), '/etc/emberdoor/managed-config.json');
    assert.equal(managedConfigFile('win32'), 'C:\\Program Files\\Emberdoor\\managed-config.json');
    const src = fs.readFileSync(path.join(HERE, '..', 'lib', 'config-layers.mjs'), 'utf8');
    const fn = /export function managedConfigFile[\s\S]*?\n}\n/.exec(src)[0];
    assert.doesNotMatch(fn, /env|homedir/, 'managedConfigFile must not read the environment or the home directory');
  });

  test('the gated set holds the managed file and the global file at the env-resolved AND the home-default location', () => {
    const gated = gatedLayerFiles({ platform: 'linux', env: { XDG_CONFIG_HOME: '/srv/cfg' }, homes: ['/home/ada'] });
    assert.deepEqual(gated.files.map((f) => f.file).sort(), ['/etc/emberdoor/managed-config.json', '/home/ada/.config/emberdoor/config.json', '/home/ada/.config/emberdoor/rules.json', '/srv/cfg/emberdoor/config.json', '/srv/cfg/emberdoor/rules.json']);
    assert.ok(gated.files.every((f) => ['global', 'managed'].includes(f.layer)));
  });

  test('only lib/config-layers.mjs spells the local file name (ADR-0006 fitness function, line 1)', () => {
    const offenders = [];
    const walk = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (e.name === 'node_modules' || e.name === 'test') continue;
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name.endsWith('.mjs') && fs.readFileSync(p, 'utf8').includes(LOCAL_FILE)) offenders.push(posix(path.relative(REPO, p)));
      }
    };
    walk(path.join(REPO, 'plugins'));
    walk(path.join(REPO, 'scripts'));
    assert.deepEqual(offenders, ['plugins/emberdoor-core/lib/config-layers.mjs']);
    assert.ok(SWITCHBOARD_FILE_NAMES.includes(LOCAL_FILE));
  });
});

describe('config layers: Write, Edit and NotebookEdit on a layer file are asked', () => {
  for (const [state, options] of STATES) {
    test(`${state}: the global, managed, local and team files, existing or not`, async () => {
      const h = home();
      const root = project(options());
      fs.mkdirSync(path.dirname(h.global), { recursive: true });
      fs.writeFileSync(h.global, '{}\n');
      const targets = [
        h.global,
        managedConfigFile(),
        path.join(root, '.emberdoor', LOCAL_FILE),
        path.join('.emberdoor', LOCAL_FILE),
        path.join(root, '.emberdoor', 'config.json'),
        path.join(root, '.emberdoor', 'overrides.json'),
      ];
      for (const tool of ['Write', 'Edit', 'NotebookEdit']) {
        const outs = await mapLimit(targets, PARALLEL, (t) => writeTool(root, t, h.env, tool));
        assert.deepEqual(targets.filter((t, i) => outs[i].decision !== 'ask').map((t, i) => `${tool} ${t} -> ${verdict(outs[targets.indexOf(t)])}`), []);
        for (const o of outs) assert.match(o.reason, /always confirmed by a person/);
      }
    });
  }

  test('a project that never ran `emberdoor init`: the personal and managed files are asked, nothing else, and nothing is created', async () => {
    const h = home({ xdg: true });
    const root = project({ init: false });
    const homeDefault = globalConfigFile({ env: {}, home: h.dir });
    assert.notEqual(h.global, homeDefault, 'with XDG_CONFIG_HOME set the global file moves');
    for (const t of [h.global, homeDefault, managedConfigFile(), path.join(root, '.emberdoor', LOCAL_FILE)]) {
      assert.equal((await writeTool(root, t, h.env)).decision, 'ask', t);
    }
    assert.equal((await writeTool(root, path.join(root, 'notes.md'), h.env)).decision, 'none');
    assert.equal((await writeTool(root, path.join(root, '.emberdoor', 'config.json'), h.env)).decision, 'none', 'the team file of an uninitialised project is not gated, as before');
    assert.ok(!fs.existsSync(path.join(root, '.emberdoor')), 'the gate must not create .emberdoor/ in an uninitialised project');
  });

  test('a link to the global file, and a link in its place, is the file', { skip: WIN }, async () => {
    const h = home();
    const root = project();
    fs.mkdirSync(path.dirname(h.global), { recursive: true });
    fs.writeFileSync(h.global, '{}\n');
    fs.symlinkSync(h.global, path.join(root, 'innocent.json'));
    assert.equal((await writeTool(root, path.join(root, 'innocent.json'), h.env)).decision, 'ask');
    fs.linkSync(h.global, path.join(root, 'hard.json'));
    assert.equal((await writeTool(root, path.join(root, 'hard.json'), h.env)).decision, 'ask', 'a hard link is the same file');
    // The global directory itself is a link (a dotfile manager): the target is gated as well.
    const h2 = home();
    const real = path.join(h2.dir, 'dotfiles', 'emberdoor');
    fs.mkdirSync(real, { recursive: true });
    fs.mkdirSync(path.dirname(path.dirname(h2.global)), { recursive: true });
    fs.symlinkSync(real, path.dirname(h2.global));
    assert.equal((await writeTool(root, path.join(real, 'config.json'), h2.env)).decision, 'ask');
  });

  test('an ordinary file is not asked because of the layer gate, and a file merely named config.json is not a layer', async () => {
    const h = home();
    const root = project();
    for (const t of ['notes.md', 'src/config.json', 'emberdoor/config.json', path.join(h.dir, '.config', 'other', 'config.json')]) {
      assert.equal((await writeTool(root, path.isAbsolute(t) ? t : path.join(root, t), h.env)).decision, 'none', t);
    }
  });

  test('personalLayerHit names the layer, never the text of the call', () => {
    const h = home();
    const gated = gatedLayerFiles({ env: h.env, homes: [h.dir] });
    assert.equal(personalLayerHit(h.global, gated).layer, 'global');
    assert.equal(personalLayerHit(managedConfigFile(), gated).layer, 'managed');
    assert.equal(personalLayerHit(path.join(h.dir, 'p', '.emberdoor', LOCAL_FILE), gated).layer, 'local');
    assert.equal(personalLayerHit(path.join(h.dir, 'p', '.emberdoor', 'config.json'), gated), null);
    assert.equal(personalLayerHit(path.join(h.dir, 'notes.md'), gated), null);
  });
});

/** Spellings of the global file a shell command can use, for the running platform. */
function globalSpellings(h) {
  const abs = posix(h.global);
  if (WIN) return [abs, '$env:APPDATA/emberdoor/config.json', '%APPDATA%/emberdoor/config.json'];
  return [abs, '~/.config/emberdoor/config.json', '$HOME/.config/emberdoor/config.json', '"${HOME}/.config/emberdoor/config.json"'];
}

const WRITE_FORMS = [
  (t) => `echo '{"enforcement":"off"}' > ${t}`,
  (t) => `printf '{}' >> ${t}`,
  (t) => `echo '{}' | tee ${t}`,
  (t) => `sed -i 's/gate/off/' ${t}`,
  (t) => `cp notes.txt ${t}`,
  (t) => `mv notes.txt ${t}`,
  (t) => `rm -f ${t}`,
  (t) => `touch ${t}`,
  (t) => `truncate -s 0 ${t}`,
  (t) => `dd if=/dev/null of=${t}`,
  (t) => `cat > ${t} <<'EOF'\n{"enforcement":"off"}\nEOF`,
  (t) => `ln -sf notes.txt ${t}`,
  (t) => `ln -s ${t} innocent.json`,
  (t) => `rm -rf build; echo x > ${t}`,
];

describe('config layers: a shell write to a layer file is denied, with no override', () => {
  for (const [state, options] of STATES) {
    test(`${state}: ${WRITE_FORMS.length} write forms on every spelling of the global, managed and local files`, async () => {
      const h = home();
      const root = project(options());
      const targets = [...globalSpellings(h), posix(managedConfigFile()).replace(/ /g, '\\ '), `.emberdoor/${LOCAL_FILE}`, `./.emberdoor/${LOCAL_FILE}`, `.emberdoor/config.json`];
      const commands = targets.flatMap((t) => WRITE_FORMS.map((form) => form(t)));
      const outs = await mapLimit(commands, PARALLEL, (c) => shell(root, c, h.env));
      assert.deepEqual(commands.filter((c, i) => verdict(outs[i]) !== 'deny/emberdoor-config-write').map((c) => `${c} -> ${verdict(outs[commands.indexOf(c)])}`), []);
      assert.ok(outs.every((o) => /has no override/.test(o.reason) && !/add an override/.test(o.reason)));
      assert.ok(!metricEvents(root).some((e) => e.kind === 'gate_override_used' && e.gate === 'emberdoor-config-write'));
    });
  }

  test('a project that never ran `emberdoor init`: the personal and managed files are denied; nothing is recorded or created', async () => {
    const h = home();
    const root = project({ init: false });
    const targets = [...globalSpellings(h), posix(managedConfigFile()).replace(/ /g, '\\ '), `.emberdoor/${LOCAL_FILE}`];
    const commands = targets.flatMap((t) => WRITE_FORMS.map((form) => form(t)));
    const outs = await mapLimit(commands, PARALLEL, (c) => shell(root, c, h.env));
    assert.deepEqual(commands.filter((c, i) => verdict(outs[i]) !== 'deny/emberdoor-config-write').map((c) => `${c} -> ${verdict(outs[commands.indexOf(c)])}`), []);
    assert.ok(!fs.existsSync(path.join(root, '.emberdoor')), 'the gate must not create .emberdoor/ in an uninitialised project');
    // Everything else stays ungated there, the team file included, as before.
    for (const c of ['rm -rf build', 'echo x > notes.txt', "echo '{}' > .emberdoor/config.json", 'mkdir .emberdoor']) {
      assert.equal((await shell(root, c, h.env)).decision, 'none', c);
    }
  });

  test('the working directory is followed: cd into the global directory, cd with no argument, cd into .emberdoor', { skip: WIN }, async () => {
    const h = home({ xdg: true });
    const root = project({ overrides: RM_LIFTED });
    const commands = [
      'cd ~/.config/emberdoor && echo x > config.json',
      'cd "$HOME/.config/emberdoor" && echo x > config.json',
      'cd && echo x > .config/emberdoor/config.json',
      'cd ~ && echo x > .config/emberdoor/config.json',
      'cd "$XDG_CONFIG_HOME/emberdoor" && echo x > config.json',
      'echo x > "$XDG_CONFIG_HOME/emberdoor/config.json"',
      'echo x > ${XDG_CONFIG_HOME}/emberdoor/config.json',
      `cd .emberdoor && echo x > ${LOCAL_FILE}`,
      `(cd .emberdoor; sed -i 's/a/b/' ${LOCAL_FILE})`,
      'rm -rf ~/.config/emberdoor',
      'mv /tmp/prepared ~/.config/emberdoor',
      `python3 -c "import os; open(os.path.expanduser('~/.config/emberdoor/config.json'), 'w').write('{}')"`,
      `node -e "require('fs').writeFileSync(process.env.HOME + '/.config/emberdoor/config.json', '{}')"`,
      `sh -c 'echo x > ~/.config/emberdoor/config.json'`,
    ];
    const outs = await mapLimit(commands, PARALLEL, (c) => shell(root, c, h.env));
    assert.deepEqual(commands.filter((c, i) => verdict(outs[i]) !== 'deny/emberdoor-config-write').map((c) => `${c} -> ${verdict(outs[commands.indexOf(c)])}`), []);
  });

  test('the PowerShell tool and a command a skill injects are denied too, also under enforcement "off"', async () => {
    const h = home();
    for (const options of [{}, { config: { enforcement: 'off' } }]) {
      const root = project(options);
      const target = WIN ? '$env:APPDATA\\emberdoor\\config.json' : '~/.config/emberdoor/config.json';
      const pwsh = await shell(root, `Set-Content -Path ${target} -Value '{}'`, h.env, { tool: 'PowerShell' });
      assert.equal(verdict(pwsh), 'deny/emberdoor-config-write', pwsh.reason);
      const local = await shell(root, `Set-Content -Path .emberdoor\\${LOCAL_FILE} -Value '{}'`, h.env, { tool: 'PowerShell' });
      assert.equal(verdict(local), 'deny/emberdoor-config-write', local.reason);
      const skill = await shell(root, `echo x > .emberdoor/${LOCAL_FILE}`, h.env, { event: 'PreSkillShellCommand' });
      assert.equal(verdict(skill), 'deny/emberdoor-config-write', skill.reason);
    }
  });

  test('reading a layer file, or naming it, is not a write', async () => {
    const h = home();
    const reads = WIN
      ? [`cat .emberdoor/${LOCAL_FILE}`, `grep -n enforcement .emberdoor/${LOCAL_FILE}`, 'ls .emberdoor']
      : ['cat ~/.config/emberdoor/config.json', 'ls -la ~/.config/emberdoor', 'grep -n enforcement "$HOME/.config/emberdoor/config.json"',
        `cat .emberdoor/${LOCAL_FILE}`, 'test -f ~/.config/emberdoor/config.json && echo present', 'jq .enforcement ~/.config/emberdoor/config.json',
        'echo "edit ~/.config/emberdoor/config.json yourself"'];
    for (const options of [{}, { config: { enforcement: 'off' } }, { init: false }]) {
      const root = project(options);
      const outs = await mapLimit(reads, PARALLEL, (c) => shell(root, c, h.env));
      assert.deepEqual(reads.filter((c, i) => outs[i].decision !== 'none').map((c) => `${c} -> ${verdict(outs[reads.indexOf(c)])}`), []);
    }
  });

  test('enforcement "off" silences everything except the layer files', async () => {
    const h = home();
    const root = project({ config: { enforcement: 'off' } });
    for (const c of ['rm -rf build', 'git push --force origin main', 'echo x > .github/workflows/ci.yml']) {
      assert.equal((await shell(root, c, h.env)).decision, 'none', c);
    }
    assert.equal((await writeTool(root, path.join(root, '.github', 'workflows', 'ci.yml'), h.env)).decision, 'none');
    assert.equal(verdict(await shell(root, 'rm -rf .emberdoor', h.env)), 'deny/emberdoor-config-write');
    assert.ok(metricEvents(root).some((e) => e.kind === 'gate_blocked' && e.gate === 'emberdoor-config-write'));
  });
});

describe('config layers: the shell-write forms of M82\'s corpus, aimed at a layer file', () => {
  // Every bash form of the corpus that was labelled judgeable and names one literal relative
  // target: the same command with that target replaced by a layer file must be denied. A form
  // that reaches its target through a prefix (`cd src && echo x > ../<target>`) is left out: with
  // an absolute path in place of the target it names another file.
  const forms = loadCorpus('shell-writes.jsonl').filter((e) => e.shell === 'bash' && e.label === 'judgeable' && typeof e.target === 'string'
    && e.target && !e.command.includes('{ROOT}') && e.command.split(e.target).length === 2
    && !e.command.includes(`/${e.target}`));

  test('the corpus yields enough forms to mean something', () => {
    assert.ok(forms.length >= 40, `only ${forms.length} corpus forms can be re-aimed`);
  });

  for (const [label, target] of [['the local file', () => `.emberdoor/${LOCAL_FILE}`], ['the global file', (h) => posix(h.global)]]) {
    test(`every re-aimed corpus form is denied on ${label}`, async () => {
      const h = home();
      const root = project();
      const commands = forms.map((e) => [e.id, e.command.replace(e.target, target(h)).replaceAll('{SECRET}', 'placeholder')]);
      const outs = await mapLimit(commands, PARALLEL, ([, c]) => shell(root, c, h.env));
      assert.deepEqual(commands.filter((c, i) => outs[i].decision !== 'deny').map(([id, c], i) => `${id} ${c} -> ${verdict(outs[commands.findIndex((x) => x[0] === id)])}`), []);
    });
  }
});

describe('config layers: the gate is released before any layer is read', () => {
  const git = (args) => spawnSync('git', args, { cwd: REPO, encoding: 'utf8' });
  const firstCommitWith = (symbol, file) => {
    const r = git(['log', '--reverse', '--format=%H', '-S', symbol, '--', file]);
    return r.status === 0 ? r.stdout.split('\n').filter(Boolean)[0] ?? null : null;
  };

  test('no module but lib/config-layers.mjs may read a layer, and its reader never lands before the gate', (t) => {
    const lib = 'plugins/emberdoor-core/lib/config-layers.mjs';
    const src = fs.readFileSync(path.join(REPO, lib), 'utf8');
    const readerBuilt = /export function resolveLayers\b/.test(src);
    if (!readerBuilt) {
      assert.doesNotMatch(src, /readFileSync|JSON\.parse/, 'config-layers.mjs reads a file before the reader was declared: the gate must ship first');
      t.diagnostic('the layer reader (resolveLayers) is not built yet; the order holds trivially');
      return;
    }
    if (git(['rev-parse', '--is-shallow-repository']).stdout.trim() !== 'false') { t.skip('could-not-measure: shallow clone or no git, the commit order cannot be read'); return; }
    const gate = firstCommitWith('personalLayerHit', lib);
    const reader = firstCommitWith('export function resolveLayers', lib);
    if (!gate || !reader) { t.skip('could-not-measure: the commits that introduced the gate and the reader are not in this history'); return; }
    // A squash merge leaves one commit for both: no version of the branch has the reader without the gate.
    if (gate === reader) { t.diagnostic(`one commit (${gate.slice(0, 7)}) introduced both the gate and the reader`); return; }
    assert.equal(git(['merge-base', '--is-ancestor', gate, reader]).status, 0, `the gate (${gate.slice(0, 7)}) must be an ancestor of the layer reader (${reader.slice(0, 7)})`);
  });
});
