/**
 * The checks of the Vue and Nuxt pack that start a tool. Node standard library only.
 *
 *   check.mjs types     the vue-tsc of the project, on tsconfig.json or on each project it lists, also those in .nuxt.
 *   check.mjs eslint    the ESLint of the project, on its .vue files.
 *
 * Observed with vue-tsc 3.4.5, TypeScript 5.9.3, ESLint 10.17.0 and eslint-plugin-vue 10.14.0 on Node.js 24. vue-tsc
 * exits 0 when tsconfig.json leaves out every component, and with a file that only lists projects it reads none: so the
 * files it names are looked at. ESLint gives a component it cannot parse as an error of the code, which happens when
 * the parser for TypeScript is missing: that is not a finding here. It stops by itself when it reads no component.
 */

import path from 'node:path';

import { run, unknown } from '../shared/answer.mjs';
import { filesNamed } from '../shared/settings.mjs';
import { fromPackages, inTemp, reasonOf, relative, reportIn, start } from '../shared/tool.mjs';
import { openConfig, optionOf } from '../node-typescript/tsconfig.mjs';

const NOT_OURS = new Set(['node_modules', '.nuxt', '.output', 'dist']);
const MAX_PROJECTS = 50;
const MAX_NAMED = 5;

const components = (dir) => filesNamed(dir, (name) => name.endsWith('.vue'), (name) => NOT_OURS.has(name));
const answer = (findings, reasons) => ({ findings, unknown: [...new Set(reasons)] });
const shown = (dir, file) => path.relative(dir, file).split(path.sep).join('/');

/* ---------------------------------------------------------------- vue-tsc */

/** { projects: [file], problems }: tsconfig.json, or what it lists when it holds no file itself, as Vite and Nuxt write it. */
function projectsOf(dir) {
  const projects = [];
  const problems = [];
  const seen = new Set();
  const queue = [path.join(dir, 'tsconfig.json')];
  while (queue.length) {
    const file = queue.shift();
    if (seen.has(file)) continue;
    if (seen.size === MAX_PROJECTS) { problems.push(`more than ${MAX_PROJECTS} projects are listed`); break; }
    seen.add(file);
    const hint = file.includes(`${path.sep}.nuxt${path.sep}`) ? ': nuxt prepare writes it' : '';
    const { config, problem } = openConfig(file);
    if (problem) { problems.push(`${shown(dir, file)}: ${problem}${hint}`); continue; }
    const { files, include, references } = config.doc;
    const lists = Array.isArray(files) && !files.length && !include && Array.isArray(references);
    if (lists) { queue.push(...references.map((r) => path.resolve(path.dirname(file), String(r?.path ?? ''))).map((p) => (p.endsWith('.json') ? p : path.join(p, 'tsconfig.json')))); continue; }
    const broken = optionOf(config, 'a name nobody sets').problem;
    if (broken) problems.push(`${shown(dir, file)}: ${broken}${broken.includes('.nuxt') ? ': nuxt prepare writes it' : ''}`);
    else projects.push(file);
  }
  return { projects, problems };
}

const ERROR = /^(.+?)\((\d+),\d+\): error (TS\d+): (.+)$/;
/** These say that the project is not set up, wherever they stand: a listed project that is not built. */
const SET_UP = /^TS63\d\d$/;

