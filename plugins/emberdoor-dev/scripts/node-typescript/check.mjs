#!/usr/bin/env node
/**
 * The checks of the node-typescript pack that need more than one file. Node standard library only, no network.
 *
 *   node check.mjs lockfile | provenance | strict | module     in the directory of the project
 *
 * Prints one JSON object: { findings: [{ file, line?, text }], unknown: [reason], heuristic? }.
 *
 * EXIT CODES  0 nothing found, 1 a finding, 2 something could not be told and nothing was found (with both, 1, and both are printed).
 * `heuristic: true` marks a 0 that a person should confirm: the files do not say what was asked.
 */

import fs from 'node:fs';
import path from 'node:path';

import { printJson } from '../../lib/printable.mjs';
import { lineOf, readJson, readText, upwards } from './project.mjs';
import { configsOf, installedTypeScript, optionOf } from './tsconfig.mjs';

const LOCKFILES = ['package-lock.json', 'npm-shrinkwrap.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lock', 'bun.lockb'];
const DEPENDENCIES = ['dependencies', 'devDependencies', 'optionalDependencies'];
/** The first TypeScript version whose `strict` is on when tsconfig.json does not say. */
const STRICT_BY_DEFAULT = 6;
const NPM = /^https:\/\/registry\.npmjs\.org\/?$/;

const nothing = Object.freeze({ findings: [], unknown: [] });
const found = (...findings) => ({ findings, unknown: [] });
const unknown = (reason) => ({ findings: [], unknown: [reason] });

const isFile = (file) => fs.statSync(file, { throwIfNoEntry: false })?.isFile() === true;

function manifest(dir) {
  const { doc, text, missing, problem } = readJson(path.join(dir, 'package.json'));
  return missing ? { problem: 'package.json is not there' } : { doc, text, problem };
}

/* ------------------------------------------------------------ lockfile */

function lockfile(dir) {
  const { doc, text, problem } = manifest(dir);
  if (problem) return unknown(problem);
  const field = DEPENDENCIES.find((k) => Object.keys(doc[k] ?? {}).length > 0);
  if (!field || upwards(dir).some((d) => LOCKFILES.some((name) => isFile(path.join(d, name))))) return nothing;
  return found({ file: 'package.json', line: lineOf(text, field), text: `${field} is not empty and there is no lockfile here or above, up to the top of the repository` });
}

/* ---------------------------------------------------------- provenance */

