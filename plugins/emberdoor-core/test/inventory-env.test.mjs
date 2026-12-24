/**
 * Environment variables in the inventory: names and places, never a value (REQ-ADOPT-003, -004).
 * Every planted value is assembled here while the test runs.
 */
import { test, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpDir, cleanup, materialise, FAKE } from './scan-helpers.mjs';
import { dotenv, dockerfile, yamlBlocks } from '../lib/inventory/env-declare.mjs';
import { envReads, composeReads } from '../lib/inventory/env-read.mjs';
import { loadRules } from '../lib/inventory/build.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'emberdoor.mjs');
after(cleanup);
const HOME = tmpDir('inventory-env-home-');
const ENV = {
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(GIT_|CLAUDE_|EMBERDOOR_)/i.test(k))),
  HOME, USERPROFILE: HOME, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(HOME, 'none'),
};
const emberdoor = (root, ...args) => spawnSync(process.execPath, [CLI, ...args], { cwd: root, env: { ...ENV, EMBERDOOR_PROJECT_DIR: root }, encoding: 'utf8' });
const rules = loadRules();
const names = (r) => r.names.map((n) => [n.name, n.value]);
const read = (text, language) => envReads(text, language, rules);

function repository(files) {
  const root = materialise(tmpDir('inventory-env-'), { '.emberdoor/config.json': {}, ...files });
  execFileSync('git', ['-C', root, 'init', '-q'], { env: ENV });
  execFileSync('git', ['-C', root, 'add', '-A'], { env: ENV });
  return root;
}
const stored = (root) => JSON.parse(fs.readFileSync(path.join(root, '.emberdoor', 'inventory', 'inventory.json'), 'utf8'));

function everyFile(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === '.git' ? [] : everyFile(path.join(dir, e.name))) : [path.join(dir, e.name)]));
}

