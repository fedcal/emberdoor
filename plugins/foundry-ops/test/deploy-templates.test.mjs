/**
 * The deployment templates are copied into other people's repositories, so their promises are
 * tested here (issue #302): a waiting deployment is not replaced, provenance that was not checked
 * is never reported as verified, and an approval GitHub does not enforce is not implied.
 *
 * The YAML is read with the kernel's restricted parser. It refuses flow collections and block
 * scalars, so `lower()` rewrites those two into the subset it accepts first; anything it still
 * cannot read fails the test.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, writeFileSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseYaml } from '../../foundry-core/lib/parse/yaml.mjs';

const OPS = fileURLToPath(new URL('..', import.meta.url));
const REFS = 'skills/scaffold-pipeline/references';
const DEPLOY = `${REFS}/reusable-deploy.yml`;
const RELEASE = `${REFS}/container-service.yml`;
const read = (path) => readFileSync(join(OPS, path), 'utf8');

/* ---------------------------------------------------------------- reading the templates */

function splitFlow(body) {
  const parts = [];
  let depth = 0;
  let quote = null;
  let current = '';
  for (const c of body) {
    if (quote) quote = c === quote ? null : quote;
    else if (c === '"' || c === "'") quote = c;
    else if (c === '{' || c === '[') depth += 1;
    else if (c === '}' || c === ']') depth -= 1;
    else if (c === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
      continue;
    }
    current += c;
  }
  return [...parts, current.trim()].filter(Boolean);
}

