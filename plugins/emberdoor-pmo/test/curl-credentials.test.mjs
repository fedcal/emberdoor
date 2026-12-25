// Issue #305: no instruction in plugins/ may put a credential on a command line, where the process
// list shows it. curl gets it on standard input, through `curl --config -`; psql and pg_dump connect
// by service name. The check reads text: it knows the forms below, not every way a shell can write one.
// A password written inside a database address has no case here: the secret gate refuses to write one.
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PLUGINS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ASSET = /(\.(md|ya?ml|sh|json|mjs|js|ps1|tf|py|ts|txt)|Dockerfile[\w.-]*)$/;

const assets = fs.readdirSync(PLUGINS, { recursive: true }).map((f) => String(f).replace(/\\/g, '/'))
  .filter((f) => ASSET.test(f) && !/(^|\/)(test|node_modules)\//.test(f) && fs.statSync(path.join(PLUGINS, f)).isFile())
  .map((file) => ({ file, text: fs.readFileSync(path.join(PLUGINS, file), 'utf8').replace(/\r\n/g, '\n') }));

const COMMAND = /(?<![\w.-])(?:curl(?:\.exe)?|wget|glab|gh|psql|pg_dump|pg_restore|mysql|redis-cli|docker login)(?=[ \t]+\S)|(?<![\w./:-])https?(?=[ \t]+(?:-a\b|--auth\b|GET |POST |PUT |PATCH |DELETE ))/g;

/** Each command from its name to the next unquoted `|`, `;`, `&` or line end; quotes may span lines. */
export function commands(text) {
  // A trailing backslash (shell) or backtick after a space (PowerShell) continues the line.
  const joined = text.replace(/(\\| `)\n\s*/g, ' ');
  return [...joined.matchAll(COMMAND)].map((m) => {
    let quote = '';
    let end = m.index;
    for (; end < joined.length && end - m.index < 1500; end += 1) {
      const c = joined[end];
      if (quote) {
        if (c === '\\' && quote === '"') end += 1;
        else if (c === quote) quote = '';
      } else if ((c === '"' || c === "'") && !/[A-Za-z]/.test(joined[end - 1])) quote = c;
      else if ('|;&`\n'.includes(c)) break;
    }
    return joined.slice(m.index, end);
  });
}

