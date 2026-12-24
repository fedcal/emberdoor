/**
 * What may be on the reading list of the inventory, and which names it keeps (REQ-ADOPT-004). A file is
 * hashed, measured and listed only when it is known to be safe; the tests look at everything the
 * command writes and prints, not at one field. Every value is invented.
 */
import { test, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cleanup } from './scan-helpers.mjs';
import { project, run, stored, entry, variables, sha256, everythingSaid } from './inventory-helpers.mjs';
import { dotenv, dockerfile, yamlBlocks } from '../lib/inventory/env-declare.mjs';
import { envReads } from '../lib/inventory/env-read.mjs';
import { loadRules } from '../lib/inventory/build.mjs';

after(cleanup);
const V = ['zebra', 'FIELD', '7041'].join('');
const BUDGET = ['--budget', '1000000'];

/** All cases in one project, each in a folder of its own; a name that has to be at the root says so. */
function check(cases) {
  const files = Object.fromEntries(Object.entries(cases).map(([, [rel, text]], i) => [`c${i}/${rel}`, text]));
  const root = project(files);
  const { built, text } = everythingSaid(root, ...BUDGET);
  assert.equal(built.code, 0, built.err);
  const inv = stored(root);
  const problems = [];
  for (const [i, [name, [rel, content]]] of Object.entries(cases).entries()) {
    const p = `c${i}/${rel}`;
    const e = entry(inv, p);
    if (!e) { problems.push(`${name}: no entry`); continue; }
    if (text.includes(sha256(path.join(root, p)))) problems.push(`${name}: its hash is told`);
    for (const key of ['sha256', 'bytes', 'tokens', 'size']) if (key in e) problems.push(`${name}: ${key} is stored`);
    if (inv.reading.read.some((f) => f.path === p)) problems.push(`${name}: on the reading list`);
    if (e.state === 'scanned') {
      const left = inv.reading.leftOut.find((f) => f.path === p);
      if (!/^not read, may hold values: ./.test(left?.reason ?? '')) problems.push(`${name}: left out without its reason (${left?.reason})`);
    }
    if (content.includes(V) && text.includes(V)) problems.push(`${name}: the value is told`);
  }
  assert.deepEqual(problems, []);
}

