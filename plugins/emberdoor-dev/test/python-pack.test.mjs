/**
 * The Python pack (ROADMAP M50, checks C16 to C19 and Trusted Publishing). Each check has a case for
 * 0, 1 and 2, run through its script, and the pack runs through the command a person types. No test
 * needs Python or a network.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { cleanUp, cli, project } from '../../emberdoor-core/test/stack-pack-helpers.mjs';

// The dated tables expire: the pack is judged on a day they are known to hold, not on the day the test runs.
const ON_THE_DAY = { EMBERDOOR_TODAY: '2026-12-31' };

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGINS = path.join(HERE, '..', '..');
const SCRIPT = path.join(HERE, '..', 'scripts', 'python', 'check.mjs');
after(cleanUp);

function script(name, files) {
  const r = spawnSync(process.execPath, [SCRIPT, name], { cwd: project(files), encoding: 'utf8' });
  return { code: r.status, ...JSON.parse(r.stdout) };
}
const codes = (name, cases) => cases.map((files) => script(name, files).code);
const places = (r) => r.findings.map((f) => `${f.file}${f.line ? `:${f.line}` : ''}`);
function pack(files, id) {
  const r = cli(project(files), ['stacks', 'check', 'python', '--json', '--plugins-dir', PLUGINS], ON_THE_DAY);
  const report = JSON.parse(r.out).packs[0];
  return { code: r.code, item: report.items.find((i) => i.id === id), findings: report.findings.filter((f) => f.id.startsWith(`python-${id}-`)) };
}

const toml = (body) => ({ 'pyproject.toml': body });
const BUILD = '[build-system]\nrequires = ["hatchling"]\nbuild-backend = "hatchling.build"\n';
const requires = (spec) => toml(`${BUILD}[project]\nname = "a"\nrequires-python = "${spec}"\n`);

describe('C16: [build-system]', () => {
  test('there is 0, missing is 1, setup.py alone is 1', () => {
    assert.deepEqual(codes('build-system', [toml(BUILD), toml('[project]\nname = "a"\n'), { 'setup.py': '' }]), [0, 1, 1]);
    assert.match(script('build-system', { 'setup.py': '' }).findings[0].text, /legacy/);
  });
  test('neither file is 2, and a table named in a long string does not count', () => {
    assert.equal(script('build-system', {}).code, 2);
    assert.equal(script('build-system', toml('[project]\ndescription = """\n[build-system]\n"""\n')).code, 1);
  });
});

describe('C17: requires-python', () => {
  test('an ended lower bound is a finding of the support table, and a supported one is not', () => {
    const old = pack(requires('>=3.10'), 'support');
    assert.deepEqual([old.item.status, old.findings[0].location.file], ['findings', 'pyproject.toml']);
    assert.equal(pack(requires('>=3.12'), 'support').item.status, 'clean');
    assert.equal(pack(toml(BUILD), 'support').code, 2);
  });
  test('an upper bound is 1, none is 0', () => {
    for (const spec of ['>=3.11,<4', '>=3.11,<=3.13', '~=3.11', '==3.12.*']) assert.equal(script('upper-bound', requires(spec)).code, 1, spec);
    for (const spec of ['>=3.11', '>=3.11,!=3.12.0']) assert.equal(script('upper-bound', requires(spec)).code, 0, spec);
  });
  test('dynamic, not on one line, absent or no file is 2', () => {
    assert.deepEqual(codes('upper-bound', [
      toml('[project]\ndynamic = ["requires-python"]\n'), toml('[project]\nrequires-python = """\n>=3.11"""\n'), toml(BUILD), {},
    ]), [2, 2, 2, 2]);
  });
});

describe('C18: requirements files', () => {
  const req = (text, more = {}) => ({ 'requirements.txt': text, ...more });
  test('pinned lines, URLs, options and an include that is there are 0', () => {
    assert.equal(script('pins', req('a==1.0\nb==2.1 ; python_version < "3.13"\nc @ https://example.test/c.whl\n-r base.txt\n--index-url https://example.test\n', { 'base.txt': 'd==1\n' })).code, 0);
    assert.equal(script('pins', req('a==1.0 \\\n  --hash=sha256:aa\n')).code, 0);
  });
  test('a range, a bare name, a wildcard and a missing hash are 1, each with its line', () => {
    const r = script('pins', req('a>=1\nb\nc==1.*\nd==1\n'));
    assert.deepEqual([r.code, places(r)], [1, ['requirements.txt:1', 'requirements.txt:2', 'requirements.txt:3']]);
    const hashed = script('pins', req('a==1 --hash=sha256:aa\nb==2\n'));
    assert.deepEqual([hashed.code, places(hashed)], [1, ['requirements.txt:2']]);
  });
  test('a repository address is pinned by a full commit hash and by nothing else', () => {
    const sha = 'a'.repeat(40);
    const loose = ['x @ git+https://example.test/x.git@main', 'x @ git+https://example.test/x.git', 'git+https://example.test/x.git@v1.0#egg=x', '-e git+https://example.test/x.git@main#egg=x', '--editable=git+ssh://git@example.test/x.git'];
    for (const line of loose) assert.equal(script('pins', req(`${line}\n`)).code, 1, line);
    for (const line of [`x @ git+https://example.test/x.git@${sha}`, `-e git+ssh://git@example.test/x.git@${sha}#egg=x`, `git+https://example.test/x.git@${sha}#subdirectory=a`, '-e .', '-e .[dev]', '--editable .[dev,docs]', '-e.[dev]', '.[test]', '..[x]', './pkg[dev]']) assert.equal(script('pins', req(`${line}\n`)).code, 0, line);
  });
  test('an include that is missing and no requirements file are 2', () => {
    assert.deepEqual(codes('pins', [req('a==1\n-r gone.txt\n'), {}]), [2, 2]);
  });
});

describe('C19: loads that run code', () => {
  test('found with their lines, and only as possible', () => {
    const r = script('unsafe-load', { 'a/b.py': 'import yaml, pickle\nyaml.load(x)\nyaml.load(\n    x,\n    Loader=yaml.FullLoader,\n)\npickle.loads(body)\nyaml.unsafe_load(x)\n' });
    assert.deepEqual([r.code, places(r)], [1, ['a/b.py:2', 'a/b.py:3', 'a/b.py:7', 'a/b.py:8']]);
    assert.ok(r.findings.every((f) => f.text.startsWith('possible')));
  });
  test('safe loaders, comments and strings are 0 and review, never a pass', () => {
    const files = { 'a.py': 'yaml.safe_load(x)\nyaml.load(x, Loader=yaml.SafeLoader)\nyaml.load(x, SafeLoader)\n# pickle.load(f)\ns = "yaml.load(x)"\n"""\npickle.loads(x)\n"""\n' };
    assert.equal(script('unsafe-load', files).code, 0);
    assert.equal(pack({ ...files, 'pyproject.toml': BUILD }, 'unsafe-load').item.status, 'review');
  });
  test('no Python file, or one too large to read, is 2', () => {
    assert.deepEqual(codes('unsafe-load', [{}, { 'big.py': '#'.repeat(2 * 1024 * 1024 + 1), 'a.py': '' }]), [2, 2]);
  });
});

describe('Trusted Publishing', () => {
  const release = (body) => ({ '.github/workflows/release.yml': body });
  const step = '    steps:\n      - uses: pypa/gh-action-pypi-publish@0000000000000000000000000000000000000000\n';
  test('a token is 1, id-token is review, neither is 2, no publishing is 2', () => {
    assert.equal(script('publishing', release(`${step}        with:\n          password: \${{ secrets.PYPI }}\n`)).code, 1);
    const trusted = script('publishing', release(`permissions:\n  id-token: write\n${step}`));
    assert.deepEqual([trusted.code, trusted.heuristic], [0, true]);
    assert.deepEqual(codes('publishing', [release(step), release('    steps:\n      - run: echo\n')]), [2, 2]);
  });
  const trusted = 'permissions:\n  id-token: write\n';
  test('a password of another step, such as a registry login, is not the token that publishes', () => {
    const login = '      - uses: docker/login-action@0000000000000000000000000000000000000000\n        with:\n          registry: ghcr.io\n          password: ${{ secrets.GITHUB_TOKEN }}\n';
    const other = '      - run: |\n          some-tool --token "$T"\n';
    for (const body of [`${trusted}${step}${login}`, `${trusted}    steps:\n${login}${step.replace('    steps:\n', '')}${other}`]) {
      assert.equal(script('publishing', release(body)).code, 0, body);
    }
  });
  test('a token in the step that publishes, or in an env the publisher reads, is 1', () => {
    const cases = [
      `${trusted}    steps:\n      - name: publish\n        with:\n          password: \${{ secrets.PYPI }}\n        uses: pypa/gh-action-pypi-publish@0000000000000000000000000000000000000000\n`,
      `${trusted}    steps:\n      - run: |\n          python -m build\n          twine upload --password "$P" dist/*\n`,
      `${trusted}    steps:\n      - run: uv publish\n        env:\n          UV_PUBLISH_TOKEN: \${{ secrets.PYPI }}\n`,
      `${trusted}env:\n  TWINE_PASSWORD: \${{ secrets.PYPI }}\njobs:\n  a:\n    steps:\n      - run: twine upload dist/*\n`,
    ];
    assert.deepEqual(cases.map((body) => script('publishing', release(body)).code), [1, 1, 1, 1]);
  });
});

// `pip-audit` alone audits whatever environment is active, and skips what it cannot collect.
test('each audit command of the pack names what it audits and is strict', () => {
  const pack = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'packs', 'python.json'), 'utf8'));
  const audits = pack.stack.verify.filter((v) => v.kind === 'audit');
  assert.deepEqual(audits.map((v) => v.needs?.[0].target), ['requirements.txt', 'pyproject.toml']);
  assert.match(audits[0].command, /^pip-audit --strict -r requirements\.txt$/);
  // With no static list, `pip-audit .` audits nothing and passes: the command refuses that first.
  assert.match(audits[1].command, /dependencies.*&& pip-audit --strict \.$/);
});
