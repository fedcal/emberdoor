/** The names of the app and of the product may still change: they are written once, in src/core/identity.mjs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP, AUTHOR, FORMER, NAMES, PRODUCT } from '../../src/core/identity.mjs';
import { TEXTS, translator } from '../../src/locales/index.mjs';

const SRC = fileURLToPath(new URL('../../src/', import.meta.url));
const ONLY_HERE = path.join('core', 'identity.mjs');
const BLOCK_COMMENT = /\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g;
/** Until nothing changes: taking one comment out can join what is around it into another. */
function withoutComments(text) {
  let left = text;
  let before;
  do {
    before = left;
    left = left.replace(BLOCK_COMMENT, '');
  } while (left !== before);
  return left.replace(/^\s*\/\/.*$/gm, '');
}
/** `window.emberdoor` and `programs.emberdoor` are names inside the code, which nobody sees and nothing outside uses. */
const BY_HAND = [FORMER.name, FORMER.plugin, `${FORMER.command}.mjs`, `${FORMER.command} doctor`, `'${FORMER.folder}`, `\`${FORMER.folder}`, `${FORMER.folder}/`, FORMER.source, PRODUCT.name, APP.name, PRODUCT.plugin, `${PRODUCT.command}.mjs`, `${PRODUCT.command} doctor`, `'${PRODUCT.folder}`, `\`${PRODUCT.folder}`, `${PRODUCT.folder}/`, APP.id, AUTHOR.name, PRODUCT.source, PRODUCT.documentation];

test('no text repeats a name by hand', () => {
  for (const [language, texts] of Object.entries(TEXTS)) for (const [key, text] of Object.entries(texts)) {
    assert.ok(!/emberdoor|emberdoor|federicocalo/i.test(text), `${language} ${key}: ${text}`);
  }
});

test('no code or page repeats a name by hand', () => {
  const files = readdirSync(SRC, { recursive: true }).filter((file) => /\.(?:mjs|cjs|jsx|html|css)$/.test(file) && file !== ONLY_HERE);
  assert.ok(files.length > 50);
  for (const file of files) {
    const code = withoutComments(readFileSync(path.join(SRC, file), 'utf8'));
    // A whole word: `locateEmberdoor` is a name inside the code too.
    for (const name of BY_HAND) assert.doesNotMatch(code, new RegExp(`(?<!\\w)${name.replaceAll('.', '\\.')}(?!\\w)`), `${file} has ${name}`);
  }
});

test('nothing is called by the earlier name: no name for the texts, no paper of the packages', () => {
  assert.doesNotMatch(JSON.stringify([APP, PRODUCT, NAMES]), new RegExp(FORMER.name, 'i'));
  for (const file of ['NOTICE', 'THIRD-PARTY-NOTICES.md', 'package.json', 'src/data/contributors.fixture.json']) assert.doesNotMatch(readFileSync(path.join(SRC, '..', file), 'utf8'), new RegExp(FORMER.name, 'i'), file);
});

test('every name reaches the texts, and a value given for the same place wins', () => {
  const all = Object.values(TEXTS.en).join(' ');
  for (const name of Object.keys(NAMES)) assert.ok(all.includes(`{${name}}`), name);
  assert.equal(translator('it')('project.emberdoor'), `Plugin ${PRODUCT.name}`);
  assert.equal(translator('en')('app.name'), APP.name);
});
