/**
 * Makes a workpaper.v1 from what a check of a department has just read (ROADMAP M122, M123). Node standard library only.
 *
 *   makeWorkpaper(root, spec, { on })   { code, findings, unmeasured, paper, body, id }
 *
 * `spec`: id, department, producedBy, title, period, text (Markdown, without a notice), inputs (paths in the project), and
 * where they apply: folder (inside the state folder, for the document), sources, limitations, reservedAct, engagement,
 * intendedUsers, computed ([{ label, figure, formula, input }], `input` being one of the paths).
 *
 * `text` may be a function of `mark`: mark(path) is the reference of a figure from that input, [computed:<fingerprint>].
 *
 * The caller gives figures that a script calculated; nothing is calculated here. The notice of the act is put on the
 * document, the review is asked for when the act or a reader needs it, and nobody is ever named as the reviewer.
 * CODES: 0 made, or already there with the same content; 1 the work says or lacks something, and nothing was written;
 * 2 an input could not be read. A kept workpaper is never changed: work that differs gets the next free id (-2, -3).
 */
import fs from 'node:fs';
import path from 'node:path';

import { loadSchema, paths, validate } from './emberdoor.mjs';
import { today } from './registers.mjs';
import { claimsInFile, loadActs, stampNotices } from './reserved-acts.mjs';
import { safeWrite } from './safe-write.mjs';
import { fileURLToPath } from 'node:url';
import { fingerprint, keepWorkpaper, needsReview, readWorkpaper, readersProblems, workpaperProblems } from './workpaper.mjs';

const SCHEMAS = fileURLToPath(new URL('../schemas/', import.meta.url));
const VERSIONS = 99;
const LONGEST_ID = 76;
/** What scripts/dated-values-check.mjs asks for at least. */
const MARK_SIGNS = 12;
const slashes = (p) => p.split(path.sep).join('/');
const nothing = (code, lists) => ({ code, findings: [], unmeasured: [], paper: null, body: null, id: null, ...lists });

function document(spec, { inputs, body, id, on, act }) {
  const doc = {
    schema: 'workpaper.v1', producedBy: spec.producedBy, id, engagement: spec.engagement ?? null, department: spec.department,
    title: spec.title, period: spec.period, preparedOn: on, intendedUsers: spec.intendedUsers ?? ['self'], inputs, sources: spec.sources ?? [], body,
    computed: (spec.computed ?? []).map(({ input, ...c }) => ({ ...c, inputSha256: inputs.find((x) => x.path === input)?.sha256 ?? '' })),
    limitations: spec.limitations ?? [], reservedAct: spec.reservedAct ?? null,
  };
  const required = needsReview(doc) !== null;
  return {
    ...doc, reliance: required ? 'prepared-for-professional-review' : 'internal-use-only',
    professionalReview: { required, reviewerRole: required ? act?.profession ?? spec.reviewerRole ?? null : null, status: 'not-requested', reviewer: null, date: null, reviewerStatement: null },
  };
}

const same = (file, text) => { try { return fs.readFileSync(file, 'utf8') === text; } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };

