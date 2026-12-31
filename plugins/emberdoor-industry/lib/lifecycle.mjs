/**
 * Requirement, design decision, test and release, linked by identifiers (REQ-CONS-IND-035, -037). Node standard library only.
 *
 *   traceLifecycle(project, kernel, { range })   { counts, gaps, orphans, design, release, unmeasured }
 */
import { EXIT } from './project.mjs';
import { idsIn, prefixOf, requirementsIn } from './ids.mjs';

const REQUIREMENTS = ['**/{requirements,requisiti}/**/*.{json,md,csv}', '**/{requirements,requisiti,srs}.{json,md,csv}', '.emberdoor/requirements/**/*.json', '.foundry/requirements/**/*.json'];
export const TESTS = ['**/{test,tests,__tests__,e2e,spec,specs}/**/*.{js,mjs,cjs,ts,tsx,jsx,py,java,kt,go,rs,c,cc,cpp,cs,rb,php,swift,dart,feature,robot,yaml,yml}', '**/*{.test,.spec,_test,Test,Tests,IT}.{js,mjs,cjs,ts,tsx,jsx,py,java,kt,go,rs,c,cc,cpp,cs,rb,php,swift,dart}', '**/test_*.{py,c,cpp}'];
const DESIGN = ['docs/{adr,decisions,design}/**/*.{md,json}', '**/adr/*.md'];
const RELEASES = ['**/releases/**/*.{md,json}', '**/release-record*.{md,json}'];
const NO_DESIGN = /no design change|nessuna modifica (?:di|al) progett/i;

export function readAll(project, kernel, globs) {
  const { files, partial } = project.kit.files(project.root, globs);
  const unread = [];
  const texts = files.map((f) => { const text = kernel.readInside(project.root, `${project.root}/${f}`); if (text === null) unread.push(f); return { file: f, text: text ?? '' }; });
  return { texts, unread, partial };
}
export function allRequirements(texts, unmeasured = []) {
  const out = new Map();
  for (const { file, text } of texts) {
    try { for (const [id, body] of requirementsIn(text, file)) out.set(id, { file, body: out.has(id) ? `${out.get(id).body}\n${body}` : body }); } catch { unmeasured.push(`${file} is not JSON`); }
  }
  return out;
}

/** Requirements whose own text differs between the two ends of the range. */
function changedIn(project, range, unmeasured) {
  const { kit, root } = project;
  const [from, to = 'HEAD'] = range.split('..');
  const count = kit.git(root, ['rev-list', '--count', `${from}..${to || 'HEAD'}`]);
  if (count === null) { unmeasured.push(`git cannot read the range ${range}`); return null; }
  if (Number(count) === 0) { unmeasured.push(`the range ${range} holds no commit`); return null; }
  const at = (rev) => {
    const prefix = (kit.git(root, ['rev-parse', '--show-prefix']) ?? '').trim();
    const names = (kit.git(root, ['ls-tree', '-r', '--name-only', rev]) ?? '').split('\n').filter((f) => /(?:requirements|requisiti|srs)/i.test(f) && /\.(?:json|md|csv)$/i.test(f));
    return allRequirements(names.map((f) => ({ file: f, text: kit.git(root, ['show', `${rev}:${prefix}${f}`]) ?? '' })), []);
  };
  const old = at(from);
  const now = at(to || 'HEAD');
  return [...now].filter(([id, r]) => old.get(id)?.body.trim() !== r.body.trim()).map(([id]) => id);
}

export function traceLifecycle(project, kernel, { range = null } = {}) {
  const unmeasured = [];
  const req = readAll(project, kernel, REQUIREMENTS);
  const requirements = allRequirements(req.texts, unmeasured);
  if (!req.texts.length) return { unmeasured: ['no requirement file was found: docs/requirements/, requirements.md, .csv or .json'] };
  if (!requirements.size) return { unmeasured: [...unmeasured, `no requirement with an identifier such as REQ-001 was found in ${req.texts.map((t) => t.file).slice(0, 5).join(', ')}`] };
  const tests = readAll(project, kernel, TESTS);
  if (!tests.texts.length) unmeasured.push('no test file was found');
  if (req.partial || tests.partial) unmeasured.push('some folders could not be read');
  const known = new Set([...requirements.keys()].map(prefixOf));
  const covered = new Map();
  for (const { file, text } of tests.texts) for (const id of idsIn(`${file}\n${text}`, known)) covered.set(id, [...(covered.get(id) ?? []), file]);
  const gaps = [...requirements.keys()].filter((id) => !covered.has(id));
  const orphans = [...covered].filter(([id]) => !requirements.has(id)).map(([id, files]) => ({ id, files }));
  const result = { requirements: requirements.size, tests: tests.texts.length, covered: requirements.size - gaps.length, gaps: gaps.map((id) => ({ id, file: requirements.get(id).file })), orphans, unmeasured };
  if (!range) return result;
  const changed = changedIn(project, range, unmeasured);
  if (!changed) return result;
  const design = readAll(project, kernel, DESIGN).texts;
  const mentions = (texts, id) => texts.some((t) => idsIn(t.text, new Set([prefixOf(id)])).has(id));
  const withoutDesign = changed.filter((id) => !NO_DESIGN.test(requirements.get(id)?.body ?? '') && !mentions(design, id));
  const releases = readAll(project, kernel, RELEASES).texts;
  return { ...result, range, changed, withoutDesign, release: { files: releases.map((r) => r.file), missing: releases.length ? changed.filter((id) => !mentions(releases, id)) : changed } };
}

export function lifecycleCommand(project, kernel, { range, json }, out, errOut) {
  const r = traceLifecycle(project, kernel, { range });
  if (json) out(JSON.stringify({ statement: project.lines, ...r }, null, 2));
  if (r.requirements !== undefined && !json) {
    for (const g of r.gaps) out(`${g.id}: no test carries this identifier (${g.file})`);
    for (const o of r.orphans) out(`${o.id}: named by a test and by no requirement (${o.files.slice(0, 3).join(', ')})`);
    if (r.changed) {
      out(`${r.changed.length} requirements changed in ${r.range}.`);
      for (const id of r.withoutDesign) out(`${id}: changed, with no design decision that names it and no "no design change" beside it`);
      for (const id of r.release.missing) out(`${id}: changed, and ${r.release.files.length ? 'no release record names it' : 'there is no release record'}`);
    }
    out(`${r.requirements} requirements, ${r.covered} with a test, ${r.gaps.length} without; ${r.orphans.length} orphan identifiers; ${r.tests} test files read. A test that names a requirement is not proof that it checks it.`);
  }
  if (r.unmeasured.length) { for (const u of r.unmeasured) errOut(`could-not-measure: ${u}`); return EXIT.notMeasured; }
  return r.gaps.length || r.orphans.length || r.withoutDesign?.length || r.release?.missing.length ? EXIT.found : EXIT.clean;
}
