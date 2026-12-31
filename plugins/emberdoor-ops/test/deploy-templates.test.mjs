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
import { readFileSync, readdirSync, mkdirSync, mkdtempSync, writeFileSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { existsSync } from 'node:fs';
import { delimiter, dirname, join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseYaml } from '../../emberdoor-core/lib/parse/yaml.mjs';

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

  test('every paragraph about not cancelling also says queue: max', () => {
    let seen = 0;
    for (const f of prose()) {
      for (const paragraph of read(f).split(/\n\s*\n|\n(?=\s*(?:[-*] |\d+\. ))/)) {
        if (!/cancel-in-progress: false|\*\*`false`|`false` (?:with|on) /.test(paragraph)) continue;
        if (/^`cancel-in-progress: false` protects only/.test(paragraph.trim())) continue;
        seen += 1;
        assert.match(paragraph, /queue: max/, `${f}: ${paragraph.slice(0, 80)}`);
      }
    }
    assert.ok(seen >= 6, `only ${seen} paragraphs found`);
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

/** The directory of a tool the scripts need. A missing tool fails the test instead of skipping it. */
function toolDir(name) {
  const dir = (process.env.PATH ?? '').split(delimiter).find((d) => existsSync(join(d, name)));
  assert.ok(dir, `${name} is not on PATH: the template scripts cannot be run`);
  return dir;
}

/** A fake `gh api ... --jq FILTER` that runs the real filter over a response body. */
const answers = (body) => `filter=""; while [ $# -gt 0 ]; do [ "$1" = --jq ] && filter="$2"; shift; done
printf '%s' '${JSON.stringify(body)}' | jq -r "$filter"`;

/** Run a step's script with a fake `gh`, returning what it printed, wrote and called. */
function run(script, env, gh = 'exit 1', fakes = {}, cwdFiles = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ops-template-'));
  try {
    writeFileSync(join(dir, 'gh'), `#!/bin/sh\necho "$*" >> "${join(dir, 'calls')}"\n${gh}\n`);
    for (const [name, body] of Object.entries(fakes)) {
      writeFileSync(join(dir, name), `#!/bin/sh\n${body}\n`);
      chmodSync(join(dir, name), 0o755);
    }
    chmodSync(join(dir, 'gh'), 0o755);
    for (const f of ['calls', 'out', 'summary']) writeFileSync(join(dir, f), '');
    for (const [name, body] of Object.entries(cwdFiles)) {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), body);
    }
    const result = spawnSync('bash', ['-c', script], {
      encoding: 'utf8',
      cwd: dir,
      env: {
        PATH: [dir, '/usr/bin', '/bin', toolDir('jq'), toolDir('sha256sum')].join(':'),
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
        const scope = '--repo owner/repo --signer-workflow owner/repo/.github/workflows/release.yml';
        const sbom = path === RELEASE ? `attestation verify oci://r/i@sha256:0 ${scope} --predicate-type https://cyclonedx.org/bom\n` : '';
        assert.equal(ok.calls, `attestation verify oci://r/i@sha256:0 ${scope}\n${sbom}`);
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

  /** `${{ X == 'attested' && 'A' || 'B' }}`, the only label expression the templates may use. */
  function labelFor(label, mode) {
    const parts = /^\$\{\{ needs\.\w+\.outputs\.provenance == 'attested' && '([^']+)' \|\| '([^']+)' \}\}$/.exec(label);
    assert.ok(parts, `not the expected label expression: ${label}`);
    return mode === 'attested' ? parts[1] : parts[2];
  }

  test('a label says "verify" only when something is verified', () => {
    for (const path of [DEPLOY, RELEASE]) {
      const { jobs } = template(path);
      const labels = Object.values(jobs).flatMap((job) => [job.name, ...(job.steps ?? []).map((s) => s.name)])
        .filter((label) => /verif|PROVEN/i.test(label ?? ''));
      assert.ok(labels.length > 0, `${path} labels no verification`);
      for (const label of labels) {
        assert.match(labelFor(label, 'attested'), /^verify/i, path);
        assert.match(labelFor(label, 'not-proven'), /NOT PROVEN$/, path);
      }
    }
  });

  test('the gate scripts read the contexts they are meant to read', () => {
    const env = (path, pick) => steps(template(path)).find(pick).env;
    const byId = (id) => (s) => s.id === id;
    const verifying = (s) => /gh attestation verify/.test(s.run ?? '');
    assert.deepEqual({ ...env(DEPLOY, byId('approval')) }, {
      GH_TOKEN: '${{ github.token }}',
      TARGET_ENVIRONMENT: '${{ inputs.environment }}',
      EVENT_NAME: '${{ github.event_name }}',
      SENDER_TYPE: '${{ github.event.sender.type }}',
      ACTOR: '${{ github.triggering_actor }}',
      DIGEST: '${{ inputs.digest }}',
      CONFIRM_DIGEST: '${{ inputs.confirm-digest }}',
    });
    for (const path of [DEPLOY, RELEASE]) {
      assert.deepEqual({ ...env(path, byId('provenance')) }, { GH_TOKEN: '${{ github.token }}', ATTESTATIONS: '${{ vars.ATTESTATIONS }}' });
    }
    assert.deepEqual({ ...env(DEPLOY, verifying) }, {
      GH_TOKEN: '${{ github.token }}',
      PROVENANCE: '${{ needs.gate.outputs.provenance }}',
      REF: 'oci://${{ inputs.image }}@${{ inputs.digest }}',
      DIGEST: '${{ inputs.digest }}',
    });
    assert.deepEqual({ ...env(RELEASE, verifying) }, {
      GH_TOKEN: '${{ github.token }}',
      PROVENANCE: '${{ needs.build.outputs.provenance }}',
      REF: 'oci://${{ needs.build.outputs.image }}@${{ needs.build.outputs.digest }}',
      DIGEST: '${{ needs.build.outputs.digest }}',
    });
  });

  test('no step is skipped, forced or forgiven except where listed', () => {
    const conditions = (path) => Object.entries(template(path).jobs).flatMap(([name, job]) => [
      ...(job.if === undefined ? [] : [[name, job.if]]),
      ...(job.steps ?? []).filter((s) => s.if !== undefined)
        .map((s) => [`${name}: ${s.uses?.split('@')[0] ?? s.name}`, s.if]),
    ]);
    assert.deepEqual(conditions(DEPLOY), [
      ['deploy: Roll back on failure', "failure() && steps.record.outputs.previous != 'none'"],
    ]);
    assert.deepEqual(conditions(RELEASE), [
      ['build: actions/attest-build-provenance', "steps.provenance.outputs.mode == 'attested'"],
      ['scan: github/codeql-action/upload-sarif', "always() && (needs.build.outputs.visibility == 'public' || vars.CODE_SCANNING == 'enabled')"],
      ['scan: actions/upload-artifact', "always() && needs.build.outputs.visibility != 'public' && vars.CODE_SCANNING != 'enabled'"],
      ['sbom: actions/attest-sbom', "needs.build.outputs.provenance == 'attested'"],
    ]);
    for (const path of [DEPLOY, RELEASE]) assert.doesNotMatch(JSON.stringify(template(path)), /continue-on-error/);
  });

  test('every job has exactly the permissions it needs', () => {
    const granted = (path) => Object.fromEntries(Object.entries(template(path).jobs).map(([name, job]) => [name, { ...job.permissions }]));
    const deploy = { contents: 'read', 'id-token': 'write', packages: 'read', attestations: 'read' };
    assert.deepEqual(granted(DEPLOY), { gate: { actions: 'read', contents: 'read' }, deploy });
    assert.deepEqual(granted(RELEASE), {
      build: { contents: 'read', packages: 'write', 'id-token': 'write', attestations: 'write' },
      scan: { actions: 'read', contents: 'read', packages: 'read', 'security-events': 'write' },
      sbom: { contents: 'read', packages: 'write', 'id-token': 'write', attestations: 'write' },
      verify: { contents: 'read', packages: 'read', attestations: 'read' },
      'deploy-staging': { actions: 'read', ...deploy },
    });
    for (const [name, job] of Object.entries(template(RELEASE).jobs)) {
      if (job.steps?.some((s) => s.with?.['push-to-registry'])) assert.equal(job.permissions.packages, 'write', name);
    }
  });

  test('a job logs in to the registry before it reads or writes it', () => {
    for (const [path, names] of [[DEPLOY, ['deploy']], [RELEASE, ['build', 'scan', 'sbom', 'verify']]]) {
      for (const name of names) {
        const list = template(path).jobs[name].steps;
        const login = list.findIndex((s) => /^docker\/login-action@/.test(s.uses ?? ''));
        const first = list.findIndex((s) => /needs\.build\.outputs\.image|inputs\.image|subject-digest|build-push-action/.test(JSON.stringify(s)));
        assert.ok(login >= 0 && login < first, `${path}: ${name} touches the registry without a login`);
      }
    }
  });

  test('every output that is read is declared', () => {
    for (const path of [DEPLOY, RELEASE]) {
      const doc = template(path);
      for (const [, job, output] of JSON.stringify(doc).matchAll(/(?:needs|jobs)\.([\w-]+)\.outputs\.([\w-]+)/g)) {
        assert.ok(Object.hasOwn(doc.jobs[job].outputs ?? {}, output) || doc.jobs[job].uses, `${path}: ${job} declares no output ${output}`);
      }
      for (const [name, job] of Object.entries(doc.jobs)) {
        for (const [, id] of JSON.stringify(job).matchAll(/steps\.([\w-]+)\.outputs\./g)) {
          assert.ok(job.steps.some((s) => s.id === id), `${path}: ${name} reads a step "${id}" it does not have`);
        }
      }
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
  const DIGEST = `sha256:${'a'.repeat(64)}`;
  const HAND = { TARGET_ENVIRONMENT: 'production', UNATTENDED_ENVIRONMENTS: 'staging', EVENT_NAME: 'workflow_dispatch', SENDER_TYPE: 'User', ACTOR: 'alice', DIGEST, CONFIRM_DIGEST: DIGEST };
  const rules = (...types) => answers({ protection_rules: types.map((type) => ({ type })) });

  test('only a start of deploy.yml itself can carry the typed digest', () => {
    const { on } = template(DEPLOY);
    assert.ok(Object.hasOwn(on.workflow_dispatch.inputs, 'confirm-digest'));
    assert.ok(!Object.hasOwn(on.workflow_call.inputs, 'confirm-digest'), 'a caller must not be able to pass it');
  });

  test('a value that is not a digest stops the run', shell, () => {
    const step = stepById(DEPLOY, 'digest');
    assert.equal(step.env.DIGEST, '${{ inputs.digest }}');
    assert.equal(run(step.run, { DIGEST }).status, 0);
    for (const bad of ['', 'latest', 'sha256:abc', `${DIGEST} x`]) assert.notEqual(run(step.run, { DIGEST: bad }).status, 0, bad);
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

    for (const gh of [rules(), rules('wait_timer', 'branch_policy'), 'echo "HTTP 404" >&2; exit 1']) {
      const byHand = gate({}, gh);
      assert.match(byHand.out, /approval=manual-start/);
      assert.match(byHand.summary, /NOT enforced/);
      for (const env of [{ EVENT_NAME: 'push' }, { SENDER_TYPE: 'Bot' }, { ACTOR: 'github-actions[bot]' }, { CONFIRM_DIGEST: '' }, { CONFIRM_DIGEST: `sha256:${'b'.repeat(64)}` }, { EVENT_NAME: 'push', TARGET_ENVIRONMENT: 'Production' }]) {
        const refused = gate(env, gh);
        assert.notEqual(refused.status, 0, JSON.stringify(env));
        assert.equal(refused.out, '');
        assert.match(refused.log, /Run workflow.*deploy\.yml|deploy\.yml.*Run workflow/);
      }
      assert.match(gate({ EVENT_NAME: 'push', TARGET_ENVIRONMENT: 'Staging', CONFIRM_DIGEST: '' }, gh).out, /approval=not-required/);
    }
    const reviewed = gate({ EVENT_NAME: 'push', CONFIRM_DIGEST: '' }, rules('wait_timer', 'required_reviewers'));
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

/* ---------------------------------------------------------------- one build, several environments */

describe('one build for every environment (#316)', () => {
  const GUIDE = `${REFS}/runtime-settings.md`;
  const NODE = `${REFS}/node-angular.yml`;

  function acceptedCheck() {
    const blocks = [...read(GUIDE).matchAll(/```yaml\n([\s\S]*?)```/g)].map((m) => parse(m[1], GUIDE));
    const step = blocks.flat().find((s) => s?.id === 'accepted');
    assert.ok(step?.run, `${GUIDE} shows no step with id "accepted"`);
    return step;
  }

  test('the Node build is made once, packed once and identified by its digest', () => {
    const { jobs } = template(NODE);
    const all = Object.values(jobs).flatMap((j) => j.steps ?? []);
    assert.equal(all.filter((s) => /npm run build/.test(s.run ?? '')).length, 1);
    assert.equal(jobs.build.outputs.digest, '${{ steps.pack.outputs.digest }}');
    assert.equal(jobs.build.steps.find((s) => /upload-artifact/.test(s.uses ?? '')).with.path, 'app.tar');
    assert.ok(jobs.sbom.steps.some((s) => /tar -xf app\.tar/.test(s.run ?? '')), 'the SBOM must read what was packed');
    assert.match(read(NODE), /references\/runtime-settings\.md/);
  });

  test('the guide reads settings at start and lists what a browser must never get', () => {
    const text = read(GUIDE);
    for (const needed of [/config\.json/, /process\.env/, /before the application starts/i, /client secret/i, /connection string/i, /private key/i]) {
      assert.match(text, needed);
    }
  });

  test('production refuses a build that acceptance is not running', shell, () => {
    const { run: script } = acceptedCheck();
    const tar = 'the bytes of the build';
    const digest = `sha256:${createHash('sha256').update(tar).digest('hex')}`;
    const check = (curl, files = { 'app.tar': tar }) => run(script, { ACCEPTED_URL: 'https://acceptance.example/release.json' }, 'exit 1', { curl }, files);
    const says = (body) => `printf '%s' '${JSON.stringify(body)}'`;

    const same = check(says({ digest }));
    assert.equal(same.status, 0, same.log);
    assert.match(same.summary, new RegExp(digest));
    for (const [why, result] of [
      ['another build', check(says({ digest: `sha256:${'0'.repeat(64)}` }))],
      ['no record', check(says({}))],
      ['acceptance unreachable', check('exit 22')],
      ['not JSON', check("echo '<html>'")],
      ['no artefact', check(says({ digest }), {})],
    ]) assert.notEqual(result.status, 0, why);
  });
});

describe('what has not been tried', () => {
  test('each place a person copies from says it was never run on GitHub', () => {
    for (const f of [DEPLOY, RELEASE, `${REFS}/node-angular.yml`, 'skills/scaffold-pipeline/SKILL.md', `${REFS}/pinning-and-oidc.md`, `${REFS}/runtime-settings.md`]) {
      assert.match(read(f), /never\s+(?:#\s+)?been\s+(?:#\s+)?run\s+(?:#\s+)?on\s+(?:#\s+)?GitHub/i, f);
    }
  });

  test('a moved build is named as something the signer check must follow', () => {
    for (const f of [DEPLOY, RELEASE, `${REFS}/pinning-and-oidc.md`]) assert.match(read(f), /_build\.yml/, f);
  });
});

/* ---------------------------------------------------------------- the CI templates per stack */

// What stands in for actionlint where it is not installed: validate.yml runs no workflow linter, and
// this file, which its `test` job runs, is the only reader of the templates there. It checks the shape
// of a workflow, the references between its parts and the shell syntax of each step. It does not check
// expression types or the inputs of an action, which actionlint does.
const STACK_CI = ['android.yml', 'dotnet.yml', 'flutter.yml', 'go.yml', 'ios.yml', 'python.yml', 'react-native.yml', 'react-next.yml'];
const JOB_KEYS = new Set(['name', 'runs-on', 'needs', 'if', 'timeout-minutes', 'steps', 'permissions', 'environment', 'outputs', 'env', 'strategy', 'defaults', 'concurrency']);
const STEP_KEYS = new Set(['id', 'name', 'uses', 'run', 'with', 'env', 'if', 'shell', 'working-directory', 'continue-on-error', 'timeout-minutes']);
const PINNED = /^\s*(?:- )?uses: [\w.-]+\/[\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+\s*$/;
const UNTRUSTED = /\$\{\{[^}]*github\.(event|head_ref)/;

const bashReads = (script) => spawnSync('bash', ['-n'], { input: script.replace(/\$\{\{[^}]*\}\}/g, 'x'), encoding: 'utf8' });

function workflowProblems(doc, raw) {
  const out = [];
  const jobs = Object.entries(doc.jobs ?? {});
  if (!doc.name || !doc.on || !jobs.length) out.push('name, on and jobs are required');
  if (doc.permissions?.contents !== 'read') out.push('the workflow-level permissions floor is contents: read');
  for (const line of raw.split(/\r?\n/)) if (/^\s*(?:- )?uses:/.test(line) && !PINNED.test(line)) out.push(`not pinned by commit with its version: ${line.trim()}`);
  for (const [id, job] of jobs) {
    for (const key of Object.keys(job)) if (!JOB_KEYS.has(key)) out.push(`job ${id}: unknown key ${key}`);
    if (!job['runs-on'] || !job['timeout-minutes'] || !job.steps?.length) out.push(`job ${id}: runs-on, timeout-minutes and steps are required`);
    const needs = [job.needs ?? []].flat();
    for (const need of needs) if (!Object.hasOwn(doc.jobs, need)) out.push(`job ${id}: needs ${need}, which is not a job`);
    const ids = new Set();
    for (const [n, step] of (job.steps ?? []).entries()) {
      const at = `job ${id}, step ${n + 1}`;
      for (const key of Object.keys(step)) if (!STEP_KEYS.has(key)) out.push(`${at}: unknown key ${key}`);
      if (Boolean(step.uses) === Boolean(step.run)) out.push(`${at}: exactly one of uses and run`);
      if (step.run && UNTRUSTED.test(step.run)) out.push(`${at}: an untrusted value is written into the script`);
      if (step.run && process.platform !== 'win32' && bashReads(step.run).status !== 0) out.push(`${at}: bash cannot read the script`);
      for (const [, ref] of JSON.stringify(step).matchAll(/steps\.([\w-]+)\./g)) if (!ids.has(ref)) out.push(`${at}: no earlier step ${ref}`);
      if (step.id) ids.add(step.id);
    }
    for (const [, ref] of JSON.stringify(job).matchAll(/needs\.([\w-]+)\./g)) if (!needs.includes(ref)) out.push(`job ${id}: reads needs.${ref} without needing it`);
  }
  return out;
}

describe('CI templates per stack', () => {
  for (const name of STACK_CI) {
    const path = `${REFS}/${name}`;

    test(`${name}: holds as a workflow, and its aggregation job waits for every other job`, () => {
      const doc = template(path);
      assert.deepEqual(workflowProblems(doc, read(path)), []);
      const others = Object.keys(doc.jobs).filter((j) => j !== 'ci-complete');
      assert.deepEqual([...doc.jobs['ci-complete'].needs].sort(), others.sort());
      assert.equal(doc.jobs['ci-complete'].if, 'always()');
    });

    test(`${name}: the skill names it`, () => {
      assert.ok(read('skills/scaffold-pipeline/SKILL.md').includes(`references/${name}`));
    });
  }

  test('python-release.yml: holds, publishes without a token, and is never cancelled', () => {
    const path = `${REFS}/python-release.yml`;
    const doc = template(path);
    assert.deepEqual(workflowProblems(doc, read(path)), []);
    assert.deepEqual([doc.concurrency['cancel-in-progress'], doc.concurrency.queue], [false, 'max']);
    assert.equal(doc.jobs.publish.environment, 'pypi');
    assert.equal(doc.jobs.publish.permissions['id-token'], 'write');
    assert.doesNotMatch(read(path), /password:|secrets\./);
  });

  test('ios-release.yml: holds, runs on a tag in a protected environment, and is never cancelled', () => {
    const path = `${REFS}/ios-release.yml`;
    const doc = template(path);
    assert.deepEqual(workflowProblems(doc, read(path)), []);
    assert.deepEqual([doc.concurrency['cancel-in-progress'], doc.concurrency.queue], [false, 'max']);
    assert.equal(doc.jobs.archive.environment, 'app-store');
    assert.ok(read('skills/scaffold-pipeline/SKILL.md').includes('references/ios-release.yml'));
  });

  test('the checks refuse a workflow that is wrong', () => {
    const bad = 'name: x\non: push\njobs:\n  a:\n    needs: [b]\n    steps:\n      - uses: actions/checkout@v4\n        run: echo "${{ github.event.pull_request.title }}"\n      - run: if then\n        runs: no\n';
    const said = workflowProblems(parse(bad, 'bad'), bad).join('\n');
    for (const re of [/permissions floor/, /not pinned/, /runs-on/, /needs b/, /exactly one/, /untrusted/, /unknown key runs/]) assert.match(said, re);
    if (process.platform !== 'win32') assert.match(said, /bash cannot read/);
  });
});

/* ---------------------------------------------------------------- the gates of the CI templates */

// The shape of a workflow does not show that a gate blocks. Here each job's scripts run in order, as
// GitHub runs them (`bash -e`), with every tool replaced by a stand-in that records its arguments and
// fails when its command line starts with what FAIL says.
const TOOLS = ['go', 'govulncheck', 'dotnet', 'python', 'ruff', 'npm', 'gradlew', 'flutter', 'xcodebuild', 'git', 'security'];
const standIn = (name) => `line="${name} $*"
echo "$line" >> "$RUNNER_TEMP/ran"
case "$line" in "python -m venv "*) mkdir -p "$3/bin"; cp "$0" "$3/bin/python";; esac
if [ -n "$FAIL" ]; then case "$line" in "$FAIL"*) exit 1;; esac; fi
case "$line" in
  "go test "*) [ -n "$NO_TESTS" ] || echo "=== RUN   TestA";;
  "dotnet test "*) mkdir -p TestResults; n=1; [ -z "$NO_TESTS" ] || n=0; echo "<Counters total=\\"$n\\" executed=\\"$n\\" />" > TestResults/a.trx;;
esac
exit 0`;

function job(file, name, { fail = '', noTests = false, files = {} } = {}) {
  const { steps: list, ...rest } = template(`${REFS}/${file}`).jobs[name];
  assert.equal(rest['continue-on-error'], undefined);
  const scripts = list.filter((step) => step.run).map((step) => {
    assert.equal(step['continue-on-error'], undefined, `${file} ${name}: a step is forgiven`);
    return `(\nset -e\n${step.run}\n)`;
  });
  const script = `export RUNNER_TEMP="$PWD"; : > ran; code=0\n${scripts.map((one, i) => {
    const always = list.filter((step) => step.run)[i].if === 'always()';
    return `if [ "$code" = 0 ]${always ? ' || true' : ''}; then\n${one}\n[ $? = 0 ] || code=1\nfi`;
  }).join('\n')}\ncat ran > calls\nexit $code`;
  const fakes = Object.fromEntries(TOOLS.map((tool) => [tool, standIn(tool)]));
  const vars = { GITHUB_PATH: '/dev/null', FLUTTER_VERSION: '0.0.0', SCHEME: 'App', DESTINATION: 'any', HOME: '.', BUILD_CERTIFICATE_BASE64: '', P12_PASSWORD: '', BUILD_PROVISION_PROFILE_BASE64: '', KEYCHAIN_PASSWORD: '' };
  return run(script, { FAIL: fail, NO_TESTS: noTests ? '1' : '', ...vars }, 'exit 1', fakes, files);
}

const assets = (...codes) => ({ 'App/obj/project.assets.json': JSON.stringify({ logs: codes.map((code) => ({ code })) }, null, 2) });

/** For each job of a template, the commands whose failure has to fail it. */
const GATES = {
  'go.yml': {
    'build-test': ['go mod verify', 'go mod tidy -diff', 'go vet ./...', 'go test -race', 'go build'],
    security: ['govulncheck ./...', 'go install golang.org/x/vuln/cmd/govulncheck@'],
  },
  'dotnet.yml': {
    'build-test': ['dotnet restore', 'dotnet format --verify-no-changes', 'dotnet build', 'dotnet test'],
    security: ['dotnet restore -p:NuGetAuditMode=all'],
  },
  'python.yml': {
    'build-test': ['ruff check', 'python -m pytest', 'python -m build'],
    security: ['python -m pip install -e .', 'python -m pip freeze', 'python -m pip_audit --strict -r installed.txt'],
  },
  'python-release.yml': { test: ['python -m pytest'], build: ['python -m build'] },
  'react-next.yml': {
    'build-test': ['npm ci', 'npm run lint', 'npm run typecheck', 'npm run test', 'npm run build'],
    security: ['npm audit --audit-level=high'],
  },
  'android.yml': { 'build-test': ['gradlew --no-daemon lint', 'gradlew --no-daemon test', 'gradlew --no-daemon bundleRelease'] },
  'ios.yml': { 'build-test': ['xcodebuild test'] },
  'react-native.yml': {
    'build-test': ['npm ci', 'npm run lint', 'npm run typecheck', 'npm test'],
    android: ['npm ci', 'gradlew --no-daemon bundleRelease'],
    security: ['npm audit --audit-level=high'],
  },
  'flutter.yml': { 'build-test': ['git clone', 'flutter pub get --enforce-lockfile', 'flutter analyze', 'flutter test', 'flutter build appbundle'] },
  'ios-release.yml': { archive: ['security import', 'xcodebuild archive', 'xcodebuild -exportArchive'] },
};
const FILES = { 'dotnet.yml': assets() };

describe('the gates of the CI templates block', () => {
  for (const [file, jobs] of Object.entries(GATES)) {
    for (const [name, commands] of Object.entries(jobs)) {
      test(`${file} ${name}: passes when every command does, and fails when any gate fails`, shell, () => {
        const green = job(file, name, { files: FILES[file] });
        assert.equal(green.status, 0, green.log);
        for (const command of commands) {
          const red = job(file, name, { fail: command, files: FILES[file] });
          assert.ok(red.calls.split('\n').some((line) => line.startsWith(command)), `${command} is not run: ${red.calls}`);
          assert.notEqual(red.status, 0, `${command} failed and the job passed`);
        }
      });
    }
  }

  for (const file of ['go.yml', 'dotnet.yml']) {
    test(`${file}: a run with no test fails`, shell, () => {
      assert.notEqual(job(file, 'build-test', { noTests: true }).status, 0);
    });
  }

  test('go.yml keeps the exit code of the run that wrote the report, also when it failed', shell, () => {
    const red = job('go.yml', 'security', { fail: 'govulncheck ./...' });
    assert.match(red.calls, /govulncheck -format json/);
    const kept = steps(template(`${REFS}/go.yml`)).find((s) => /govulncheck\.exit/.test(s.run ?? ''));
    const r = run(`set -e\n${kept.run}\ncat govulncheck.exit > out`, {}, 'exit 1', { govulncheck: 'exit 3' });
    assert.deepEqual([r.status, r.out], [0, '3\n']);
  });

  test('dotnet.yml fails on no data, on a high or critical package, and with nothing audited', shell, () => {
    for (const code of ['NU1900', 'NU1903', 'NU1904', 'NU1905']) assert.notEqual(job('dotnet.yml', 'security', { files: assets(code) }).status, 0, code);
    assert.equal(job('dotnet.yml', 'security', { files: assets('NU1902') }).status, 0);
    assert.notEqual(job('dotnet.yml', 'security').status, 0, 'no assets file: nothing was audited');
  });

  for (const file of ['dotnet.yml', 'go.yml', 'python.yml', 'react-next.yml']) {
    test(`${file}: the aggregation job fails on any result but success`, shell, () => {
      const [step] = template(`${REFS}/${file}`).jobs['ci-complete'].steps;
      assert.equal(step.env.RESULTS, "${{ join(needs.*.result, ' ') }}");
      const result = (RESULTS) => run(`set -e\n${step.run}`, { RESULTS }).status;
      assert.equal(result('success success'), 0);
      for (const bad of ['success failure', 'cancelled success', 'success skipped']) assert.notEqual(result(bad), 0, bad);
    });
  }

  test('python-release.yml publishes only what was tested and built, and no job is conditional', () => {
    const { jobs } = template(`${REFS}/python-release.yml`);
    assert.deepEqual([jobs.build.needs, jobs.publish.needs], ['test', 'build']);
    for (const [name, each] of Object.entries(jobs)) assert.equal(each.if, undefined, name);
  });

  test('the images are built from supported bases, and a module with no go.sum builds', () => {
    const go = read(`${REFS}/go.Dockerfile`);
    assert.match(go, /^FROM gcr\.io\/distroless\/static-debian13:nonroot@sha256:[0-9a-f]{64}$/m);
    assert.match(go, /^COPY go\.mod go\.su\[m\] \.\/$/m);
  });

  test('govulncheck may take the toolchain it needs to be built', () => {
    const install = steps(template(`${REFS}/go.yml`)).find((s) => /go install .*govulncheck@/.test(s.run ?? ''));
    assert.equal(install.env?.GOTOOLCHAIN, 'auto');
  });
});
