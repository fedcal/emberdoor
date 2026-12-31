/**
 * Who approves (screens E-46 and E-47). The people are those who may write in the repository, as GitHub answers now. The file is
 * tasks.json of the working folder, written by slice F4 after it was shown whole and agreed in the dialog of the system, and
 * never sent. What counts is that of the main branch, so it is only looked at here.
 */
import { createGithubWriters } from '../../computer/tasks/github-writers.mjs';
import { createMainBranchFile } from '../../computer/tasks/main-branch-file.mjs';
import { createProjectFileWriter } from '../../computer/tasks/project-file-writer.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { readText, valueOf } from '../../core/json-text.mjs';
import { limited } from '../../core/limit.mjs';
import { plain } from '../../core/plain.mjs';
import { approversIn, nextApproversText } from '../../core/tasks/approvers-file.mjs';
import { RULES_NAME, SHAPES } from '../../core/tasks/rules.mjs';

/** A reading asks GitHub and the remote, and signs in as the person. */
const SELDOM = { most: 10, within: 60_000 };
const { members: MEMBERS, approvers: APPROVERS } = SHAPES['task-rules.v1'].properties;

/**
 * Who may say yes to a trial, by the delivery file: the approvers of the environments where one tries. It is only read here.
 * `state` is `read`, `none` when the file names nobody, or `unknown` when it cannot be read.
 */
function trialIn(text) {
  if (text === null) return { state: 'none', people: [] };
  let file;
  try { file = valueOf(readText(text).root); } catch { return { state: 'unknown', people: [] }; }
  if (!Array.isArray(file?.environments)) return { state: 'unknown', people: [] };
  const people = file.environments.filter((one) => one?.role === 'acceptance')
    .flatMap((one) => (Array.isArray(one.approvers) ? one.approvers : []))
    .filter((one) => typeof one?.accountId === 'string').map(({ provider, accountId }) => ({ provider: plain(String(provider)), id: plain(accountId) }));
  return { state: people.length > 0 ? 'read' : 'none', people };
}

const rowOf = (me) => ({ id, login, name }) => ({ id, login: plain(login), name: name === null ? null : plain(name), me: id === me, listed: true });
/** An account of the file that GitHub did not name stays in sight: it is never dropped unseen. */
const unlisted = (id) => ({ id, login: null, name: null, me: false, listed: false });

function rowsOf(people, file) {
  const listed = people.state === 'read' ? people.all.map(rowOf(people.me)) : [];
  const inFile = [...new Set([...(file?.members ?? []), ...(file?.approvers ?? [])])];
  return [...listed, ...inFile.filter((id) => !listed.some((row) => row.id === id)).map(unlisted)];
}

const isChosen = (list, among, most) => Array.isArray(list) && list.length <= most && new Set(list).size === list.length && list.every((id) => among.includes(id));

/** `{ page, seen }`: what the window draws, and what a choice made on it is checked against. */
async function pageOf({ delivery }, { writers, mainBranchFile, projectFileWriter }, folder) {
  const none = (page) => ({ page, seen: null });
  const { state, repository } = await delivery.read(folder);
  if (state !== 'found' || !repository) return none({ state: 'no-platform' });
  const working = await projectFileWriter.read(folder, RULES_NAME);
  const file = working.problem || working.text === null ? null : approversIn(working.text);
  if (working.problem || (working.text !== null && !file)) return none({ state: 'unreadable', folder: working.folder });
  const [people, main, text] = await Promise.all([writers.read(repository), mainBranchFile.read(folder, RULES_NAME), delivery.text(folder)]);
  const rows = rowsOf(people, file);
  // A new file beside one that the main branch has already would take its other rules away when it is merged.
  const behind = working.text === null && main.state === 'read';
  return {
    seen: { folder, before: working.text, rows, mayWrite: people.state === 'read' && !behind },
    page: {
      state: 'read', folder: working.folder, exists: working.text !== null, behind,
      people: { state: people.state, reason: people.reason ?? null, isWhole: people.isWhole ?? null },
      // Who approves is in the group, also in a file that somebody wrote by hand without listing them there.
      rows, chosen: { members: [...new Set([...(file?.members ?? []), ...(file?.approvers ?? [])])], approvers: file?.approvers ?? [] }, others: file?.others ?? 0,
      main: { state: main.state, branch: main.branch ?? null }, trial: trialIn(text),
    },
  };
}

function createPage(given, used) {
  const { mainBranchFile, projectFileWriter } = used;
  /** What the last page was made from, what was last shown of it, and what was last written. */
  let [seen, shown, written] = [null, null, null];

  async function read(folder) {
    seen = null;
    const made = await pageOf(given, used, folder);
    seen = made.seen;
    return made.page;
  }

  async function preview(folder, { members, approvers }) {
    if (seen?.folder !== folder || !seen.mayWrite) return { outcome: 'stale' };
    const ids = seen.rows.map(({ id }) => id);
    if (!isChosen(members, ids, MEMBERS.maxItems) || members.length === 0 || !isChosen(approvers, members, APPROVERS.properties.analysis.maxItems)) throw new CommandError('unexpected');
    const next = nextApproversText(seen.before, { members, approvers });
    const answer = await projectFileWriter.propose(folder, RULES_NAME, { before: seen.before, next });
    shown = answer.outcome === 'shown' ? { id: answer.id, folder, next, members, approvers, rows: seen.rows } : null;
    return answer;
  }

  /** The people by their login, or by the number where GitHub named none: the names are not in the file. */
  const called = (rows, ids) => ids.map((id) => rows.find((row) => row.id === id)?.login ?? id).join(', ');

  async function save(folder, id) {
    const asked = shown;
    if (!asked || asked.id !== id || asked.folder !== folder) return { outcome: 'stale' };
    const { outcome } = await projectFileWriter.confirm(folder, id, ({ file, added, removed }) => ({
      title: ['confirm.taskApprovers.title'], button: ['confirm.taskApprovers.write'],
      lines: [
        ['confirm.taskApprovers.file', { file }], ['confirm.taskApprovers.size', { added, removed }],
        ['confirm.taskApprovers.members', { people: called(asked.rows, asked.members) }],
        asked.approvers.length > 0 ? ['confirm.taskApprovers.approvers', { people: called(asked.rows, asked.approvers) }] : ['confirm.taskApprovers.nobody'],
        ['confirm.taskApprovers.counts'],
      ],
    }));
    if (outcome === 'written') written = { folder, text: asked.next };
    return { outcome };
  }

  /** Whether what was written here has arrived on the main branch. */
  async function look(folder) {
    const main = await mainBranchFile.read(folder, RULES_NAME);
    const same = main.state === 'read' && written?.folder === folder ? main.text === written.text : null;
    return { state: main.state, branch: main.branch ?? null, same };
  }

  return { read: limited(read, SELDOM), preview, save, look: limited(look, SELDOM) };
}

export function commands(given, adapters = {}) {
  const { project } = given;
  const page = createPage(given, {
    writers: adapters.writers ?? createGithubWriters(given),
    mainBranchFile: adapters.mainBranchFile ?? createMainBranchFile(given),
    projectFileWriter: adapters.projectFileWriter ?? createProjectFileWriter(given),
  });
  return {
    'taskApprovers.read': async (request) => page.read(project.seen(request)),
    'taskApprovers.preview': async (request) => page.preview(project.seen(request), { members: request.members, approvers: request.approvers }),
    'taskApprovers.save': project.changing(async (request) => page.save(project.seen(request), request.id)),
    'taskApprovers.look': async (request) => page.look(project.seen(request)),
  };
}