describe('REQ-ADOPT-004: no environment value leaves its file', () => {
  /** Shaped like a credential, a plain word, and pieces that a careless reader takes for names. */
  let n = 0;
  const plain = () => { n += 1; return ['zebra', 'quilt', 'mango', 'tulip'][n % 4] + ['Field', 'river', 'STONE'][n % 3] + (7000 + n * 13); };
  const planted = [];
  const secret = (v = plain()) => { planted.push(v); return v; };
  const files = {
    '.gitignore': '.env\n',
    '.env': [
      `API_TOKEN=${secret(FAKE.GH)}`, `PLAIN=${secret()}`, `export QUOTED="${secret()}"`, `SINGLE='${secret()}' # ${secret()}`, 'EMPTY=',
      `MULTI="first ${secret()}`, `${secret()}=`, `${secret()}=second`, `last"`, 'AFTER=1',
      `CONT=one \\`, `${secret()}=`, '',
      `KEY=-----BEGIN ${'PRIVATE'} KEY-----`, `${secret()}=`, `-----END ${'PRIVATE'} KEY-----`,
      `${secret()} is malformed`, `: ${secret()}=x`, `=${secret()}`, `bad-${secret()}=${secret()}`,
      `${secret(['aGVsbG8', 'gd29ybGQgdGhpcyBpcw'].join(''))}==`,
      `OPEN="${secret()}`, `${secret()}=`,
    ].join('\n'),
    '.env.example': `API_TOKEN=${secret()}\nNEEDED=\n`,
    'compose.yml': [
      'services:', '  db:', '    image: x', '    environment:', `      DB_PASSWORD: ${secret()}`, `      URL: "${['postgres:', '', `u:${secret()}@db`, 'x'].join('/')}"`, `      MIXED: \${HOST:-${secret()}}`, '      BLOCK: |',
      `        ${secret()}: ${secret()}`, '      FROM_ENV: ${API_TOKEN}', `      ${'bad key'} ${secret()}`, '  web:', '    environment:', `      - LISTED=${secret()}`, `      - "QUOTED_ITEM=${secret()}"`, '      - PASSED', `      - ${secret()} x`,
      `    env: { FLOW: ${secret()} }`, `  flow:`, `    environment: { FLOW: "${secret()}" }`, '',
    ].join('\n'),
    '.github/workflows/ci.yml': [
      'on: push', 'env:', `  CI_SECRET: ${secret()}`, '  CI_REF: ${{ secrets.X }}', `  CI_OR: \${{ secrets.X || '${secret()}' }}`, 'jobs:', '  a:', '    steps:', '      - run: |', `          export INLINE=${secret()}`, `          env:`, `            echo ${secret()}`, '        env:', `          STEP: '${secret()}'`, '',
    ].join('\n'),
    'deploy.yaml': ['apiVersion: v1', 'kind: Pod', 'spec:', '  containers:', '    - env:', '        - name: K8S', `          value: ${secret()}`, '        - name: K8S_REF', '          valueFrom: {}', ''].join('\n'),
    Dockerfile: ['FROM x', `ENV A=${secret()} B="two ${secret()}=x" \\`, `    C=${secret()}`, `ENV OLD ${secret()} ${secret()}=y`, `ARG D=${secret()}`, `RUN echo ${secret()}`, ''].join('\n'),
    'src/a.js': [
      `const a = process.env.API_TOKEN || '${secret()}';`, `const b = process.env['${secret()} x'];`, `const { C1 = '${secret()},${secret()}', C2 } = process.env;`,
      `const d = process.env.FAR ??\n  "${secret()}";`, `process.env.SET = '${secret()}';`, `const t = process.env.T ? process.env.T : '${secret()}';`, `const u = process.env[\`${secret()}\${x}\`];`, '',
    ].join('\n'),
    'src/b.py': `import os\nX = os.environ.get("API_TOKEN", "${secret()}")\nY = os.getenv("${secret()} y")\nos.environ["PUT"] = "${secret()}"\n`,
    'package.json': `{ "name": "x", "scripts": { "test": "TOKEN=${secret()} node x", "${secret()} z": "1" }, "main": "${secret()}.js", }`,
    'ok/package.json': { name: 'ok', main: `./${secret()}.js`, scripts: { test: `T=${secret()} x`, start: secret() } },
    'ok/pyproject.toml': `[project]\nname = "ok"\n[project.scripts]\nok = "${secret()}.${secret()}:main"\n`,
    'notes.md': `token ${secret(FAKE.ANT)}\n`,
    'id_rsa': `${secret()}\n`,
  };

  test('not in stdout, stderr, a file written, or the reading list, for build, status, show and doctor', () => {
    const root = repository(files);
    const inputs = new Set(everyFile(root));
    assert.ok(planted.length > 50 && planted.every((v) => [...inputs].some((f) => fs.readFileSync(f, 'utf8').includes(v))), 'every value was planted');
    const runs = [['build', '--budget', '100000'], ['build'], ['build', '--budget', '100000'], ['status'], ['show'], ['show', '--json'], ...['modules', 'env', 'reading', 'files', 'ignored'].flatMap((v) => [['show', v], ['show', v, '--json']])];
    const outputs = runs.map((args) => { const r = emberdoor(root, 'inventory', ...args); assert.equal(r.status, 0, `${args.join(' ')}: ${r.stderr}`); return [args.join(' '), r.stdout + r.stderr]; });
    fs.appendFileSync(path.join(root, '.env'), `\nLATE=${secret()}\n`);
    fs.utimesSync(path.join(root, '.env'), new Date(), new Date(Date.now() + 5000));
    const late = emberdoor(root, 'inventory', 'status');
    assert.equal(late.status, 1);
    const doctor = emberdoor(root, 'doctor');
    assert.match(doctor.stdout, /inventory: \d+ files/);
    outputs.push(['late status', late.stdout + late.stderr], ['doctor', doctor.stdout + doctor.stderr]);
    const written = [...everyFile(root).filter((f) => !inputs.has(f)), ...everyFile(HOME)];
    assert.ok(written.some((f) => f.endsWith('inventory.json')));
    for (const f of written) outputs.push([f, fs.readFileSync(f, 'utf8')]);
    for (const [where, text] of outputs) for (const v of planted) assert.ok(!text.toLowerCase().includes(v.toLowerCase()), `a planted value is in: ${where}`);

    const inv = stored(root);
    const listed = new Set(inv.reading.read.map((f) => f.path));
    for (const f of ['.env', '.env.example', 'compose.yml', '.github/workflows/ci.yml', 'deploy.yaml', 'Dockerfile', 'src/a.js', 'src/b.py', 'notes.md', 'id_rsa']) assert.ok(!listed.has(f), `${f} holds a value and must not be on the reading list`);
    assert.deepEqual(inv.entries.filter((e) => 'sha256' in e).map((e) => e.path), ['ok/pyproject.toml'], 'only what is known to be safe has a hash');
    for (const e of inv.entries.filter((x) => x.notRead)) assert.ok(!('sha256' in e) && !('bytes' in e) && !('tokens' in e), `${e.path}: a hash or a size of a value can be guessed back`);
    const found = new Set(inv.environment.variables.map((v) => v.name));
    for (const name of ['API_TOKEN', 'PLAIN', 'QUOTED', 'SINGLE', 'EMPTY', 'MULTI', 'AFTER', 'CONT', 'KEY', 'DB_PASSWORD', 'URL', 'MIXED', 'BLOCK', 'LISTED', 'QUOTED_ITEM', 'PASSED', 'CI_SECRET', 'CI_REF', 'STEP', 'K8S', 'K8S_REF', 'A', 'B', 'C', 'OLD', 'D', 'C1', 'C2', 'FAR', 'SET', 'T', 'PUT']) assert.ok(found.has(name), `${name} is listed`);
  });

  test('a malformed line gives its file and number and nothing else', () => {
    const root = repository({ '.env': `OK=1\nnot a pair ${plain()}\n` });
    assert.equal(emberdoor(root, 'inventory', 'build').status, 0);
    assert.deepEqual(stored(root).environment.malformed, [{ path: '.env', line: 2 }]);
  });
});