export function makeWorkpaper(root, spec, { on = today() } = {}) {
  const inputs = [...new Set(spec.inputs)].map((p) => ({ path: slashes(p), ...fingerprint(root, p) }));
  const bad = inputs.filter((x) => x.problem);
  if (bad.length) return nothing(2, { unmeasured: bad.map((x) => `${x.path} ${x.problem}`) });
  const { acts } = loadActs();
  const act = acts.find((a) => a.id === spec.reservedAct);
  const mark = (p) => `[computed:${inputs.find((x) => x.path === slashes(p)).sha256.slice(0, MARK_SIGNS)}]`;
  const written = typeof spec.text === 'function' ? spec.text(mark) : spec.text;
  const text = act ? stampNotices(written, [act.id], '.md', acts) : written;
  const said = claimsInFile(text, '.md', acts).map((c) => `line ${c.line}: "${c.phrase}" is for ${acts.find((a) => a.id === c.act).profession} to say (${c.act})`);
  if (said.length) return nothing(1, { findings: said });
  const { base } = paths(root);
  for (let n = 1; n <= VERSIONS; n += 1) {
    const id = n === 1 ? spec.id : `${spec.id}-${n}`;
    const file = path.join(base, spec.folder ?? 'workpapers', `${id}.md`);
    const doc = document(spec, { inputs: inputs.map(({ path: p, sha256 }) => ({ path: p, sha256 })), body: slashes(path.relative(root, file)), id, on, act });
    const wrong = [...validate(loadSchema('workpaper.v1', SCHEMAS).schema, doc), ...workpaperProblems(doc), ...readersProblems(root, doc)];
    if (wrong.length) return nothing(1, { findings: wrong });
    const kept = same(path.join(base, 'workpapers', `${id}.json`), `${JSON.stringify(doc, null, 2)}\n`);
    const there = same(file, text);
    if (kept === false || there === false) continue; // this id is taken by other work, which stays as it is
    if (there === null) safeWrite(root, file, text, { exclusive: true });
    const { file: paper } = keepWorkpaper(root, doc);
    return { code: 0, findings: [], unmeasured: [], id, paper: slashes(path.relative(root, paper)), body: doc.body };
  }
  return nothing(1, { findings: [`${spec.id} has ${VERSIONS} versions: choose another id`] });
}

/* ------------------------------------------------- a check that keeps its answer */

export const PAPER_FLAG = 'workpaper';
export const PAPER_OPTIONS = Object.freeze(['engagement', 'by', 'users']);

/**
 * The report of a check, with its workpaper when --workpaper asked for one. `report.paper` is a function that gives the
 * specification. Without the flag it is dropped and nothing is written. A check that found something, or could not
 * measure, never becomes a workpaper: the answer says so. `home` is { department, folder } of the plugin.
 */
export function withPaper({ paper, ...report }, { root, args, on }, home) {
  if (!args[PAPER_FLAG]) return report;
  const notes = report.notes ?? [];
  if (report.findings.length || report.unmeasured.length) return { ...report, notes: [...notes, 'No workpaper was written: the check has to answer 0 first.'] };
  const spec = paper();
  const made = makeWorkpaper(root, {
    ...spec, ...home, producedBy: args.by ?? spec.producedBy, engagement: args.engagement ?? null,
    ...(args.users ? { intendedUsers: args.users.split(',').map((s) => s.trim()) } : {}),
  }, { on });
  return {
    ...report, findings: made.findings.map((message) => ({ at: 'workpaper', rule: 'not-kept', message })), unmeasured: made.unmeasured,
    notes: [...notes, ...(made.code === 0 ? [`workpaper: ${made.paper}`, `document: ${made.body}`] : [])], ...(made.code === 0 ? { workpaper: made.paper } : {}),
  };
}

/** Words as the id of a workpaper. */
export const paperId = (...words) => words.join(' ').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, LONGEST_ID).replace(/^-|-$/g, '');

/**
 * The newest version of the workpaper `id` about `period`: { path, doc, problems } or { path, unread }, and null when there is
 * none. One that nobody can read is said, never passed over for an older one.
 */
export function latestWorkpaper(root, id, period) {
  const { base } = paths(root);
  const folder = path.join(base, 'workpapers');
  const version = (name) => (name === `${id}.json` ? 1 : Number(name.startsWith(`${id}-`) ? /^(\d+)\.json$/.exec(name.slice(id.length + 1))?.[1] ?? 0 : 0));
  const names = fs.existsSync(folder) ? fs.readdirSync(folder).filter(version).sort((a, b) => version(b) - version(a)) : [];
  for (const name of names) {
    const file = path.join(folder, name);
    const at = slashes(path.relative(root, file));
    try {
      const { doc, problems } = readWorkpaper(file);
      if (doc.period === period) return { path: at, doc, problems }; // "2026-1", version 2, and "2026-1-2" have one name
    } catch (e) { return { path: at, unread: e.message }; }
  }
  return null;
}

/** A cell of a table: a bar or a line break in a name would move the figures to another column. */
export const cell = (s) => String(s ?? '').replace(/[\\|]/g, '\\$&').replace(/\s+/g, ' ');
