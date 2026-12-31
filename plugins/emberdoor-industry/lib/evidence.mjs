/**
 * The records an industry expects, and which of them exist (REQ-CONS-IND-007, -008, -019, -024, -035, -040). Node standard library only.
 *
 *   buildIndex(project, kernel, { range })   { rows, routes, openDecisions, questions, changedFacts, rollup, ... }
 *
 * States: present, missing, stale, attested, undetermined, not-applicable, could-not-measure. None of them is a verdict.
 * A record nobody can see from here is `undetermined`, with the question to ask; a person who has it says so in
 * <state>/industry/decisions/attestations.json: { "healthcare.h14": { "where", "attestedBy", "attestedOn" } }.
 */
import path from 'node:path';

import { runCheck } from './checks.mjs';
import { EXIT, openQuestions, the } from './project.mjs';

export const STATES = ['present', 'missing', 'stale', 'attested', 'undetermined', 'not-applicable', 'could-not-measure'];
const INDEX = ['industry', 'index.json'];
const SKIP = /^(?:\.emberdoor|\.foundry)\/industry\/(?:index|releases\/)/;

function attestation(project, key, book) {
  const a = book?.[key];
  if (!a) return null;
  const why = project.kit.personProblem(a.attestedBy) ?? project.kit.dayProblem(a.attestedOn, project.today) ?? (typeof a.where === 'string' && a.where.trim() ? null : 'it does not say where the record is');
  return why ? { problem: why } : a;
}

/** Every record of every chosen pack; a record of the same id in the pack it adds to is not repeated. */
function recordRow(project, kernel, pack, record, book, options) {
  const { kit, facts, root } = project;
  const base = { pack: pack.pack.id, id: record.id, title: record.title, ownerRole: record.ownerRole, freshness: record.freshness, references: record.references ?? [] };
  const applies = record.appliesWhen ? kit.evaluatePredicate(record.appliesWhen, facts, 'pack.v5').value : true;
  if (!(record.scale ?? [project.scale]).includes(project.scale)) return { ...base, state: 'not-applicable', byScale: true, note: `asked from ${record.scale[0]} upwards; this project is ${project.scale}` };
  if (applies === false) return { ...base, state: 'not-applicable', note: ruledOut(project, record) };
  const open = applies === true ? null : `it applies if: ${factsOf(record.appliesWhen).filter((f) => typeof facts[f] !== 'boolean').join(', ')}`;
  if (record.locate.decision) return decisionRow(project, base, record.locate.decision, open);
  const found = record.locate.globs ? kit.files(root, record.locate.globs) : { files: [], partial: false };
  const files = found.files.filter((f) => !SKIP.test(f));
  const texts = files.map((f) => ({ f, text: kernel.readInside(root, path.join(root, f)) }));
  const unread = texts.filter((t) => t.text === null).map((t) => t.f);
  if (unread.length || (found.partial && !files.length)) return { ...base, state: 'could-not-measure', note: unread.length ? `${unread[0]} cannot be read` : 'some folders could not be read' };
  const full = texts.filter((t) => t.text.trim()).map((t) => t.f);
  if (!full.length) {
    const a = attestation(project, `${pack.pack.id}.${record.id}`, book);
    if (a && !a.problem) return { ...base, state: 'attested', attestedBy: a.attestedBy, attestedOn: a.attestedOn, path: a.where };
    // A check that looks at the project itself can say that something is missing although there is no record file.
    const seen = record.check && ['fixtures', 'code-systems', 'security'].includes(record.check) ? runCheck(project, kernel, pack, record, [], options) : null;
    const note = [a?.problem && `an attestation was not counted: ${a.problem}`, files.length && `${files[0]} is empty`, record.check === 'management-system' && 'management-system core not installed: this project has no management-system folder', open, record.producer && `${record.producer} can prepare it`].filter(Boolean).join('; ');
    if (seen && !seen.unmeasured.length && !seen.findings.length && record.check !== 'security') return { ...base, state: 'not-applicable', note: `${seen.notes[0]}: nothing to record yet` };
    if (seen?.unmeasured.length) return { ...base, state: 'could-not-measure', note: seen.unmeasured[0] };
    if (record.locate.ask || open) return { ...base, state: 'undetermined', ask: record.locate.ask ?? `Does this exist: ${record.title.toLowerCase()}?`, note, findings: seen?.findings ?? [] };
    return { ...base, state: 'missing', note, findings: seen?.findings ?? [] };
  }
  const check = record.check ? runCheck(project, kernel, pack, record, full, options) : { findings: [], notes: [], unmeasured: [] };
  const fresh = freshness(project, record, full, options.range);
  const row = { ...base, state: fresh.stale || check.stale ? 'stale' : 'present', path: full[0], files: full.length, findings: check.findings, note: [open, fresh.note, check.stale, ...check.notes].filter(Boolean).join('; ') };
  return check.unmeasured.length ? { ...row, state: 'could-not-measure', note: check.unmeasured.join('; ') } : row;
}

