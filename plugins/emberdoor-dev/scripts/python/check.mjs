#!/usr/bin/env node
/**
 * The checks of the python pack. Node standard library only, no network, and no Python is started.
 *
 *   node check.mjs build-system | upper-bound | pins | unsafe-load | publishing      in the project directory
 *
 * EXIT CODES  0 nothing found, 1 a finding, 2 something could not be told.
 */

import fs from 'node:fs';
import path from 'node:path';

import { readText } from '../node-typescript/project.mjs';
import { found, lineAt, merge, nothing, nothingSeen, run, unknown } from '../shared/answer.mjs';
import { sources, workflows } from '../shared/files.mjs';

/* ----------------------------------------------------------- pyproject */

const header = (line) => /^\s*\[\[?\s*([^\]]+?)\s*\]\]?\s*(?:#.*)?$/.exec(line)?.[1].replace(/["']/g, '');

/** [{ table, key, value, line }] for the one-line entries, and the tables, of a TOML file. */
function toml(text) {
  const tables = new Set();
  const entries = [];
  let table = '';
  let open = null;
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    if (open) { if (line.includes(open)) open = null; continue; }
    const name = header(line);
    if (name !== undefined) { table = name; tables.add(name); continue; }
    const m = /^\s*([\w."'-]+)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    entries.push({ table, key: m[1].replace(/["']/g, ''), value: m[2].trim(), line: i + 1 });
    const quote = /^("""|''')/.exec(m[2].trim())?.[1];
    if (quote && m[2].trim().indexOf(quote, 3) === -1) open = quote;
  }
  return { tables, entries };
}

function pyproject(dir) {
  const read = readText(path.join(dir, 'pyproject.toml'));
  return read.text === undefined ? read : { ...read, ...toml(read.text) };
}

function buildSystem(dir) {
  const project = pyproject(dir);
  if (project.problem) return unknown(project.problem);
  if (!project.missing) {
    if (project.tables.has('build-system') || project.entries.some((e) => !e.table && e.key.startsWith('build-system'))) return nothing;
    return found({ file: 'pyproject.toml', text: 'there is no [build-system] table, so the build tool is not declared' });
  }
  if (!fs.existsSync(path.join(dir, 'setup.py'))) return unknown('there is no pyproject.toml and no setup.py');
  return found({ file: 'setup.py', text: 'the project is built from setup.py alone, the legacy form: there is no pyproject.toml with [build-system]' });
}

const BOUND = /(<=?|===?|~=)/;

function upperBound(dir) {
  const project = pyproject(dir);
  if (project.problem || project.missing) return unknown(project.problem ?? 'pyproject.toml is not there');
  const dynamic = project.entries.find((e) => e.table === 'project' && e.key === 'dynamic');
  if (dynamic && /requires-python|\[\s*$/.test(dynamic.value)) return unknown('requires-python may be filled in by the build tool: project.dynamic');
  const entry = project.entries.find((e) => e.table === 'project' && e.key === 'requires-python');
  if (!entry) return unknown('project.requires-python is not declared, so there is no bound to read');
  const value = /^(["'])([^"']*)\1\s*(?:#.*)?$/.exec(entry.value)?.[2];
  if (value === undefined) return unknown('project.requires-python is not a one-line text');
  return BOUND.test(value.replace(/!=/g, ''))
    ? found({ file: 'pyproject.toml', line: entry.line, text: `requires-python = "${value}" caps the interpreter: installers refuse newer releases nobody tested` })
    : nothing;
}

/* -------------------------------------------------------- requirements */

/** Logical lines with the number of their first physical line. */
function logical(text) {
  const out = [];
  let held = null;
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.replace(/(^|\s)#.*$/, '').trimEnd();
    const now = { text: `${held?.text ?? ''} ${line.replace(/\\$/, '')}`.trim(), line: held?.line ?? i + 1 };
    held = line.endsWith('\\') ? now : null;
    if (!held && now.text) out.push(now);
  }
  return held ? [...out, held] : out;
}

/** A repository address, alone or after `name @`: a branch and a tag move, a full commit hash does not. */
const REPOSITORY = /(?:^|@\s*)(git|hg|bzr|svn)\+\S+/i;

function pinned(spec) {
  const vcs = REPOSITORY.exec(spec);
  if (vcs) return (vcs[1].toLowerCase() === 'svn' ? /@\d+(?=#|$)/ : /@[0-9a-f]{40}(?=#|$)/i).test(spec);
  return /===?\s*[\w.!+-]+(?![\w.!+*-])/.test(spec) || /\s@\s|^[a-z+]+:\/\//i.test(spec) || /^(\.{0,2}(\/|$)|\.{1,2}\[)/.test(spec);
}

function requirementsIn(file, all) {
  const lines = logical(file.text);
  const needsHash = lines.some((l) => /--(hash=|require-hashes)/.test(l.text));
  const answers = lines.map(({ text, line }) => {
    const include = /^(?:-r|-c|--requirement|--constraint)(?:\s+|=)(\S+)/.exec(text)?.[1];
    if (include) {
      const target = path.posix.join(path.posix.dirname(file.rel), include);
      return all.has(target) ? nothing : unknown(`${file.rel} includes ${include}, which was not read`);
    }
    const editable = /^(?:-e|--editable)(?:\s+|=)(.*)$/.exec(text)?.[1];
    if (text.startsWith('-') && editable === undefined) return nothing;
    const spec = (editable ?? text).split(/\s--/)[0].split(';')[0].trim();
    if (!pinned(spec)) return found({ file: file.rel, line, text: `${spec} is not pinned to one version` });
    return needsHash && editable === undefined && !/--hash=/.test(text) ? found({ file: file.rel, line, text: `${spec} has no --hash, and this file uses hashes` }) : nothing;
  });
  return merge(answers);
}

function pins(dir) {
  const { files, problems } = sources(dir, (name) => /\.(txt|in)$/.test(name));
  const main = files.filter((f) => /^requirements[\w.-]*\.txt$/.test(path.posix.basename(f.rel)));
  if (!main.length) return unknown(...problems, 'there is no requirements*.txt here');
  const all = new Set(files.map((f) => f.rel));
  return merge([unknown(...problems), ...main.map((f) => requirementsIn(f, all))]);
}

/* --------------------------------------------------------- unsafe load */

/** The source with comments and the contents of strings blanked; line breaks are kept. */
const code = (text) => text.replace(/("""|''')[\s\S]*?\1|(["'])(?:\\.|(?!\2)[^\\\n])*\2|#[^\n]*/g, (t) => t.replace(/[^\n]/g, ' '));

/** The text between the bracket at `open` and the one that closes it, or null. */
function argumentsAt(text, open) {
  let depth = 0;
  for (let i = open; i < text.length && i < open + 4000; i += 1) {
    if (text[i] === '(') depth += 1;
    else if (text[i] === ')') {
      depth -= 1;
      if (!depth) return text.slice(open + 1, i);
    }
  }
  return null;
}

const CALLS = /(?<![\w.])(yaml\.(?:unsafe_load|load(?:_all)?)|(?:c?[Pp]ickle)\.loads?)\s*\(/g;

function unsafeIn({ rel, text }) {
  const clean = code(text);
  return [...clean.matchAll(CALLS)].flatMap((m) => {
    const call = m[1];
    const args = argumentsAt(clean, m.index + m[0].length - 1);
    if (/^yaml\.load/.test(call) && /\b(?:C?SafeLoader|C?BaseLoader)\b/.test(args ?? '')) return [];
    const why = call.startsWith('yaml') ? 'can build any object the document names' : 'runs code held in the data';
    return [{ file: rel, line: lineAt(clean, m.index), text: `possible unsafe load: ${call} ${why}; check where its input comes from` }];
  });
}

function unsafeLoad(dir) {
  const { files, problems } = sources(dir, (name) => name.endsWith('.py'));
  if (!files.length) return unknown(...problems, 'there is no Python file here');
  return merge([unknown(...problems), { findings: files.flatMap(unsafeIn), unknown: [], heuristic: true }]);
}

/* ---------------------------------------------------------- publishing */

const PUBLISHES = /^(?!\s*#).*(?:pypa\/gh-action-pypi-publish@|\btwine upload\b|\b(?:uv|poetry|flit|hatch) publish\b)/;
/** Variables only a publisher reads: a token wherever in the workflow they are set. */
const PUBLISHER_ENV = /^(?!\s*#)\s*(?:- )?(?:TWINE_PASSWORD|UV_PUBLISH_TOKEN|POETRY_PYPI_TOKEN_PYPI|FLIT_PASSWORD|HATCH_INDEX_AUTH)\s*:\s*\S/;
/** A token only when it stands in the step that publishes: a registry login has a password too. */
const STEP_TOKEN = /^(?!\s*#)\s*(?:- )?password\s*:\s*\S|^(?!\s*#).*--(?:password|token)[= ]/;

const indent = (line) => line.length - line.trimStart().length;

/** [from, to) of the list item that holds line `at`, or of the line alone when no list item does. */
function stepAt(lines, at) {
  let from = at;
  while (from >= 0 && !(/^\s*- /.test(lines[from]) && (from === at || indent(lines[from]) < indent(lines[at])))) from -= 1;
  if (from < 0) return [at, at + 1];
  let to = from + 1;
  while (to < lines.length && (!lines[to].trim() || indent(lines[to]) > indent(lines[from]))) to += 1;
  return [from, to];
}

function publishingIn({ rel, text }) {
  const lines = text.split(/\r?\n/);
  const steps = lines.flatMap((l, i) => (PUBLISHES.test(l) ? [stepAt(lines, i)] : []));
  if (!steps.length) return null;
  const inStep = (i) => steps.some(([from, to]) => i >= from && i < to);
  const held = lines.flatMap((l, i) => (PUBLISHER_ENV.test(l) || (inStep(i) && STEP_TOKEN.test(l))
    ? [{ file: rel, line: i + 1, text: 'publishing uses a long-lived token: PyPI Trusted Publishing needs none' }] : []));
  if (held.length) return found(...held);
  return /^\s*id-token\s*:\s*['"]?write\b/m.test(text) ? nothingSeen : unknown(`${rel} publishes with no token written in it and no id-token: write: how it signs in cannot be told`);
}

function publishing(dir) {
  const { files, problems } = workflows(dir);
  const answers = files.map(publishingIn).filter(Boolean);
  if (!answers.length) return unknown(...problems, 'no workflow here publishes a Python package');
  return merge([unknown(...problems), ...answers]);
}

run({ 'build-system': buildSystem, 'upper-bound': upperBound, pins, 'unsafe-load': unsafeLoad, publishing });