describe('REQ-ADOPT-003: declarations matched with reads', () => {
  test('each name has the files that declare it, whether a value is there, and the lines that read it', () => {
    const root = repository({
      '.env': 'DB=x\nDEAD=\nPORT=1\n', '.env.example': 'DB=\nPORT=\n', 'compose.yml': 'services:\n  a:\n    environment:\n      PORT: ${PORT}\n',
      '.github/workflows/ci.yml': 'env:\n  DB: y\njobs:\n  a:\n    steps:\n      - run: echo $DB $LOCAL_ONLY\n',
      'a.js': '\nuse(process.env.DB);\nuse(process.env.MISSING);\n', 'b.py': 'import os\nos.environ["DB"]\nos.getenv("PORT")\n',
    });
    assert.equal(emberdoor(root, 'inventory', 'build').status, 0);
    const e = stored(root).environment;
    const v = (name) => e.variables.find((x) => x.name === name);
    assert.deepEqual(v('DB').declaredIn, [{ path: '.env', line: 1, value: 'present' }, { path: '.env.example', line: 1, value: 'empty' }, { path: '.github/workflows/ci.yml', line: 2, value: 'present' }]);
    assert.deepEqual(v('DB').readIn, [{ path: '.github/workflows/ci.yml', line: 6 }, { path: 'a.js', line: 2 }, { path: 'b.py', line: 2 }]);
    assert.deepEqual(v('PORT').declaredIn.map((d) => [d.path, d.value]), [['.env', 'present'], ['.env.example', 'empty'], ['compose.yml', 'reference']]);
    assert.deepEqual(e.undeclared, ['MISSING'], 'a shell variable no file declares is not reported');
    assert.deepEqual(e.unused, ['DEAD']);
    assert.deepEqual(e.mayBeIncomplete, []);
  });

  test('a name made at run time is a dynamic read and marks both lists', () => {
    const root = repository({ 'a.js': 'const k = 1;\nprocess.env[k];\n' });
    emberdoor(root, 'inventory', 'build');
    const e = stored(root).environment;
    assert.deepEqual(e.dynamicReads, [{ path: 'a.js', line: 2 }]);
    assert.equal(e.mayBeIncomplete.length, 1);
    assert.match(emberdoor(root, 'inventory', 'show', 'env').stdout, /Both lists may be incomplete/);
  });

  test('a language with no reader is named, not passed over', () => {
    const root = repository({ 'a.ex': 'System.get_env("X")\n' });
    emberdoor(root, 'inventory', 'build');
    assert.match(stored(root).environment.mayBeIncomplete.join(), /no reader for elixir/);
  });
});