const factsOf = (pred) => (typeof pred === 'string' ? [pred] : pred && typeof pred === 'object' ? Object.values(pred).flat().flatMap(factsOf) : []);
function ruledOut(project, record) {
  const f = factsOf(record.appliesWhen).find((x) => project.facts[x] === false);
  const by = project.profile.provenance[f];
  const d = project.decisions.find((x) => x.settles?.fact === f && x.state === 'recorded');
  if (d) return `${f} is false: ${d.record.decidedBy} answered "${d.record.answer}" on ${d.record.decidedOn}`;
  return by?.decidedBy ? `${f} is false: ${by.decidedBy}, ${by.decidedOn}` : `${f ?? 'its fact'} is false in the profile, and nobody is named as having decided it`;
}

function decisionRow(project, base, id, open) {
  const d = project.decisions.find((x) => x.pack === base.pack && x.id === id);
  if (d.state === 'recorded') return { ...base, state: 'attested', attestedBy: d.record.decidedBy, attestedOn: d.record.decidedOn, path: path.relative(project.root, d.file), note: `"${d.record.answer}"` };
  if (d.state === 'not-applicable') return { ...base, state: 'not-applicable', note: ruledOut(project, d) };
  if (d.state === 'unreadable') return { ...base, state: 'could-not-measure', note: `the decision ${d.problem}` };
  return { ...base, state: 'undetermined', ask: d.question, note: [`decision ${id}: ${d.problem}`, open].filter(Boolean).join('; ') };
}

/** Only when a person set `industry.freshnessDays`: with no number, a record ages by what changes around it. */
function tooOld(project, files) {
  const limit = project.cfg.industry?.freshnessDays;
  if (!limit) return null;
  const days = files.map((f) => {
    if (project.kit.git(project.root, ['status', '--porcelain=v1', '--', f])?.trim()) return 0;
    const at = project.kit.git(project.root, ['log', '-1', '--format=%cs', '--', f])?.trim();
    return at ? Math.floor((Date.parse(project.today) - Date.parse(at)) / 86_400_000) : null;
  }).filter((d) => d !== null);
  const newest = Math.min(...days);
  return days.length && newest > limit ? `last changed ${newest} days ago; industry.freshnessDays is ${limit}` : null;
}

function freshness(project, record, files, range) {
  const old = tooOld(project, files);
  if (old) return { stale: true, note: old };
  if (!record.staleWhen?.newer) return {};
  const results = files.map((f) => project.kit.changedAfter(project.root, f, record.staleWhen.newer));
  // One record of several is enough to be up to date: the newest one is the current one.
  if (results.some((r) => r.stale === false)) return {};
  const stale = results.find((r) => r.stale);
  if (stale) return { stale: true, note: `older than ${stale.names.slice(0, 3).join(', ')}${range ? ` (range ${range})` : ''}` };
  return { note: `freshness not measured: ${results[0].unknown}` };
}

/** What a route expects, as labels: a person writes those marked `human`, and Emberdoor writes none of them. */
function routeRows(project, rows) {
  return project.packs.flatMap(({ id, doc }) => (doc.routes ?? []).map((r) => {
    const d = project.decisions.find((x) => x.pack === id && x.id === r.decision);
    if (d.state === 'not-applicable' || (d.state === 'recorded' && d.record.answer !== r.answer)) return null;
    const chosen = d.state === 'recorded';
    return { pack: id, id: r.id, title: r.title, source: r.source, checkedOn: r.checkedOn, note: r.note, state: chosen ? 'chosen' : 'undetermined', ...(chosen ? {} : { waitsFor: `${id} ${r.decision}`, ownerRole: d.ownerRole }),
      documents: r.documents.map((x) => ({ label: x.label, author: x.author, record: x.record ?? null, state: !chosen ? 'undetermined' : x.record ? rows.find((y) => y.pack === id && y.id === x.record)?.state ?? 'undetermined' : 'undetermined' })) };
  }).filter(Boolean));
}

