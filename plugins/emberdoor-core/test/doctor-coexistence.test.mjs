// `emberdoor doctor` coexistence, MCP health and hook integrity (ROADMAP M07, ideas 4 and 5 of §4.3).
//
// Exit codes under test: 0 all measured and clean; 1 at least one FAIL; 2 nothing failed but at
// least one check could not measure. Overlaps and rule-file findings are `note` lines: another
// plugin sharing an event is coexistence, not a fault, so they never change the exit code.
//
// Every test pins HOME and USERPROFILE to a throwaway directory: the registry, settings and rule
// files doctor reads live there, and the developer's own machine must not decide the result.
// Tests that break the plugin (missing server, edited hook) run a copy of it, never the tree.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';
import { SUPPORTED_AI_AGENT } from './runtime-fixture.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CORE = path.resolve(HERE, '..');
const CLI = path.join(CORE, 'bin', 'emberdoor.mjs');

const temps = [];
after(() => { for (const d of temps) fs.rmSync(d, { recursive: true, force: true }); });
const tmp = (prefix) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix)); temps.push(d); return d; };

function write(file, body) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof body === 'string' ? body : JSON.stringify(body, null, 2));
}

/** An initialised project and an empty home. */
function setup(cli = CLI) {
  const project = tmp('doctor-proj-');
  execFileSync('git', ['init', '-q'], { cwd: project });
  const home = tmp('doctor-home-');
  const env = { HOME: home, USERPROFILE: home };
  run(cli, project, ['init'], env);
  return { project, home, env };
}

function run(cli, cwd, args, env) {
  const r = spawnSync(process.execPath, [cli, ...args], {
    cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, AI_AGENT: SUPPORTED_AI_AGENT, EMBERDOOR_PROJECT_DIR: cwd, ...env },
  });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}
const doctor = (ctx, cli = CLI) => run(cli, ctx.project, ['doctor'], ctx.env);

/** A copy of emberdoor-core (without tests) that a test may break. */
function copyCore() {
  const dest = path.join(tmp('doctor-plugin-'), 'emberdoor-core');
  fs.cpSync(CORE, dest, { recursive: true, filter: (src) => path.basename(src) !== 'test' });
  return dest;
}

/** Register a fixture plugin in the temp home's installed_plugins.json (v2 shape). */
function installFixture(home, id, hooks, extra = {}) {
  const dir = tmp('fixture-plugin-');
  write(path.join(dir, '.claude-plugin', 'plugin.json'), { name: id.split('@')[0], version: '1.0.0' });
  write(path.join(dir, 'hooks', 'hooks.json'), { hooks });
  for (const [rel, body] of Object.entries(extra)) write(path.join(dir, rel), body);
  const registry = path.join(home, '.claude', 'plugins', 'installed_plugins.json');
  const current = fs.existsSync(registry) ? JSON.parse(fs.readFileSync(registry, 'utf8')) : { version: 2, plugins: {} };
  current.plugins[id] = [{ scope: 'user', installPath: dir, version: '1.0.0' }];
  write(registry, current);
  return dir;
}

const bashGate = (matcher = 'Bash') => ({
  PreToolUse: [{ matcher, hooks: [{ type: 'command', command: 'node', args: ['gate.mjs'] }] }],
});

