/**
 * The engagement command (ROADMAP M110, M114): the only writer of an engagement's status and history.
 *
 * accept, close and decline belong to the person who decides: they are refused in a shell an agent opened,
 * and in a terminal of the person they ask for the id to be typed back, as `emberdoor decide` does. So is a
 * change of what was agreed. 0 done or nothing found, 1 found or not confirmed, 2 not measured or not valid.
 */

import fs from 'node:fs';
import path from 'node:path';

import { queue } from './decisions.mjs';
import { AGENT_SHELL, askAtTerminal } from './decisions-cli.mjs';
import { loadSchema, paths, validate } from './emberdoor.mjs';
import { audit, measureLine } from './engagement-audit.mjs';
import { ENGAGEMENT_ID, VERBS, keepEngagement, listEngagements, move, openEngagement, readEngagement } from './engagement.mjs';
import { copyArtifacts, indicatorLine, indicators, keepSnapshot, readSnapshot, recurring, reviewsOf as rowsOf, snapshotOf } from './engagement-closure.mjs';
import { acceptance, agentsHere, intake, readiness, staffing, unnamedWaves } from './engagement-intake.mjs';
import { activeEngagement, costLines, costOf, setActive } from './engagement-cost.mjs';
import { captured, learning } from './engagement-learning.mjs';
import { keepResult } from './engagement-results.mjs';
import { FAILING, signOffs } from './engagement-reviews.mjs';
import { describeRules, loadRules } from './engagement-rules.mjs';
import { closingFindings, engagementState, invalidArtifacts, wavesOf } from './engagement-state.mjs';
import { sweep } from './engagement-sweep.mjs';
import { recordSwitch } from './engagement-switch.mjs';
import { defaultPluginsDir, enabledPluginNames, pluginRoots } from './plugins.mjs';
import { projectActs } from './project-acts.mjs';
import { readText, why } from './read-whole.mjs';
import { clean, isFilled, isObject, printJson } from './register-values.mjs';
import { today } from './registers.mjs';
import { stampNotices } from './reserved-acts.mjs';
import { runGit } from './safe-git.mjs';
import { safeWrite } from './safe-write.mjs';

const USAGE = `usage: emberdoor engagement open <request.json>            a record of what was asked; the person accepts it
       emberdoor engagement status [<id>] [--json]        where it stands; with --indicators, seven figures
       emberdoor engagement cost <id> [--json]            what it used, by department, agent and model
       emberdoor engagement use <id>                      it is the one at work in this folder from now on
       emberdoor engagement needed <plan.json>            is this request worth an engagement?
       emberdoor engagement needed [<id>]                 what waits for the person
       emberdoor engagement check <id>                    before it is accepted: can it be done here? after: is it reviewed?
       emberdoor engagement learn <id> [--json]           what could be kept from it, and what was
       emberdoor engagement causes [--json]               what went wrong in several closed ones
       emberdoor engagement staff <id> [--json]           who would work on it, and who reviews it
       emberdoor engagement ready <department>            may this department start? asked by its skills first
       emberdoor engagement close <id> --check            what stands in the way of closing it; writes nothing
       emberdoor engagement sweep [--on <YYYY-MM-DD>] [--json]   what was forgotten in all of them
       emberdoor engagement audit [--json]                how far the work follows these rules, in eight measures
       emberdoor engagement stamp <id>                    writes the missing notices on the deliverables
       emberdoor engagement change <id> <fields.json>     adds or replaces optional fields
       emberdoor engagement hold <id> --reason "..." | resume <id>
       emberdoor engagement rules                         how strict this project is, and what it changed
     by the person who decides, in a terminal of their own:
       emberdoor engagement accept <id> --by "Your Name"
       emberdoor engagement decline <id> --by "Your Name" --reason "..."
       emberdoor engagement close <id> --by "Your Name" [--nothing-learned "why"] [--learned "..."] [--outcome "..."]
       emberdoor engagement outcome <id> --by "Your Name" --outcome "what became of the expected result"`;
const OPTIONS = ['by', 'reason', 'learned', 'nothing-learned', 'outcome', 'on'];

const HOST = 'emberdoor-business';

class Stop extends Error { constructor(code, message) { super(message); this.code = code; } }
const FLAGS = ['json', 'indicators', 'check'];
const line = (s) => clean(String(s)).replace(/\s+/g, ' ');
/** `clean` takes the spaces in front away too, and there they say what belongs under what. */
const indented = (s) => /^ */.exec(s)[0] + line(s);

function parse(args) {
  const opt = { rest: [], json: false };
  for (let i = 0; i < args.length; i += 1) {
    const key = args[i].startsWith('--') ? args[i].slice(2) : null;
    if (FLAGS.includes(key)) opt[key] = true;
    else if (key === null) opt.rest.push(args[i]);
    else if (!OPTIONS.includes(key) || Object.hasOwn(opt, key) || args[i + 1] === undefined) throw new Stop(2, USAGE);
    else { i += 1; opt[key] = args[i]; }
  }
  return opt;
}

