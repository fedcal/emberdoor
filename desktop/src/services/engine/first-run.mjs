/**
 * What the person is asked before the first run in a project, and again whenever what the project brings is another: Claude
 * Code uses its hooks, variables and servers without asking anybody when it has no screen (ADR-0014).
 *
 *   before(folder)    null when a run may start, else the reason: `declined` or `failed`
 *   sources(folder)   'all' or 'user', just before the launch. It fails when the project is another than the one agreed to
 */
import { firstOf } from '../../core/first-of.mjs';
import { createRecords } from '../records.mjs';

const PROJECTS = 'engine-projects';
const MOST_NAMES = 6;
const SOURCES = Object.freeze(['all', 'user']);

const named = (key, file, names) => { const { first, more } = firstOf(names, MOST_NAMES); return names.length > 0 ? [[more > 0 ? `${key}-more` : key, { file, names: first.join(', '), ...(more > 0 ? { more } : {}) }]] : []; };
const linesOf = ({ files }) => files.flatMap(({ file, hooks, variables, servers }) => {
  const lines = [...named('confirm.engine.project.hooks', file, hooks), ...named('confirm.engine.project.variables', file, variables), ...named('confirm.engine.project.servers', file, servers)];
  return lines.length > 0 ? lines : [['confirm.engine.project.file', { file }]];
});

const FIRST = Object.freeze({ title: ['confirm.engine.first.title'], lines: [['confirm.engine.first.account'], ['confirm.engine.first.nothing']], button: ['confirm.engine.first.button'] });
const withAll = (found) => ({ title: ['confirm.engine.project.title'], lines: [['confirm.engine.first.account'], ...linesOf(found), ['confirm.engine.project.unasked'], ['confirm.engine.project.else']], button: ['confirm.engine.project.button'] });
const WITHOUT = Object.freeze({ title: ['confirm.engine.without.title'], lines: [['confirm.engine.without.explain']], button: ['confirm.engine.without.button'] });
const inTheWay = ({ setsOrder, variable }) => ({ title: ['confirm.engine.variable.title'], lines: [['confirm.engine.variable.explain', { variable }], ...setsOrder.map((file) => ['confirm.engine.variable.file', { file }])], button: ['confirm.engine.variable.button'] });

/** `read(folder)` is readProject for the worktree of a task, with the main checkout as `main` and the name of the variable of the order as `variable`. */
export function createFirstRun({ read, dataStore, askToConfirm }) {
  const projects = createRecords(dataStore, { collection: PROJECTS, format: 1 });
  const agreedTo = async ({ main, mark }) => { const { value } = await projects.load(main); return value?.mark === mark && SOURCES.includes(value.sources) ? value.sources : null; };

  async function ask(found) {
    if (found.files.length === 0) return await askToConfirm(FIRST) ? 'all' : null;
    if (await askToConfirm(withAll(found))) return 'all';
    return await askToConfirm(WITHOUT) ? 'user' : null;
  }
  return Object.freeze({
    async before(folder) {
      let found = await read(folder);
      // The dialog names the file, because nothing else can say it. The person can put it right and go on.
      while (found.setsOrder.length > 0) {
        if (!await askToConfirm(inTheWay(found))) return 'failed';
        found = await read(folder);
      }
      if (await agreedTo(found) !== null) return null;
      const sources = await ask(found);
      if (sources === null) return 'declined';
      await projects.save(found.main, { mark: found.mark, sources });
      return null;
    },
    async sources(folder) {
      const sources = await agreedTo(await read(folder));
      if (sources === null) throw new Error('the project is another than the one that the person agreed to');
      return sources;
    },
  });
}
