/**
 * Fails a build that is made to be given to others when something invented is in it outside the example project: a
 * person, a task, a guide, a result. What is invented is read from where it is invented, the example and the sample
 * list of contributors, so a name added there is looked for at once. A file that calls itself a sample is one too.
 */
import { readdir, readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createDemoCycle } from '../src/core/demo-cycle.mjs';
import { parseJson } from '../src/core/parse-json.mjs';

/** The example itself, as its path in the package: the person opens it, and it says what it is. */
export const EXAMPLE = Object.freeze(['src/core/demo-cycle.mjs']);
const SAMPLE_LIST = new URL('../src/data/contributors.fixture.json', import.meta.url);
const TEXT = /\.(?:mjs|cjs|js|jsx|json|html|css|md|txt|svg)$/;

/** Every name and sentence that exists only in the example or in a sample. */
export function invented() {
  const { tasks, promotions } = createDemoCycle().read();
  const sample = parseJson(readFileSync(SAMPLE_LIST, 'utf8'));
  return [...new Set([
    ...tasks.flatMap((task) => [task.id, task.title, task.assignee]),
    ...promotions.flatMap((one) => [one.requestedBy, ...one.approvers, one.page, ...one.tasks]),
    ...sample.people.flatMap((person) => [person.name, person.github]),
    sample.creator.github,
  ].filter(Boolean))];
}

const isSample = (file, text) => {
  if (!file.endsWith('.json')) return false;
  try { return Boolean(parseJson(text)?.fixture); } catch { return false; }
};

/** What is wrong in the files of `folder`, one line each, and how many files were read. */
export async function outsideTheExample(folder, words = invented()) {
  const inside = await readdir(folder, { recursive: true, withFileTypes: true });
  const files = inside.filter((one) => one.isFile()).map((one) => path.join(one.parentPath, one.name));
  const found = await Promise.all(files.map(async (file) => {
    const name = path.relative(folder, file).split(path.sep).join('/');
    if (!TEXT.test(name) || EXAMPLE.includes(name)) return [];
    const text = await readFile(file, 'utf8');
    if (isSample(name, text)) return [`${name} is a sample`];
    // An identifier is a whole word: PAY-4 is not in PAY-41.
    return words.filter((word) => new RegExp(`(?<![\\p{L}\\p{N}-])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}-])`, 'u').test(text)).map((word) => `${name} holds "${word}", which is invented`);
  }));
  return { read: files.filter((file) => TEXT.test(file)).length, wrong: found.flat().sort() };
}

export async function refuseInvented(folder) {
  const { read, wrong } = await outsideTheExample(folder);
  if (read === 0) throw new Error(`nothing to read in ${folder}: nothing was measured`);
  if (wrong.length > 0) throw new Error(['something invented is outside the example project:', ...wrong.map((line) => `  ${line}`)].join('\n'));
}
