/**
 * What the inventory keeps of a file, and which files it asks a model to read (REQ-ADOPT-004). It makes
 * no hash of its own: a file git tracks and nobody changed has the id git gave it, and any other has
 * none. The tests look at everything the command writes and prints. Every value is invented.
 */
import './fixtures/own-home.mjs';
import { test, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { cleanup, FAKE } from './scan-helpers.mjs';
import { project, run, git, stored, entry, variables, everythingSaid } from './inventory-helpers.mjs';
import { dotenv, dockerfile, yamlBlocks } from '../lib/inventory/env-declare.mjs';

after(cleanup);
const V = ['zebra', 'FIELD', '7041'].join('');
const BUDGET = ['--budget', '1000000'];

/** Every digest of these bytes that a program could have made, git's own way included. */
function digests(bytes) {
  const blob = Buffer.concat([Buffer.from(`blob ${bytes.length}\0`), bytes]);
  return ['md5', 'sha1', 'sha256', 'sha512'].flatMap((a) => [bytes, blob].flatMap((b) => ['hex', 'base64'].map((e) => crypto.createHash(a).update(b).digest(e))));
}
const idOf = (root, rel) => git(root, 'ls-files', '--stage', '--', rel).split(' ')[1];
const listed = (inv) => inv.reading.read.map((f) => f.path).sort();
const why = (inv, rel) => inv.reading.leftOut.find((f) => f.path === rel)?.reason;
/** Lines long enough for their count of bytes to be a number of its own in the output. */
const body = (text) => `${text}\n${'# filling\n'.repeat(1234)}`;

describe('REQ-ADOPT-004: the inventory makes no hash and tells no size', () => {
  const same = { 'a.js': body('1;'), 'data.json': '{}', '.env.example': `A=${V}\n`, 'Makefile': `DB_PASSWORD ?= ${V}\n`, id_rsa: `${V}\n` };

  test('a committed file that can be on the reading list and nobody changed has the id git gave it', () => {
    const root = project(same);
    const { text } = everythingSaid(root, ...BUDGET);
    const inv = stored(root);
    for (const rel of ['a.js', 'data.json', 'Makefile']) {
      const e = entry(inv, rel);
      assert.deepEqual([e.git, e.id], ['unchanged', idOf(root, rel)], rel);
      const bytes = fs.readFileSync(path.join(root, rel));
      for (const d of digests(bytes)) assert.ok(d === e.id || !text.includes(d), `${rel}: a digest that is not git's`);
    }
    for (const e of inv.entries) for (const key of ['sha256', 'hash', 'bytes', 'size', 'mtimeMs', 'ctimeMs']) assert.ok(!(key in e), `${e.path} ${key}`);
    assert.ok(!text.includes(V));
  });

  /** Files that are off the list for each reason, with contents that a hash would give away. */
  const off = {
    '.env': `DB_PASSWORD=${V}\n`, '.env.example': `A=${V}\n`, 'env.txt': `B=${V}\n`, '.npmrc': `x=${V}\n`, id_rsa: `${V}\n`,
    'found.js': `const x = '${FAKE.GH}'; // ${V}\n`, 'data.bin': `${V}\0\0`,
  };
  const isPathOnly = (root, inv, text, rel) => {
    const e = entry(inv, rel);
    assert.deepEqual(['id', 'tokens', 'commit'].filter((k) => k in e), [], `${rel} ${JSON.stringify(e)}`);
    const bytes = fs.readFileSync(path.join(root, rel));
    for (const d of [...digests(bytes), ...digests(Buffer.from(V))]) assert.ok(!text.includes(d), `${rel}: a digest is told`);
  };
  for (const [how, options] of [['committed', {}], ['staged and not committed', { commit: false }], ['not tracked', { add: false }]]) {
    test(`a file off the reading list has no id, size or token estimate: ${how}`, () => {
      const root = project({ 'a.js': '1;\n', ...off }, options);
      const { built, text } = everythingSaid(root, ...BUDGET);
      assert.equal(built.code, 0, built.err);
      const inv = stored(root);
      for (const rel of Object.keys(off)) { isPathOnly(root, inv, text, rel); assert.ok(!listed(inv).includes(rel), rel); }
      assert.ok(!text.includes(V));
    });
  }

  test('a file that is off the list because it was staged by mistake leaves nothing behind in the inventory', () => {
    const root = project({ 'a.js': '1;\n' });
    fs.writeFileSync(path.join(root, '.env'), off['.env']);
    git(root, 'add', '.env');
    run(root, 'build');
    git(root, 'rm', '-q', '--cached', '.env');
    fs.writeFileSync(path.join(root, '.gitignore'), '.env\n');
    assert.equal(run(root, 'status').code, 1);
    isPathOnly(root, stored(root), everythingSaid(root, ...BUDGET).text, '.env');
  });

  test('a source file that is staged and not committed is on the list and has no id', () => {
    const root = project({ 'a.js': '1;\n', 'b.js': '1;\n' });
    fs.writeFileSync(path.join(root, 'new.js'), body('2;'));
    fs.writeFileSync(path.join(root, 'b.js'), body('3;'));
    git(root, 'add', '-A');
    const { text } = everythingSaid(root, ...BUDGET);
    const inv = stored(root);
    for (const rel of ['new.js', 'b.js']) {
      assert.deepEqual([entry(inv, rel).git, 'id' in entry(inv, rel)], ['staged', false], rel);
      for (const d of digests(fs.readFileSync(path.join(root, rel)))) assert.ok(!text.includes(d), rel);
      assert.ok(listed(inv).includes(rel));
    }
    git(root, 'commit', '-qm', 'two');
    assert.equal(run(root, 'build').code, 0);
    assert.equal(entry(stored(root), 'new.js').id, idOf(root, 'new.js'));
  });

  test('a repository with no commit has no id at all', () => {
    const root = project(same, { commit: false });
    assert.equal(run(root, 'build').code, 0);
    assert.deepEqual(stored(root).entries.filter((e) => 'id' in e), []);
  });

  test('a project below the top of its repository has the ids of its own files', () => {
    const top = project({ 'app/.emberdoor/config.json': {}, 'app/a.js': 'one\n', 'a.js': 'two\n' });
    const root = path.join(top, 'app');
    assert.equal(run(root, 'build').code, 0);
    assert.equal(entry(stored(root), 'a.js').id, idOf(top, 'app/a.js'));
  });

  test('a changed file is called changed; an untracked and an ignored one have a path and names', () => {
    const root = project({ ...same, '.gitignore': '.env\nignored.env\n' });
    fs.writeFileSync(path.join(root, 'a.js'), body(`const x = '${V}';`));
    fs.writeFileSync(path.join(root, '.env.example'), body(`B=${V}`));
    const files = { '.env': body(`C=${V}`), 'ignored.env': body(`D=${V}`), 'new.js': body(`const y = '${V}';`), 'new.md': body(V) };
    for (const [rel, text] of Object.entries(files)) fs.writeFileSync(path.join(root, rel), text);
    const { text } = everythingSaid(root, ...BUDGET);
    const inv = stored(root);
    for (const rel of ['a.js', '.env.example']) assert.deepEqual([entry(inv, rel).git, 'id' in entry(inv, rel)], ['changed', false], rel);
    for (const rel of Object.keys(files)) {
      const allowed = new Set(['path', 'class', 'language', 'ignored', 'state', 'git', 'leftOut']);
      assert.deepEqual(Object.keys(entry(inv, rel)).filter((k) => !allowed.has(k)), [], rel);
      assert.equal(entry(inv, rel).git, 'untracked');
    }
    for (const rel of ['a.js', '.env.example', ...Object.keys(files)]) {
      const bytes = fs.readFileSync(path.join(root, rel));
      for (const d of digests(bytes)) assert.ok(!text.includes(d), `${rel}: a digest is told`);
      assert.ok(!new RegExp(`\\b${bytes.length}\\b`).test(text), `${rel}: its size is told`);
    }
    for (const rel of Object.keys(files)) assert.ok(!listed(inv).includes(rel), rel);
    assert.ok(!text.includes(V));
    assert.deepEqual(variables(inv), ['B', 'C', 'D']);
  });

  test('with no git: paths and names, and no reading list', () => {
    const root = project({ ...same, '.env': `A=${V}\n` }, { repository: false });
    const { built, text } = everythingSaid(root, ...BUDGET);
    assert.equal(built.code, 0, built.err);
    const inv = stored(root);
    for (const e of inv.entries) assert.deepEqual(Object.keys(e).filter((k) => ['id', 'git', 'tokens'].includes(k)), [], e.path);
    for (const rel of Object.keys(same)) for (const d of digests(fs.readFileSync(path.join(root, rel)))) assert.ok(!text.includes(d), rel);
    assert.equal(inv.reading.read, null);
    assert.match(built.out, /Reading list: not made: .*no git repository/);
  });

  test('a file that was only touched keeps its id; one with the same length and time does not', () => {
    const root = project({ 'a.js': '1111\n', 'b.js': '2222\n' });
    const T = new Date('2026-01-01T00:00:00Z');
    fs.utimesSync(path.join(root, 'a.js'), T, T);
    fs.utimesSync(path.join(root, 'b.js'), T, T);
    git(root, 'add', '-A');
    fs.utimesSync(path.join(root, 'a.js'), new Date(), new Date());
    fs.writeFileSync(path.join(root, 'b.js'), '3333\n');
    fs.utimesSync(path.join(root, 'b.js'), T, T);
    assert.equal(run(root, 'build').code, 0);
    assert.deepEqual([entry(stored(root), 'a.js').git, entry(stored(root), 'b.js').git], ['unchanged', 'changed']);
  });

  test('no filter of the project is started to compare a file', { skip: process.platform === 'win32' && 'the planted program is a shell script' }, () => {
    const root = project({ '.gitattributes': '* filter=x\n', 'a.js': '1;\n' });
    const proof = path.join(root, 'started');
    for (const k of ['clean', 'smudge', 'process']) git(root, 'config', `filter.x.${k}`, `touch '${proof}'; cat`);
    fs.writeFileSync(path.join(root, 'a.js'), '2;\n');
    assert.equal(run(root, 'build').code, 0);
    assert.equal(run(root, 'status').code, 0);
    assert.ok(!fs.existsSync(proof));
  });
});

describe('REQ-ADOPT-004: the reading list leaves a file out for three reasons only', () => {
  /** Ways to write a value that no scanner here knows, from the second review; the pages say that they are not recognised. */
  const ordinary = {
    'Makefile': `DB_PASSWORD ?= ${V}\n`, 'cli.py': `p.add_argument('--password', default='${V}')\n`, 'a.js': `opts.password ||= '${V}';\n`, 'token.js': 'const tokens = estimateTokens(text);\n', 'a.php': `<?php $dbpass = '${V}';\n`,
    'README.md': `| Password | the main one | ${V} |\n`, 'run.sh': `sshpass -p ${V} ssh h\n`, 'src/config/index.ts': "export const port = process.env.PORT || '3000';\n", 'src/settings.py': 'DEBUG = False\n', 'keys.go': 'package keys\n',
    'Dockerfile': 'FROM x\nENV A=1\n', 'package.json': { name: 'x', scripts: { start: 'NODE_ENV=test node .' } }, 'compose.yml': 'services:\n  a:\n    environment:\n      A: x\n', '.github/workflows/ci.yml': 'env:\n  A: x\n', 'data.json': '{}', 'tests/config.test.js': 'test("password: x");\n', 'docs/environment.md': 'Set A.\n', 'LICENSE': 'Free.\n', 'other.xyz': 'x\n',
  };

  test('ordinary files that git tracks are on it, whatever they are called and however they write a pair', () => {
    const root = project(ordinary);
    assert.equal(run(root, 'build', ...BUDGET).code, 0);
    assert.deepEqual(listed(stored(root)), ['.emberdoor/config.json', ...Object.keys(ordinary)].sort());
  });

  test('environment files, names of credential files and what the scanner finds are not', () => {
    const root = project({
      'ok.js': '1;\n', '.env': 'A=\n', '.env.example': 'A=\n', 'env.txt': 'A=1\n', 'app.env.old': 'A=1\n',
      'id_rsa': 'x\n', '.npmrc': 'x\n', '.pgpass': 'x\n', 'credentials.txt': 'x\n', '.my.cnf': 'x\n',
      'found.js': `const x = '${FAKE.GH}';\n`, 'found.md': `Use ${FAKE.ANT} here.\n`, 'url.py': `u = "${['postgres:', '', `app:${V}@db.example.com`, 'x'].join('/')}"\n`,
    });
    const { text } = everythingSaid(root, ...BUDGET);
    const inv = stored(root);
    assert.deepEqual(listed(inv), ['.emberdoor/config.json', 'ok.js']);
    for (const rel of ['.env', '.env.example', 'env.txt', 'app.env.old']) assert.match(why(inv, rel), /is an environment file/, rel);
    for (const rel of ['found.js', 'found.md', 'url.py']) { assert.match(why(inv, rel), /secret scanner/, rel); assert.ok(!('tokens' in entry(inv, rel))); }
    for (const rel of ['id_rsa', '.npmrc', '.pgpass', 'credentials.txt', '.my.cnf']) assert.equal(entry(inv, rel).reason, 'sensitive-name', rel);
    for (const planted of [FAKE.GH, FAKE.ANT, V]) assert.ok(!text.includes(planted));
  });

  test('data files with a credential word in the name, and login files of tools, are named and not opened', () => {
    const closed = [
      'credentials.json', 'credentials.prod.json', 'my-credentials.json', 'credential.yaml', 'secret.yml', 'secrets.prod.yml', 'prod_secrets.toml', 'secrets-old.ini', 'passwords.xlsx', 'password.txt', 'team passwords.csv',
      'db.password.properties', 'my-secret', 'deploy/credentials', 'Secrets.JSON', '.dockercfg', '.docker/config.json', 'auth.json', 'app/auth.json',
    ];
    const open = [
      'credentials.ts', 'secrets.test.mjs', 'src/secrets.py', 'password-reset.tsx', 'secret-scan.sh', 'passwords.md', 'docs/secrets/page.json', 'credentialsx.json', 'secretary.json', 'mysecrets.json', 'auth.ts', 'auth.config.json', 'docker/config.json',
    ];
    const root = project(Object.fromEntries([...closed, ...open].map((rel, i) => [rel, `${i}\n`])));
    assert.equal(run(root, 'build', ...BUDGET).code, 0);
    const inv = stored(root);
    for (const rel of closed) assert.deepEqual([entry(inv, rel).reason, 'id' in entry(inv, rel)], ['sensitive-name', false], rel);
    assert.deepEqual(listed(inv), ['.emberdoor/config.json', ...open].sort());
  });

  test('a file git does not track is not, and one that was changed is', () => {
    const root = project({ 'a.js': '1;\n' });
    fs.writeFileSync(path.join(root, 'a.js'), '2;\n');
    fs.writeFileSync(path.join(root, 'new.js'), '1;\n');
    assert.equal(run(root, 'build', ...BUDGET).code, 0);
    const inv = stored(root);
    assert.deepEqual(listed(inv), ['.emberdoor/config.json', 'a.js']);
    assert.match(why(inv, 'new.js'), /git does not track/);
  });

  test('a file that is not text is not', () => {
    const root = project({ 'pic.png': '\x7fPNG\0\0' });
    assert.equal(run(root, 'build', ...BUDGET).code, 0);
    assert.match(why(stored(root), 'pic.png'), /is not text/);
  });

  test('no output says that a file is known to be safe', () => {
    const root = project(ordinary);
    assert.doesNotMatch(everythingSaid(root, ...BUDGET).text, /known to be safe|never/i);
  });
});

describe('REQ-ADOPT-004: the pages state the limits', () => {
  const page = (lang) => fs.readFileSync(new URL(`../../../site/src/content/docs/${lang}/how-to/inventory-a-repository.md`, import.meta.url), 'utf8').replace(/\s+/g, ' ');
  for (const [lang, form, opened, piece, names] of [
    ['en', /is not recognised when the scanner does not know its form/, /any agent that opens it reads the password/, /a piece of a value .* can still be taken for a name/, /a fixed list of names.* Any other name is not recognised/],
    ['it', /non viene riconosciuta quando lo scanner non ne conosce la forma/, /ogni agente che lo apre legge la password/, /un pezzo di valore .* può ancora essere preso per un nome/, /un elenco fisso di nomi.* Ogni altro nome non viene riconosciuto/],
  ]) test(lang, () => { for (const said of [form, opened, piece, names]) assert.match(page(lang), said); });
});

describe('REQ-ADOPT-004: environment files under any usual name', () => {
  test('other spellings and copies are of the class, tracked, untracked or ignored', () => {
    const names = ['.env', '.env.local', '.env~', '.env-prod', '.env_production', '.env copy', 'env', 'env.production', 'prod.env.bak', 'app.env', 'app.env.old', '.envrc', '.envrc.local', '.flaskenv', '.dev.vars', '.ENV', 'x.Env', '.env/prod', 'a/.env/prod', '.env,v', '#.env#', '.envprod', 'env.txt', '.environment'];
    const files = Object.fromEntries(names.map((n, i) => [`d${i}/${n}`, 'A=1\n']));
    for (const [ignore, options] of [['', {}], ['', { add: false }], ['d*/\n', {}], ['', { repository: false }]]) {
      const root = project({ '.gitignore': ignore, ...files }, options);
      assert.equal(run(root, 'build').code, 0);
      const inv = stored(root);
      assert.deepEqual(Object.keys(files).filter((rel) => entry(inv, rel)?.class !== 'environment'), [], JSON.stringify([ignore, options]));
    }
  });
});

describe('REQ-ADOPT-004: a name is kept only from a line that is understood', () => {
  const kept = (r) => r.names.map((n) => n.name);
  const cases = {
    'a value over lines, short last piece': ['.env', `KEY=${'Ab3d'.repeat(16)}\nq7Rz1Kd=\nAFTER=1\n`, ['q7Rz1Kd']],
    'a value over lines, a middle piece': ['.env', `CERT=${'Ab3d'.repeat(16)}\n${'Xy9z'.repeat(16)}\nzebratail=\n`, ['zebratail']],
    'a piece after an empty name': ['.env', 'KEY=\nZm9v_YmFyYmF6cXV4_MDEyMzQ1Njc4OWFi=\n', ['Zm9v_YmFyYmF6cXV4_MDEyMzQ1Njc4OWFi']],
    'two signs at the end': ['.env', 'KEY=\nzebratail==\n', ['zebratail']],
    'capital letters and digits only': ['.env', 'KEY=\nMFRGG43FMZQ=\n', ['MFRGG43FMZQ']],
    'a path that ends with a backslash': ['.env', 'DIR="C:\\app\\"\nNOTE="first\ntokenPIECE9=x"\n', ['tokenPIECE9']],
    'the same, closed by chance': ['.env', 'DIR="C:\\app\\"\nNOTE="\ntokenPIECE9=x\n"\n', ['tokenPIECE9']],
    'a quote that was never closed': ['.env', 'A="one\nB="two"\ntulipPIECE=\nx"\n', ['tulipPIECE']],
    'closed by the quote of the next name': ['.env', 'A="one\nB="\ntulipPIECE=3\n"\n', ['tulipPIECE']],
    'a backslash at the end': ['.env', 'A=one \\\ntulipPIECE=three\n', ['tulipPIECE']],
    'a command that goes on below': ['.env', 'A=$(cat <<EOF\ntulipPIECE=1\nEOF\n)\n', ['tulipPIECE']],
    'a bracket that closes below': ['.env', 'A={ "k": [\ntulipPIECE=1\n] }\n', ['tulipPIECE']],
    'a key with no end': ['.env', `K=-----BEGIN ${'X'}-----\nabc\ntulipPIECE=1\n`, ['tulipPIECE']],
    'words after a value': ['Dockerfile', 'FROM x\nENV PASSWORD=correct horse battery\n', ['correct', 'horse', 'battery']],
    'words after a value, ARG': ['Dockerfile', 'FROM x\nARG PASSWORD=correct horse\n', ['correct', 'horse']],
    'an open quote': ['Dockerfile', 'FROM x\nENV PASSWORD="correct horse battery\n', ['correct', 'horse', 'battery']],
    'an open quote with a pair in it': ['Dockerfile', 'FROM x\nENV PASSWORD="correct horse=battery\n', ['correct', 'horse', 'battery']],
    'text of an inline file': ['Dockerfile', 'FROM x\nRUN <<EOF\nENV tulipPIECE=1\nARG tulipPIECE\nEOF\nENV A=1\n', ['tulipPIECE'], 'understood'],
    'a stray item': ['compose.yml', 'services:\n  a:\n    environment:\n      - PASSED\n      - hunterZEBRA99\n', ['hunterZEBRA99']],
    'a quoted text over lines': ['compose.yml', 'services:\n  a:\n    environment:\n      A: "one\n      tulipPIECE: two"\n      B: 1\n', ['tulipPIECE']],
    'a quoted text that looks like a block': ['compose.yml', 'services:\n  a:\n    command: "one\n    environment:\n      tulipPIECE: two"\n', ['tulipPIECE'], 'understood'],
    'a comment in a list of names': ['a.js', 'const { A, /* old, tulipPIECE, x */ B } = process.env;\n', ['tulipPIECE']],
  };
  test('pieces of a value are neither stored nor printed, and the file is marked', () => {
    const problems = [];
    for (const [name, [rel, text, pieces, understood]] of Object.entries(cases)) {
      const root = project({ [rel]: text });
      const { built, text: said } = everythingSaid(root, ...BUDGET);
      if (built.code !== 0) problems.push(`${name}: exit ${built.code}`);
      for (const p of pieces) if (said.includes(p)) problems.push(`${name}: ${p} is told`);
      if (understood) continue; // the text was recognised for what it is
      const inv = stored(root);
      if (!inv.environment.mayBeIncomplete.length) problems.push(`${name}: the lists do not say that something was not understood`);
      if (rel !== 'a.js' && entry(inv, rel).partlyUnderstood !== true) problems.push(`${name}: not marked as partly understood`);
    }
    assert.deepEqual(problems, []);
  });

  test('a line that is not understood gives its number, and names come back after a blank line', () => {
    const r = dotenv('A=1\nnot a pair\nB=2\n\nC=3\nMY-NAME=x\nD=4\n');
    assert.deepEqual(kept(r), ['A', 'C', 'D']);
    assert.deepEqual(r.malformed, [2, 3, 6]);
  });

  test('after an unclosed quote nothing more is taken from the file', () => {
    const r = dotenv('A=1\nB="two\nC=3\n\nD=4\n');
    assert.deepEqual([kept(r), r.unread], [['A'], [2]]);
  });

  test('ordinary files are understood whole', () => {
    const env = dotenv('# note\nexport A=1\nB = two words # note\nDB_URL="a b" # note\nM="one\ntwo"\nlower_case=\nS3_KEY=\nConnectionStrings__Main=x\nJ=\'{"a": "b"}\'\nMSG=it\'s\nOPTS=-Dx="y"\n');
    assert.deepEqual([kept(env), env.malformed, env.unread], [['A', 'B', 'DB_URL', 'M', 'lower_case', 'S3_KEY', 'ConnectionStrings__Main', 'J', 'MSG', 'OPTS'], [], []]);
    const docker = dockerfile('ENV A=1 B="x y" \\\n  # note\n  C=a\\ b\nARG version\nARG D=2\nENV E the rest = of it\n');
    assert.deepEqual([kept(docker), docker.malformed, docker.unread], [['A', 'B', 'C', 'version', 'D', 'E'], [], []]);
    const yaml = yamlBlocks('env:\n  A: "x: y" # note\n  B: \'it\'\'s\'\n  C: [1, 2]\n  D: |\n    x: y\n  E:\n', ['env']);
    assert.deepEqual([yaml.names.map((n) => [n.name, n.value]), yaml.malformed, yaml.unread], [[['A', 'present'], ['B', 'present'], ['C', 'present'], ['D', 'present'], ['E', 'empty']], [], []]);
  });

  test('whether a value is there', () => {
    const state = (text) => dotenv(text).names[0].value;
    for (const text of ['A="#x"', "A='#x'", 'A=#x', "A='$x'", 'A=null']) assert.equal(state(text), 'present', text);
    for (const text of ['A=', 'A= # x', 'A=""']) assert.equal(state(text), 'empty', text);
    assert.equal(yamlBlocks('environment:\n  - A=#x\n', ['environment']).names[0].value, 'present');
  });

  test('a file with old Mac line ends, and two names in one export, lose nothing in silence', () => {
    assert.deepEqual(kept(dotenv('A=1\rB_TWO=2\rC=3\r')), ['A', 'B_TWO', 'C']);
    assert.deepEqual(dotenv('export A=1 B=2\nC=1\n').malformed, [1]);
  });
});
