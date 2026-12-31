/**
 * The analysis of a task and the answers to it, read from the repository on GitHub. Node standard library only.
 *
 *   readAnalysis({ ask, key, issue, repository, rules, isBegun, kernel, now }) -> { analyses, texts, approvals }, or throws Unknown
 *
 * The app keeps them on the branch `analysis/<key>`, in docs/tasks/<key>/: the document, and one file for each answer. When the
 * branch is gone, the change that carried it still has its last commit. A version is a commit that changed the document, so
 * its number is a count. Where only the main branch has a document, a merge can have made one commit of several: then the number
 * is not known.
 *
 * Whether a document is whole is asked of the kernel (emberdoor-core/lib/task-analysis.mjs), which has the one reader of it.
 *
 * THE TEXT OF THE TASK. The platform gives the text that is there now, and not when it changed. Each yes says which text it was
 * about, so these are the texts that are known. When the one of now is another one and the work has not begun, somebody has to say
 * yes again. Once the work has begun, the engine does not ask (lib/task-rules.mjs), and the history stays as it is.
 */
import { createHash } from 'node:crypto';
import { approvalFrom } from '../answers.mjs';
import { sameAccount } from '../decisions.mjs';
import { accountOf, changeOf, isCommit, isObject, isTime } from './github-facts.mjs';
import { unknown } from './github-ask.mjs';

const FILES = Object.freeze({ en: 'analysis.md', it: 'analisi.md' });
// The reader of the kernel takes a time that grows with the square of some lines, so the size of a document has a limit.
const MOST = Object.freeze({ versions: 30, answers: 50, bytes: 65_536 });
const NOTHING = Object.freeze({ analyses: [], texts: [], approvals: [] });

