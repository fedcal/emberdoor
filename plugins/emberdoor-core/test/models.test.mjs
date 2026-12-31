/**
 * Tests for the model registry (data/models.json), the class map (data/agent-classes.json) and
 * `emberdoor models audit` (ROADMAP M68). Every audit test runs the real CLI as a subprocess against
 * a temporary agents directory and registry, never against this working copy's own agents.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  loadRegistry, auditModels, parseAgent, hasJustification, resolveModel, statusOn, acceptedModelAliases, REGISTRY_FILE, CLASSES_FILE,
} from '../lib/models.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(HERE, '..', 'bin', 'emberdoor.mjs');
const REPO = path.join(HERE, '..', '..', '..');
const TODAY = '2026-11-30';
const registry = JSON.parse(fs.readFileSync(REGISTRY_FILE, 'utf8'));
const classesFile = JSON.parse(fs.readFileSync(CLASSES_FILE, 'utf8'));

const temps = [];
function tmp() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-models-'));
  temps.push(d);
  return d;
}
after(() => { for (const d of temps) fs.rmSync(d, { recursive: true, force: true }); });

function agentSource(name, model, effort, body = 'Body.') {
  return `---\nname: ${name}\ndescription: test agent\nmodel: ${model}\neffort: ${effort}\n---\n${body}\n`;
}
/** A project with agents, a classes file, and optionally a registry override. Returns paths. */
function fixture({ agents, classes, reg = registry, settings } = {}) {
  const dir = tmp();
  const agentsDir = path.join(dir, 'agents');
  fs.mkdirSync(agentsDir);
  for (const [name, [model, effort, body]] of Object.entries(agents)) fs.writeFileSync(path.join(agentsDir, `${name}.md`), agentSource(name, model, effort, body));
  const cls = { classes: classesFile.classes, agents: classes };
  fs.writeFileSync(path.join(dir, 'classes.json'), JSON.stringify(cls));
  if (typeof reg === 'string') fs.writeFileSync(path.join(dir, 'registry.json'), reg);
  else fs.writeFileSync(path.join(dir, 'registry.json'), JSON.stringify(reg));
  if (settings) {
    fs.mkdirSync(path.join(dir, '.claude'));
    fs.writeFileSync(path.join(dir, '.claude', 'settings.json'), JSON.stringify(settings));
  }
  return { dir, agentsDir, registry: path.join(dir, 'registry.json'), classes: path.join(dir, 'classes.json') };
}
function audit(fx, extra = []) {
  const r = spawnSync(process.execPath, [CLI, 'models', 'audit', '--agents', fx.agentsDir, '--registry', fx.registry, '--classes', fx.classes, '--today', TODAY, ...extra], {
    encoding: 'utf8', env: { ...process.env, EMBERDOOR_PROJECT_DIR: fx.dir }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  return { code: r.status, out: r.stdout + r.stderr };
}

describe('registry file', () => {
  test('every model and alias entry carries source and checkedOn; every model carries expires', () => {
    for (const m of registry.models) {
      assert.ok(m.source, `${m.id} source`);
      assert.match(m.checkedOn, /^\d{4}-\d{2}-\d{2}$/, `${m.id} checkedOn`);
      assert.match(m.expires, /^\d{4}-\d{2}-\d{2}$/, `${m.id} expires`);
    }
    for (const [k, a] of Object.entries(registry.aliases)) {
      if (k.startsWith('_')) continue;
      assert.ok(a.source, `${k} source`);
      assert.match(a.checkedOn, /^\d{4}-\d{2}-\d{2}$/);
    }
  });

  test('holds no price, cost or free-text capability key anywhere', () => {
    const bad = /price|cost|permtok|capabilit|bestat|faster/i;
    const walk = (o, trail) => {
      if (Array.isArray(o)) return o.forEach((v, i) => walk(v, `${trail}[${i}]`));
      if (o && typeof o === 'object') {
        for (const [k, v] of Object.entries(o)) {
          if (k !== '_README') assert.doesNotMatch(k, bad, `${trail}.${k}`);
          walk(v, `${trail}.${k}`);
        }
      }
    };
    walk(registry, '$');
  });

  test('every alias that resolves points at a model in the registry', () => {
    for (const [k, a] of Object.entries(registry.aliases)) {
      if (k.startsWith('_') || !a.resolvesTo) continue;
      assert.ok(registry.models.some((m) => m.id === a.resolvesTo), `${k} -> ${a.resolvesTo}`);
    }
  });

  test('accepted aliases derive from the registry and keep the four routing aliases', () => {
    const names = acceptedModelAliases(registry);
    for (const n of ['sonnet', 'opus', 'haiku', 'fable', 'inherit']) assert.ok(names.includes(n), n);
  });

  test('statusOn: a retirement date in the past wins over a stale status field', () => {
    const e = { id: 'claude-x-1', status: 'deprecated', retires: '2026-11-30' };
    assert.equal(statusOn(e, '2026-11-29'), 'deprecated');
    assert.equal(statusOn(e, '2026-11-30'), 'retired');
  });

  test('the registry itself holds no status that its own dates contradict on the day it was checked', () => {
    for (const m of registry.models) assert.equal(statusOn(m, registry.checkedOn), m.status, m.id);
  });

  test('a retired model that an alias still reaches on one provider says so', () => {
    const e = registry.models.find((m) => m.id === 'claude-sonnet-4-5-20250929');
    assert.equal(e.status, 'retired');
    assert.match(e.caveats.join(' '), /bedrock-runtime/);
    assert.match(registry.aliases.sonnet.caveat, /claude-sonnet-4-5-20250929/);
  });

  test('an alias that moved to 5.6 states its minimum Claude Code version and its exceptions', () => {
    for (const k of ['opus', 'sonnet']) {
      const a = registry.aliases[k];
      assert.equal(a.minClaudeCode, '2.1.354', k);
      assert.match(a.caveat, /Claude Code before 2\.1\.354/, k);
      for (const w of ['Bedrock', 'gateway', 'Enterprise']) assert.ok(a.caveat.includes(w), `${k} ${w}`);
    }
  });

  test('the superseded 5.5 models are legacy and hold no alias', () => {
    for (const id of ['claude-opus-5-5', 'claude-sonnet-5-5']) {
      const m = registry.models.find((x) => x.id === id);
      assert.equal(m.status, 'legacy', id);
      assert.equal(m.claudeCodeAlias, null, id);
    }
  });

  test('both 5.6 models default to medium effort on the API and in Claude Code', () => {
    for (const id of ['claude-opus-5-6', 'claude-sonnet-5-6']) {
      const m = registry.models.find((x) => x.id === id);
      assert.deepEqual([m.effortDefaultApi, m.effortDefaultClaudeCode], ['medium', 'medium'], id);
    }
  });

  test('resolveModel: alias, pinned, alias-id, inherit and unknown', () => {
    assert.equal(resolveModel(registry, 'opus').entry.id, 'claude-opus-5-6');
    assert.equal(resolveModel(registry, 'sonnet').entry.id, 'claude-sonnet-5-6');
    assert.equal(resolveModel(registry, 'best').entry.id, 'claude-opus-5-6');
    assert.equal(resolveModel(registry, 'claude-haiku-4-5').entry.id, 'claude-haiku-4-5-20251001');
    assert.equal(resolveModel(registry, 'claude-opus-5-5').kind, 'pinned');
    assert.equal(resolveModel(registry, 'inherit').kind, 'inherit');
    assert.equal(resolveModel(registry, 'claude-nope-9').kind, 'unknown');
  });

  test('loadRegistry: expired registry is an error, not a pass', () => {
    assert.match(loadRegistry(REGISTRY_FILE, '2099-01-01').error, /expired/);
  });
});

describe('agent parsing and justification', () => {
  test('parses CRLF and BOM frontmatter', () => {
    const a = parseAgent('\uFEFF---\r\nname: x\r\nmodel: opus\r\neffort: high\r\n---\r\nbody\r\n', 'x.md');
    assert.equal(a.model, 'opus');
    assert.equal(a.effort, 'high');
  });
  test('justification must name the declared values and cite AUTHORING', () => {
    const mk = (body) => ({ model: 'sonnet', effort: 'medium', body });
    assert.equal(hasJustification(mk('`sonnet`/`medium` is deliberate (AUTHORING §2): arithmetic.')), true);
    assert.equal(hasJustification(mk('`model: sonnet` / `effort: medium` per AUTHORING.md §2: drafting.')), true);
    assert.equal(hasJustification(mk('`opus` / `high` per AUTHORING.md §2: stale.')), false);
    assert.equal(hasJustification(mk('Return ≤ 300 tokens (AUTHORING.md §2 context firewall).')), false);
  });
});

describe('emberdoor models audit', () => {
  const ok = { a: ['sonnet', 'medium'], b: ['opus', 'high'], c: ['haiku', 'low'], v: ['opus', 'xhigh'] };
  const okClasses = { a: 'implementation', b: 'architecture', c: 'extraction', v: 'adversarial-verification' };

  test('unmodified fixture with a complete registry exits 0', () => {
    const r = audit(fixture({ agents: ok, classes: okClasses }));
    assert.equal(r.code, 0, r.out);
  });

  test('adversarial-verification agent declared haiku/low exits 1', () => {
    const r = audit(fixture({ agents: { v: ['haiku', 'low'] }, classes: { v: 'adversarial-verification' } }));
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /adversarial/);
  });

  test('a pinned id whose retirement date is in the past exits 1', () => {
    const r = audit(fixture({ agents: { a: ['claude-sonnet-4-5-20250929', 'medium'] }, classes: { a: 'implementation' } }));
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /retired on 2026-11-30/);
  });

  test('a deprecated pinned id that has not retired is a note, not a failure', () => {
    const r = audit(fixture({ agents: { b: ['claude-opus-4-5-20251101', 'high'] }, classes: { b: 'architecture' } }));
    assert.match(r.out, /deprecated, retires 2027-01-22/);
    assert.equal(r.code, 1, 'opus-4-5 has no effort support in the registry, so the effort is flagged');
  });

  test('a pinned id missing from the registry exits 1', () => {
    const r = audit(fixture({ agents: { a: ['claude-sonnet-9-9', 'medium'] }, classes: { a: 'implementation' } }));
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /not in the registry/);
  });

  test('missing, unparseable and expired registries exit 2', () => {
    const base = { agents: ok, classes: okClasses };
    assert.equal(audit(fixture({ ...base, reg: '{ not json' })).code, 2);
    assert.equal(audit(fixture({ ...base, reg: { ...registry, expires: '2026-01-01' } })).code, 2);
    const fx = fixture(base);
    fs.rmSync(fx.registry);
    assert.equal(audit(fx).code, 2);
  });

  test('an agent with no class entry is could-not-measure and exits 2', () => {
    const r = audit(fixture({ agents: { a: ['sonnet', 'medium'], z: ['sonnet', 'medium'] }, classes: { a: 'implementation' } }));
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /z: has no entry/);
  });

  test('a failure outranks could-not-measure', () => {
    const r = audit(fixture({ agents: { a: ['opus', 'low'], z: ['sonnet', 'medium'] }, classes: { a: 'implementation' } }));
    assert.equal(r.code, 1, r.out);
  });

  test('no agent files exits 2', () => {
    assert.equal(audit(fixture({ agents: {}, classes: {} })).code, 2);
  });

  test('a class mismatch without justification exits 1; with a justification it is listed and clean', () => {
    assert.equal(audit(fixture({ agents: { a: ['opus', 'high'] }, classes: { a: 'implementation' } })).code, 1);
    const r = audit(fixture({ agents: { a: ['opus', 'high', '`opus` / `high` per AUTHORING.md §2: final synthesis.'] }, classes: { a: 'implementation' } }));
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /justified a:/);
  });

  test('an effort the model does not accept exits 1', () => {
    const r = audit(fixture({ agents: { a: ['claude-sonnet-4-6', 'xhigh'] }, classes: { a: 'implementation' } }));
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /does not accept effort "xhigh"/);
  });

  test('an invalid effort value exits 1', () => {
    assert.equal(audit(fixture({ agents: { a: ['sonnet', 'ultra'] }, classes: { a: 'implementation' } })).code, 1);
  });

  test('effort max in frontmatter is accepted with a note; max as effortLevel setting exits 1', () => {
    const fx = fixture({ agents: { b: ['opus', 'max', '`opus` / `max` per AUTHORING.md §2: test.'] }, classes: { b: 'architecture' } });
    const r = audit(fx);
    assert.match(r.out, /valid in agent frontmatter/);
    const bad = fixture({ agents: ok, classes: okClasses, settings: { effortLevel: 'max' } });
    const r2 = spawnSync(process.execPath, [CLI, 'models', 'audit', '--agents', bad.agentsDir, '--registry', bad.registry, '--classes', bad.classes, '--today', TODAY], {
      encoding: 'utf8', env: { ...process.env, EMBERDOOR_PROJECT_DIR: bad.dir }, stdio: ['ignore', 'pipe', 'pipe'],
    });
    assert.equal(r2.status, 1, r2.stdout);
    assert.match(r2.stdout, /effortLevel "max"/);
  });

  test('fable is opt-in: unjustified exits 1, justified is clean', () => {
    assert.equal(audit(fixture({ agents: { b: ['fable', 'high'] }, classes: { b: 'architecture' } })).code, 1);
    const r = audit(fixture({ agents: { b: ['fable', 'high', '`fable` / `high` per AUTHORING.md §2: eval run 12.'] }, classes: { b: 'architecture' } }));
    assert.match(r.out, /justified b:/);
  });

  test('inherit is refused for adversarial verification and noted elsewhere', () => {
    assert.equal(audit(fixture({ agents: { v: ['inherit', 'xhigh'] }, classes: { v: 'adversarial-verification' } })).code, 1);
    const r = audit(fixture({ agents: { a: ['inherit', 'medium'] }, classes: { a: 'implementation' } }));
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /declares "inherit"/);
  });

  test('--json prints the structured result', () => {
    const r = audit(fixture({ agents: ok, classes: okClasses }), ['--json']);
    const j = JSON.parse(r.out);
    assert.equal(j.schema, 'check-result.v1');
    assert.equal(j.exitCode, 0);
    assert.equal(j.status, 'pass');
    assert.match(j.evidence[1].ref, /^4 agent\(s\)/);
  });

  test('the unmodified repository audits clean', () => {
    const r = spawnSync(process.execPath, [CLI, 'models', 'audit'], { encoding: 'utf8', env: { ...process.env, EMBERDOOR_PROJECT_DIR: REPO }, stdio: ['ignore', 'pipe', 'pipe'] });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  });

  test('every shipped agent has a class entry', () => {
    const names = [];
    for (const p of fs.readdirSync(path.join(REPO, 'plugins'))) {
      const d = path.join(REPO, 'plugins', p, 'agents');
      if (fs.existsSync(d)) names.push(...fs.readdirSync(d).filter((f) => f.endsWith('.md')).map((f) => f.replace(/\.md$/, '')));
    }
    const missing = names.filter((n) => !(n in classesFile.agents));
    assert.deepEqual(missing, []);
  });

  test('auditModels is pure: same input, same result', () => {
    const agents = [parseAgent(agentSource('a', 'sonnet', 'medium'))];
    const args = { registry, classes: { classes: classesFile.classes, agents: { a: 'implementation' } }, agents, today: TODAY };
    assert.deepEqual(auditModels(args), auditModels(args));
  });
});