describe('MCP server health', () => {
  test('EXIT CRITERION: server binary missing -> could-not-measure, exit 2, never "All checks passed"', () => {
    const core = copyCore();
    const cli = path.join(core, 'bin', 'emberdoor.mjs');
    const ctx = setup(cli);
    fs.rmSync(path.join(core, 'mcp', 'server.mjs'));
    const r = doctor(ctx, cli);
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stdout, /CNM\s+MCP server "emberdoor": could-not-measure/);
    assert.match(r.stdout, /server\.mjs/);
    assert.doesNotMatch(r.stdout, /FAIL/);
    assert.doesNotMatch(r.stdout, /All checks passed/);
    assert.match(r.stdout, /could not measure/);
  });

  test('a healthy server is spawned and its tools are listed', () => {
    const ctx = setup();
    const r = doctor(ctx);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /ok\s+MCP server "emberdoor" answers: \d+ tools/);
    assert.match(r.stdout, /memory_search/);
  });

  test('a server that exits before answering is unhealthy: FAIL, exit 1', () => {
    const core = copyCore();
    const cli = path.join(core, 'bin', 'emberdoor.mjs');
    const ctx = setup(cli);
    fs.writeFileSync(path.join(core, 'mcp', 'server.mjs'), 'process.exit(3);\n');
    const r = doctor(ctx, cli);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /FAIL\s+MCP server "emberdoor": unhealthy/);
  });

  test('the probe creates no state on an uninitialised project', () => {
    const project = tmp('doctor-bare-');
    execFileSync('git', ['init', '-q'], { cwd: project });
    const home = tmp('doctor-home-');
    run(CLI, project, ['doctor'], { HOME: home, USERPROFILE: home });
    assert.equal(fs.existsSync(path.join(project, '.emberdoor')), false);
  });
});

describe('hook integrity', () => {
  test('the shipped tree matches its manifest', () => {
    const r = doctor(setup());
    assert.match(r.stdout, /ok\s+hook integrity: match/);
  });

  test('one edited byte in a hook script: drift, FAIL, file named, exit 1', () => {
    const core = copyCore();
    const cli = path.join(core, 'bin', 'emberdoor.mjs');
    const ctx = setup(cli);
    fs.appendFileSync(path.join(core, 'hooks', 'guard-bash.mjs'), ' ');
    const r = doctor(ctx, cli);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /FAIL\s+hook integrity: drift/);
    assert.match(r.stdout, /emberdoor-core\/hooks\/guard-bash\.mjs/);
  });

  test('manifest absent: could-not-measure, exit 2', () => {
    const core = copyCore();
    const cli = path.join(core, 'bin', 'emberdoor.mjs');
    const ctx = setup(cli);
    fs.rmSync(path.join(core, 'hooks', 'integrity.json'));
    const r = doctor(ctx, cli);
    assert.equal(r.status, 2, r.stdout);
    assert.match(r.stdout, /CNM\s+hook integrity: could-not-measure/);
  });
});

