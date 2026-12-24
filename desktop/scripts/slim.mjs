/**
 * Takes out of the package what the finished app does not need, in the copy that is packed and never in the source.
 *
 *   comments and spaces   they are for who reads the source. Nothing is renamed, moved or joined: a file is still the same
 *                         file, read and written again by the tool that makes the window
 *   texts                 the window has all of them inside its own file. Beside it the main process has the shared ones
 *                         (src/locales), and of the parts only what its own dialogs say: `inDialogs`
 *   notes in the guides   `_README` is for who writes them
 *   invented people       the example of the contributors, once the real list is there
 */
import { readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { minifySync } from 'rolldown/utils';

const CODE = /\.[cm]js$/;
const WORDS = /(?:^|[\\/])parts[\\/][^\\/]+[\\/](?:[a-z]+-)?words\.mjs$/;
/** The texts of the parts that a dialog of the system says. test/unit/slim.test.mjs looks for every one that src/main asks for. */
export const inDialogs = (key) => /^(?:confirm\.|form\.confirm(?:\.|$)|form\.more$|project\.choose$)/.test(key);

export function slimCode(file, code) {
  const { code: slim, errors } = minifySync(path.basename(file), code, { compress: false, mangle: false, codegen: { removeWhitespace: true } });
  if (errors.length > 0) throw new Error(`${file}: ${errors[0].message}`);
  return slim;
}

export const slimWords = (words) => Object.fromEntries(Object.entries(words).map(([language, texts]) => [language, Object.fromEntries(Object.entries(texts).filter(([key]) => inDialogs(key)))]));

/** `folder` is a copy of `src`. */
export async function slimDown(folder) {
  const inside = await readdir(folder, { recursive: true, withFileTypes: true });
  const files = inside.filter((one) => one.isFile()).map((one) => path.join(one.parentPath, one.name));
  // Every text is read before anything is written: a file of texts may take some of them from another one.
  const words = new Map(await Promise.all(files.filter((file) => WORDS.test(file)).map(async (file) => [file, (await import(pathToFileURL(file).href)).default])));
  const hasRealList = files.some((file) => path.basename(file) === 'contributors.json');
  await Promise.all(files.map(async (file) => {
    if (hasRealList && path.basename(file) === 'contributors.fixture.json') return unlink(file);
    if (words.has(file)) return writeFile(file, `export default ${JSON.stringify(slimWords(words.get(file)))};\n`);
    if (CODE.test(file)) return writeFile(file, slimCode(file, await readFile(file, 'utf8')));
    if (path.basename(file) !== 'guides.json') return undefined;
    const { _README, ...guides } = JSON.parse(await readFile(file, 'utf8'));
    return writeFile(file, `${JSON.stringify(guides)}\n`);
  }));
}