export function buildIndex(project, kernel, { range = null } = {}) {
  const { kit, root } = project;
  if (range !== null) {
    const n = kit.git(root, ['rev-list', '--count', range.includes('..') ? range : `${range}..HEAD`]);
    if (n === null) return { unmeasured: `git cannot read the range ${range}` };
    if (Number(n) === 0) return { unmeasured: `the range ${range} holds no commit` };
  }
  const { value: book, problem } = kit.readJson(root, path.join(kit.stateBase(root), ...kit.DECISIONS_DIR, 'attestations.json'));
  if (problem) return { unmeasured: `attestations.json ${problem}` };
  const rows = project.packs.flatMap(({ doc }) => doc.records.map((r) => recordRow(project, kernel, doc, r, book, { range })));
  const counts = Object.fromEntries(STATES.map((s) => [s, rows.filter((r) => r.state === s).length]));
  const incomplete = ['missing', 'stale', 'undetermined', 'could-not-measure'].some((s) => counts[s]);
  const facts = Object.fromEntries(Object.entries(project.facts).filter(([k, v]) => typeof v === 'boolean' && /^(?:sector|product|data|org|users)\./.test(k)));
  const last = kit.readJson(root, path.join(kit.stateBase(root), ...INDEX)).value;
  return {
    format: 'emberdoor-industry-index/1', producedBy: 'emberdoor industry index', generatedOn: project.today, commit: kit.git(root, ['rev-parse', 'HEAD'])?.trim() ?? null, ...(range ? { range } : {}),
    statement: project.lines, packs: project.packs.map(({ id, doc }) => ({ id, lastReviewed: doc.pack.lastReviewed, basis: doc.pack.basis })), scale: project.scale,
    rollup: incomplete ? 'evidence-incomplete' : 'evidence-complete', counts, facts,
    changedFacts: last ? changes(last.facts ?? {}, facts, project) : [],
    openDecisions: project.decisions.filter((d) => d.state === 'open' || d.state === 'unreadable').map((d) => ({ pack: d.pack, id: d.id, question: d.question, ownerRole: d.ownerRole, blocks: d.blocks })),
    questions: openQuestions(project).map((x) => ({ fact: x.fact, question: x.question, askedOf: x.whoAnswers })),
    rows, routes: routeRows(project, rows),
  };
}

const word = (v) => (v === undefined ? 'unknown' : String(v));
const changes = (before, now, project) => [...new Set([...Object.keys(before), ...Object.keys(now)])].filter((f) => before[f] !== now[f]).sort().map((f) => ({ fact: f, from: word(before[f]), to: word(now[f]), decidedBy: project.profile.provenance[f]?.decidedBy ?? project.decisions.find((d) => d.settles?.fact === f && d.state === 'recorded')?.record.decidedBy ?? null }));

/** At most three signals for one write (signal.v1): the third stands for the rest. */
export function factSignals(project, index) {
  const all = index.changedFacts;
  const roles = [...new Set(project.packs.flatMap((p) => (p.doc.lenses ?? []).map((l) => l.agent)))].slice(0, 6).join(', ');
  const one = (c, i) => ({
    schema: 'signal.v1', producedBy: 'industry-index.signals', id: `fact-${c.fact.replace(/[^a-z0-9]+/g, '-')}-${index.generatedOn}`, domain: 'industry', suggestedOwner: c.fact.startsWith('data.') ? 'emberdoor-legal' : 'emberdoor-pmo',
    claim: `${c.fact} went from ${c.from} to ${c.to}${c.decidedBy ? ', decided by a person' : ', with nobody named'}${i === 2 && all.length > 3 ? `; ${all.length - 3} more facts changed` : ''}.`, basis: 'observed',
    evidence: [{ kind: 'file', ref: path.relative(project.root, project.profile.file) }], asksFor: 'Which records and duties change for you?', urgency: 'before-release', trigger: `A new evidence index found a different value.${roles ? ` Roles with a note in these packs: ${roles}.` : ''}`.slice(0, 300),
  });
  return all.slice(0, 3).map(one);
}