function readJson(file, what) {
  try {
    const doc = JSON.parse(readText(file).replace(/^\uFEFF/, ''));
    if (isObject(doc)) return doc;
  } catch (e) { throw new Stop(2, `could not measure: ${what} cannot be read (${e instanceof SyntaxError ? 'not JSON' : why(e)})`); }
  throw new Stop(2, `could not measure: ${what} does not hold an object`);
}

function readPlan(file) {
  const plan = readJson(file, 'the plan');
  const problems = validate(loadSchema('plan.v1').schema, plan);
  if (problems.length) throw new Stop(2, `could not measure: the plan is not a valid plan.v1: ${problems[0]}`);
  return plan;
}

function valid(root, id) {
  let found;
  try { found = readEngagement(root, id); } catch (e) { throw new Stop(2, `could not measure: ${line(e.message)}`); }
  if (found.problems.length) throw new Stop(2, `could not measure: ${id} is not a valid engagement:\n${found.problems.map((p) => `  ${line(p)}`).join('\n')}`);
  return found.doc;
}

function rules(root) {
  const r = loadRules(root);
  if (r.problems.length) throw new Stop(2, r.problems.map(line).join('\n'));
  return r;
}

/** Said, and never a reason to stop: the engagement itself was written. */
function noteSwitch(root, { errOut }) {
  const { values, problems } = loadRules(root);
  const said = problems.length ? null : recordSwitch(root, values.boundaryNotice);
  if (said) errOut(line(said));
}

function keep(root, doc, ctx) {
  const { problems } = keepEngagement(root, doc);
  if (problems) throw new Stop(2, `nothing was written:\n${problems.map((p) => `  ${line(p)}`).join('\n')}`);
  noteSwitch(root, ctx);
}

/** Before a person is asked: the record, the check and the staffing are on the screen, and the id is typed back. */
async function confirm(doc, what, shown, { io }) {
  if (AGENT_SHELL.some((k) => io.env[k])) throw new Stop(2, `this shell was opened by an agent. ${what} belongs to ${line(doc.request.decisionOwner)}: ask them to run the command in a terminal of their own.`);
  if (!io.interactive) throw new Stop(2, `${what} is recorded only by a person, in a terminal of their own.`);
  const typed = await io.ask(`${doc.id}  ${line(doc.title)}\n  asked      ${line(doc.request.text)}\n${shown.map((s) => `  ${line(s)}\n`).join('')}Type ${doc.id} to record it: `);
  if (typed.trim() !== doc.id) throw new Stop(1, 'nothing was recorded');
}

/** The record may have changed while the person was reading: then the answer is not about what is kept now. */
function unchanged(root, doc) {
  if (JSON.stringify(valid(root, doc.id)) !== JSON.stringify(doc)) throw new Stop(1, 'the engagement changed while you were reading: nothing was recorded. Read it again.');
}

function head(root) {
  try { const sha = String(runGit(root, ['rev-parse', 'HEAD'])).trim(); return /^[0-9a-f]{40,64}$/.test(sha) ? sha : undefined; } catch { return undefined; }
}

/* ------------------------------------------------------------ what each verb does */

function open(root, { rest: [file] }, { out, errOut, now }) {
  if (!file) throw new Stop(2, USAGE);
  const { doc, problems } = openEngagement(root, readJson(file, 'the request'), { on: today(now) });
  if (problems) throw new Stop(2, `nothing was opened:\n${problems.map((p) => `  ${line(p)}`).join('\n')}`);
  noteSwitch(root, { errOut });
  out(`${doc.id} is proposed. ${line(doc.request.decisionOwner)} accepts it: emberdoor engagement accept ${doc.id} --by "${line(doc.request.decisionOwner)}"`);
  return 0;
}

/** The questions of the queue that belong to engagements. Only a person's own line in the decisions answers one. */
function waitsFor(root, id, { out }) {
  if (id) valid(root, id);
  const q = queue(root);
  const mine = (i) => (id ? new RegExp(`(^|/)${id}(?![0-9])`).test(i.subject) : /(^|\/)eng-[0-9]{4,}(?![0-9])/.test(i.subject));
  const waiting = q.waiting.filter(mine);
  for (const i of waiting) out(`${i.id}  ${line(i.question)}\n    ${line(i.command ?? `emberdoor decide ${i.id} --choose ${i.choices?.join('|') ?? '"your answer"'} --by "Your Name"${i.kind === 'waiver' ? ' --reason "..." --expires YYYY-MM-DD' : ''}`)}`);
  if (q.unmeasured.length) throw new Stop(2, q.unmeasured.map((u) => `could not measure: ${line(u)}`).join('\n'));
  return waiting.length ? 1 : 0;
}

