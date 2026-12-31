#!/usr/bin/env node
/**
 * The checks of the dotnet pack that read files; build.mjs has the one that starts dotnet. Node standard library only,
 * no network.
 *
 *   node check.mjs nullable | audit-settings | audit-report      in the directory of the solution
 *
 * audit-report reads obj/project.assets.json, where restore writes its warnings. NuGet's silence is not
 * "no vulnerabilities": NU1900 and NU1905 mean the audit had no data, and that is could-not-measure.
 *
 * EXIT CODES  0 nothing found, 1 a finding, 2 something could not be told.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { readText } from '../node-typescript/project.mjs';
import { found, lineAt, merge, nothing, run, unknown } from '../shared/answer.mjs';
import { sources } from '../shared/files.mjs';
import { frameworks, majorOf, projectOf, property } from './msbuild.mjs';

/** The first version whose NuGetAuditMode is `all` when the project does not say. */
const ALL_BY_DEFAULT = 10;

function forEachProject(dir, ask) {
  const { files, problems } = sources(dir, (name) => /\.(cs|fs|vb)proj$/.test(name));
  if (!files.length) return unknown(...problems, 'there is no .NET project file here');
  return merge([unknown(...problems), ...files.map((f) => ask(projectOf(dir, f.rel, f.text), f))]);
}

const off = (set) => set.value?.toLowerCase() === 'false';

/* ------------------------------------------------------------ nullable */

function nullableIn(project) {
  const { list, problem } = frameworks(project);
  if (problem) return unknown(problem);
  if (!list.some((f) => majorOf(f) !== null)) return nothing;
  const set = property(project, 'Nullable');
  if (set.problem) return unknown(set.problem);
  if (set.value?.toLowerCase() === 'enable') return nothing;
  return found({ file: set.file ?? project.rel, ...(set.line ? { line: set.line } : {}), text: set.value === undefined ? 'Nullable is not set: the compiler does not warn where a value may be null' : `Nullable is ${set.value}, not enable` });
}

/* ------------------------------------------------------ audit settings */

function suppressed(project) {
  return project.files.flatMap((f) => {
    const raw = readText(path.join(project.dir, ...f.name.split('/'))).text ?? '';
    return [...raw.matchAll(/<NuGetAuditSuppress\b/g)]
      .filter((m) => !/-->\s*$/.test(raw.slice(0, m.index)) && !/<NuGetAuditSuppress\b[^>]*>\s*$/.test(raw.slice(0, m.index)))
      .map((m) => ({ file: f.name, line: lineAt(raw, m.index), text: 'an advisory is suppressed and no comment says why or until when' }));
  });
}

function modeIn(project) {
  const audit = property(project, 'NuGetAudit');
  if (audit.problem) return unknown(audit.problem);
  if (off(audit)) return found({ file: audit.file, line: audit.line, text: 'NuGetAudit is false: restore checks no package for vulnerabilities' });
  const [mode, targets] = [property(project, 'NuGetAuditMode'), frameworks(project)];
  if (mode.problem || targets.problem) return unknown(mode.problem ?? targets.problem);
  const value = mode.value?.toLowerCase();
  if (value === 'all') return nothing;
  const where = mode.line ? { file: mode.file, line: mode.line } : { file: project.rel };
  // One target framework that selects `all` selects it for the whole project.
  const newest = Math.max(...targets.list.map((f) => majorOf(f) ?? 0));
  if (value === 'direct' && newest >= ALL_BY_DEFAULT) return found({ ...where, text: `NuGetAuditMode is direct, which turns off the transitive audit that net${ALL_BY_DEFAULT}.0 has by default` });
  if (value !== undefined && value !== 'direct') return unknown(`NuGetAuditMode is ${mode.value}, which is neither direct nor all`);
  if (newest >= ALL_BY_DEFAULT) return nothing;
  const how = value ? 'NuGetAuditMode is direct' : 'NuGetAuditMode is not set, so it is direct';
  return found({ ...where, text: `transitive-blind: ${how} for ${targets.list.join(', ')}, and a vulnerable package brought in by another is never reported` });
}

const auditSettings = (project) => merge([modeIn(project), { findings: suppressed(project), unknown: [] }]);

/* -------------------------------------------------------- audit report */

const NO_DATA = { NU1900: 'the vulnerability data could not be fetched', NU1905: 'an audit source gives no vulnerability data' };
const SEVERITY = { NU1901: 'low', NU1902: 'medium', NU1903: 'high', NU1904: 'critical' };

function logsOf(project) {
  const rel = path.posix.join(path.posix.dirname(project.rel), 'obj', 'project.assets.json');
  let doc;
  try {
    doc = JSON.parse(fs.readFileSync(path.join(project.folder, 'obj', 'project.assets.json'), 'utf8').replace(/^\uFEFF/, ''));
  } catch (e) {
    return { problem: e.code === 'ENOENT' ? `${rel} is not there: without a restore nothing was audited` : `${rel} cannot be read as JSON` };
  }
  const logs = doc?.logs ?? [];
  return Array.isArray(logs) && doc?.targets ? { logs, rel } : { problem: `${rel} is not an assets file of restore` };
}

function reportIn(project) {
  const audit = property(project, 'NuGetAudit');
  if (audit.problem) return unknown(audit.problem);
  if (off(audit)) return unknown(`${project.rel}: NuGetAudit is false, so restore audited nothing`);
  // Read in the text, not evaluated: $(NoWarn);NU1905 and a conditional one hide the warning too.
  const silenced = Object.keys(NO_DATA).filter((c) => project.files.some((f) => new RegExp(`<NoWarn[^>]*>[^<]*${c}`).test(f.text ?? '')));
  if (silenced.length) return unknown(`${project.rel}: NoWarn hides ${silenced.join(', ')}, so missing data would not show`);
  const unread = project.files.find((f) => f.text === undefined);
  if (unread) return unknown(unread.problem ?? `${unread.name} cannot be read`);
  const { logs, rel, problem } = logsOf(project);
  if (problem) return unknown(problem);
  const gaps = logs.filter((l) => Object.hasOwn(NO_DATA, l?.code)).map((l) => `${rel}: ${l.code}, ${NO_DATA[l.code]}: this is no data, not no vulnerabilities`);
  const hits = logs.filter((l) => Object.hasOwn(SEVERITY, l?.code)).map((l) => ({ file: rel, severity: SEVERITY[l.code], text: `${l.code}: ${String(l.message ?? '').slice(0, 200)}` }));
  return { findings: hits, unknown: gaps, heuristic: true };
}

run({
  nullable: (dir) => forEachProject(dir, nullableIn),
  'audit-settings': (dir) => forEachProject(dir, auditSettings),
  'audit-report': (dir) => forEachProject(dir, reportIn),
});