describe('the readers', () => {
  test('dotenv: empty, quoted, commented and referenced values', () => {
    assert.deepEqual(names(dotenv('A=\nB=""\nC= # note\nD=$A\nE=${A}\nF=a#b\nexport G=1\r\n# H=1\nI="${A}"')), [['A', 'empty'], ['B', 'empty'], ['C', 'empty'], ['D', 'reference'], ['E', 'reference'], ['F', 'present'], ['G', 'present'], ['I', 'reference']]);
  });
  test('yaml: a list at the same indent, siblings after a block scalar, an anchor, an alias', () => {
    const text = ['a:', '  - run: |', '      env:', '        NOT: x', '    env:', '      YES: 1', 'b:', '  env: &shared', '    ANCHORED: 1', 'c:', '  env: *shared', 'd:', '  environment:', '  - SAME=1', '  other: 1', 'environment: production'].join('\n');
    const r = yamlBlocks(text, ['env', 'environment']);
    assert.deepEqual(r.names.map((x) => [x.name, x.line]), [['YES', 6], ['ANCHORED', 9], ['SAME', 14]]);
    assert.deepEqual(r.unread, [11]);
  });
  test('Dockerfile: both forms of ENV, ARG with and without a default', () => {
    assert.deepEqual(names(dockerfile('ENV A=1 B=\nENV C the=rest\nARG D\nARG E=2\nRUN x \\\n  ENV Z=1\n')), [['A', 'present'], ['B', 'empty'], ['C', 'present'], ['D', 'empty'], ['E', 'present']]);
  });
  test('code: a comparison is not a default, an empty text is not a value', () => {
    for (const [text, literal] of [["process.env.A === 'x'", false], ["process.env.A || ''", false], ["process.env.A || 'x'", true], ['process.env.A ?? 3000', true], ["f(process.env.A)", false], ['process.env?.A', false]]) {
      assert.equal(read(text, 'javascript').literalDefault, literal, text);
    }
    assert.equal(read("os.environ.get('A')", 'python').literalDefault, false);
    assert.equal(read("os.environ.get('A', 'x')", 'python').literalDefault, true);
  });
  test('each language with a reader finds a name, and every alias of a reader exists', () => {
    const samples = { javascript: 'process.env.X', typescript: 'import.meta.env.X', vue: 'process.env.X', svelte: 'process.env.X', python: 'os.getenv("X")', go: 'os.Getenv("X")', rust: 'env::var("X")', java: 'System.getenv("X")', kotlin: 'System.getenv("X")', scala: 'System.getenv("X")', csharp: 'Environment.GetEnvironmentVariable("X")', ruby: "ENV.fetch('X')", php: "getenv('X')" };
    assert.deepEqual(Object.keys(rules.envReaders).sort(), Object.keys(samples).sort());
    for (const [language, text] of Object.entries(samples)) assert.deepEqual(read(text, language).reads, [{ name: 'X', line: 1 }], language);
  });
  test('compose: a default is a value, an escaped dollar is not a read', () => {
    assert.deepEqual(composeReads('a: ${A} $${B} ${C:-d}'), { reads: [{ name: 'A', line: 1 }, { name: 'C', line: 1 }], dynamic: [], literalDefault: true });
  });
  test('a hostile one-line file is read in linear time', () => {
    const start = Date.now();
    for (const unit of ['{', 'process.env', 'process.env.A ?', '${', '} = ', 'process.env["', "process.env.A || "]) read(unit.repeat(Math.ceil(900_000 / unit.length)), 'javascript');
    assert.ok(Date.now() - start < 20_000);
  });
});