describe('hook coexistence with other plugins and settings', () => {
  test('EXIT CRITERION: a fixture plugin on PreToolUse/Bash is listed as an overlap', () => {
    const ctx = setup();
    installFixture(ctx.home, 'fixture-guard@fixture-market', bashGate());
    const r = doctor(ctx);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /note\s+3 hook events overlap with other plugins or settings/);
    for (const own of ['guard-bash', 'guard-test-authorization', 'guard-change']) assert.match(r.stdout, new RegExp(`PreToolUse/Bash\\|Monitor .*emberdoor-core.*${own}.*fixture-guard@fixture-market`));
  });

  test('a wildcard matcher overlaps every Emberdoor matcher on that event', () => {
    const ctx = setup();
    installFixture(ctx.home, 'wide@m', bashGate('*'));
    const r = doctor(ctx);
    assert.match(r.stdout, /PreToolUse\/Bash\|Monitor .*wide@m/);
    assert.match(r.stdout, /PreToolUse\/Write\|Edit\|NotebookEdit .*wide@m/);
  });

  test('a regex matcher is compared as the runtime would: Edit.* overlaps Write|Edit|NotebookEdit', () => {
    const ctx = setup();
    installFixture(ctx.home, 'regex@m', bashGate('Edit.*'));
    const r = doctor(ctx);
    assert.match(r.stdout, /PreToolUse\/Write\|Edit\|NotebookEdit .*regex@m/);
    assert.doesNotMatch(r.stdout, /PreToolUse\/Bash\|Monitor .*regex@m/);
  });

  test('an event Emberdoor does not use is not an overlap', () => {
    const ctx = setup();
    installFixture(ctx.home, 'quiet@m', { Notification: [{ hooks: [{ type: 'command', command: 'node', args: ['n.mjs'] }] }] });
    const r = doctor(ctx);
    assert.match(r.stdout, /ok\s+no hook event overlaps another plugin or settings layer \(1 other plugin read\)/);
  });

  test('a disabled plugin is not loaded, so it does not overlap', () => {
    const ctx = setup();
    installFixture(ctx.home, 'off@m', bashGate());
    write(path.join(ctx.home, '.claude', 'settings.json'), { enabledPlugins: { 'off@m': false } });
    const r = doctor(ctx);
    assert.doesNotMatch(r.stdout, /off@m/);
  });

  test('hooks declared in project settings are a source too', () => {
    const ctx = setup();
    write(path.join(ctx.project, '.claude', 'settings.json'), { hooks: bashGate() });
    const r = doctor(ctx);
    assert.match(r.stdout, /PreToolUse\/Bash\|Monitor .*project settings/);
  });

  test('other Emberdoor plugins in the registry are not reported against Emberdoor', () => {
    const ctx = setup();
    const manifest = JSON.parse(fs.readFileSync(path.join(CORE, '..', 'emberdoor-growth', '.claude-plugin', 'plugin.json'), 'utf8'));
    installFixture(ctx.home, 'emberdoor-growth@emberdoor', bashGate(), { '.claude-plugin/plugin.json': manifest });
    const r = doctor(ctx);
    assert.doesNotMatch(r.stdout, /emberdoor-growth@emberdoor/);
  });

  test('a plugin of somebody else is reported even when its name starts like ours', () => {
    const ctx = setup();
    installFixture(ctx.home, 'emberdoor-tools@market', bashGate());
    assert.match(doctor(ctx).stdout, /PreToolUse\/Bash(\|Monitor)? .*emberdoor-tools@market/);
  });

  test('no registry at all is measured as zero other plugins, exit 0', () => {
    const r = doctor(setup());
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /ok\s+no hook event overlaps another plugin or settings layer \(0 other plugins read\)/);
  });

  test('an unreadable registry is could-not-measure, exit 2', () => {
    const ctx = setup();
    write(path.join(ctx.home, '.claude', 'plugins', 'installed_plugins.json'), '{"version": 2, "plugins": ');
    const r = doctor(ctx);
    assert.equal(r.status, 2, r.stdout);
    assert.match(r.stdout, /CNM\s+hook coexistence: could-not-measure/);
  });
});

describe('rule files beside Emberdoor', () => {
  const RULE = [
    '# Agents', '', '| Agent | Purpose |', '|---|---|', '| planner | plans |', '| doc-updater | writes docs |', '',
    'Use the **tdd-guide** agent for bugs. Never use `subagent_type: general-purpose`.', '',
  ].join('\n');

  test('names the agents a rule file mentions that are not installed, and still exits 0', () => {
    const ctx = setup();
    write(path.join(ctx.home, '.claude', 'rules', 'common', 'agents.md'), RULE);
    write(path.join(ctx.home, '.claude', 'agents', 'planner.md'), '---\nname: planner\n---\nPlan.\n');
    const r = doctor(ctx);
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /note\s+rule files name agents that are not installed/);
    assert.match(r.stdout, /agents\.md: doc-updater, tdd-guide/);
    assert.doesNotMatch(r.stdout, /: [^\n]*\bplanner\b/);
    assert.doesNotMatch(r.stdout, /general-purpose/, 'a built-in agent type is always installed');
  });

  test('an agent shipped by an installed plugin counts as installed, bare or plugin-qualified', () => {
    const ctx = setup();
    write(path.join(ctx.project, '.claude', 'rules', 'team.md'),
      '| Agent | Use |\n|---|---|\n| code-reviewer | x |\n| `fixture:tdd-guide` | y |\n');
    installFixture(ctx.home, 'fixture@m', {}, {
      'agents/code-reviewer.md': '---\nname: code-reviewer\n---\n',
      'agents/tdd-guide.md': '---\nname: tdd-guide\n---\n',
    });
    const r = doctor(ctx);
    assert.match(r.stdout, /ok\s+1 rule file loads beside Emberdoor; every agent it names is installed/);
  });

  test('Emberdoor\'s own agents count as installed', () => {
    const ctx = setup();
    write(path.join(ctx.project, '.claude', 'rules', 'x.md'), 'Ask the **memory-curator** agent.\n');
    const r = doctor(ctx);
    assert.match(r.stdout, /every agent it names is installed/);
  });

  test('no rule files: ok, and says where it looked', () => {
    const r = doctor(setup());
    assert.match(r.stdout, /ok\s+no rule files found/);
  });
});