const SECRET_NAME = /\$\{?(env:)?\w*(TOKEN|SECRET|PASSWORD|PASSWD|PASS\b|API_?KEY|COOKIE|CREDENTIAL)|\$\{?(env:)?(\w+_)?(PAT|VT)\b/i;
const HEADER = /(\s-[A-Za-z]*H|--header)[\s=]*["']?\s*(Authorization|Cookie|PRIVATE-TOKEN|JOB-TOKEN|X-API-KEY|Api-Key|X-Vault-Token|X-Auth-Token)\b/;
const ADDRESS = ['a password in the address', /:\/\/[^\s/"']*:\$/];
const CURL = [
  ['a credential variable', SECRET_NAME],
  ['a user or cookie option', /\s(-[A-Za-z]*[ub](?=[\s="'$])|-[sSfLkIvG]*u[^\s"']+:|(--user|--cookie|--oauth2-bearer|--proxy-user)(?=[\s="']))/],
  ['a credential header', HEADER],
  ADDRESS,
];
const DATABASE = [
  ['a connection address variable', /\$\{?\w*(URL|URI|DSN|CONN\w*)\b/i],
  ['a password in the arguments', /password=/i],
  ADDRESS,
  ['a credential variable', SECRET_NAME],
];
const OTHER = [
  ['a credential variable', SECRET_NAME],
  ['a credential header', HEADER],
  ['a token or password option', /\s(--token|--password|--auth)(?=[\s=])/],
];
const rules = (command) => (/^curl/.test(command) ? CURL : /^(psql|pg_)/.test(command) ? DATABASE : OTHER);
// Anywhere in the text: an option list kept in a variable or an array, outside the command itself.
const LOOSE = [
  ['a credential header with a variable', /(-H|--header)[\s=]*["'](Authorization|PRIVATE-TOKEN|X-Vault-Token|X-API-KEY):[^"'\n]*\$/],
  ['a user option with a variable password', /(^|\s)(-u|--user)[\s=]*"?\$\{?\w+\}?:\$/m],
];
export const exposures = (text) => [
  ...commands(text).flatMap((c) => rules(c).filter(([, re]) => re.test(c)).map(([what]) => `${what}: ${c.slice(0, 90)}`)),
  ...LOOSE.filter(([, re]) => re.test(text)).map(([what]) => what),
];

test('the check catches every way of passing a credential it knows', () => {
  for (const text of [
    'curl -sS -u "$JIRA_EMAIL:$JIRA_API_TOKEN" "$URL"',
    'curl -sSu "$A:$B" "$URL"',
    'curl --user "$A:$B" "$URL"',
    'curl -H "Authorization: Bearer $SLACK_BOT_TOKEN" https://x.example',
    'curl -sSH "Authorization: Bearer $T" https://x.example',
    'curl --header="PRIVATE-TOKEN: $GL" https://x.example',
    'curl -sSI -H "Cookie: __Host-session=<value>" "$BASE/account"',
    'curl -d "token=$API_TOKEN" https://x.example',
    'curl -sS "https://x.example/?key=${MY_APIKEY}"',
    "curl -sS \\\n  --data-urlencode \"t=$DEPLOY_SECRET\" https://x.example",
    "curl -sS -X POST https://slack.com/api/chat.postMessage --data '{\n  \"text\": \"hi\"\n}' \\\n  -H \"Authorization: Bearer $SLACK_BOT_TOKEN\"",
    "curl -d '{\n\"a\": 1\n}' -H \"Authorization: Bearer $T\" https://x.example",
    'curl -sS https://x.example/a?t=$GH_PAT',
    'curl -d "p=$PASS" https://x.example',
    'curl https://me:$PW@x.example',
    'curl -H "X-Vault-Token: $VT" https://x.example',
    'curl -ume@example.com:abc https://x.example',
    'curl api.example.com -u "$A"',
    'curl.exe -u me:REDACTED https://x.example',
    'opts=(-H "Authorization: Bearer $T")\ncurl "${opts[@]}" https://x.example',
    'wget --password="$P" https://x.example',
    'http -a "$USER:$PASSWORD" GET x.example',
    'glab auth login --token "$T"',
    'gh api -H "Authorization: token $T" /user',
    'psql "$DATABASE_URL" -c "select 1"',
    'pg_dump --schema-only "$PROD_READONLY_URL"',
    'psql "host=db password=$X"',
    'psql -h db -v p="$DB_PASS"',
    'curl.exe -H `\n  "Authorization: Bearer $env:SLACK_BOT_TOKEN" https://x.example',
  ]) assert.ok(exposures(text).length > 0, text);
  for (const text of [
    "printf '%s' \"$SLACK_BOT_TOKEN\" | sed 's/x/y/' | curl -sS --config - https://slack.com/api/auth.test",
    'curl -sS --config - "$JIRA_BASE_URL/rest/api/3/project/$KEY"',
    'PGSERVICE=app_dev psql -c "select 1"',
    'psql service=prod_readonly -f query.sql',
    'gh issue list --json number',
  ]) assert.deepEqual(exposures(text), [], text);
});

test('no asset passes a credential as an argument', () => {
  assert.deepEqual(assets.flatMap(({ file, text }) => exposures(text).map((e) => `${file}: ${e}`)), []);
});

// The commands as written: every bash line that feeds curl its configuration, in the Markdown assets
// and in the data the integration guides are generated from.
const data = JSON.parse(fs.readFileSync(path.join(PLUGINS, 'emberdoor-core', 'data', 'integrations.json'), 'utf8'));
const strings = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);
const piped = [
  ...assets.filter(({ file }) => file.endsWith('.md')).flatMap(({ file, text }) => [...text.matchAll(/```bash\n([\s\S]*?)```/g)]
    .flatMap((m) => m[1].replace(/\\\n\s*/g, ' ').split('\n')).map((line) => ({ file, line }))),
  ...strings(data).map((line) => ({ file: 'integrations.json', line })),
].filter(({ line }) => line.includes('curl ') && line.includes('--config -'));

test('every piped call checks the variable, escapes the value and stops if that fails', () => {
  assert.ok(piped.length >= 20, `only ${piped.length} piped calls found`);
  assert.ok(piped.some((p) => p.file === 'integrations.json'));
  for (const { file, line } of piped) {
    assert.ok(line.startsWith(': "${'), `${file}: no guard: ${line}`);
    assert.ok(line.includes('&& cfg=$(printf '), `${file}: ${line}`);
    assert.ok(line.includes(String.raw`| LC_ALL=C sed 's/[\\"]/\\&/g; `), `${file}: ${line}`);
    assert.ok(line.includes(String.raw`) && printf '%s\n' "$cfg" | curl `), `${file}: ${line}`);
  }
});

const shells = ['bash', 'zsh'].filter((s) => process.platform !== 'win32' && spawnSync(s, ['-c', 'command -v curl sed']).status === 0);
const run = (shell, line, env) => new Promise((done) => {
  const child = spawn(shell, ['-c', line], { env: { PATH: process.env.PATH, NO_PROXY: '127.0.0.1', ...env }, stdio: 'ignore' });
  child.on('close', done);
});

test('special characters arrive unchanged; a failure sends nothing and is not exit 0', { skip: shells.length === 0 }, async () => {
  const seen = [];
  const server = http.createServer((req, res) => { seen.push(req.headers); res.end('{}'); });
  await new Promise((up) => server.listen(0, '127.0.0.1', up));
  const base = `http://127.0.0.1:${server.address().port}`;
  const token = String.raw`a"b\c d$e'f&g/h\n`;
  const names = ['JIRA_API_TOKEN', 'SLACK_BOT_TOKEN', 'SESSION_COOKIE', 'LINEAR_API_KEY'];
  const env = { JIRA_EMAIL: 'me@example.com', JIRA_BASE_URL: base, BASE: base, ...Object.fromEntries(names.map((n) => [n, token])) };
  const forms = [
    { has: 'user = "&"', header: 'authorization', expected: `Basic ${Buffer.from(`${env.JIRA_EMAIL}:${token}`).toString('base64')}` },
    { has: 'Authorization: Bearer &', header: 'authorization', expected: `Bearer ${token}` },
    { has: 'Authorization: &', header: 'authorization', expected: token },
    { has: 'Cookie: __Host-session=&', header: 'cookie', expected: `__Host-session=${token}` },
  ];
  try {
    for (const { has, header, expected } of forms) {
      const found = piped.find(({ line }) => line.includes(has));
      assert.ok(found, `no asset uses ${has}`);
      // The same pipeline as the asset, pointed at the stand-in.
      const line = `${found.line.slice(0, found.line.indexOf('curl '))}curl -sS --config - ${base}/x`;
      for (const shell of shells) {
        seen.length = 0;
        assert.equal(await run(shell, line, env), 0, `${shell}: ${line}`);
        assert.equal(seen[0]?.[header], expected, `${shell}: ${has}`);
        assert.equal(await run(shell, line.replace(base, 'http://127.0.0.1:1'), env), 7, `${shell}: exit code of curl`);
        seen.length = 0;
        assert.notEqual(await run(shell, `sed() { return 4; }\n${line}`, env), 0, `${shell}: sed failed`);
        assert.notEqual(await run(shell, line, { JIRA_EMAIL: env.JIRA_EMAIL }), 0, `${shell}: variable not set`);
        assert.equal(seen.length, 0, `${shell}: a request left without its credential`);
      }
    }
  } finally {
    server.close();
  }
});