const digestOf = (bytes) => `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
/** As approval.v1 writes it: the canonical JSON of [title, text, conditions]. An issue has no conditions of its own. */
const textNow = ({ title, body }) => digestOf(JSON.stringify([title, body ?? '', []]));

function textOf(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); } catch { return null; }
}

/** The bytes of one file in one commit, held against the id that git gives them; null when it is not there. */
async function fileAt(ask, path, ref) {
  const x = await ask.one('task.read', `/contents/${path}?ref=${ref}`, { absent: true });
  if (x === null) return null;
  if (!isObject(x) || x.type !== 'file' || x.encoding !== 'base64' || typeof x.content !== 'string') unknown('analysis-not-read', { file: path });
  const bytes = Buffer.from(x.content, 'base64');
  const id = createHash(x.sha?.length === 64 ? 'sha256' : 'sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  return id === x.sha ? { bytes, id } : unknown('analysis-not-read', { file: path });
}

async function folderAt(ask, path, ref) {
  const x = await ask.one('task.read', `/contents/${path}${ref ? `?ref=${ref}` : ''}`, { absent: true });
  if (x === null) return [];
  return Array.isArray(x) && x.every((e) => isObject(e) && typeof e.name === 'string') ? x : unknown('analysis-not-read', { file: path });
}

/** The document among the names of the folder, or null. Two of them, a link, or a name that is nearly ours: nobody could say which was meant. */
function documentIn(entries, folder) {
  const near = entries.filter((e) => Object.values(FILES).includes(e.name.toLowerCase()));
  if (!near.length) return null;
  const language = Object.keys(FILES).find((l) => FILES[l] === near[0].name);
  if (near.length > 1 || !language || near[0].type !== 'file') unknown('analysis-not-read', { file: folder });
  return { language, path: `${folder}/${near[0].name}`, id: near[0].sha };
}

/** The last commit of the analysis: of its branch, or of the change that carried it. */
async function tipOf(ask, key, repository) {
  const ref = await ask.one('task.read', `/git/ref/heads/analysis/${key}`, { absent: true });
  if (ref) return isCommit(ref.object?.sha) ? ref.object.sha : unknown('answer-shape');
  const carried = (await ask.list('task.read', `/pulls?state=all&head=${encodeURIComponent(`${repository.split('/')[0]}:analysis/${key}`)}`, `changes of the analysis of ${key}`))
    .map((x) => changeOf(x, repository) ?? unknown('answer-shape')).filter((c) => c.own);
  return carried.sort((a, b) => a.number - b.number).at(-1)?.head ?? null;
}

async function versionsOf(ask, { key, folder, tip, document, kernel }) {
  const changed = {};
  for (const [language, name] of Object.entries(FILES)) changed[language] = await ask.list('task.read', `/commits?sha=${tip}&path=${folder}/${name}`, `versions of the analysis of ${key}`);
  const mine = changed[document.language];
  // A document that changed its language has a history of two files, and no order between them is shown.
  if (!mine.length || Object.values(changed).some((list) => list !== mine && list.length)) unknown('versions-not-known', { item: key });
  if (mine.length > MOST.versions) unknown('facts-not-whole', { what: `versions of the analysis of ${key}` });
  const found = [];
  for (const c of mine.toReversed()) {
    if (!isCommit(c?.sha) || !isTime(c.commit?.committer?.date)) unknown('answer-shape');
    const file = await fileAt(ask, document.path, c.sha);
    if (file && file.bytes.length > MOST.bytes) unknown('analysis-not-read', { file: document.path });
    if (file) found.push({ ...file, at: c.commit.committer.date, author: accountOf(c.author) });
  }
  if (found.at(-1)?.id !== document.id) unknown('versions-not-known', { item: key });
  return found.map(({ bytes, at, author }, i) => {
    const text = textOf(bytes);
    const { missing, open } = text === null ? { missing: ['text'], open: [] } : kernel.readAnalysis(text, { language: document.language });
    return { version: i + 1, document: digestOf(bytes), ready: !missing.length && !open.length, authors: author ? [author] : [], at, ref: `analysis/${key}/${i + 1}` };
  });
}

async function answersOf(ask, { key, folder, tip, kernel, now }) {
  const files = (await folderAt(ask, `${folder}/approvals`, tip)).map((e) => ({ ...e, number: Number(/^([1-9]\d{0,5})\.json$/.exec(e.name)?.[1]) })).filter((e) => e.number && e.type === 'file');
  if (files.length > MOST.answers) unknown('facts-not-whole', { what: `answers to the analysis of ${key}` });
  const found = [];
  for (const { number, name } of files.sort((a, b) => a.number - b.number)) {
    const file = await fileAt(ask, `${folder}/approvals/${name}`, tip) ?? unknown('answer-shape');
    found.push(approvalFrom({ number, text: textOf(file.bytes) ?? '', task: key, kernel, now }).fact);
  }
  return found.filter(Boolean);
}

/** The texts that the answers of the ones on the list were about. */
function textsOf({ key, issue, rules, isBegun }, analyses, approvals) {
  const mine = approvals.filter((a) => rules.approvers.some((who) => sameAccount(who, a.by)));
  const last = mine.at(-1);
  const isAboutNow = last?.answer === 'yes' && last.version === analyses.at(-1)?.version && last.document === analyses.at(-1).document;
  if (isAboutNow && !isBegun && last.task !== textNow(issue)) unknown('text-changed-after-yes', { item: key });
  return mine.filter((a) => a.answer === 'yes').map((a) => ({ digest: a.task, at: a.at, ref: `text/${key}/${a.number}` }));
}

/**
 * A commit whose address is linked to no account has no author here. Where more than one person is known, the one who said yes
 * may be the one who wrote it, so the yes cannot be judged.
 */
function authorsAreShown({ key, issue, rules }, analyses, approvals) {
  const isListed = (by) => rules.approvers.some((who) => sameAccount(who, by));
  if (analyses.every((a) => a.authors.length) || !approvals.some((a) => a.answer === 'yes' && isListed(a.by))) return;
  const people = [...(rules.members ?? []), ...rules.approvers, ...(issue.assignees ?? []).map(accountOf), ...analyses.flatMap((a) => a.authors)].filter(Boolean);
  if (people.some((a) => !sameAccount(a, people[0]))) unknown('author-not-known', { item: key });
}

export async function readAnalysis(given) {
  const { ask, key, repository, kernel } = given;
  const folder = `docs/tasks/${key}`;
  if (!kernel?.readAnalysis) unknown('analysis-not-read', { file: folder });
  const tip = await tipOf(ask, key, repository);
  const document = documentIn(await folderAt(ask, folder, tip), folder);
  if (!document) return NOTHING;
  if (!tip) unknown('versions-not-known', { item: key });
  const analyses = await versionsOf(ask, { ...given, folder, tip, document });
  const approvals = await answersOf(ask, { ...given, folder, tip });
  authorsAreShown(given, analyses, approvals);
  return { analyses, approvals, texts: textsOf(given, analyses, approvals) };
}