function needed(root, { rest: [file] }, { out }) {
  const { values } = rules(root);
  if (!file || ENGAGEMENT_ID.test(file)) return waitsFor(root, file, { out });
  if (values.intake === 'off') return 0;
  const { met, unknown } = intake(readPlan(file));
  for (const m of met) out(`${m.id}: ${m.says} (${m.found.map(line).join(', ')})`);
  if (unknown.length) throw new Stop(2, `could not measure: no installed department has the agent ${unknown.map(line).join(', ')}`);
  if (met.length) out(values.intake === 'require' ? 'This project requires an engagement before the first wave: emberdoor engagement open <request.json>' : 'An engagement is worth it: emberdoor engagement open <request.json>');
  return met.length ? 1 : 0;
}

function acceptanceOf(root, doc) {
  const a = acceptance(doc, { root });
  const waves = doc.plan ? unnamedWaves(readPlan(path.join(root, doc.plan)), doc.id).map((w) => `the wave ${w} of the plan does not start with ${doc.id}., so its work would not be found`) : [];
  return { notes: a.notes, left: a.gaps.filter((g) => g.leftOut).map((g) => `${g.id} ${g.why}: left out in scope.out`), findings: [...a.findings, ...waves] };
}

const reviewsOf = (root, doc) => rowsOf(root, doc, rules(root));
const stops = (r) => r.disposition === 'gate' && (FAILING.includes(r.state) || r.state === 'could-not-measure');

/** A line passes when nothing more is asked of anybody for it: not needed, done, or waived by the person. */
const codeOf = (r) => (r.state === 'could-not-measure' ? 2 : FAILING.includes(r.state) ? 1 : 0);

function checkReviews(root, doc, { json }, { out }) {
  const since = new Date();
  const rows = reviewsOf(root, doc);
  for (const r of rows) keepResult(root, { name: `engagement-review-${doc.id}-${r.id}`, args: ['check', doc.id], code: codeOf(r), said: `${r.id} ${r.state}: ${r.about}${r.why ? `: ${r.why}` : ''}`, since });
  if (json) out(printJson(rows));
  else {
    rows.forEach((r) => out(line(`${r.id}  ${r.state}  ${r.about}${r.waiver ? `: ${r.waiver.by}, until ${r.waiver.expires}: ${r.waiver.reason}` : r.why && r.state !== 'satisfied' ? `: ${r.why}` : ''}${FAILING.includes(r.state) ? ` (${r.disposition === 'gate' ? 'stops the closing' : 'said at the closing'})` : ''}`)));
    out('A line says that a named agent reviewed the work. It is not an assurance opinion. Changes that are not committed are not seen.');
  }
  return rows.some((r) => stops(r) && FAILING.includes(r.state)) ? 1 : rows.some((r) => r.state === 'could-not-measure') ? 2 : 0;
}

function check(root, opt, ctx) {
  const since = new Date();
  const [id] = opt.rest;
  const keepIt = (code, said) => { if (ENGAGEMENT_ID.test(id ?? '')) keepResult(root, { name: `engagement-acceptance-${id}`, args: ['check', id], code, said, since }); };
  let doc;
  let found;
  try {
    doc = valid(root, id);
    if (doc.status === 'proposed') found = acceptanceOf(root, doc);
  } catch (e) { keepIt(2, e.message); throw e; }
  if (!found) return checkReviews(root, doc, opt, ctx);
  const { out } = ctx;
  const { notes, left, findings } = found;
  keepIt(findings.length ? 1 : 0, findings.join('; ') || [...left, 'nothing that stands in the way was found'].join('; '));
  [...notes, ...left, ...findings.map((f) => `found: ${f}`)].forEach((s) => out(line(s)));
  if (!findings.length) out('nothing that stands in the way was found');
  return findings.length ? 1 : 0;
}

function signOffLines({ id, about, state, reviewers }) {
  const one = (g) => [...Map.groupBy(g, (r) => r.department)].map(([dep, all]) => `${dep}: ${all.map((r) => (r.why ? `${r.agent} (${r.why})` : r.agent)).join(', ')}`);
  return [`  ${id} ${about}${state === 'could-not-measure' ? ' (not known yet whether it is needed)' : ''}`, ...reviewers.flatMap((g, i) => [...(i ? ['    and'] : []), ...one(g).map((l) => `    ${l}`)])];
}