function lower(yaml) {
  const lines = yaml.split(/\r?\n/);
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const scalar = /^(\s*)(- )?([\w.-]+):\s+[|>][-+]?\s*(?:#.*)?$/.exec(line);
    const flow = /^(\s*)(- )?([\w.-]+):\s+([{[].*[}\]])\s*(?:#.*)?$/.exec(line);
    if (scalar) {
      const [, indent, dash = '', key] = scalar;
      const column = indent.length + dash.length;
      const body = [];
      while (i + 1 < lines.length && (lines[i + 1].trim() === '' || lines[i + 1].search(/\S/) > column)) {
        i += 1;
        body.push(lines[i]);
      }
      const margin = Math.min(...body.filter((l) => l.trim()).map((l) => l.search(/\S/)));
      out.push(`${indent}${dash}${key}: ${JSON.stringify(body.map((l) => l.slice(margin)).join('\n'))}`);
    } else if (flow) {
      const [, indent, dash = '', key, value] = flow;
      const inner = `${indent}${' '.repeat(dash.length)}  `;
      out.push(`${indent}${dash}${key}:`);
      for (const part of splitFlow(value.slice(1, -1))) out.push(value[0] === '[' ? `${inner}- ${part}` : `${inner}${part}`);
    } else out.push(line);
  }
  return out.join('\n');
}

function parse(yaml, label) {
  const result = parseYaml(lower(yaml));
  assert.ok(result.ok, `${label} could not be read: ${result.detail} (line ${result.line})`);
  return result.value;
}

const template = (path) => parse(read(path), path);
const steps = (doc) => Object.entries(doc.jobs).flatMap(([job, j]) => (j.steps ?? []).map((step) => ({ job, ...step })));
const files = (dir) => readdirSync(dir, { withFileTypes: true, recursive: true })
  .filter((e) => e.isFile())
  .map((e) => relative(OPS, join(e.parentPath ?? e.path, e.name)).split('\\').join('/'));
const prose = () => files(OPS).filter((f) => /\.(md|tf)$/.test(f));

/** Every `concurrency:` mapping in a file, whether the file is YAML or Markdown quoting YAML. */
function concurrencyBlocks(path) {
  const lines = read(path).split(/\r?\n/);
  const blocks = [];
  lines.forEach((line, i) => {
    const head = /^(\s*)concurrency:\s*(?:#.*)?$/.exec(line);
    if (!head) return;
    const body = [];
    for (let j = i + 1; j < lines.length && lines[j].search(/\S/) > head[1].length; j += 1) body.push(lines[j]);
    blocks.push(parse(['concurrency:', ...body.map((l) => l.slice(head[1].length))].join('\n'), `${path}:${i + 1}`).concurrency);
  });
  return blocks;
}

/* ---------------------------------------------------------------- a waiting deployment */

describe('deployment queue', () => {
  const EXPECTED = {
    [DEPLOY]: 1,
    [RELEASE]: 1,
    [`${REFS}/node-angular.yml`]: 1,
    [`${REFS}/java-maven.yml`]: 1,
    [`${REFS}/java-gradle.yml`]: 1,
    [`${REFS}/pinning-and-oidc.md`]: 2,
    'agents/pipeline-engineer.md': 2,
  };

  for (const [path, count] of Object.entries(EXPECTED)) {
    test(`${path}: a group that does not cancel keeps every waiting run`, () => {
      const blocks = concurrencyBlocks(path);
      assert.equal(blocks.length, count, 'the number of concurrency blocks changed');
      for (const block of blocks) {
        if (block['cancel-in-progress'] === false) assert.equal(block.queue, 'max', `${block.group} has no queue: max`);
        else assert.equal(block.queue, undefined, 'queue: max with cancel-in-progress: true is a validation error');
      }
    });
  }

  test('no file of the plugin shows cancel-in-progress without saying queue: max', () => {
    const silent = prose().filter((f) => /cancel-in-progress/.test(read(f)) && !/queue: max/.test(read(f)));
    assert.deepEqual(silent, []);
  });

  test('the reference states what the queue does not guarantee', () => {
    const text = read(`${REFS}/pinning-and-oidc.md`);
    for (const limit of [/100 /, /not guaranteed/, /by hand/, /30 days/, /35 days/, /GitHub Enterprise Server/]) {
      assert.match(text, limit);
    }
  });
});

/* ---------------------------------------------------------------- running the gate scripts */

const shell = process.platform === 'win32' ? { skip: 'the template steps run on ubuntu-latest; bash on Windows runners is not the same shell' } : {};

/** Run a step's script with a fake `gh`, returning what it printed, wrote and called. */
function run(script, env, gh = 'exit 1') {
  const dir = mkdtempSync(join(tmpdir(), 'ops-template-'));
  try {
    writeFileSync(join(dir, 'gh'), `#!/bin/sh\necho "$*" >> "${join(dir, 'calls')}"\n${gh}\n`);
    chmodSync(join(dir, 'gh'), 0o755);
    for (const f of ['calls', 'out', 'summary']) writeFileSync(join(dir, f), '');
    const result = spawnSync('bash', ['-c', script], {
      encoding: 'utf8',
      env: {
        PATH: `${dir}:/usr/bin:/bin`,
        GITHUB_OUTPUT: join(dir, 'out'),
        GITHUB_STEP_SUMMARY: join(dir, 'summary'),
        GITHUB_REPOSITORY: 'owner/repo',
        ...env,
      },
    });
    const file = (name) => readFileSync(join(dir, name), 'utf8');
    return { status: result.status, log: `${result.stdout}${result.stderr}`, out: file('out'), summary: file('summary'), calls: file('calls') };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function stepById(path, id) {
  const step = steps(template(path)).find((s) => s.id === id);
  assert.ok(step?.run, `${path} has no step with id "${id}"`);
  assert.doesNotMatch(step.run, /\$\{\{/, 'values reach the script through env:, never by interpolation');
  return step;
}

/* ---------------------------------------------------------------- attestation */

describe('provenance on a repository without attestations', () => {
  for (const [path, verifiers] of [[DEPLOY, 1], [RELEASE, 1]]) {
    test(`${path}: provenance is verified, or reported as not proven, or the job fails`, shell, () => {
      const found = steps(template(path)).filter((s) => /gh attestation verify/.test(s.run ?? ''));
      assert.equal(found.length, verifiers);
      for (const step of found) {
        assert.ok(step.env?.PROVENANCE, `${path}: the verify step does not branch on a declared provenance mode`);
        const env = { PROVENANCE: 'attested', REF: 'oci://r/i@sha256:0', DIGEST: 'sha256:0' };
        const ok = run(step.run, env, 'exit 0');
        assert.equal(ok.status, 0, ok.log);
        assert.match(ok.calls, /attestation verify/);
        assert.notEqual(run(step.run, env, 'exit 1').status, 0, 'a failed verification must fail the job');

        const unproven = run(step.run, { ...env, PROVENANCE: 'not-proven' });
        assert.equal(unproven.status, 0, unproven.log);
        assert.equal(unproven.calls, '', 'nothing can be verified, so nothing may look verified');
        assert.match(unproven.summary, /NOT PROVEN/);
        assert.doesNotMatch(unproven.summary, /(?<!NOT )\bVERIFIED\b|^verified/im);
        assert.match(unproven.log, /::warning/);

        for (const unknown of ['', 'skipped']) {
          assert.notEqual(run(step.run, { ...env, PROVENANCE: unknown }).status, 0, `mode "${unknown}" must not pass`);
        }
      }
    });
  }

  test('no step or job label says "verify" for a run that verifies nothing', () => {
    for (const path of [DEPLOY, RELEASE]) {
      const { jobs } = template(path);
      const labels = Object.values(jobs).flatMap((job) => [job.name, ...(job.steps ?? []).map((s) => s.name)]);
      const claims = labels.filter((label) => /verif/i.test(label ?? '') && !/NOT PROVEN/.test(label));
      assert.deepEqual(claims, [], path);
    }
  });

  test(`${RELEASE}: the SBOM attestation is verified too`, () => {
    const all = steps(template(RELEASE)).map((s) => s.run ?? '').join('\n');
    assert.match(all, /--predicate-type https:\/\/cyclonedx\.org\/bom/);
  });

  test(`${RELEASE}: every attest step runs only when attestations are available`, () => {
    const attest = steps(template(RELEASE)).filter((s) => /^actions\/attest/.test(s.uses ?? ''));
    assert.equal(attest.length, 2);
    for (const step of attest) assert.match(step.if ?? '', /== 'attested'/);
  });

  for (const [path] of [[DEPLOY], [RELEASE]]) {
    test(`${path}: the mode comes from the repository, and a private one must declare it`, shell, () => {
      const step = stepById(path, 'provenance');
      const mode = (visibility, declared) => run(step.run, { ATTESTATIONS: declared }, `echo ${visibility}`);
      assert.match(mode('public', '').out, /mode=attested/);
      assert.match(mode('public', 'unavailable').out, /mode=attested/, 'a public repository cannot opt out');
      assert.match(mode('private', 'enterprise-cloud').out, /mode=attested/);
      assert.match(mode('internal', 'enterprise-cloud').out, /mode=attested/);
      assert.match(mode('private', 'unavailable').out, /mode=not-proven/);
      for (const declared of ['', 'yes']) {
        const refused = mode('private', declared);
        assert.notEqual(refused.status, 0, `private with ATTESTATIONS="${declared}" must stop, not skip`);
        assert.equal(refused.out, '');
      }
      assert.notEqual(run(step.run, { ATTESTATIONS: 'unavailable' }, 'exit 1').status, 0, 'unknown visibility must stop');
    });
  }

  test('no file of the plugin asks for attestation verification without naming the plan it needs', () => {
    const silent = prose().filter((f) => /gh attestation verify/.test(read(f)) && !/Enterprise Cloud/.test(read(f)));
    assert.deepEqual(silent, []);
  });

  test('the release notes template does not print "verified" for the writer', () => {
    assert.doesNotMatch(read('skills/release/references/release-notes-template.md'), /^\*\*Provenance:\*\*\s*verified/m);
  });
});

/* ---------------------------------------------------------------- approval */

describe('approval that the plan cannot enforce', () => {
  const HAND = { TARGET_ENVIRONMENT: 'production', UNATTENDED_ENVIRONMENTS: 'staging', EVENT_NAME: 'workflow_dispatch', SENDER_TYPE: 'User', ACTOR: 'alice' };

  test('the deploy workflow can be started by a person', () => {
    assert.ok(Object.hasOwn(template(DEPLOY).on, 'workflow_dispatch'));
  });

  test('nothing is applied before the gate', () => {
    const { jobs } = template(DEPLOY);
    assert.equal(jobs.deploy.needs, 'gate');
    assert.equal(jobs.gate.environment, undefined);
    assert.equal(jobs.deploy.if, undefined, 'an if: on the deploy job can override a failed gate');
  });

  test('production without a required reviewer starts only by hand', shell, () => {
    const step = stepById(DEPLOY, 'approval');
    assert.equal(template(DEPLOY).env.UNATTENDED_ENVIRONMENTS, 'staging');
    const gate = (env, gh) => run(step.run, { ...HAND, ...env }, gh);

    for (const gh of ['echo 0', 'echo "HTTP 404" >&2; exit 1']) {
      const byHand = gate({}, gh);
      assert.match(byHand.out, /approval=manual-start/);
      assert.match(byHand.summary, /NOT enforced/);
      for (const env of [{ EVENT_NAME: 'push' }, { SENDER_TYPE: 'Bot' }, { ACTOR: 'github-actions[bot]' }, { EVENT_NAME: 'push', TARGET_ENVIRONMENT: 'Production' }]) {
        const refused = gate(env, gh);
        assert.notEqual(refused.status, 0, JSON.stringify(env));
        assert.equal(refused.out, '');
      }
      assert.match(gate({ EVENT_NAME: 'push', TARGET_ENVIRONMENT: 'Staging' }, gh).out, /approval=not-required/);
    }
    const reviewed = gate({ EVENT_NAME: 'push' }, 'echo 1');
    assert.match(reviewed.out, /approval=required-reviewers/);
    assert.match(reviewed.calls, /repos\/owner\/repo\/environments\/production/);
  });

  test('a caller grants everything the deploy workflow asks for', () => {
    const asked = Object.values(template(DEPLOY).jobs).flatMap((j) => Object.entries(j.permissions ?? {}));
    const caller = Object.values(template(RELEASE).jobs).find((j) => /deploy\.yml$/.test(j.uses ?? ''));
    for (const [scope, level] of asked) assert.equal(caller.permissions?.[scope], level, `deploy-staging does not grant ${scope}: ${level}`);
  });

  test('a job reads outputs only from jobs it needs', () => {
    for (const path of [DEPLOY, RELEASE]) {
      for (const [name, job] of Object.entries(template(path).jobs)) {
        const needed = [job.needs ?? []].flat();
        for (const [, other] of JSON.stringify(job).matchAll(/needs\.([\w-]+)\./g)) {
          assert.ok(needed.includes(other), `${path}: ${name} reads needs.${other} without needing it`);
        }
      }
    }
  });

  test('no file of the plugin promises required reviewers without the plan limit', () => {
    const silent = prose().filter((f) => /required reviewers|require reviewers|combine with required/i.test(read(f))
      && !/public repositor/i.test(read(f)));
    assert.deepEqual(silent, []);
  });
});
