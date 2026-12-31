/**
 * The check behind a record of a pack, by its name in the pack ("check"). Node standard library only.
 *
 *   runCheck(project, kernel, pack, record, files)  { findings: [{ file, line, text }], notes, unmeasured }
 *
 * A check reads the record it is given. What it could not read is `unmeasured`, never clean.
 */
import fs from 'node:fs';
import path from 'node:path';

import { traceHazards } from './hazards.mjs';
import { checkCodeSystems, checkComputerisedSystem, checkExchange, checkFixtures, checkModelRecord } from './health.mjs';
import { traceLifecycle } from './lifecycle.mjs';
import { checkLots, checkRegister } from './registers.mjs';

const empty = (over = {}) => ({ findings: [], notes: [], unmeasured: [], ...over });
const merge = (all) => ({ findings: all.flatMap((r) => r.findings), notes: [...new Set(all.flatMap((r) => r.notes))], unmeasured: all.flatMap((r) => r.unmeasured), stale: all.find((r) => r.stale)?.stale ?? null });
const read = (project, kernel, f) => kernel.readInside(project.root, path.resolve(project.root, f));

function eachText(project, kernel, files, check) {
  return merge(files.map((f) => {
    const text = read(project, kernel, f);
    if (text === null) return empty({ unmeasured: [`${f} cannot be read`] });
    const r = check(text, f);
    return { findings: r.findings.map((x) => ({ file: f, ...x })), notes: r.notes.map((n) => `${f}: ${n}`), unmeasured: r.unmeasured.map((u) => (u.startsWith(f) ? u : `${f}: ${u}`)) };
  }));
}
function eachJson(project, files, check) {
  return merge(files.map((f) => {
    const { value, problem } = project.kit.readJson(project.root, path.resolve(project.root, f));
    return problem || value === null ? empty({ unmeasured: [`${f} ${problem ?? 'is not there'}`] }) : check(project, value, f);
  }));
}
const withColumn = (r) => ({ ...r, findings: r.findings.map((x) => ({ ...x, text: `${x.column}: ${x.text}` })).concat(r.more ? [{ text: `and ${r.more} more` }] : []) });
const tables = (files) => files.filter((f) => /\.(?:csv|tsv|txt|json)$/i.test(f));

const SBOM = ['**/{sbom,bom}*.{json,xml,spdx}', '**/*.{spdx,cdx}.json'];
const LOCKS = ['**/{package-lock.json,pnpm-lock.yaml,yarn.lock,poetry.lock,uv.lock,requirements.txt,go.sum,Cargo.lock,Gemfile.lock,composer.lock,pom.xml,gradle.lockfile}'];
const day = (project, f) => project.kit.git(project.root, ['log', '-1', '--format=%cs', '--', f])?.trim() || 'changed now';