function staffLines(s) {
  return [
    ...s.departments.flatMap((d) => [`${d.id}:`, ...(d.agents.length ? d.agents : [{ name: 'no role agent: its skills do the work' }]).map((a) => `  ${a.name}${a.class ? `, ${a.class}` : ''}${a.model ? `, ${a.model}` : ''}`)]),
    ...(s.unavailable.length ? ['not available:', ...s.unavailable.map((u) => `  ${u.id} ${u.why}`)] : []),
    ...(s.signOffs.length ? ['reviews:', ...s.signOffs.flatMap(signOffLines)] : []),
    ...(s.notListed === null ? ['change manifest: could not measure: change-impact.v1 is not available, so what else it touches is unknown'] : []),
    ...(s.notListed?.length ? ['listed by the change manifest, absent from the engagement:', ...s.notListed.map((d) => `  ${d}`)] : []),
  ];
}

function staffOf(root, doc) {
  const found = wavesOf(root, doc.id).flatMap((w) => w.files.flatMap((f) => f.docs)).filter((d) => d.schema === 'change-impact.v1');
  return { ...staffing(doc, { root, manifests: found.length ? found : null }), signOffs: signOffs(doc, { root, rules: rules(root), waves: wavesOf(root, doc.id) }) };
}

function staff(root, { rest: [id], json }, { out }) {
  const s = staffOf(root, valid(root, id));
  if (json) out(printJson(s)); else staffLines(s).forEach((l) => out(indented(l)));
  return s.notListed?.length ? 1 : 0;
}

/** Why this project cannot be asked for an engagement, or null. Without emberdoor-business nobody can open one with a skill. */
function untied(root) {
  if (rules(root).values.intake === 'off') return 'this project does not ask for engagements (intake is off)';
  const enabled = enabledPluginNames({ root });
  const here = pluginRoots(defaultPluginsDir()).some((p) => p.name === HOST) && (!enabled || enabled.has(HOST));
  return here ? null : `${HOST} is not enabled here`;
}

/** The first question of a department's skill: is there accepted work for it, and does it say what the skill needs? */
function ready(root, { rest: [name], json }, { out, errOut }) {
  if (!name) throw new Stop(2, USAGE);
  const id = name.startsWith('emberdoor-') ? name : `emberdoor-${name}`;
  const { items, unmeasured } = listEngagements(root);
  const { accepted, message, missing, waits } = readiness(items, [name, id]);
  const free = accepted.length || waits.length || unmeasured.length ? null : untied(root);
  if (json) out(printJson({ department: id, accepted, missing, unmeasured, untied: free }));
  if (free) { if (!json) out(`${id} may start: ${free}, so this work is not tied to an engagement`); return 0; }
  unmeasured.forEach((u) => errOut(`could not measure: ${line(u)}`));
  if (!accepted.length) throw new Stop(2, `could not measure: ${line(message)}`);
  missing.forEach((m) => { if (!json) out(line(`${m.id} does not say: ${m.fields.join(', ')}`)); });
  if (!missing.length && !unmeasured.length && !json) out(`${id} may start: ${accepted.join(', ')}`);
  return missing.length ? 1 : unmeasured.length ? 2 : 0;
}

function auditAll(root, { json }, { out, errOut, now }) {
  const a = audit(root, { rules: rules(root), now });
  if (!a.engagements && !a.unmeasured.length) throw new Stop(2, 'could not measure: this project has no engagement');
  if (json) out(printJson(a)); else a.measures.forEach((m) => out(measureLine(m)));
  a.unmeasured.forEach((u) => errOut(`could not measure: ${line(u)}`));
  return a.unmeasured.length || a.measures.every((m) => !m.of) ? 2 : 0;
}

const unknown = (v) => v ?? 'unknown';
function statusLines(s) {
  const spent = s.spend ? `${s.spend.tokens} tokens from ${s.spend.records} usage record${s.spend.records === 1 ? '' : 's'}` : 'unknown (no usage record names it)';
  return [
    `${s.id}  ${s.status}  ${s.title}  (${s.days} days since it was opened)`,
    ...s.departments.map((d) => `  ${d.id}: ${d.artifacts} artifacts`),
    ...(s.notAsked.length ? [`  worked on it and were not asked: ${s.notAsked.join(', ')}`] : []),
    ...(s.waves.length ? s.waves.map((w) => `  wave ${w.wave}: ${w.artifacts} artifacts, last ${unknown(w.last)}`) : ['  no wave carries its name yet']),
    ...s.handoffs.map((h) => `  open hand-over ${h.file}: ${h.status}, for ${h.to.join(', ') || 'nobody'}, ${h.days} days`),
    ...s.waiting.map((w) => `  waits for a person: ${w.id} ${w.question}`),
    `  spent: ${spent}; budget: ${s.budget === null ? 'none set' : `${s.budget} tokens`}`,
  ];
}

