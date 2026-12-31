/**
 * lib/names.mjs: the product's names in one place, and what follows from having two of them for
 * permission rules, connector classes and token budgets.
 *
 * NOW is the name this tree ships under and OTHER is the other one. Nothing here spells either, so
 * the same tests hold before and after the rename.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';
import {
  PRODUCT_NAMES, MARKETPLACE_ID, ownPlugin, isOwnPluginKey, pluginAliases, toolAliases, idAliases, profileConfig,
} from '../lib/names.mjs';
import { resolveProjectRoot } from '../lib/emberdoor.mjs';
import { profilesDirs, profilesOverrideIgnored } from '../lib/profiles-dir.mjs';
import { classifyLine } from '../lib/gates-report.mjs';
import { currentProduct } from '../lib/own-entries.mjs';
import { matchRenamedRule, permissionRules, settingsFiles, managedSettingsDirs } from '../lib/renamed-rules.mjs';
import { classifyTool, compileToolClasses, loadOutwardTools } from '../lib/outward-tools.mjs';
import { budgetWarnings } from '../lib/token-budgets.mjs';
import { hookResult } from './hook-wire.mjs';
import { SUPPORTED_AI_AGENT } from './runtime-fixture.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOOK = path.join(CORE, 'hooks', 'connector-gate.mjs');
const NOW = currentProduct(CORE);
const OTHER = PRODUCT_NAMES.find((n) => n !== NOW);
const tool = (name, t = 'memory_write') => `mcp__plugin_${name}-core_${name}__${t}`;
const local = (name, t = 'memory_write') => `mcp__${name}__${t}`;

const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'names-')); dirs.push(d); return d; };
const put = (file, data) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data));
};

describe('the names', () => {
  test('there are two, and the shipped one is among them', () => {
    assert.equal(PRODUCT_NAMES.length, 2);
    assert.ok(PRODUCT_NAMES.includes(NOW) && OTHER);
  });

  test('a plugin is ours under both names, and only then', () => {
    for (const n of PRODUCT_NAMES) {
      assert.equal(ownPlugin(`${n}-core`), 'core');
      assert.equal(ownPlugin(n), '');
      assert.equal(isOwnPluginKey(`${n}-dev@${MARKETPLACE_ID}`), true);
      assert.equal(isOwnPluginKey(`${n}-dev@someone-else`), false);
      assert.equal(ownPlugin(`my-${n}-core`), null);
      assert.equal(ownPlugin(`${n}rs`), null);
    }
    assert.deepEqual(pluginAliases(`${NOW}-dev`), [`${OTHER}-dev`]);
    assert.deepEqual(pluginAliases('acme-dev'), []);
  });

  test('a tool of ours has one other spelling; a tool of anybody else has none', () => {
    assert.deepEqual(toolAliases(tool(NOW)), [tool(OTHER)]);
    assert.deepEqual(toolAliases(local(NOW)), [local(OTHER)]);
    for (const t of ['mcp__acme__send', `mcp__my_${NOW}__x`, `mcp__${NOW}rs__x`, `mcp__plugin_acme_${NOW}__x`, `mcp__plugin_${NOW}-core_acme__x`, 'Bash', '', null]) {
      assert.deepEqual(toolAliases(t), [], String(t));
    }
  });

  test('an identifier is renamed only where the name stands alone', () => {
    assert.deepEqual(idAliases(`${NOW}-core:${NOW}-audit-sweep`), [`${OTHER}-core:${OTHER}-audit-sweep`]);
    assert.deepEqual(idAliases('wave-1'), []);
    assert.deepEqual(idAliases(`${NOW}rs`), []);
  });

  test('the copy in the business plugin is byte-identical', () => {
    const sibling = path.join(CORE, '..', `${NOW}-business`, 'hooks', 'names.mjs');
    assert.equal(fs.readFileSync(sibling, 'utf8'), fs.readFileSync(path.join(CORE, 'lib', 'names.mjs'), 'utf8'));
  });
});

describe('permission rules that name the other product name', () => {
  const match = (rules, name = tool(NOW), input = {}) => matchRenamedRule(name, input, { deny: [], ask: [], ...rules });

  test('deny works for the exact tool, the whole server and every documented glob', () => {
    const p = `mcp__plugin_${OTHER}-core_${OTHER}`;
    for (const rule of [tool(OTHER), p, `${p}__*`, `${p}__memory_*`, `mcp__plugin_${OTHER}*`, tool(OTHER).toUpperCase().replace('MCP__', 'mcp__')]) {
      assert.deepEqual(match({ deny: [rule] }), { decision: 'deny', rule }, rule);
    }
  });

  test('the server a project declares itself is covered in the same form', () => {
    assert.equal(match({ deny: [`mcp__${OTHER}__*`] }, local(NOW)).decision, 'deny');
    assert.equal(match({ ask: [`mcp__${OTHER}`] }, local(NOW)).decision, 'ask');
    assert.equal(match({ deny: [`mcp__${OTHER}__*`] }, tool(NOW)), null, 'the two forms were never the same rule');
  });

  test('deny wins over ask', () => {
    assert.equal(match({ ask: [tool(OTHER)], deny: [tool(OTHER)] }).decision, 'deny');
  });

  test('says nothing about another tool, an allow rule, a rule that still matches, or a foreign tool', () => {
    assert.equal(match({ deny: [tool(OTHER, 'memory_search')] }), null);
    assert.equal(match({ allow: [tool(OTHER)] }), null);
    assert.equal(match({ deny: [tool(NOW), 'mcp__*', '*'] }), null, 'Claude Code applies these itself');
    assert.equal(match({ deny: ['mcp__acme__send'] }, 'mcp__acme__send'), null);
    assert.equal(match({ deny: [null, 7, '', '(', `${tool(OTHER)}(`] }), null);
  });

  test('a rule on a parameter follows the documented matching', () => {
    const rule = (spec) => ({ deny: [`${tool(OTHER)}(${spec})`] });
    const hit = (spec, input) => match(rule(spec), tool(NOW), input) !== null;
    assert.equal(hit('type:decision', { type: 'decision' }), true);
    assert.equal(hit('Type : DECI*', { type: 'decision' }), true, 'letter case and spaces round the colon are ignored');
    assert.equal(hit('type:decision', { type: 'risk' }), false);
    assert.equal(hit('type:*', {}), false, 'an omitted parameter never matches');
    assert.equal(hit('tags:b', { tags: ['a', 'b'] }), true);
    assert.equal(hit('tags:z', { tags: ['a', { x: 1 }] }), true, 'an object matches whatever the value');
    assert.equal(hit('n:3', { n: 3 }), true);
    assert.equal(match({ deny: [`mcp__plugin_${OTHER}-core_${OTHER}__*(type:x)`] }, tool(NOW), { type: 'x' }), null, 'Claude Code skips a parameter rule on a pattern');
  });

  test('a pattern full of stars stays fast', () => {
    const started = process.hrtime.bigint();
    match({ deny: [`mcp__plugin_${OTHER}${'*a'.repeat(60)}`] }, tool(NOW, 'a'.repeat(100)));
    assert.ok(Number(process.hrtime.bigint() - started) / 1e6 < 200);
  });
});

describe('where the rules come from', () => {
  test('user, project, local, managed and the drop-in folder are all read', () => {
    const [home, root, managed] = [tmp(), tmp(), tmp()];
    fs.mkdirSync(path.join(root, '.git'));
    fs.mkdirSync(path.join(root, 'packages', 'a'), { recursive: true });
    put(path.join(home, 'settings.json'), { permissions: { deny: ['user'] } });
    put(path.join(root, '.claude', 'settings.json'), { permissions: { deny: ['project'], ask: ['project-ask'] } });
    put(path.join(root, '.claude', 'settings.local.json'), `\uFEFF${JSON.stringify({ permissions: { deny: ['local'] } })}`);
    put(path.join(managed, 'managed-settings.json'), { permissions: { deny: ['managed'] } });
    put(path.join(managed, 'managed-settings.d', '10-team.json'), { permissions: { ask: ['drop-in'] } });
    const files = settingsFiles({ cwd: path.join(root, 'packages', 'a'), configDirs: [home], managedDirs: [managed] });
    const rules = permissionRules(files);
    assert.deepEqual([...rules.deny].sort(), ['local', 'managed', 'project', 'user']);
    assert.deepEqual([...rules.ask].sort(), ['drop-in', 'project-ask']);
  });

  test('a linked worktree also reads the local file of its main checkout', () => {
    const [home, main, tree] = [tmp(), tmp(), tmp()];
    fs.mkdirSync(path.join(main, '.git', 'worktrees', 'w'), { recursive: true });
    fs.writeFileSync(path.join(main, '.git', 'worktrees', 'w', 'commondir'), '../..\n');
    fs.writeFileSync(path.join(tree, '.git'), `gitdir: ${path.join(main, '.git', 'worktrees', 'w')}\n`);
    put(path.join(main, '.claude', 'settings.local.json'), { permissions: { deny: ['from-main'] } });
    const rules = permissionRules(settingsFiles({ cwd: tree, configDirs: [home], managedDirs: [] }));
    assert.deepEqual(rules.deny, ['from-main']);
  });

  test('a missing, broken or oddly shaped file gives no rule and no crash', () => {
    const home = tmp();
    put(path.join(home, 'settings.json'), '{ not json');
    assert.deepEqual(permissionRules([path.join(home, 'settings.json'), path.join(home, 'absent.json')]), { deny: [], ask: [] });
    put(path.join(home, 'settings.json'), { permissions: { deny: 'x', ask: { a: 1 } } });
    assert.deepEqual(permissionRules([path.join(home, 'settings.json')]), { deny: [], ask: [] });
  });

  test('the managed folder is the documented one on each system', () => {
    assert.deepEqual(managedSettingsDirs('darwin'), ['/Library/Application Support/ClaudeCode']);
    assert.ok(managedSettingsDirs('linux').includes('/etc/claude-code'));
    assert.deepEqual(managedSettingsDirs('win32'), ['C:\\Program Files\\ClaudeCode']);
  });
});

describe('the gate applies them', () => {
  function run({ user = {}, project = {}, cfg = null, name = tool(NOW), input = {}, init = true } = {}) {
    const [home, root] = [tmp(), tmp()];
    fs.mkdirSync(path.join(root, '.git'));
    if (init) fs.mkdirSync(path.join(root, '.emberdoor'));
    if (cfg) put(path.join(root, '.emberdoor', 'config.json'), cfg);
    put(path.join(home, 'settings.json'), { permissions: user });
    put(path.join(root, '.claude', 'settings.json'), { permissions: project });
    const env = { ...process.env, CLAUDE_CONFIG_DIR: home };
    delete env.CLAUDE_PROJECT_DIR;
    delete env.EMBERDOOR_PROJECT_DIR;
    const r = spawnSync('node', [HOOK], {
      cwd: root, env, encoding: 'utf8',
      input: JSON.stringify({ cwd: root, hook_event_name: 'PreToolUse', tool_name: name, tool_input: { secret: 'NEVER-ECHO', ...input } }),
    });
    assert.ok(!`${r.stdout}${r.stderr}`.includes('NEVER-ECHO'), 'tool_input leaked');
    return hookResult(r, 'connector-gate')?.hookSpecificOutput?.permissionDecision ?? null;
  }

  test('without such a rule our own tool gets no opinion', () => assert.equal(run(), null));
  test('deny from the user file', () => assert.equal(run({ user: { deny: [tool(OTHER)] } }), 'deny'));
  test('ask from the project file', () => assert.equal(run({ project: { ask: [`mcp__plugin_${OTHER}-core_${OTHER}__*`] } }), 'ask'));
  test('an allow rule never becomes an answer', () => assert.equal(run({ user: { allow: [tool(OTHER)] } }), null));
  test('it holds in a project that was never initialised', () => assert.equal(run({ init: false, user: { deny: [tool(OTHER)] } }), 'deny'));
  test('it holds when the gates of the project are off: the rule is the person\'s, not ours', () => {
    assert.equal(run({ cfg: { enforcement: 'off' }, user: { deny: [tool(OTHER)] } }), 'deny');
    assert.equal(run({ cfg: { connectors: { gate: false } }, user: { ask: [tool(OTHER)] } }), 'ask');
  });
  test('an ask does not hide a stricter answer of the gate', () => {
    const cfg = { scale: 'enterprise', connectors: { toolClasses: { irreversible: [`^${tool(NOW)}$`] } } };
    assert.equal(run({ cfg, user: { ask: [tool(OTHER)] } }), 'deny');
  });
});

describe('session start tells the person', () => {
  function start(deny) {
    const [home, root] = [tmp(), tmp()];
    fs.mkdirSync(path.join(root, '.git'));
    fs.mkdirSync(path.join(root, '.emberdoor'));
    put(path.join(home, 'settings.json'), { permissions: { deny } });
    const env = { ...process.env, CLAUDE_CONFIG_DIR: home, AI_AGENT: SUPPORTED_AI_AGENT };
    delete env.CLAUDE_PROJECT_DIR;
    delete env.EMBERDOOR_PROJECT_DIR;
    const r = spawnSync('node', [path.join(CORE, 'hooks', 'session-start.mjs')], {
      cwd: root, env, encoding: 'utf8', input: JSON.stringify({ cwd: root, hook_event_name: 'SessionStart', session_id: 's1', source: 'startup' }),
    });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  }

  test('how many rules still use the other name, and which command shows them', () => {
    const out = start([tool(OTHER), `Skill(${OTHER}-dev:*)`, 'Bash(rm *)']);
    assert.match(out.systemMessage, /2 .*rule/);
    assert.match(out.systemMessage, /migrate/);
    assert.match(out.hookSpecificOutput.additionalContext, /2 .*rule/);
  });

  test('nothing when every such rule has its twin', () => {
    assert.equal(start([tool(OTHER), tool(NOW)]).systemMessage, undefined);
  });
});

describe('connector classes written under the other name', () => {
  const { table } = loadOutwardTools(path.join(CORE, 'data', 'outward-tools.json'));
  const cls = (toolClasses, name = tool(NOW)) => classifyTool(name, table, compileToolClasses(toolClasses)).class;

  test('a stricter class still applies', () => {
    assert.equal(cls({}), 'local');
    assert.equal(cls({ irreversible: [`^${tool(OTHER)}$`] }), 'irreversible');
    assert.equal(cls({ outward: [`^mcp__${OTHER}__memory_`] }, local(NOW)), 'outward');
  });

  test('the stricter of the two names wins', () => {
    assert.equal(cls({ read: [`^${tool(NOW)}$`], irreversible: [`^${tool(OTHER)}$`] }), 'irreversible');
    assert.equal(cls({ read: [`^${tool(OTHER)}$`], outward: [`^${tool(NOW)}$`] }), 'outward');
  });

  test('an exemption is never carried over to the other name', () => {
    assert.equal(classifyTool(tool(NOW), null, compileToolClasses({ read: [`^${tool(OTHER)}$`] })).class, 'outward');
  });

  test('a pattern that spares our tools by their present name keeps sparing them', () => {
    assert.equal(cls({ irreversible: [`^mcp__(?!plugin_${NOW}-core_)`] }), 'local');
  });

  test('a tool of anybody else is classified as before', () => {
    assert.equal(cls({ irreversible: [`${OTHER}`] }, 'mcp__acme__get_message'), 'read');
  });
});

describe('settings a person wrote under any name', () => {
  const upper = (n) => n.toUpperCase();

  test('the project variable pins the root under every name, the newest first', () => {
    const [older, newer] = PRODUCT_NAMES;
    for (const n of PRODUCT_NAMES) {
      assert.equal(resolveProjectRoot({ env: { [`${upper(n)}_PROJECT_DIR`]: '/pinned' }, cwd: '/' }), path.resolve('/pinned'), n);
    }
    const both = { [`${upper(older)}_PROJECT_DIR`]: '/old', [`${upper(newer)}_PROJECT_DIR`]: '/new' };
    assert.equal(resolveProjectRoot({ env: both, cwd: '/' }), path.resolve('/new'));
  });

  test('the profiles variable is refused in an initialised project under every name', () => {
    for (const n of PRODUCT_NAMES) {
      const env = { [`${upper(n)}_PROFILES_DIR`]: '/evil' };
      assert.ok(!profilesDirs({ initialised: true, env, coreRoot: CORE }).includes(path.resolve('/evil')), n);
      assert.equal(profilesOverrideIgnored({ initialised: true, env }), true, 'and the CLI says so');
      assert.deepEqual(profilesDirs({ initialised: false, env, coreRoot: CORE }), [path.resolve('/evil')]);
    }
  });

  test('a profile written under any name keeps its settings', () => {
    for (const n of PRODUCT_NAMES) assert.deepEqual(profileConfig({ [`${n}Config`]: { verifyOnStop: true } }), { verifyOnStop: true });
    const [older, newer] = PRODUCT_NAMES;
    assert.deepEqual(profileConfig({ [`${newer}Config`]: { a: 1 }, [`${older}Config`]: { a: 2, b: 3 } }), { a: 1, b: 3 });
    assert.equal(profileConfig({}), null);
    assert.equal(profileConfig(null), null);
  });

  test('a gate event logged under the other name counts under the present id', () => {
    const line = (n) => JSON.stringify({ kind: 'gate_blocked', gate: `${n}-config-write` });
    assert.equal(classifyLine(line(OTHER)).rule, `${NOW}-config-write`);
    assert.deepEqual(classifyLine(line(OTHER)), classifyLine(line(NOW)));
  });
});

describe('token budgets written under the other name', () => {
  const row = (n) => ({ input: n, output: 0, cacheRead: 0, cacheCreation: 0 });
  const wf = (tokens) => ({ tokens, mode: 'warn', scope: 'workflow' });
  const summary = (byWorkflow) => ({ byWorkflow, byWave: {} });

  test('usage recorded under the present name counts', () => {
    const out = budgetWarnings({ [`${OTHER}-audit`]: wf(10) }, summary({ [`${NOW}-audit`]: row(11) }));
    assert.deepEqual(out, [{ budget: `${OTHER}-audit`, scope: 'workflow', used: 11, limit: 10, basis: 'measured' }]);
  });

  test('usage under both names is added up', () => {
    const out = budgetWarnings({ [`${NOW}-audit`]: wf(10) }, summary({ [`${NOW}-audit`]: row(6), [`${OTHER}-audit`]: row(6) }));
    assert.equal(out[0].used, 12);
  });

  test('with both keys present the lower limit wins, once', () => {
    for (const [a, b] of [[NOW, OTHER], [OTHER, NOW]]) {
      const out = budgetWarnings({ [`${a}-audit`]: wf(5), [`${b}-audit`]: wf(50) }, summary({ [`${NOW}-audit`]: row(20) }));
      assert.equal(out.length, 1);
      assert.equal(out[0].limit, 5);
    }
  });

  test('a wave and a workflow of the same name stay two budgets', () => {
    const budgets = { [`${NOW}-x`]: wf(5), [`${OTHER}-x`]: { tokens: 1, mode: 'warn', scope: 'wave' } };
    const out = budgetWarnings(budgets, { byWorkflow: { [`${NOW}-x`]: row(9) }, byWave: { [`${NOW}-x`]: row(9) } });
    assert.deepEqual(out.map((w) => [w.scope, w.limit]), [['workflow', 5], ['wave', 1]]);
  });

  test('with nothing measured the estimate is taken over both names', () => {
    const est = (name) => (name === `${OTHER}-w` ? 7 : 4);
    const out = budgetWarnings({ [`${NOW}-w`]: { tokens: 10, mode: 'warn', scope: 'wave' } }, { byWorkflow: {}, byWave: {} }, est);
    assert.deepEqual([out[0].used, out[0].basis], [11, 'estimated']);
  });
});