const CHECKS = {
  register: ({ project, kernel, pack, record, files }) => {
    const spec = pack.data?.registers?.find((r) => r.id === record.id);
    if (!spec) return empty({ unmeasured: [`the pack describes no register "${record.id}"`] });
    const readable = tables(files);
    if (!readable.length) return empty({ notes: ['the record is not a CSV or JSON list, so its lines were not checked'] });
    const exists = (v) => fs.existsSync(path.resolve(project.root, v));
    return eachText(project, kernel, readable, (text, f) => withColumn(checkRegister(spec, text, { name: f, today: project.today, exists: (v) => exists(v) || exists(path.join(path.dirname(f), v)) })));
  },
  lots: ({ project, kernel, pack, files }) => eachText(project, kernel, tables(files), (text, f) => withColumn(checkLots(pack.data.lots, text, { name: f }))),
  'model-files': ({ project, kernel, files }) => {
    const models = files.filter((f) => /\.ifc$/i.test(f));
    const schemas = models.map((f) => ({ f, schema: /FILE_SCHEMA\s*\(\s*\(\s*'([^']+)'/i.exec((read(project, kernel, f) ?? '').slice(0, 20_000))?.[1] ?? null }));
    const inventory = files.filter((f) => /\.csv$/i.test(f)).map((f) => read(project, kernel, f) ?? '').join('\n');
    const findings = [...schemas.filter((s) => !s.schema).map((s) => ({ file: s.f, text: 'declares no schema version (FILE_SCHEMA)' })),
      ...(inventory ? models.filter((f) => !inventory.includes(path.basename(f))).map((f) => ({ file: f, text: 'is not in the inventory' })) : [])];
    const kinds = [...new Set(schemas.map((s) => s.schema).filter(Boolean))];
    if (kinds.length > 1) findings.push({ text: `the models declare different schemas: ${kinds.join(', ')}` });
    return empty({ findings, notes: [`${models.length} model files${kinds.length ? `, schema ${kinds.join(', ')}` : ''}`] });
  },
  lifecycle: ({ project, kernel, range }) => {
    const r = traceLifecycle(project, kernel, { range });
    if (r.requirements === undefined) return empty({ unmeasured: r.unmeasured });
    return empty({ findings: [...r.gaps.map((g) => ({ file: g.file, text: `${g.id}: no test carries this identifier` })), ...r.orphans.map((o) => ({ file: o.files[0], text: `${o.id}: named by a test and by no requirement` }))], notes: [`${r.covered} of ${r.requirements} requirements have a test`], unmeasured: r.unmeasured });
  },
  hazards: ({ project, kernel, files }) => merge(files.map((f) => {
    const r = traceHazards(project, kernel, f);
    return empty({ findings: (r.findings ?? []).map((x) => ({ file: x.file, text: `${x.id}: ${x.text}` })), notes: r.notes ?? [], unmeasured: r.unmeasured });
  })),
  fixtures: ({ project, kernel, pack }) => checkFixtures(project, kernel, pack),
  exchange: ({ project, kernel, pack, files }) => {
    const r = merge(files.map((f) => checkExchange(project, read(project, kernel, f) ?? '', f, pack)));
    const { value } = project.kit.readJson(project.root, path.join(project.kit.stateBase(project.root), 'industry', 'validator.json'));
    return { ...r, notes: [...r.notes, value ? `the user's validator ended with ${value.exitCode} on ${String(value.ranAt).slice(0, 10)}, at commit ${String(value.commit).slice(0, 12)}${value.workingTreeChanged ? ' with changes on top' : ''}` : 'no output of the user\'s own validator is stored (`emberdoor industry validate`)'] };
  },
  'code-systems': ({ project, kernel, pack, files }) => checkCodeSystems(project, kernel, pack, files[0] ? read(project, kernel, files[0]) : null, files[0] ?? 'code-systems.csv'),
  model: ({ project, files }) => eachJson(project, files, checkModelRecord),
  'computerised-system': ({ project, files }) => eachJson(project, files, checkComputerisedSystem),
  security: ({ project, kernel, files }) => {
    const policy = files.filter((f) => /SECURITY\.md$/i.test(f));
    const threat = files.filter((f) => /threat-model/i.test(f));
    const findings = [];
    let stale = null;
    if (!policy.length) findings.push({ text: 'no SECURITY.md: nobody outside knows how to report a weakness' });
    for (const f of policy) if (!/[\w.+-]+@[\w-]+\.\w|https?:\/\/|report a vulnerability/i.test(read(project, kernel, f) ?? '')) findings.push({ file: f, text: 'names no address where a weakness is reported' });
    if (!threat.length) findings.push({ text: 'no threat model (the threat-model skill of emberdoor-dev writes one)' });
    const notes = [];
    for (const f of threat) {
      const c = project.kit.changedAfter(project.root, f, ['{src,lib,app,packages,services}/**']);
      if (c.unknown) notes.push(`${f}: freshness not measured, ${c.unknown}`);
      else if (c.stale) stale = `${f} (${day(project, f)}) is older than the code: ${c.names.slice(0, 3).join(', ')} changed after it (${day(project, c.names[0])})`;
    }
    // A list of components belongs to a release only while nothing it lists has changed.
    for (const f of project.kit.files(project.root, SBOM).files) if (project.kit.changedAfter(project.root, f, LOCKS).stale) findings.push({ file: f, text: 'older than the lock files: it does not describe this release' });
    return empty({ findings, notes, stale });
  },
  'management-system': ({ files }) => empty({ notes: [`${files.length} records of the management system; they are kept and checked there, not here`] }),
  simulation: ({ project }) => {
    const s = project.kit.simulationState(project.root, project.cfg);
    if (s.state === 'not-configured') return empty({ unmeasured: ['robotics.hardwarePaths is not set, so nobody knows which files a simulation must cover'] });
    return empty(s.state === 'current' ? { notes: [s.line] } : { findings: [{ text: s.line }] });
  },
  workspace: ({ project, kernel, files }) => {
    const own = files.filter((f) => path.basename(f) === 'package.xml').map((f) => ({ f, text: read(project, kernel, f) ?? '' }));
    const findings = own.filter((p) => !/<license>\s*\S/.test(p.text) || /<license>\s*TODO/i.test(p.text)).map((p) => ({ file: p.f, text: 'declares no licence' }));
    return empty({ findings, notes: [`${own.length} packages; the release status and the quality categories come from \`emberdoor robotics workspace\``] });
  },
  firmware: ({ project, files }) => eachJson(project, files, (_, value, f) => firmwareRecord(value, f)),
};

/** The same commit and configuration must give the same file. */
export function firmwareRecord(value, file) {
  const builds = Array.isArray(value?.builds) ? value.builds : null;
  if (!builds?.length) return empty({ unmeasured: [`${file} holds no list "builds"`] });
  const findings = [];
  builds.forEach((b, i) => {
    for (const [k, what] of [['toolchain', 'the version the tool itself printed'], ['commit', 'the commit'], ['config', 'the digest of the configuration'], ['artefact', 'the digest of what was built']]) if (typeof b?.[k] !== 'string' || !b[k].trim()) findings.push({ file, text: `build ${i + 1}: ${k}, ${what}, is missing` });
  });
  const same = new Map();
  builds.forEach((b, i) => {
    const key = [b?.commit, b?.config, b?.toolchain, b?.name ?? ''].join('|');
    const first = same.get(key);
    if (first && first.artefact !== b.artefact) findings.push({ file, text: `build not reproducible: digests differ (builds ${first.i} and ${i + 1}, same commit, configuration and toolchain)` });
    if (!first) same.set(key, { artefact: b?.artefact, i: i + 1 });
  });
  return empty({ findings, notes: [`${builds.length} builds`] });
}

export function runCheck(project, kernel, pack, record, files, { range = null } = {}) {
  const check = CHECKS[record.check];
  if (!check) return empty({ unmeasured: [`this version does not know the check "${record.check}"`] });
  try { return check({ project, kernel, pack, record, files, range }); } catch (e) { return empty({ unmeasured: [`the check "${record.check}" stopped: ${String(e.message).slice(0, 120)}`] }); }
}
export const CHECK_NAMES = Object.keys(CHECKS);