/** A closed engagement whose waves are gone is shown from what was kept when it closed. */
function stateOf(root, doc, now) {
  if (doc.status !== 'closed' || wavesOf(root, doc.id).length) return { state: engagementState(doc, { root, now }) };
  try { const s = readSnapshot(root, doc.id); return { state: { ...s.state, status: 'closed' }, kept: s }; } catch (e) { throw new Stop(2, `could not measure: ${line(e.message)}`); }
}

function status(root, { rest: [id], json, indicators: figures }, { out, errOut, now }) {
  if (id) {
    const doc = valid(root, id);
    const { state: s, kept } = stateOf(root, doc, now);
    const all = figures ? kept?.indicators ?? indicators(doc, s, { root, rows: reviewsOf(root, doc), waves: wavesOf(root, id) }) : [];
    if (json) out(printJson(figures ? { ...s, indicators: all } : s));
    else {
      if (kept) out('from the record kept when it closed: its waves are no longer on the blackboard');
      [...statusLines(s), ...all.map((i) => `  ${indicatorLine(i)}`)].forEach((l) => out(indented(l)));
    }
    s.unmeasured.forEach((u) => errOut(`could not measure: ${line(u)}`));
    return s.unmeasured.length ? 2 : 0;
  }
  const { items, unmeasured } = listEngagements(root);
  const live = items.filter((d) => ['proposed', 'accepted', 'on-hold'].includes(d.status));
  if (json) out(printJson({ open: live, unmeasured }));
  else live.forEach((d) => out(`${d.id}  ${d.status}  ${line(d.title)}`));
  unmeasured.forEach((u) => errOut(`could not measure: ${line(u)}`));
  return unmeasured.length ? 2 : 0;
}

function causes(root, { json }, { out, errOut }) {
  const { items, unmeasured } = listEngagements(root);
  const atLeast = rules(root).values.recurrence;
  const r = recurring(root, { items, atLeast });
  const unread = [...unmeasured, ...r.unmeasured];
  if (json) out(printJson({ ...r, atLeast, unmeasured: unread }));
  else {
    r.causes.forEach((c) => out(line(`${c.cause}: ${c.engagements.length} of ${r.closed} closed engagements (${c.engagements.join(', ')})`)));
    out(`${r.closed} closed engagements read${atLeast ? `; a cause is listed from ${atLeast} on` : ''}. Closed with nothing learned: ${r.closed ? `${r.nothingLearned} of ${r.closed}` : 'none to count'}. A gate was looked at in ${r.gated} of ${r.closed}`);
  }
  unread.forEach((u) => errOut(`could not measure: ${line(u)}`));
  return r.causes.length ? 1 : unread.length ? 2 : 0;
}

function sweepAll(root, { json, on }, { out, errOut, now: clock }) {
  const now = on === undefined ? clock : new Date(`${on}T12:00:00`);
  if (on !== undefined && !(Number.isFinite(now.getTime()) && today(now) === on)) throw new Stop(2, '--on needs a day written YYYY-MM-DD');
  const s = sweep(root, { rules: rules(root), now });
  if (json) out(printJson(s));
  else {
    s.findings.forEach((f) => out(`found: ${line(f)}`));
    s.notes.forEach((n) => out(line(n)));
    s.counts.forEach((c) => out(c.of ? `${c.what}: ${c.done} of ${c.of}` : `${c.what}: none to count`));
  }
  s.unmeasured.forEach((u) => errOut(`could not measure: ${line(u)}`));
  if (s.findings.length) return 1;
  if (s.unmeasured.length) return 2;
  if (s.counts.some((c) => c.of)) return 0;
  errOut(s.engagements ? 'could not measure: there was nothing to count' : 'could not measure: this project has no engagement');
  return 2;
}

async function outcome(root, { rest: [id], by, outcome: text }, ctx) {
  const doc = valid(root, id);
  if (doc.status !== 'closed') throw new Stop(1, `${id} is ${doc.status}: what became of it is known only when it is closed`);
  if (!isFilled(text)) throw new Stop(2, USAGE);
  if (by !== doc.request.decisionOwner) throw new Stop(1, `${line(doc.request.decisionOwner)} says what became of it`);
  await confirm(doc, 'What became of it', [`expected: ${doc.expectedResult ?? 'not written'}`, `outcome: ${text}`], ctx);
  unchanged(root, doc);
  keep(root, { ...doc, outcome: text }, ctx);
  ctx.out(`${id}: outcome recorded`);
  return 0;
}

