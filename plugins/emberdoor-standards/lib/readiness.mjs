/**
 * The set an auditor opens first, made from the records of a project: scope, gap analysis, statement of applicability,
 * audit programme, management review, and an index of the evidence with a SHA-256 for each file. The words of the project
 * stand on lines that begin with ">". Nothing here says how an audit will end. Node standard library only.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { profileNote } from './adopted.mjs';
import { realPathOf } from './files.mjs';
import { ELEMENTS } from './ims-elements.mjs';
import { readRegister } from './kernel.mjs';
import { soaDocument } from './soa.mjs';
import { quoted, wrongDocument } from './wording.mjs';

const WHO_DECIDES = {
  certification: 'An accredited certification body decides about it.',
  attestation: 'A licensed auditor writes a report about it: an attestation, which is not a certificate.',
  assessment: 'A qualified assessor, or a questionnaire of the scheme, looks at it. That is not a certificate.',
  'self-declared': 'The organisation declares it itself.',
  none: 'Nobody certifies against it.',
};
export const sha256 = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
const relative = (project, file) => path.relative(project.root, file).split(path.sep).join('/');
const NAMES = 'It can name people: look at it before you send it.';
const head = (project, title) => [...(profileNote(project.root) ? [`**${profileNote(project.root)}**`, ''] : []), `# ${title}`, '', `Period: ${project.from} to ${project.on}. Made by emberdoor-standards from the records of the project. It lists what is there and what is not. An auditor judges it. ${NAMES}`, ''];

export function gapDocument(project, { rows, bare, adopted }) {
  const one = (r) => [`- ${r.id}: ${r.state}${r.via ? ` (${r.via.join(', ')})` : ''}`, ...r.ask.slice(0, 1).map((a) => `  - to ask: ${a}`)];
  const parts = [...Map.groupBy(rows, (r) => `${r.standard}:${r.edition}`)].map(([name, all]) => [`## ${name}`, '', WHO_DECIDES[all[0].certifiable] ?? 'Who decides about it is not known to us.', '', ...all.flatMap(one), '']);
  return [...head(project, 'Gap analysis'), `Adopted, as the project profile says: ${adopted.map((a) => a.number).join(', ') || 'none'}.`, '', ...parts.flat(),
    ...(bare.length ? ['## Listed, with no checks', '', 'The evidence for these standards lives outside Emberdoor. Nothing was looked at.', '', ...bare.map((b) => `- ${b}`), ''] : [])].join('\n');
}

function scopeDocument(project) {
  const { rows } = readRegister(project, 'ims-scope', { ims: 'ims' });
  const list = (name, values) => (values?.length ? [`## ${name}`, '', values.map(quoted).join('\n'), ''] : []);
  return [...head(project, 'Scope of the management system'), ...rows.flatMap((r) => [quoted(r.scope), '', ...list('Sites', r.sites), ...list('Legal entities', r.entities), ...list('Interested parties', r.interestedParties), ...list('Left out', r.excluded), ...(r.excludedBecause ? [quoted(r.excludedBecause), ''] : []),
    `Approved on ${r.approvedOn}, to be looked at again by ${r.reviewBy}. Approved by:`, '', quoted(r.approvedBy), ''])].join('\n');
}

function auditDocument(project) {
  const { rows } = readRegister(project, 'audit-programme', { ims: 'audit-programme' });
  const one = (r) => [`## Audit ${r.id}`, '', quoted(r.area), '', `Against: ${r.standards.map((s) => s.slice(7)).join(', ')}. Auditor, and owner of the area:`, '', quoted(`${r.auditor}\n${r.owner}`), '', `Last audit: ${r.lastAudit ?? 'none yet'}. Report: ${typeof r.report === 'string' ? r.report : r.report?.path ?? 'none'}. Next audit: ${r.nextAudit}.`, ''];
  return [...head(project, 'Internal audit programme and results'), ...rows.flatMap(one)].join('\n');
}

function reviewDocument(project) {
  const { state, records, why } = ELEMENTS.I8.run(project);
  return [...head(project, 'Management review'), `State of the record: ${state}.`, '', ...(why.length ? ['What was found in it, with its own words:', '', quoted(why.join('\n')), ''] : []), ...records.flatMap((f) => [`## ${relative(project, f)}`, '', quoted(fs.readFileSync(f, 'utf8').replace(/^---[\s\S]*?\n---\n/, '')), ''])].join('\n');
}

/** { name: text } of the five documents. */
export function documentsOf(project, { gaps, soa }) {
  return {
    '1-scope.md': scopeDocument(project),
    '2-gap-analysis.md': gapDocument(project, gaps),
    '3-statement-of-applicability.md': [...head(project, 'Statement of applicability'), `State: ${soa.state.state}.`, '', ...soa.state.ask.map((a) => `- to ask: ${a}`), '', soaDocument(soa.rows)].join('\n'),
    '4-audit-programme.md': auditDocument(project),
    '5-management-review.md': reviewDocument(project),
  };
}

/** What stops a set: a verdict in our own words, or more of a standard than the limit allows. */
export const wrongDocuments = (documents) => Object.entries(documents).flatMap(([name, text]) => wrongDocument(name, text));

/** The records behind the analysis, inside the project only: { files: [{ name, file }], refused }. */
export function recordsOf(project, rows) {
  const names = [...new Set(rows.flatMap((r) => r.records.map((f) => relative(project, f))))].sort();
  const read = names.map((name) => ({ name, ...realPathOf(project.root, name) }));
  return { files: read.filter((r) => r.file), refused: read.filter((r) => !r.file).map((r) => `${r.name} ${r.why}`) };
}

/** Writes the set into a new folder. The copies are read-only, and the index names every file with its SHA-256. */
export function writeSet(dir, project, { documents, records, rows }) {
  const files = [];
  const put = (name, bytes) => {
    const to = path.join(dir, name);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, bytes, { flag: 'wx', mode: 0o444 });
    files.push({ file: name, sha256: sha256(bytes) });
  };
  for (const [name, text] of Object.entries(documents)) put(name, Buffer.from(text));
  for (const r of records) put(`records/${r.name}`, fs.readFileSync(r.file));
  const population = rows.filter((r) => r.records.length).map((r) => ({ control: r.id, state: r.state, records: [...new Set(r.records.map((f) => relative(project, f)))].sort() }));
  const index = { ...(profileNote(project.root) ? { profile: profileNote(project.root) } : {}), about: 'Every file of this folder with its SHA-256, and for each control the records it points at in the period. The auditor chooses the sample. The files can name people.', from: project.from, to: project.on, files, population };
  fs.writeFileSync(path.join(dir, 'index.json'), `${JSON.stringify(index, null, 2)}\n`, { flag: 'wx' });
  return index;
}

/** What differs between the index of a set and its files. */
export function wrongSet(dir, index) {
  const there = fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => !e.isDirectory()).map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/')).filter((n) => n !== 'index.json');
  const known = new Map(index.files.map((f) => [f.file, f.sha256]));
  const changed = [...known].flatMap(([name, sum]) => {
    if (!there.includes(name)) return [`${name} is in the index and not in the folder`];
    return sha256(fs.readFileSync(path.join(dir, name))) === sum ? [] : [`${name} is not the file that was indexed`];
  });
  return [...changed, ...there.filter((n) => !known.has(n)).map((n) => `${n} is in the folder and not in the index`)];
}
