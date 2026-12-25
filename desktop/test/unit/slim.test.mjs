/** What is taken out of the package (scripts/slim.mjs), and that the main process still has all that it says. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { commandsOf } from '../../src/core/part.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import en from '../../src/locales/en.mjs';
import { ON, PARTS } from '../../src/parts/index.mjs';
import { inDialogs, slimCode, slimDown } from '../../scripts/slim.mjs';

const SOURCE = fileURLToPath(new URL('../../src/', import.meta.url));
const textsIn = async (folder) => Promise.all((await readdir(path.join(SOURCE, folder), { recursive: true })).filter((name) => /\.mjs$/.test(name) && !/(?:words|part)\.mjs$/.test(name)).map((name) => readFile(path.join(SOURCE, folder, name), 'utf8')));

test('every text of a part that the main process asks for stays beside it', async () => {
  const code = (await textsIn('main')).join('\n');
  const commands = new Set(commandsOf(PARTS));
  const isShared = (key) => key in en;
  const whole = [...code.matchAll(/'([a-z][\w.-]*)'/g)].map(([, key]) => key).filter((key) => key in TEXTS.en && !isShared(key) && !(commands.has(key) && !inDialogs(key)));
  const begun = [...code.matchAll(/\bt\(`([\w.-]+)\$\{/g)].flatMap(([, begin]) => Object.keys(TEXTS.en).filter((key) => key.startsWith(begin) && !isShared(key)));
  assert.ok(whole.includes('form.confirm') && whole.includes('project.choose') && begun.includes('confirm.approve.title'), 'the search finds what is known to be there');
  assert.deepEqual([...whole, ...begun].filter((key) => !inDialogs(key)), []);
  for (const folder of ['computer', 'services', 'parts']) for (const other of await textsIn(folder)) assert.doesNotMatch(other, /\btranslat(?:e|or)\b/, 'only src/main says something to a person');
});

test('without comments and spaces the code does the same, and its names are the same', async () => {
  const code = "'use strict';\n/** Says it. */\nfunction sayIt(what) {\n  // twice\n  return `${what}  /* kept */ // kept`;\n}\nmodule.exports = { sayIt };\n";
  const slim = slimCode('one.cjs', code);
  assert.doesNotMatch(slim, /Says it|twice/);
  assert.match(slim, /^["']use strict["'];/);
  const box = { exports: {} };
  new Function('module', slim)(box);
  assert.deepEqual([box.exports.sayIt('a'), box.exports.sayIt.name], ['a  /* kept */ // kept', 'sayIt']);
  assert.throws(() => slimCode('two.mjs', 'const = 1'), /two\.mjs/);
});

test('the copy that is packed says the same in the dialogs, in both languages, and has nothing else twice', async () => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), 'slim-'));
  const [copy, folder] = [path.join(temporary, 'copy'), path.join(temporary, 'packed')];
  try {
    await cp(SOURCE, copy, { recursive: true, filter: (file) => !/\.jsx$/.test(file) });
    await writeFile(path.join(copy, 'data', 'guides.json'), '{"_README":"for who writes","schema":"s"}');
    await writeFile(path.join(copy, 'data', 'contributors.json'), '{}');
    // The switches of this run: a copy finds no choice of a developer beside it.
    await writeFile(path.join(copy, 'data', 'switches.json'), JSON.stringify({ format: 1, ...ON }));
    await slimDown(copy);
    // Under another name: Node.js keeps what it has loaded once, and would give the texts from before.
    await rename(copy, folder);
    const packed = await import(pathToFileURL(path.join(folder, 'locales', 'index.mjs')).href);
    for (const [language, texts] of Object.entries(TEXTS)) {
      assert.deepEqual(packed.TEXTS[language], Object.fromEntries(Object.entries(texts).filter(([key]) => key in en || inDialogs(key))));
      assert.equal(packed.translator(language)('form.more', { count: 3 }), texts['form.more'].replace('{count}', '3'));
    }
    const { PARTS: there } = await import(pathToFileURL(path.join(folder, 'parts', 'index.mjs')).href);
    assert.deepEqual(commandsOf(there), commandsOf(PARTS));
    assert.equal(await readFile(path.join(folder, 'data', 'guides.json'), 'utf8'), '{"schema":"s"}\n');
    assert.deepEqual((await readdir(path.join(folder, 'data'))).filter((name) => name.startsWith('contributors')), ['contributors.json'], 'no invented people beside the real ones');
  } finally { await rm(temporary, { recursive: true, force: true }); }
});