function stamp(root, { rest: [id] }, { out }) {
  const doc = valid(root, id);
  if (!doc.boundary?.length) { out('no reserved act is near this work: there is no notice to write'); return 0; }
  const files = (doc.deliverables ?? []).filter((d) => d.path);
  if (!files.length) throw new Stop(2, 'could not measure: no deliverable has a file');
  const texts = files.map((d) => {
    const ext = path.extname(d.path).toLowerCase();
    // A line of Markdown at the top of any other kind of file would break it, or never be seen.
    if (!['.md', '.markdown', '.txt'].includes(ext)) throw new Stop(2, `could not measure: ${line(d.path)} is not Markdown or plain text: put the notice in it by hand (emberdoor notice show)`);
    try { return { file: path.join(root, d.path), name: d.path, ext, text: readText(path.join(root, d.path)) }; } catch (e) { throw new Stop(2, `could not measure: ${line(d.path)} cannot be read (${why(e)})`); }
  });
  const { acts } = projectActs(root);
  for (const t of texts) {
    const next = stampNotices(t.text, doc.boundary, t.ext, acts);
    if (next !== t.text) safeWrite(root, t.file, next);
    out(`${line(t.name)}: ${next === t.text ? 'had every notice' : 'notice written'}`);
  }
  return 0;
}

/** What may be changed with no person: the plan, and new deliverables. The rest is what was agreed. */
function isAgreed(doc, fields) {
  if (doc.status === 'proposed') return false;
  const kept = (fields.deliverables ?? doc.deliverables ?? []).map((d) => JSON.stringify(d));
  const dropped = (doc.deliverables ?? []).some((d) => !kept.includes(JSON.stringify(d)));
  return dropped || Object.keys(fields).some((k) => !['plan', 'deliverables'].includes(k));
}

async function change(root, { rest: [id, file], by }, ctx) {
  const doc = valid(root, id);
  if (!file) throw new Stop(2, USAGE);
  const fields = readJson(file, 'the file of changes');
  const fixed = ['schema', 'producedBy', 'id', 'status', 'opened', 'closed', 'history', 'reason', 'outcome'].filter((k) => Object.hasOwn(fields, k));
  if (fixed.length) throw new Stop(2, `${fixed.join(', ')} cannot be changed: the command writes it`);
  if (fields.request?.decisionOwner && fields.request.decisionOwner !== doc.request.decisionOwner) throw new Stop(2, 'the person who decides cannot be changed: decline or close this engagement and open a new one');
  if (['closed', 'declined'].includes(doc.status)) throw new Stop(1, `${id} is ${doc.status}: open a new engagement`);
  if (isAgreed(doc, fields)) {
    if (by !== doc.request.decisionOwner) throw new Stop(2, `this changes what ${line(doc.request.decisionOwner)} accepted: they run it, with --by "${line(doc.request.decisionOwner)}"`);
    await confirm(doc, 'A change of what was agreed', Object.entries(fields).map(([k, v]) => `${k}: ${JSON.stringify(doc[k] ?? null)} becomes ${JSON.stringify(v)}`), ctx);
    unchanged(root, doc);
  }
  keep(root, { ...doc, ...fields }, ctx);
  ctx.out(`${id}: ${Object.keys(fields).join(', ')} changed`);
  return 0;
}

/** Something was captured, or there is a reason why not. It is read from git; where git cannot say, the person's word is kept. */
function learned(doc, opt, { values, got }) {
  if (Object.hasOwn(opt, 'nothing-learned')) return isFilled(opt['nothing-learned']) ? [] : ['found: --nothing-learned needs a reason'];
  if (values.learn === 'off' || (got ? got.facts.length + got.runbooks.length > 0 : isFilled(opt.learned))) return [];
  const what = got ? 'no committed fact or runbook changed since the acceptance' : 'git cannot say what was captured since the acceptance';
  return [`${values.learn === 'gate' ? 'found' : 'note'}: ${what}: keep what was learned (emberdoor engagement learn ${doc.id} lists candidates), or say why nothing was (--nothing-learned "why")`];
}

/** What could be kept from it, each from a record, and what git shows as kept. It writes nothing. */
function learn(root, { rest: [id], json }, { out, errOut }) {
  const doc = valid(root, id);
  const { items, unmeasured: unread } = listEngagements(root);
  const { causes: all, unmeasured: gone } = recurring(root, { items, atLeast: rules(root).values.recurrence });
  const to = doc.status === 'closed' ? readSnapshot(root, id).commits?.to ?? undefined : undefined;
  const r = learning(doc, { root, causes: all, to });
  const unmeasured = [...r.unmeasured, ...unread, ...gone];
  if (json) out(printJson({ ...r, unmeasured }));
  else {
    r.candidates.forEach((c) => out(line(`${c.kind}: ${c.what}`)));
    [...(r.captured?.facts ?? []), ...(r.captured?.runbooks ?? [])].forEach((f) => out(line(`captured: ${f}`)));
    const [facts, books] = [r.captured?.facts.length, r.captured?.runbooks.length];
    out(`${r.candidates.length} candidates; captured since the acceptance: ${r.captured ? `${facts} fact${facts === 1 ? '' : 's'}, ${books} runbook${books === 1 ? '' : 's'}` : 'could not measure'}`);
  }
  unmeasured.forEach((u) => errOut(`could not measure: ${line(u)}`));
  return r.candidates.length ? 1 : unmeasured.length ? 2 : 0;
}