const PUBLISHES = /^(?!\s*#).*(?:\b(?:npm|pnpm) publish\b|\byarn npm publish\b)/;

/** The workflows that publish a package: { file, line, text, whole }. */
function publishing(dir) {
  const dirs = upwards(dir);
  const top = dirs[dirs.length - 1];
  const folder = path.join(top, '.github', 'workflows');
  let names = [];
  try { names = fs.readdirSync(folder).filter((n) => /\.ya?ml$/.test(n)).sort(); } catch { /* no workflows */ }
  const read = names.map((name) => ({ full: path.join(folder, name), ...readText(path.join(folder, name)) }));
  const steps = read.filter((w) => w.text).flatMap((w) => {
    const lines = w.text.split(/\r?\n/);
    return lines.flatMap((text, i) => (PUBLISHES.test(text) ? [{ file: path.relative(dir, w.full).split(path.sep).join('/'), line: i + 1, text, whole: w.text }] : []));
  });
  return { steps, problems: read.filter((w) => w.problem).map((w) => w.problem) };
}

const asksForProvenance = (step) => /--provenance\b(?!=false)/.test(step.text) || /^\s*NPM_CONFIG_PROVENANCE\s*:\s*['"]?true\b/im.test(step.whole);
const mayBeTrusted = (step) => /^\s*id-token\s*:\s*['"]?write\b/m.test(step.whole);

function proofOf(dir, doc, steps) {
  const config = doc.publishConfig ?? {};
  const npmrc = readText(path.join(dir, '.npmrc')).text ?? '';
  if (config.provenance === false) return found({ file: 'package.json', text: 'publishConfig switches provenance off' });
  if (config.provenance === true || /^\s*provenance\s*=\s*true\s*$/m.test(npmrc)) return nothing;
  if (!steps.length) return unknown('publishConfig says the package is published, and no workflow here publishes it: how it is built cannot be seen');
  const open = steps.filter((s) => !asksForProvenance(s));
  const maybe = open.filter(mayBeTrusted);
  return {
    findings: open.filter((s) => !mayBeTrusted(s)).map(({ file, line }) => ({ file, line, text: 'this step publishes without provenance, and the workflow has no id-token: write' })),
    unknown: maybe.map((s) => `${s.file}:${s.line} may use trusted publishing, which adds provenance by itself; whether it is set up is written on npmjs.com, not here`),
  };
}

function provenance(dir) {
  const { doc, problem } = manifest(dir);
  if (problem) return unknown(problem);
  if (doc.private === true) return nothing;
  const { steps, problems } = publishing(dir);
  const config = doc.publishConfig;
  const elsewhere = (typeof config?.registry === 'string' && !NPM.test(config.registry)) || config?.access === 'restricted';
  if (elsewhere || (!config && !steps.length)) return problems.length ? { findings: [], unknown: problems } : { ...nothing, heuristic: true };
  const proof = proofOf(dir, doc, steps);
  const noRepository = doc.repository ? [] : [{ file: 'package.json', text: 'repository is missing, and provenance is checked against it' }];
  return { findings: [...noRepository, ...proof.findings], unknown: [...problems, ...proof.unknown] };
}

/* ---------------------------------------------------------- TypeScript */

const shown = (dir, file) => path.relative(dir, file).split(path.sep).join('/');

const distinct = (list) => list.filter((x, i) => list.findIndex((y) => JSON.stringify(y) === JSON.stringify(x)) === i);

/** The answer for every project tsconfig.json stands for, each thing said once. */
function forEachConfig(dir, ask) {
  const { configs, problems } = configsOf(dir);
  const answers = configs.map((config) => ask(dir, config));
  return { findings: distinct(answers.flatMap((a) => a.findings)), unknown: distinct([...problems, ...answers.flatMap((a) => a.unknown)]) };
}

function strictIn(dir, config) {
  const name = path.basename(config.file);
  const option = optionOf(config, 'strict');
  if (option.problem) return unknown(option.problem);
  if (option.value === true) return nothing;
  if (option.value !== undefined) return found({ file: shown(dir, option.file), line: option.line, text: `strict is ${JSON.stringify(option.value)}` });
  const version = installedTypeScript(dir);
  if (version === null) return unknown(`${name} does not set strict, and TypeScript is not installed: it is on by default from version ${STRICT_BY_DEFAULT} and off before`);
  return version >= STRICT_BY_DEFAULT ? nothing : found({ file: name, text: `strict is not set, and it is off by default in TypeScript ${version}` });
}

const strict = (dir) => forEachConfig(dir, strictIn);

function moduleFormat(dir) {
  const { doc, missing, problem } = readJson(path.join(dir, 'package.json'));
  if (problem) return unknown(problem);
  return missing || doc.type !== 'module' ? nothing : forEachConfig(dir, formatIn);
}

function formatIn(dir, config) {
  const [silent, declarations, format] = ['noEmit', 'emitDeclarationOnly', 'module'].map((name) => optionOf(config, name));
  const gap = [silent, declarations, format].find((o) => o.problem);
  if (silent.value === true || declarations.value === true) return nothing;
  if (gap) return unknown(gap.problem);
  if (format.value === undefined) return unknown(`package.json says "type": "module" and ${path.basename(config.file)} does not set module: its default depends on the TypeScript version and on target`);
  if (String(format.value).toLowerCase() !== 'commonjs') return nothing;
  return found({ file: shown(dir, format.file), line: format.line, text: 'module is commonjs, and package.json says "type": "module"' });
}

/* ------------------------------------------------------------- command */

const CHECKS = { lockfile, provenance, strict, module: moduleFormat };
const name = process.argv[2] ?? '';
const answer = Object.hasOwn(CHECKS, name) ? CHECKS[name](process.cwd()) : unknown(`usage: check.mjs ${Object.keys(CHECKS).join(' | ')}`);
console.log(printJson(answer));
process.exitCode = answer.findings.length ? 1 : answer.unknown.length ? 2 : 0;
