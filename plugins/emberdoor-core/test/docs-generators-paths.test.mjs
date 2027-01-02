/** The generators of the documentation site must not depend on the separator of the system they run on (#322). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { forwardSlashes } from '../../../site/scripts/lib/b3.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

test('no generator gives import() a file path: on Windows it is not a module address', () => {
  const wrong = ['scripts', path.join('site', 'scripts')].flatMap((dir) => fs.readdirSync(path.join(REPO, dir)).filter((f) => f.endsWith('.mjs'))
    .filter((f) => /\bimport\(\s*(path\.)?(join|resolve)\(/.test(fs.readFileSync(path.join(REPO, dir, f), 'utf8'))).map((f) => `${dir}/${f}`));
  assert.deepEqual(wrong, []);
});

test('a path under a placeholder is written with forward slashes, and nothing else changes', () => {
  assert.equal(forwardSlashes('wrote /home/me/project\\.emberdoor\\memory\\INDEX.md and /tmp/emberdoor-docs\\home'), 'wrote /home/me/project/.emberdoor/memory/INDEX.md and /tmp/emberdoor-docs/home');
  assert.equal(forwardSlashes('printf "a\\n" in /home/me/acme-api'), 'printf "a\\n" in /home/me/acme-api');
});