function closing(root, doc, opt, { now }) {
  const { values } = rules(root);
  const state = engagementState(doc, { root, now });
  const found = captured(doc, root);
  const got = found.unknown ? null : found;
  const missing = learned(doc, opt, { values, got });
  const notices = values.boundaryNotice !== 'off';
  const off = notices ? [] : ['the notice of a reserved act is switched off in this project (boundaryNotice): nobody checked that the files carry it'];
  const waves = wavesOf(root, doc.id);
  const rows = reviewsOf(root, doc);
  const open = queue(root).waiting.filter((i) => i.kind === 'budget' && i.subject === doc.id).map((i) => `${i.id} waits for a person: ${i.question}`);
  const say = (r) => `${r.id}, the review of ${r.about}, is ${r.state}${r.why ? ` (${r.why})` : ''}`;
  const notes = [...rows.filter((r) => !stops(r) && (FAILING.includes(r.state) || r.state === 'could-not-measure')).map((r) => `not reviewed: ${say(r)}`), ...rows.filter((r) => r.waiver).map((r) => `waived: ${r.id}, by ${r.waiver.by}, until ${r.waiver.expires}`)];
  const unmeasured = [...rows.filter((r) => !stops(r) && r.state === 'could-not-measure').map((r) => `the review ${r.id}`), ...(!got && values.learn !== 'off' && !isFilled(opt.learned) && !isFilled(opt['nothing-learned']) ? ['what was captured since the acceptance'] : [])];
  return { state, rows, waves, unmeasured, captured: got, copies: values.copyArtifacts === 'on', switchedOff: notices ? [] : ['boundaryNotice'], notes: [...off, ...notes, ...missing.filter((m) => m.startsWith('note'))], findings: [...closingFindings(doc, state, { root, notices }), ...invalidArtifacts(waves), ...open, ...rows.filter(stops).map(say), ...missing.filter((m) => m.startsWith('found: ')).map((m) => m.slice(7))] };
}

function accepting(root, doc) {
  const { values } = rules(root);
  const staffed = values.staffingProposal === 'expected' ? staffLines(staffOf(root, doc)) : [];
  if (values.acceptanceCheck === 'off') return { shown: ['the check before the acceptance is switched off in this project (acceptanceCheck): nobody looked at what cannot be done here', ...staffed], findings: [] };
  const { notes, left, findings } = acceptanceOf(root, doc);
  return { shown: [...notes, ...left, ...findings.map((f) => `found: ${f}`), ...staffed], findings: values.acceptanceCheck === 'gate' ? findings : [] };
}

function snapshot(root, doc, look, opt) {
  const knowledge = { captured: look.captured, ...(isFilled(opt.learned) ? { learned: opt.learned } : {}), ...(isFilled(opt['nothing-learned']) ? { nothingLearned: opt['nothing-learned'] } : {}) };
  const commits = { from: doc.history.find((h) => h.to === 'accepted')?.commit ?? null, to: head(root) ?? null };
  const s = snapshotOf(doc, look.state, { root, rows: look.rows, waves: look.waves, knowledge, commits, switchedOff: look.switchedOff });
  if (look.copies) { try { copyArtifacts(root, s); } catch (e) { throw new Stop(2, `nothing was closed: ${line(e.message)}`); } }
  keepSnapshot(root, s);
}

/** The closing, looked at by anybody: the same answer the person will get, with nothing asked and nothing written. */
function rehearse(root, doc, opt, ctx) {
  if (doc.status !== 'accepted') throw new Stop(1, `${doc.id} is ${doc.status}: only accepted work is closed`);
  const { notes, findings, unmeasured } = closing(root, doc, opt, ctx);
  findings.forEach((f) => ctx.out(`found: ${line(f)}`));
  notes.forEach((n) => ctx.out(line(n)));
  if (!findings.length) ctx.out(`nothing stands in the way. ${line(doc.request.decisionOwner)} closes it: emberdoor engagement close ${doc.id} --by "${line(doc.request.decisionOwner)}"${opt['nothing-learned'] ? ` --nothing-learned "${line(opt['nothing-learned'])}"` : ''}`);
  if (unmeasured.length) ctx.errOut(`could not measure: ${line(unmeasured.join(', '))}`);
  return findings.length ? 1 : unmeasured.length ? 2 : 0;
}

/** One engagement at a time is at work in a folder: the last one accepted, resumed or chosen. The kernel stamps its id. */
function nowAtWork(root, doc, { errOut }) {
  try {
    if (doc.status === 'accepted') setActive(root, doc.id);
    else if (activeEngagement(root) === doc.id) setActive(root, null);
  } catch (e) { errOut(`which engagement is at work could not be written (${line(why(e))}): what is used from now on may name the wrong one`); }
}

