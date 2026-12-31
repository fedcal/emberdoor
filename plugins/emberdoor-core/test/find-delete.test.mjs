/** What `find … -delete` removes is judged as what `rm` removes. The gate is asked; no command here is run. */
import './fixtures/own-home.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { STATE_DIRS } from '../lib/switchboard-write.mjs';
import { ROOT, failing } from './shell-gate-fixture.mjs';

const said = (id) => (text) => !text.includes(id);

test('a lock file, a workflow or a settings file', async () => {
  fs.mkdirSync(path.join(ROOT, '.github/workflows'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, '.github/workflows/ci.yml'), 'on: push');
  assert.deepEqual(await failing(['find . -name config.json -delete', "find . -name 'over*' -delete", 'find -name approvals.json -delete', "find ./ -name '*.json' -delete", ...STATE_DIRS.map((d) => `find ${d} -delete`)], said('-config-write')), []);
  assert.deepEqual(await failing(['find . -name yarn.lock -delete', 'find yarn.lock -delete', 'find -L . -type f -iname package-lock.json -delete', 'find .github/workflows/ci.yml -delete', 'find . -path ./yarn.lock -delete', 'F=yarn.lock; find docs -name $F -delete', 'find . -name ci.yml -delete', "find . -name '*.yml' -delete"], said('"permissionDecision":"ask"')), []);
});

test('ordinary ones pass', async () => {
  assert.deepEqual(await failing(["find docs -name '*.json' -delete", "find . -name '*.pyc' -delete", "find . -path ./node_modules -prune -o -name '*.tmp' -delete", "find . -name '*.log' -delete", 'find docs -type f -delete', 'find . ! -name yarn.lock -name a.md -delete', 'find . -name yarn.lock -print', 'find dist -name a.js -mtime +7 -delete'], (text) => text !== ''), []);
});