/** One project: { findings, reasons, read }, read being how many components vue-tsc named. */
function compile(dir, program, project) {
  const name = shown(dir, project);
  const result = inTemp((temp) => start(process.execPath, [program, '--project', name, '--noEmit', '--pretty', 'false', '--listFiles', '--incremental', '--tsBuildInfoFile', path.join(temp, 'tsbuildinfo')]));
  if (result.problem) return { findings: [], reasons: [`vue-tsc, ${name}: ${result.problem}`], read: 0 };
  const lines = result.stdout.split(/\r?\n/);
  const errors = lines.filter((l) => /^\S.*\berror TS\d+: /.test(l));
  const placed = errors.map((l) => ERROR.exec(l)).filter((m) => m && !m[1].endsWith('.json') && !SET_UP.test(m[3]));
  const reasons = errors.length > placed.length ? [`vue-tsc, ${name}: ${errors.find((l) => { const m = ERROR.exec(l); return !m || m[1].endsWith('.json') || SET_UP.test(m[3]); }).slice(0, 300)}`] : [];
  if (![0, 1, 2].includes(result.code) || (result.code !== 0 && !errors.length)) reasons.push(`vue-tsc, ${name}, could not do its work (${reasonOf(result)})`);
  return {
    findings: placed.map(([, file, line, code, message]) => ({ file: relative(file), line: Number(line), text: message, code, severity: 'high' })), reasons,
    read: lines.filter((l) => path.isAbsolute(l) && l.endsWith('.vue') && !/[\\/]node_modules[\\/]/.test(l)).length,
  };
}

function types(dir) {
  const { files, problems } = components(dir);
  if (!files.length) return unknown('there is no .vue file here', ...problems);
  const { file: program, why } = fromPackages(dir, 'vue-tsc');
  if (why) return unknown(why);
  const { projects, problems: gaps } = projectsOf(dir);
  const runs = projects.map((project) => compile(dir, program, project));
  const reasons = [...problems, ...gaps, ...runs.flatMap((r) => r.reasons)];
  if (!reasons.length && !runs.some((r) => r.read)) reasons.push('vue-tsc read no .vue file: tsconfig.json leaves them out, so its silence proves nothing');
  const findings = [...new Map(runs.flatMap((r) => r.findings).map((f) => [JSON.stringify(f), f])).values()];
  return answer(findings, reasons);
}

/* ----------------------------------------------------------------- ESLint */

function eslint(dir) {
  const { files, problems } = components(dir);
  if (!files.length) return unknown('there is no .vue file here', ...problems);
  const { file: program, why } = fromPackages(dir, 'eslint');
  if (why) return unknown(why);
  const result = start(process.execPath, [program, '--format', 'json', '**/*.vue']);
  if (result.problem) return unknown(`ESLint: ${result.problem}`);
  if (/all of the files matching the glob pattern .+ are ignored|No files matching/.test(result.stderr)) return unknown('ESLint reads no .vue file: its configuration has no part for them, or ignores them');
  const list = reportIn(result.stdout, (d) => Array.isArray(d) && d.every((r) => typeof r?.filePath === 'string' && Array.isArray(r.messages)));
  if (!list || ![0, 1].includes(result.code)) return unknown(`ESLint could not do its work (${reasonOf(result)})`);
  if (!list.length) return unknown('ESLint read no .vue file');
  const all = list.flatMap((r) => r.messages.map((m) => ({ ...m, file: relative(r.filePath) })));
  const fatal = all.filter((m) => m.fatal);
  const counted = list.reduce((n, r) => n + r.errorCount + r.warningCount, 0);
  const reasons = fatal.slice(0, MAX_NAMED).map((m) => `ESLint could not read ${m.file}: ${m.message.split(/\r?\n/)[0]}`);
  if (fatal.length > MAX_NAMED) reasons.push(`ESLint could not read ${fatal.length} files in all`);
  if (counted !== all.length) reasons.push(`ESLint counted ${counted} and ${all.length} could be read`);
  const findings = all.filter((m) => !m.fatal).map((m) => ({ file: m.file, ...(m.line ? { line: m.line } : {}), text: m.message.split(/\r?\n/)[0], ...(m.ruleId ? { code: m.ruleId } : {}), severity: m.severity === 2 ? 'medium' : 'low' }));
  if (result.code === 1 && !all.length) reasons.push('ESLint reported a problem and named none');
  return answer(findings, [...reasons, ...problems]);
}

run({ types, eslint });
