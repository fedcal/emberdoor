/**
 * The records of software that touches health data (REQ-CONS-IND-030 to -033, -038, -042). Node standard library only.
 * Each check returns { findings, notes, unmeasured, count }. No cell and no field value is printed.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { parseDay, plain, readTable } from './table-file.mjs';

const none = (unmeasured) => ({ findings: [], notes: [], unmeasured, count: 0 });
const FIXTURES = ['**/{fixtures,fixture,__fixtures__,testdata,test-data,test_data,seeds,seed,samples,sample-data,esempi,dati-prova}/**/*.{csv,tsv,json,ndjson,sql,xml,yaml,yml,hl7,txt}'];
const field = (name) => new RegExp(`(?<![A-Za-z0-9])${name.replace(/[^A-Za-z0-9]+/g, '[-_ ]?').replace(/[A-Z]/g, (c) => c.toLowerCase())}(?![A-Za-z0-9])`, 'i');

/** The field names a file declares: headings of a table, keys of JSON or YAML, columns of SQL, tags of XML. */
function fieldNames(text, file) {
  if (/\.(?:csv|tsv|txt)$/i.test(file)) return (text.split(/\r?\n/).find((l) => l.trim()) ?? '').split(/[,;\t|]/);
  if (/\.sql$/i.test(file)) return [...text.matchAll(/(?:insert\s+into\s+\S+\s*\(([^)]*)\)|create\s+table[^(]*\(([\s\S]*?)\);)/gi)].flatMap((m) => (m[1] ?? m[2]).split(',').map((x) => x.trim().split(/\s/)[0]));
  if (/\.hl7$/i.test(file) || /^MSH\|/m.test(text)) return ['patient'];
  if (/\.xml$/i.test(file)) return [...text.matchAll(/<([A-Za-z][\w:.-]*)/g)].map((m) => m[1].split(':').pop());
  return [...text.matchAll(/["']?([A-Za-z_][\w -]{0,60}?)["']?\s*:/g)].map((m) => m[1]);
}
const spaced = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1_$2');

export function checkFixtures(project, kernel, pack) {
  const { kit, root, cfg } = project;
  const names = cfg.industry?.healthcare?.healthFieldNames ?? pack.data?.healthFieldNames ?? [];
  const tests = names.map(field);
  const { files, partial } = kit.files(root, cfg.industry?.healthcare?.fixturePaths ?? FIXTURES);
  const own = files.filter((f) => path.basename(f) !== 'fixtures-provenance.json');
  if (partial) return none(['some fixture folders could not be read']);
  if (!own.length) return { ...none([]), notes: ['no fixture file was found'] };
  // A folder declared as real data is not opened, by this check either.
  const real = (cfg.industry?.protectedDataPaths ?? []).map((p) => p.replace(/\/\*\*$/, '').replace(/\/$/, ''));
  const health = own.filter((f) => real.some((p) => f.startsWith(`${p}/`)) || fieldNames(kernel.readInside(root, path.join(root, f)) ?? '', f).some((n) => tests.some((t) => t.test(spaced(n)))));
  const rows = kit.files(root, ['**/fixtures-provenance.json']).files.flatMap((f) => {
    const { value } = kit.readJson(root, path.join(root, f));
    const base = path.posix.dirname(f) === '.' ? '' : `${path.posix.dirname(f)}/`;
    return (Array.isArray(value) ? value : value?.files ?? []).filter((r) => typeof r?.path === 'string').map((r) => ({ ...r, names: [r.path, `${base}${r.path}`] }));
  });
  const findings = [];
  for (const f of health) {
    const say = (text) => findings.push({ file: f, text });
    if (real.some((p) => f.startsWith(`${p}/`))) { say('lies in a folder declared as real personal data, and is used as a fixture'); continue; }
    const row = rows.find((r) => r.names.includes(f) || r.names.some((n) => n.endsWith('/**') && f.startsWith(n.slice(0, -2))));
    if (!row) { say('has fields that look like health data and no line in fixtures-provenance.json'); continue; }
    if (!['synthetic', 'de-identified'].includes(row.origin)) say('its origin must be "synthetic" or "de-identified"');
    if (typeof row.method !== 'string' || !row.method.trim()) say('no method: the generator, or how the people were made unrecognisable');
    if (kit.personProblem(row.recordedBy)) say('nobody is named as having recorded its origin');
  }
  return { findings, notes: [`${own.length} fixture files, ${health.length} with health-like fields`], unmeasured: [], count: health.length };
}

const cell = (cells, names) => names.map(plain).map((n) => cells[n]).find((v) => v !== undefined && v !== '') ?? '';
const versionOf = (text, aliases = {}) => { const s = String(text).toLowerCase().replace(/^(?:release|version|v)\s*/, '').trim(); return aliases[s] ?? s.replace(/^v/, ''); };
const sameVersion = (a, b) => a === b || `${a}.0` === b || a === `${b}.0` || `${a}.0.0` === b || a === `${b}.0.0`;

export function checkExchange(project, text, file, pack) {
  const t = readTable(text, file);
  if (t.problems.length) return none(t.problems);
  if (!t.rows.length) return none(['the file has headings and no rows']);
  const data = pack.data?.exchange ?? {};
  const findings = [];
  const notes = [];
  for (const { line, cells } of t.rows) {
    const context = cell(cells, ['context', 'market', 'partner', 'contesto', 'mercato']);
    const standard = cell(cells, ['standard', 'format', 'formato']);
    const version = cell(cells, ['version', 'release', 'versione']);
    const say = (text2) => findings.push({ file, line, text: text2 });
    if (!context || !standard || !version) { say('needs a context, a standard and a version'); continue; }
    const id = Object.keys(data.aliases ?? {}).find((k) => plain(standard).includes(k));
    const own = versionOf(version, data.aliases?.[id]);
    const rule = (data.contexts ?? []).find((c) => c.standard === id && [c.context, ...c.names].map(plain).includes(plain(context)));
    if (!rule) { notes.push(`line ${line}: this pack holds no dated rule for "${context.slice(0, 40)}", so the version was not compared`); continue; }
    if (!sameVersion(own, rule.version)) {
      const pub = (data.publisher ?? []).find((p) => p.standard === id && sameVersion(own, p.version));
      say(`the project implements ${own}; the rule for this context names ${rule.wording} (${rule.source}, read ${rule.checkedOn})${pub ? `; ${own} is the publisher's release (${pub.source}, read ${pub.checkedOn})` : ''}. The integration owner decides`);
    }
  }
  return { findings, notes, unmeasured: [], count: t.rows.length };
}

const SOURCE = ['**/*.{js,mjs,cjs,ts,tsx,jsx,py,java,kt,go,rs,cs,rb,php,swift,dart,json,xml,yaml,yml,sql,fsh}'];
/** `register`: text of the code-system register, or null when there is none. */
export function checkCodeSystems(project, kernel, pack, register, file) {
  const { kit, root } = project;
  const { files, partial } = kit.files(root, SOURCE);
  const used = new Map();
  for (const f of files.filter((x) => x !== file && !/^\.(?:emberdoor|foundry|claude)\//.test(x))) {
    const text = kernel.readInside(root, path.join(root, f)) ?? '';
    for (const s of pack.data?.codeSystems ?? []) { const uri = s.patterns.find((p) => text.includes(p)); if (uri && !used.has(s.id)) used.set(s.id, { ...s, uri, file: f }); }
  }
  const t = register === null ? { rows: [], problems: [] } : readTable(register, file);
  if (t.problems.length) return none(t.problems);
  const rows = t.rows.map((r) => ({ line: r.line, name: plain(cell(r.cells, ['id', 'system', 'code system', 'name', 'terminology', 'sistema', 'terminologia', 'nome'])), version: cell(r.cells, ['version', 'release', 'edition', 'versione', 'edizione']), licence: cell(r.cells, ['licence', 'license', 'terms', 'licenza', 'condizioni']) }));
  const findings = [];
  for (const u of used.values()) if (!rows.some((r) => r.name === plain(u.id) || r.name === plain(u.name) || r.name === plain(u.uri))) findings.push({ file: u.file, text: `uses ${u.name} (${u.uri}) and no register line gives its version and licence` });
  for (const r of rows) {
    if (!r.version) findings.push({ file, line: r.line, text: 'no version' });
    if (!r.licence) findings.push({ file, line: r.line, text: 'no licence: hand it to licence-analyst (emberdoor-legal)' });
  }
  return { findings, notes: [`${used.size} code systems seen in ${files.length} files, ${rows.length} registered`], unmeasured: partial ? ['some folders could not be read'] : [], count: used.size };
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const full = (v) => typeof v === 'string' && v.trim() !== '';

export function checkModelRecord(project, value, file) {
  if (!isObject(value)) return none([`${file} holds no object`]);
  const { kit, root, today } = project;
  const findings = [];
  const say = (text) => findings.push({ file, text });
  const past = (v, what) => { const d = parseDay(v)?.day; if (!d) say(`${what}: no day`); else if (d > today) say(`${what}: a day in the future`); };
  if (!full(value.modelVersion)) say('modelVersion: which model this is');
  if (!full(value.data?.version)) say('data.version: which data it learned from');
  past(value.data?.on, 'data.on');
  const e = value.evaluation;
  if (!full(e?.report) || !kit.files(root, [String(e?.report ?? '').replace(/^\.\//, '')]).files.length) say('evaluation.report: a file of the project with the results');
  if (full(e?.modelVersion) && e.modelVersion !== value.modelVersion) say(`the evaluation is of model ${e.modelVersion}, not of ${value.modelVersion}`);
  past(e?.on, 'evaluation.on');
  // The model that is released is the one that was measured, byte for byte.
  let stale = null;
  const inside = full(value.modelFile) && kit.files(root, [value.modelFile.replace(/^\.\//, '')]).files[0];
  if (full(value.modelFile) && !inside) say('modelFile: is not a file of the project');
  if (inside && !/^[0-9a-f]{64}$/i.test(e?.modelSha256 ?? '')) say('evaluation.modelSha256: the digest of the model that was measured');
  else if (inside) {
    const now = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, inside))).digest('hex');
    if (now !== e.modelSha256.toLowerCase()) stale = `${inside} is not the model that was measured: its digest starts with ${now.slice(0, 12)}, the evaluation names ${e.modelSha256.slice(0, 12)}`;
  }
  const groups = Array.isArray(e?.subgroups) ? e.subgroups : [];
  if (!groups.length) say('evaluation.subgroups: name the groups of people or cases that were measured apart, each with its result');
  for (const g of groups) if (!full(g?.name) || !Number.isInteger(g?.count) || g.count < 1 || !isObject(g?.results) || !Object.keys(g.results).length) say(`subgroup "${String(g?.name ?? '').slice(0, 40)}": needs a count above 0 and a result`);
  if (!full(value.change?.since) || !full(value.change?.what)) say('change: the version before and what changed, or "first release"');
  return { stale, findings, notes: [...(inside ? [] : ['no model file is named, so the digest was not compared']), 'what a difference between groups means for people is not judged here'], unmeasured: [], count: groups.length };
}

export function checkComputerisedSystem(project, value, file) {
  if (!isObject(value) || !Array.isArray(value.requirements)) return none([`${file} holds no list "requirements"`]);
  const { kit, root, today } = project;
  const findings = [];
  const say = (text) => findings.push({ file, text });
  if (!full(value.system) || !full(value.version)) say('system and version: what is being put to use');
  if (kit.personProblem(value.owner)) say('owner: the person who answers for the system');
  if (!value.requirements.length) say('no requirement: nothing shows that the system does what its user needs');
  for (const r of value.requirements) {
    const id = String(r?.id ?? 'a requirement with no id').slice(0, 40);
    if (!full(r?.risk)) say(`${id}: no risk stated`);
    if (!full(r?.test) || !kit.files(root, [r.test.replace(/^\.\//, '')]).files.length) say(`${id}: no test record in the project`);
    if (r?.result !== 'passed') say(`${id}: the result is not "passed"`);
    if (kit.personProblem(r?.testedBy) || kit.dayProblem(r?.testedOn, today)) say(`${id}: who tested it and when`);
  }
  const a = value.release;
  if (kit.personProblem(a?.approvedBy) || kit.dayProblem(a?.approvedOn, today)) say('release: no person approved its use, with the day');
  else if (value.requirements.some((r) => r?.testedOn > a.approvedOn)) say('release: approved before the last test');
  return { findings, notes: [], unmeasured: [], count: value.requirements.length };
}

/** The user's own validator, run as it is written. Its output and its exit code are kept; nothing is concluded. */
export function runValidator(project, kernel, spawn) {
  const { kit, root, cfg } = project;
  const command = cfg.industry?.healthcare?.validatorCommand;
  if (!command) return { unmeasured: ['industry.healthcare.validatorCommand is not set: Emberdoor ships no validator of health messages'] };
  const [reaches] = kit.commandReaches(root, command);
  if (reaches) return { unmeasured: [`industry.healthcare.validatorCommand can reach a machine ("${reaches.program}" ${reaches.what}), so it was not started`] };
  const r = spawn(command, { cwd: root, shell: true, encoding: 'utf8', timeout: 300_000, maxBuffer: 20_000_000, env: { ...process.env } });
  if (r.error || r.status === null || r.status === 126 || r.status === 127) return { unmeasured: [`the validator did not run (${r.error?.code ?? r.signal ?? `exit ${r.status}`})`] };
  const output = `${r.stdout ?? ''}${r.stderr ? `\n[stderr]\n${r.stderr}` : ''}`;
  if (kernel.findSecret(output)) return { unmeasured: ['the output of the validator holds what looks like a credential, so it was not stored'] };
  const base = path.join(kit.stateBase(root), 'industry');
  const commit = kit.git(root, ['rev-parse', 'HEAD'])?.trim() ?? null;
  const dirty = (kit.git(root, ['status', '--porcelain=v1']) ?? '').trim() !== '';
  const record = { statement: project.lines, command, exitCode: r.status, ranAt: new Date().toISOString(), commit, workingTreeChanged: dirty, output: 'validator-output.txt', note: 'The result of the user\'s own tool, stored as it came. Emberdoor draws no conclusion from it.' };
  kit.writeFile(root, path.join(base, 'validator-output.txt'), output);
  kit.writeFile(root, path.join(base, 'validator.json'), `${JSON.stringify(record, null, 2)}\n`);
  return { record, unmeasured: [] };
}
