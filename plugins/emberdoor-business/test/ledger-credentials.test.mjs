/**
 * The action ledger is committed unless the project ignores it, so a credential typed on a command
 * line must not reach it. Known shapes are masked; when a command may hold a credential in a shape
 * the hook cannot mask, only the names of the programs are kept. Every value here is made up.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from '../../emberdoor-core/test/bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

const HOOK = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'hooks', 'action-ledger.mjs');
const VALUE = 'Zq7made-up9Kx';
const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-ledger-credentials-')));
after(() => fs.rmSync(root, { recursive: true, force: true }));
fs.mkdirSync(path.join(root, '.git'));
fs.mkdirSync(path.join(root, '.emberdoor'));
// Every command is recorded, so a test does not depend on how the program is classed.
fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify({ business: { actionClasses: { outward: ['.'] } } }));

function record(command, tool = 'Bash') {
  const ledger = path.join(root, '.emberdoor', 'audit', 'actions.jsonl');
  fs.rmSync(ledger, { force: true });
  const tool_input = tool === 'WebFetch' ? { url: command, method: 'POST' } : { command };
  const r = spawnSync(process.execPath, [HOOK], { cwd: root, encoding: 'utf8', input: JSON.stringify({ cwd: root, hook_event_name: 'PostToolUse', tool_name: tool, tool_input, tool_response: {} }) });
  assert.equal(r.stdout + r.stderr, '');
  const text = fs.readFileSync(ledger, 'utf8');
  return { text, action: JSON.parse(text).action };
}

/** Command, and what must still be readable in the row. */
const MASKED = [
  [`NPM_TOKEN=${VALUE} npm publish`, 'npm publish'],
  [`DB_PASSWORD=${VALUE} ./migrate.sh production`, './migrate.sh production'],
  [`vercel deploy --token ${VALUE} --prod`, '--prod'],
  [`gh secret set API_KEY --body ${VALUE}`, 'gh secret set API_KEY'],
  [`curl -X POST -u user:${VALUE} https://api.example.invalid/x`, 'https://api.example.invalid/x'],
  [`mysql -uroot -p${VALUE} -e "DROP TABLE t"`, 'DROP TABLE t'],
  [`curl -d password=${VALUE} https://api.example.invalid/login`, 'https://api.example.invalid/login'],
  // The same shapes, quoted or joined.
  [`API_SECRET='${VALUE} two words' npm publish`, 'npm publish'],
  [`API_SECRET="${VALUE} two words" npm publish`, 'npm publish'],
  [`deployctl --api-key="${VALUE}" up`, 'up'],
  [`deployctl --password '${VALUE} two' up`, 'up'],
  [`gh secret set API_KEY -b"${VALUE}" --repo o/r`, '--repo o/r'],
  [`curl -su "user:${VALUE} x" -X POST https://api.example.invalid/x`, 'https://api.example.invalid/x'],
  [`curl --user=user:${VALUE} -X POST https://api.example.invalid/x`, 'https://api.example.invalid/x'],
  [`sshpass -p ${VALUE} scp a.txt host.example.invalid:/tmp`, 'scp a.txt'],
  [`redis-cli -h db.example.invalid -a ${VALUE} FLUSHALL`, 'FLUSHALL'],
  [`docker login -u me -p ${VALUE} registry.example.invalid`, 'registry.example.invalid'],
  [`curl -H 'Cookie: a=1; session=${VALUE}' -X POST https://api.example.invalid/x`, 'https://api.example.invalid/x'],
  [`curl -b "sid=${VALUE}" -X POST https://api.example.invalid/x`, 'https://api.example.invalid/x'],
  [`mysql -u root "-p${VALUE}" -e "DROP TABLE t"`, 'mysql -u root'],
  [`npm publish --otp ${VALUE}`, 'npm publish'],
  [`GH_PAT=${VALUE} git push origin main`, 'git push origin main'],
  [`curl -H "X-Api-Key: ${VALUE}" -X POST https://api.example.invalid/x`, 'https://api.example.invalid/x'],
  [`curl -d '{"user":"me","password":"${VALUE}"}' https://api.example.invalid/x`, 'https://api.example.invalid/x'],
];

/** Command, and the program names that are all the row may keep. */
const PROGRAMS_ONLY = [
  [`echo ${VALUE} | gh secret set API_KEY`, 'echo, gh'],
  [`printf %s ${VALUE} | docker login --password-stdin registry.example.invalid`, 'printf, docker'],
  [`TOKEN=$(echo ${VALUE}) npm publish`, 'echo, npm'],
  [`curl -d "{\\"password\\":\\"${VALUE}\\"}" https://api.example.invalid/x`, 'curl'],
  [`kubectl create secret generic db --from-literal=main=${VALUE}`, 'kubectl'],
  [`heroku config:set MAIN=${VALUE}`, 'heroku'],
  [`vault kv put app/db main=${VALUE}`, 'vault'],
  [`gh secret set API_KEY <<EOF\n${VALUE}\nEOF`, 'gh'],
  [`API_TOKEN="${VALUE} never closed`, ''],
  [`aws configure set aws_secret_access_key ${VALUE}`, 'aws'],
  [`curl -d '<password>${VALUE}</password>' https://api.example.invalid/x`, 'curl'],
  [`TOKENS[0]=${VALUE} npm publish`, 'npm'],
];

describe('a credential on a command line stays out of the ledger', () => {
  for (const [command, kept] of MASKED) {
    test(`masked: ${command.replaceAll(VALUE, '<value>')}`, () => {
      const { text, action } = record(command);
      assert.ok(!text.includes(VALUE) && !text.includes('two'), 'the value is in the ledger');
      assert.ok(action.includes('[redacted]'), action);
      assert.ok(action.includes(kept), `lost what the command does: ${action}`);
    });
  }

  for (const [command, programs] of PROGRAMS_ONLY) {
    test(`names only: ${command.replaceAll(VALUE, '<value>').replaceAll('\n', ' ')}`, () => {
      const { text, action } = record(command);
      assert.ok(!text.includes(VALUE), 'the value is in the ledger');
      assert.equal(action, `${programs}${programs ? ' ' : ''}[arguments not recorded: they may hold a credential]`);
    });
  }

  test('PowerShell', () => {
    const { text } = record(`Publish-Module -Name x -NuGetApiKey ${VALUE}`, 'PowerShell');
    assert.ok(!text.includes(VALUE));
    const secure = record(`New-User -Password (ConvertTo-SecureString "${VALUE}" -AsPlainText)`, 'PowerShell');
    assert.ok(!secure.text.includes(VALUE));
  });

  test('a web address', () => {
    const { text, action } = record(`https://api.example.invalid/x?page=2&token=${VALUE}&sig=${VALUE}`, 'WebFetch');
    assert.ok(!text.includes(VALUE));
    assert.ok(action.includes('https://api.example.invalid/x?page=2'));
  });
});

test('ordinary commands stay readable, to the letter', () => {
  for (const command of [
    'git push --force origin main',
    'git push -u origin feat/token-refresh',
    'gh pr create --title "Refresh the token on login" --body "See the docs"',
    'gh release create v1.2.0 --notes "Two fixes"',
    'npm publish --access public',
    'terraform apply -auto-approve',
    'kubectl delete deployment web -n staging',
    'mysql -h db -P 3306 -e "DROP TABLE t"',
    'docker run -p 8080:80 web',
    'git commit --author "A Person" --amend',
    'rm -rf old-passwords-page',
    'psql -U app -d main -c "TRUNCATE t"',
  ]) assert.equal(record(command).action, command);
});