describe('shared names (M103, REQ-ECCS-001)', () => {
  const skill = (name) => `---\nname: ${name}\ndescription: x\n---\n`;
  const lines = (r) => r.stdout.split('\n').filter((l) => l.includes('name-collision'));

  test('a user skill named like an Emberdoor skill is one name-collision line, and doctor still exits 0', () => {
    const ctx = setup();
    write(path.join(ctx.home, '.claude', 'skills', 'token-budget', 'SKILL.md'), skill('token-budget'));
    const r = doctor(ctx);
    assert.equal(r.status, 0, r.stdout);
    assert.equal(lines(r).length, 1, r.stdout);
    assert.match(lines(r)[0], /^ note\s+name-collision: "token-budget" is emberdoor-core:token-budget \(skill\) and also something else/);
    assert.match(r.stdout, /your own skill .*token-budget.*SKILL\.md/);
    assert.match(r.stdout, /Use the full name, emberdoor-core:token-budget/);
  });
  test('a command, a project agent and another plugin sharing one name are still one line', () => {
    const ctx = setup();
    write(path.join(ctx.home, '.claude', 'commands', 'memory.md'), 'Do it.');
    write(path.join(ctx.project, '.claude', 'agents', 'm.md'), skill('memory'));
    installFixture(ctx.home, 'other@market', {}, { 'skills/memory/SKILL.md': skill('memory') });
    const r = doctor(ctx);
    assert.equal(lines(r).length, 1, r.stdout);
    assert.match(lines(r)[0], /3 other things/);
    assert.match(r.stdout, /other:memory \(skill\)/);
  });
  test('a plugin list that cannot be read is could-not-measure, and what was found elsewhere is still said', () => {
    const ctx = setup();
    write(path.join(ctx.home, '.claude', 'plugins', 'installed_plugins.json'), '{"version": 2, "plugins": ');
    const r = doctor(ctx);
    assert.equal(r.status, 2, r.stdout);
    assert.match(r.stdout, /CNM\s+name-collision: could-not-measure — .*does not parse/);
    assert.doesNotMatch(r.stdout, /no other installed skill, command or agent/);
    write(path.join(ctx.home, '.claude', 'skills', 'memory', 'SKILL.md'), skill('memory'));
    assert.match(doctor(ctx).stdout, /note\s+name-collision: "memory"/);
  });
  const blind = (ctx, id) => {
    const r = doctor(ctx);
    assert.equal(r.status, 2, r.stdout);
    assert.match(r.stdout, new RegExp(`CNM\\s+name-collision: could-not-measure[^\\n]*${id}`));
    assert.match(r.stdout, new RegExp(`CNM\\s+hook coexistence: could-not-measure[^\\n]*${id}`));
    assert.doesNotMatch(r.stdout, /no other installed skill, command or agent|no hook event overlaps/);
  };
  test('an installed plugin whose folder is missing is could-not-measure, for names and for hooks', () => {
    const ctx = setup();
    fs.rmSync(installFixture(ctx.home, 'gone@market', {}), { recursive: true });
    blind(ctx, 'gone@market');
  });
  test('so is one that may not be opened, itself or the folder above it', { skip: process.getuid?.() === 0 || process.platform === 'win32' }, () => {
    for (const above of [false, true]) {
      const ctx = setup();
      const dir = installFixture(ctx.home, 'shut@market', {}, { 'skills/memory/SKILL.md': skill('memory') });
      const box = tmp('doctor-box-'); fs.renameSync(dir, path.join(box, 'p'));
      const registry = path.join(ctx.home, '.claude', 'plugins', 'installed_plugins.json');
      write(registry, { version: 2, plugins: { 'shut@market': [{ scope: 'user', installPath: path.join(box, 'p') }] } });
      const shut = above ? box : path.join(box, 'p');
      fs.chmodSync(shut, 0);
      try { blind(ctx, 'shut@market'); } finally { fs.chmodSync(shut, 0o755); }
    }
  });
  test('so is a registry record that does not say where the plugin is', () => {
    const ctx = setup();
    write(path.join(ctx.home, '.claude', 'plugins', 'installed_plugins.json'), { version: 2, plugins: { 'lost@market': [{ scope: 'user' }] } });
    blind(ctx, 'lost@market');
  });
  test("somebody else's plugin with the very name of ours is compared", () => {
    const ctx = setup();
    installFixture(ctx.home, 'emberdoor-core@elsewhere', {}, { 'skills/memory/SKILL.md': skill('memory') });
    assert.match(doctor(ctx).stdout, /name-collision: "memory"/);
  });
  test('a plugin of somebody else is compared even when its name starts like ours', () => {
    const ctx = setup();
    installFixture(ctx.home, 'emberdoor-tools@market', {}, { 'skills/memory/SKILL.md': skill('memory') });
    assert.match(doctor(ctx).stdout, /emberdoor-tools:memory \(skill\)/);
  });
  test('the other plugins of Emberdoor are not', () => {
    const ctx = setup();
    const manifest = JSON.parse(fs.readFileSync(path.join(CORE, '..', 'emberdoor-growth', '.claude-plugin', 'plugin.json'), 'utf8'));
    installFixture(ctx.home, 'emberdoor-growth@emberdoor', {}, { '.claude-plugin/plugin.json': manifest, 'skills/memory/SKILL.md': skill('memory') });
    assert.match(doctor(ctx).stdout, /no other installed skill, command or agent/);
  });
  test('folders that a manifest declares are read too, and one that cannot be read is could-not-measure', () => {
    const ctx = setup();
    installFixture(ctx.home, 'moved@market', {}, {
      '.claude-plugin/plugin.json': { name: 'moved', version: '1.0.0', skills: './abilities', commands: ['./cmd/token-budget.md'] },
      'abilities/memory/SKILL.md': skill('memory'), 'cmd/token-budget.md': 'Do it.',
    });
    const r = doctor(ctx);
    assert.equal(lines(r).length, 2, r.stdout);
    installFixture(ctx.home, 'moved@market', {}, { '.claude-plugin/plugin.json': { name: 'moved', version: '1.0.0', skills: './nowhere' } });
    const blind = doctor(ctx);
    assert.equal(blind.status, 2, blind.stdout);
    assert.match(blind.stdout, /CNM\s+name-collision: could-not-measure[^\n]*moved@market/);
  });
  test('a name is read from the front matter only, not from the text', () => {
    const ctx = setup();
    write(path.join(ctx.home, '.claude', 'commands', 'deploy.md'), '# Deploy\n\nname: memory\n');
    write(path.join(ctx.home, '.claude', 'commands', 'ship.md'), '---\ndescription: x\n---\n\nname: memory\n');
    write(path.join(ctx.home, '.claude', 'agents', 'a.md'), 'Text.\nname: memory-curator\n');
    assert.equal(lines(doctor(ctx)).length, 0);
  });
  test('with nothing in common the line is ok and says what was not compared', () => {
    const ctx = setup();
    write(path.join(ctx.home, '.claude', 'skills', 'my-own', 'SKILL.md'), skill('my-own'));
    const r = doctor(ctx);
    assert.equal(lines(r).length, 0);
    assert.match(r.stdout, /ok\s+no other installed skill, command or agent has the name of an Emberdoor one \(built-in commands are not compared\)/);
  });
});