describe('REQ-ADOPT-004: a file that may hold a value is listed by path only', () => {
  test('environment files, whatever they hold', () => check({
    plain: ['.env', `PASSWORD=${V}\n`],
    'nothing in it': ['.env', ''],
    'only empty names': ['.env.example', 'PASSWORD=\n'],
    'a hash sign in double quotes': ['.env', `PASSWORD="#${V}"\n`],
    'a hash sign in single quotes': ['.env', `PASSWORD='#${V}'\n`],
    'a hash sign with no quotes': ['.env', `PASSWORD=#${V}\n`],
    'a dollar in single quotes': ['.env', `PASSWORD='$${V}'\n`],
    'commented out': ['.env', `# PASSWORD=${V}\n`],
    'commented out in an example': ['.env.example', `#API_KEY=${V}\n`],
    'the word null': ['.env', 'PASSWORD=null\n'],
    'a zero byte': ['.env', `PASSWORD=${V}\n\0\n`],
    'a line that is no pair': ['.env', `${V}\n`],
  }));

  test('other spellings and copies of an environment file', () => check(Object.fromEntries([
    '.env~', '.env-prod', '.env_production', '.env copy', 'env', 'env.production', 'prod.env.bak', 'app.env~', '.env.swp', '.env.local.bak', '.ENV', '.Env.Local',
    '.dev.vars', '.flaskenv', '#.env#', 'dotenv', 'env.txt', '.environment', 'backup/.env.2024', 'app.env.old', '.env,v', '.env/prod', '.env/deep/er/prod', '.envrc.local', '.envprod', '.env2', 'myenv.txt', 'env/notes.md', 'ENVIRONMENT.md', 'dbEnv.txt', '\uFF45\uFF4E\uFF56.txt',
  ].map((f) => [f, [f, `DB_HOST=${V}\n`]]))));

  test('files whose name or folder recalls credentials or settings', () => check(Object.fromEntries([
    '.pgpass', '.git-credentials', '.my.cnf', 'credentials.txt', '.vault_pass', 'application.properties', 'config/database.yml', 'appsettings.json', 'kubeconfig',
    'config/notes.md', 'src/settings.py', 'src/settings/prod.py', 'passwords.md', 'src/dbPassword.js', 'secrets/readme.md', 'MySecrets.txt', 'apikeys.js', 'keys.ts', 'app.conf', 'production.js', 'vault/list.md',
  ].map((f) => [f, [f, `1 ${V}\n`]]))));

  test('kinds of file that are not known as code or documents, or that exist to hold settings', () => check({
    'compose list, hash sign': ['compose.yml', `services:\n  a:\n    environment:\n      - HOSTED=#${V}\n`],
    'compose, hash sign in quotes': ['compose.yml', `services:\n  a:\n    environment:\n      HOSTED: "#${V}"\n`],
    'compose build arguments': ['compose.yml', `services:\n  a:\n    build:\n      args:\n        HOSTED: ${V}\n`],
    'compose command': ['compose.yml', `services:\n  a:\n    command: run ${V}\n`],
    'compose block of its own': ['compose.yml', `x-vars: &vars\n  HOSTED: ${V}\n`],
    'workflow input': ['.gitlab-ci.yml', `a:\n  with:\n    hosted: ${V}\n`],
    'circle environment': ['.circleci/x.yml', `jobs:\n  a:\n    environment:\n      HOSTED: ${V}\n`],
    jenkins: ['Jenkinsfile', `pipeline { environment { HOSTED = '${V}' } }\n`],
    'cluster secret': ['db.yaml', `apiVersion: v1\nkind: Secret\nstringData:\n  HOSTED: ${V}\n`],
    'cluster map': ['cm.yaml', `apiVersion: v1\nkind: ConfigMap\ndata:\n  HOSTED: ${V}\n`],
    'json data': ['data.json', `{"hosted":"${V}"}`],
    'unknown extension': ['thing.xyz', `${V}\n`],
    'no extension': ['thing', `${V}\n`],
    'a fixture of a test': ['tests/thing.json', `"${V}"\n`],
    'not text': ['notes.md', `x\n\0${V}`],
    'not text, far from the start': ['notes.md', `${'x\n'.repeat(9000)}\0${V}`],
  }));

  const NAMES = { 'PHP default': ['db.php', `<?php return ['p' => env('HOSTED', '${V}')];\n`] };
  const assigned = {
    js: `const password = "${V}";`, 'js object': `f({ dbPassword: '${V}' })`, 'js optional type': `let token?: string = "${V}"`, 'quoted key': `{"api_key" : "${V}"}`, constant: `export const STRIPE_KEY='${V}'`,
    'by index': `s["secret"] = "${V}"`, 'walrus': `passwd := "${V}"`, arrow: `'secret' => '${V}'`, 'far from its sign': `password${' '.repeat(900)}= "${V}"`, 'on the next line': `password =\n  "${V}"`, 'name goes on': `PASSWORD_FOR_THE_${'X'.repeat(300)} = "${V}"`,
    'typed the Go way': `var password string = "${V}"`, 'as an argument': `setPassword("${V}")`, 'as a second argument': `put("password", "${V}")`, 'compared with': `password === "${V}"`, fallback: `token || "${V}"`, flag: `run --password ${V}`, 'flag with a sign': `run --db-password=${V}`,
    url: `fetch("https://app:${V}@host/x")`, bearer: `Authorization: Bearer ${V}`, short: `pwd="${V}"`, 'short in a longer name': `dbPass = "${V}"`,
  };
  test('code and documents that assign to a name that reads as a credential', () => check({
    ...NAMES,
    ...Object.fromEntries(Object.entries(assigned).flatMap(([k, line]) => [[`${k}, code`, ['a.js', `1;\n${line}\n`]], [`${k}, document`, ['a.md', `# a\n\n    ${line}\n`]]])),
    'shell export': ['run.sh', `export HOSTED=${V}\n`],
    'Dockerfile command': ['Dockerfile', `FROM x\nRUN DB_PASSWORD=${V} ./x\n`],
    'Dockerfile inline file': ['Dockerfile', `FROM x\nCOPY <<EOF /app/x\nDB_PASSWORD=${V}\nEOF\n`],
    'script of a package': ['package.json', `{"name":"x","scripts":{"start":"DB_PASSWORD=${V} node ."}}`],
    'a default of a shell variable': ['run.sh', `echo "\${HOSTED:-${V}}"\n`],
    'a default that is set': ['run.sh', `: "\${HOSTED:=${V}}"\n`],
    'a user and its password for a command': ['run.sh', `curl -u me:${V} x\n`],
    'a password glued to its flag': ['run.md', `    mysql -h db -p${V} app\n`],
    'the same, at once': ['run.md', `    mysql -p${V}\n`],
    'a text after a name': ['build.gradle', `password '${V}'\n`],
    'a row of a table': ['notes.md', `| password | ${V} |\n`],
    'a short name': ['a.js', `const db = { pw: '${V}', userPw: '${V}' };\n`],
    'an export of a makefile': ['Makefile', `export HOSTED := ${V}\n`],
    'variable of a script': ['package.json', `{"name":"x","scripts":{"start":"HOSTED=${V} node ."}}`],
    'variable of a Dockerfile command': ['Dockerfile', `FROM x\nRUN HOSTED=${V} ./x\n`],
    'variable of a shell command': ['run.sh', `HOSTED=${V} ./x\n`],
    'a pair in a text file': ['notes.txt', `HOSTED=${V}\n`],
  }));

  test('code with a default beside the read of a variable, however it is written', () => {
    const rules = loadRules();
    const js = [`process.env.A || '${V}'`, `process.env.A ?? f('${V}')`, `process.env.A || cfg.a || '${V}'`, `process.env.A?.trim() || '${V}'`, `process.env.A.trim().toLowerCase() || '${V}'`, `(process.env.A as string) || '${V}'`, `process.env.A ||\n // x\n '${V}'`, `process.env.A ? process.env.A : '${V}'`, `process.env.A || cfg.a\n  || '${V}'`, `process.env.A = '${V}'`];
    for (const text of js) assert.equal(envReads(text, 'typescript', rules).literalDefault, true, text);
    assert.equal(envReads(`os.environ.get('A', f('${V}'))`, 'python', rules).literalDefault, true);
    assert.equal(envReads(`env::var("A").unwrap_or_else(|_| "${V}".into())`, 'rust', rules).literalDefault, true);
    for (const text of ['process.env.A', "process.env.A || ''", 'process.env.A || process.env.B;', 'f(process.env.A)', 'process.env.A ?? undefined\nconst b = 1']) assert.equal(envReads(text, 'typescript', rules).literalDefault, false, text);
  });

  test('a second name of the same file on disk is not a document', { skip: process.platform === 'win32' && 'link counts are not measured there' }, () => {
    const root = project({ '.env': `HOSTED=${V}\n` });
    fs.linkSync(path.join(root, '.env'), path.join(root, 'notes.md'));
    const { text } = everythingSaid(root, ...BUDGET);
    assert.ok(!text.includes(sha256(path.join(root, '.env'))));
    assert.ok(!stored(root).reading.read.some((f) => f.path === 'notes.md'));
  });

  test('what is known to be safe is still measured and listed', () => {
    const safe = { 'README.md': '# A project\n\nIt lists files.\n', 'src/index.js': 'export const a = process.env.A;\n', 'docs/guide.md': 'Read this.\n', 'package.json': { name: 'x', main: 'src/index.js' }, 'Dockerfile': 'FROM x\nRUN make\n', 'LICENSE': 'Free.\n', 'tests/a.test.js': 'test();\n', 'CLAUDE.md': 'Rules.\n' };
    const root = project({ ...safe, 'data.json': '{}', '.env': 'A=\n' });
    assert.equal(run(root, 'build', ...BUDGET).code, 0);
    const inv = stored(root);
    assert.deepEqual(inv.reading.read.map((f) => f.path).sort(), Object.keys(safe).sort());
    for (const e of inv.entries) {
      const listed = e.path in safe;
      for (const key of ['sha256', 'bytes', 'tokens']) assert.equal(key in e, listed, `${e.path} ${key}`);
    }
  });

  test('an untracked copy, and an ignored one, are treated the same with and without git', () => {
    for (const options of [{ add: false }, { repository: false }]) {
      const root = project({ '.gitignore': '.env-old\n.ENV\nx.Env\n', '.env-prod': `A=${V}\n`, '.env-old': `B=${V}\n`, 'x.Env': `C=${V}\n` }, options);
      assert.equal(run(root, 'build', ...BUDGET).code, 0);
      const inv = stored(root);
      for (const p of ['.env-prod', '.env-old', 'x.Env']) assert.equal(entry(inv, p)?.class, 'environment', `${p} ${JSON.stringify(options)}`);
      assert.deepEqual(variables(inv), ['A', 'B', 'C']);
      assert.ok(!inv.reading.read.some((f) => /env/i.test(f.path)));
    }
  });

  test('git is asked for every ignored file that the rules call an environment file', () => {
    const names = ['.env', '.env.local', '.env~', '.env-prod', 'env', 'env.production', 'app.env', 'app.env.old', '.envrc', '.envrc.local', '.flaskenv', '.dev.vars', '.ENV', '.env/prod', 'a/.env/prod', '.env,v', '#.env#'];
    const root = project({ '.gitignore': 'ign*/\n', ...Object.fromEntries(names.map((n, i) => [`ign${i}/${n}`, 'A=1\n'])) });
    assert.equal(run(root, 'build').code, 0);
    const inv = stored(root);
    assert.deepEqual(names.filter((n, i) => entry(inv, `ign${i}/${n}`)?.class !== 'environment'), []);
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