export function writeIndex(project, kernel, index, name = INDEX) {
  const { kit, root } = project;
  const file = path.join(kit.stateBase(root), ...name);
  kit.writeFile(root, file, `${JSON.stringify(index, null, 2)}\n`);
  const written = [path.relative(root, file)];
  const signals = factSignals(project, index);
  if (signals.length && name === INDEX) {
    const { schema, dir } = kernel.loadSchema('signal.v1');
    const bad = signals.flatMap((s) => kernel.validate(schema, s, { schemaDir: dir })).concat(kit.signalListProblems(signals));
    if (bad.length) throw new Error(`the signal is not a valid signal.v1: ${JSON.stringify(bad[0])}`);
    const out = path.join(kit.stateBase(root), 'blackboard', `industry-${index.generatedOn}`, 'industry-index.signals.json');
    kit.writeFile(root, out, `${JSON.stringify(signals, null, 2)}\n`);
    written.push(path.relative(root, out));
  }
  return written;
}

const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
export function printIndex(index, out) {
  for (const l of index.statement) out(l);
  out('');
  for (const c of index.changedFacts) out(`changed since the last index: ${c.fact}, ${c.from} to ${c.to}${c.decidedBy ? ` (${c.decidedBy})` : ' (nobody is named)'}`);
  for (const r of index.rows) {
    if (r.state === 'not-applicable') continue;
    const where = r.state === 'attested' ? `${r.attestedBy}, ${r.attestedOn}` : r.path ? `${r.path}${r.files > 1 ? ` and ${r.files - 1} more` : ''}` : `for ${the(r.ownerRole)}`;
    out(`${r.state.padEnd(17)} ${r.pack} ${r.id}  ${r.title}  [${where}]`);
    if (r.ask) out(`                  ask: ${r.ask}`);
    if (r.note) out(`                  ${cut(r.note, 260)}`);
    for (const f of (r.findings ?? []).slice(0, 5)) out(`                  - ${[f.file, f.line].filter(Boolean).join(':')}${f.file ? '  ' : ''}${f.text}`);
    if (r.findings?.length > 5) out(`                  - and ${r.findings.length - 5} more`);
  }
  for (const r of index.routes) {
    out(`route ${r.title} (${r.state}${r.waitsFor ? `, waits for decision ${r.waitsFor}` : ''}; ${r.source}, read ${r.checkedOn})${r.state === 'chosen' ? `\n  ${r.note}` : `. ${r.documents.length} documents would be listed`}`);
    if (r.state === 'chosen') for (const d of r.documents) out(`  ${d.state.padEnd(17)} ${d.label}  [${d.author === 'human' ? 'a person writes it' : 'can be derived from the project'}]`);
  }
  if (index.questions.length) out(`\nUnknown facts: ${index.questions.map((q) => q.fact).join(', ')} (\`emberdoor industry profile\` prints the questions)`);
  for (const d of index.openDecisions) out(`open decision: ${d.pack} ${d.id}, for ${the(d.ownerRole)}: ${d.question}`);
  const byScale = index.rows.filter((r) => r.byScale).length;
  const applicable = index.rows.length - index.counts['not-applicable'];
  out(`\n${index.rollup}: ${index.counts.present} present, ${index.counts.attested} attested by a person, ${index.counts.missing} missing, ${index.counts.stale} stale, ${index.counts.undetermined} undetermined, ${index.counts['could-not-measure']} not measured; ${index.counts['not-applicable']} hidden as not applicable${byScale ? `, ${byScale} of them because this project is ${index.scale}` : ''}.${applicable ? '' : ' 0 applicable records.'}`);
}

export const findingsOf = (index) => index.rows.flatMap((r) => (r.findings ?? []).map((f) => ({ record: `${r.pack} ${r.id}`, ...f })));
export function exitOf(index) {
  if (index.counts['could-not-measure']) return EXIT.notMeasured;
  return index.rollup === 'evidence-complete' && !findingsOf(index).length ? EXIT.clean : EXIT.found;
}
