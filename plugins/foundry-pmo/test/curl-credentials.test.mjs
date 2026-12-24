// Issue #305: no instruction in plugins/ may put a credential on the command line of curl, where the
// process list shows it. Credentials go in on standard input, through `curl --config -`.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PLUGINS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ASSET = /\.(md|ya?ml|sh|json)$/;

const assets = fs.readdirSync(PLUGINS, { recursive: true }).map((f) => String(f).replace(/\\/g, '/'))
  .filter((f) => ASSET.test(f) && !/(^|\/)(test|node_modules)\//.test(f))
  .map((file) => ({ file, text: fs.readFileSync(path.join(PLUGINS, file), 'utf8').replace(/\r\n/g, '\n') }));

/** The curl commands of a text: from the word `curl` to the next unquoted `|`, `;`, `&` or newline. */
export function curlCommands(text) {
  const joined = text.replace(/\\\n\s*/g, ' ');
  const found = [];
  for (const m of joined.matchAll(/(?<![\w.-])curl(?=\s+["'$-]|\s+https?:)/g)) {
    let quote = '';
    let end = m.index;
    for (; end < joined.length && joined[end] !== '\n'; end += 1) {
      const c = joined[end];
      if (quote) {
        if (c === '\\' && quote === '"') end += 1;
        else if (c === quote) quote = '';
      } else if (c === '"' || c === "'") quote = c;
      else if ('|;&`'.includes(c)) break;
    }
    found.push(joined.slice(m.index, end));
  }
  return found;
}

const EXPOSED = [
  ['a credential variable', /\$\{?[A-Za-z0-9_]*(TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|COOKIE|CREDENTIAL)/i],
  ['a user or cookie option', /\s(-[A-Za-z]*[ub]|--user|--cookie|--oauth2-bearer|--proxy-user)(?=[\s="'$]|$)/],
  ['a credential header', /(-H|--header)[\s=]*["']?\s*(Authorization|Cookie|PRIVATE-TOKEN|X-API-KEY|Api-Key)\b/i],
];
export const exposures = (command) => EXPOSED.filter(([, re]) => re.test(command)).map(([what]) => what);

test('the check catches every way of passing a credential', () => {
  for (const command of [
    'curl -sS -u "$JIRA_EMAIL:$JIRA_API_TOKEN" "$URL"',
    'curl -sSu "$A:$B" "$URL"',
    'curl --user "$A:$B" "$URL"',
    'curl -H "Authorization: Bearer $SLACK_BOT_TOKEN" https://x.example',
    'curl --header="PRIVATE-TOKEN: $GL" https://x.example',
    'curl -sSI -H "Cookie: __Host-session=<value>" "$BASE/account"',
    'curl -d "token=$API_TOKEN" https://x.example',
    'curl -sS "https://x.example/?key=${MY_APIKEY}"',
    "curl -sS \\\n  --data-urlencode \"t=$DEPLOY_SECRET\" https://x.example",
  ]) assert.ok(curlCommands(command).flatMap(exposures).length > 0, command);
  for (const command of [
    "printf '%s' \"$SLACK_BOT_TOKEN\" | sed 's/x/y/' | curl -sS --config - https://slack.com/api/auth.test",
    'curl -sS --config - "$JIRA_BASE_URL/rest/api/3/project/$KEY"',
  ]) assert.deepEqual(curlCommands(command).flatMap(exposures), [], command);
});

test('no asset passes a credential to curl as an argument', () => {
  const bad = assets.flatMap(({ file, text }) => curlCommands(text)
    .filter((c) => exposures(c).length > 0).map((c) => `${file}: ${c.slice(0, 90)}`));
  assert.deepEqual(bad, []);
});

// The commands as written in the assets: every bash line that feeds curl its configuration.
const piped = assets.filter(({ file }) => file.endsWith('.md')).flatMap(({ file, text }) => [...text.matchAll(/```bash\n([\s\S]*?)```/g)]
  .flatMap((m) => m[1].replace(/\\\n\s*/g, ' ').split('\n'))
  .filter((line) => line.includes('curl ') && line.includes('--config -'))
  .map((line) => ({ file, line })));

test('every piped call escapes the value before curl reads it', () => {
  assert.ok(piped.length >= 20, `only ${piped.length} piped calls found`);
  for (const { file, line } of piped) assert.ok(line.includes(String.raw`sed 's/[\\"]/\\&/g; `), `${file}: ${line}`);
});

const shells = ['bash', 'zsh'].filter((s) => process.platform !== 'win32' && spawnSync(s, ['-c', 'command -v curl sed']).status === 0);
const run = (shell, line, env) => new Promise((done) => {
  const child = spawn(shell, ['-c', line], { env: { PATH: process.env.PATH, NO_PROXY: '127.0.0.1', ...env }, stdio: 'ignore' });
  child.on('close', done);
});

test('quotes, backslashes and spaces reach the server unchanged, and curl keeps its exit code', { skip: shells.length === 0 }, async () => {
  const seen = [];
  const server = http.createServer((req, res) => { seen.push(req.headers); res.end('{}'); });
  await new Promise((up) => server.listen(0, '127.0.0.1', up));
  const base = `http://127.0.0.1:${server.address().port}`;
  const token = String.raw`a"b\c d$e'f&g/h\n`;
  const env = { JIRA_EMAIL: 'me@example.com', JIRA_API_TOKEN: token, SLACK_BOT_TOKEN: token, SESSION_COOKIE: token, JIRA_BASE_URL: base, BASE: base };
  const basic = `Basic ${Buffer.from(`${env.JIRA_EMAIL}:${token}`).toString('base64')}`;
  const forms = [
    { has: 'user = "&"', header: 'authorization', expected: basic },
    { has: 'Authorization: Bearer &', header: 'authorization', expected: `Bearer ${token}` },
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
      }
    }
  } finally {
    server.close();
  }
});
