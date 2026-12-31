/**
 * How much there is to read before an analysis: the files of the main branch, counted by git on this computer. No model is
 * asked, and no file is opened.
 *
 *   read(project)   `{ state: 'ok', commit, documents, memory, others }`, or `{ state }` with why the project cannot be read.
 *                   The numbers are null when git gave more names than the app takes
 */
import { createBranchWork } from '../tasks/analysis-branch.mjs';

const DOCUMENT = /\.(?:md|mdx|markdown|adoc|asciidoc|rst|txt)$/i;
const MEMORY = /^\.(?:emberdoor|foundry)\/(?:memory\/facts|runbooks)\//;
const NOT_COUNTED = Object.freeze({ documents: null, memory: null, others: null });

export function countsOf(names) {
  const memory = names.filter((name) => MEMORY.test(name)).length;
  const documents = names.filter((name) => !MEMORY.test(name) && DOCUMENT.test(name)).length;
  return { documents, memory, others: names.length - memory - documents };
}

export function createReading(given, { startProgram } = {}) {
  const { asked, known, changed } = createBranchWork(given, { startProgram });
  return async function read(project) {
    changed();
    const { state, main, hasRemote } = await known(project);
    if (state !== 'ok') return { state };
    if (!main) return { state: hasRemote ? 'no-main-branch' : 'no-commit' };
    const { trouble, stdout } = await asked(project, ['ls-tree', '-r', '-z', '--name-only', main]);
    return { state: 'ok', commit: main.slice(0, 8), ...(trouble ? NOT_COUNTED : countsOf(stdout.split('\0').filter(Boolean))) };
  };
}