function use(root, { rest: [id] }, ctx) {
  const doc = valid(root, id);
  if (doc.status !== 'accepted') throw new Stop(1, `${doc.id} is ${doc.status}: only accepted work is worked on`);
  nowAtWork(root, doc, ctx);
  ctx.out(`${doc.id} is the one at work in this folder`);
  return 0;
}

function cost(root, { rest: [id], json }, { out, errOut, now }) {
  const c = costOf(root, valid(root, id), { agents: agentsHere(), now });
  if (json) out(printJson(c));
  else costLines(c).forEach((l) => out(indented(l)));
  c.unmeasured.forEach((u) => errOut(`could not measure: ${line(u)}`));
  return c.unmeasured.length ? 2 : 0;
}

async function step(verb, root, opt, ctx) {
  const doc = valid(root, opt.rest[0]);
  if (opt.check) return verb === 'close' ? rehearse(root, doc, opt, ctx) : ctx.errOut(USAGE) ?? 2;
  const rule = VERBS[verb];
  const at = ctx.now.toISOString();
  const next = move(doc, verb, { at, by: opt.by, reason: opt.reason, commit: verb === 'accept' ? head(root) : undefined });
  if (next.problem) throw new Stop(1, line(next.problem));
  let look = null;
  if (rule.person) {
    look = verb === 'close' ? closing(root, doc, opt, ctx) : verb === 'accept' ? accepting(root, doc) : { findings: [] };
    if (look.findings.length) throw new Stop(1, `${doc.id} was not ${VERBS[verb].to}:\n${look.findings.map((f) => `  ${line(f)}`).join('\n')}`);
    await confirm(doc, `To ${verb} it`, [...(look.shown ?? look.notes ?? []), `${verb} by ${opt.by}${opt.reason ? `: ${opt.reason}` : ''}`], ctx);
    unchanged(root, doc);
  }
  const done = verb === 'close' && isFilled(opt.outcome) ? { ...next.doc, outcome: opt.outcome } : next.doc;
  // The snapshot first: a closed engagement with none would be a gap that nobody sees.
  if (verb === 'close') snapshot(root, done, look, opt);
  keep(root, done, ctx);
  nowAtWork(root, done, ctx);
  ctx.out(`${done.id} is ${done.status}`);
  return 0;
}

function printRules(root, _opt, { out }) {
  const r = loadRules(root);
  const table = describeRules();
  out(`scale ${r.scale}`);
  for (const [k, v] of Object.entries(r.values)) {
    const own = r.overrides.find((o) => o.key === k);
    out(`  ${k}: ${line(v)}${own ? ` (this project; as shipped: ${own.shipped ?? 'not set'})` : ''}: ${table[k].about}`);
  }
  Object.entries(table).filter(([k]) => !Object.hasOwn(r.values, k)).forEach(([k, o]) => out(`  ${k}: not set: ${o.about}`));
  r.removed.forEach((id) => out(`  the review ${id} is REMOVED by this project`));
  r.matrix.rows.forEach((m) => out(`  review ${m.id}: ${line(m.about)}`));
  if (r.problems.length) throw new Stop(2, r.problems.map(line).join('\n'));
  return 0;
}

const DO = { open, cost, use, needed, check, staff, ready, audit: auditAll, status, learn, causes, sweep: sweepAll, stamp, change, outcome, rules: printRules, ...Object.fromEntries(Object.keys(VERBS).map((v) => [v, (root, opt, ctx) => step(v, root, opt, ctx)])) };

export async function engagementCommand([verb, ...args], { root, out = console.log, errOut = console.error, now = new Date(), io = {} } = {}) {
  const terminal = { env: process.env, interactive: Boolean(process.stdin.isTTY && process.stdout.isTTY), ask: askAtTerminal, ...io };
  try {
    if (!Object.hasOwn(DO, verb ?? '')) throw new Stop(2, USAGE);
    if (!fs.existsSync(paths(root).base)) throw new Stop(2, 'could not measure: this project has no .emberdoor directory (run emberdoor init)');
    const opt = parse(args);
    if (opt.on !== undefined && verb !== 'sweep') throw new Stop(2, USAGE);
    opt.rest = opt.rest.map((a, i) => (i === 0 && ['open', 'needed'].includes(verb) && !ENGAGEMENT_ID.test(a)) || (i === 1 && verb === 'change') ? path.resolve(root, a) : a);
    return await DO[verb](root, opt, { out, errOut, now, io: terminal });
  } catch (e) {
    errOut(e instanceof Stop ? e.message : `could not measure: ${line(e.message)}`);
    return e instanceof Stop ? e.code : 2;
  }
}
