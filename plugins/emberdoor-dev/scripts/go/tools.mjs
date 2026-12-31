/**
 * The checks of the go pack that start a tool. Node standard library only.
 *
 *   tools.mjs vet     go vet -json ./...
 *   tools.mjs lint    the golangci-lint on PATH, version 2, with the configuration of this folder.
 *
 * Observed with Go 1.27.5 and golangci-lint 2.16.0. With -json go vet ends with 0 whatever it finds, and prints one
 * object for each package it looked at, so the objects are read and counted. golangci-lint prints how many issues it has,
 * and that is compared with those that could be read. Its configuration can rewrite the code (issues.fix), write reports
 * (output.formats) or speak of new problems only (issues.new-from-rev): the options given here win over the first and the
 * last, and with the second it is not started.
 */

import fs from 'node:fs';
import path from 'node:path';

import { run, unknown } from '../shared/answer.mjs';
import { filesNamed } from '../shared/settings.mjs';
import { notOnPath, onPath, reasonOf, relative, reportIn, start } from '../shared/tool.mjs';
import { block, child, items, linesOf, unreadable } from '../shared/yaml-lite.mjs';
import { readText } from '../node-typescript/project.mjs';

const answer = (findings, reasons) => ({ findings, unknown: [...new Set(reasons)] });

/* ---------------------------------------------------------------- go vet */

/** The objects go vet prints one after the other, each from a line { to a line }; null when a part is not one. Older versions name the package in a comment. */
function objectsIn(text) {
  const out = [];
  let open = [];
  for (const line of text.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'))) {
    open = [...open, line];
    if (line !== '{}' && line !== '}') continue;
    try { out.push(JSON.parse(open.join('\n'))); } catch { return null; }
    open = [];
  }
  return open.length ? null : out;
}

function place(posn) {
  const [, file, line] = /^(.+?):(\d+)(?::\d+)?$/.exec(posn ?? '') ?? [];
  return file ? { file: relative(file), line: Number(line) } : null;
}

function reported(objects) {
  const findings = [];
  const reasons = [];
  for (const [name, analyzers] of objects.flatMap((o) => Object.entries(o))) {
    for (const [code, list] of Object.entries(analyzers)) {
      if (!Array.isArray(list)) { reasons.push(`go vet could not finish ${code} in ${name}: ${String(list?.error ?? 'no reason given').slice(0, 200)}`); continue; }
      for (const d of list) {
        const at = place(d.posn);
        if (at) findings.push({ ...at, text: String(d.message), code, severity: 'medium' }); else reasons.push(`go vet gives no place for a problem of ${code} in ${name}`);
      }
    }
  }
  return { findings: [...new Map(findings.map((f) => [JSON.stringify(f), f])).values()], reasons };
}

/** `vet: ./a.go:2:23: cannot use ...`: the package does not compile. Without a package it needs, that is no proof against the code. */
const uncompiled = (stderr) => [...stderr.matchAll(/^vet: (?:\.[\\/])?(.+?\.go):(\d+):\d+: (.+)$/gm)].filter((m) => !/^could not import/.test(m[3]))
  .map((m) => ({ file: relative(m[1]), line: Number(m[2]), text: `the package does not compile: ${m[3]}`, severity: 'high' }));

function vet() {
  const program = onPath('go');
  if (!program) return unknown(notOnPath('go'));
  const flags = start(program, ['env', 'GOFLAGS']);
  if (flags.problem || flags.code !== 0) return unknown(`go env: ${flags.problem ?? reasonOf(flags)}`);
  if (/(?:^|\s)["']?-mod[= ]mod\b/.test(flags.stdout)) return unknown('go vet was not started: GOFLAGS holds -mod=mod, with which go could change go.mod and go.sum');
  const result = start(program, ['vet', '-json', './...']);
  if (result.problem) return unknown(`go vet: ${result.problem}`);
  const broken = uncompiled(result.stderr);
  const both = [result.stdout, ...(result.stdout.trim() || result.code !== 0 ? [] : [result.stderr])].map(objectsIn);
  if (both.includes(null)) return unknown('go vet printed something that cannot be read');
  const objects = both.flat();
  const { findings, reasons } = reported(objects);
  if (result.code !== 0) reasons.push(broken.length ? 'go vet did not look at a package that does not compile' : `go vet could not do its work (${reasonOf(result)})`);
  else if (!objects.length) reasons.push('go vet looked at no package');
  return answer([...broken, ...findings], reasons);
}

/* --------------------------------------------------------- golangci-lint */

const CONFIGS = ['.golangci.yml', '.golangci.yaml', '.golangci.toml', '.golangci.json'];
const NOT_OURS = new Set(['vendor', 'node_modules', 'testdata', 'third_party']);
/** Everything the project has, not only what is new; nothing rewritten; no limit to what is said. */
const OPTIONS = ['--fix=false', '--new=false', '--new-from-rev=', '--new-from-merge-base=', '--new-from-patch=', '--path-prefix=',
  '--max-issues-per-linter', '0', '--max-same-issues', '0', '--issues-exit-code', '1', '--output.json.path', 'stdout', '--show-stats=true', '--color', 'never'];

/** What stands under a chain of keys: the block, null when it is not there, or false when the form is not one this reads. */
function under(lines, first, ...rest) {
  let at = block(lines, first, true);
  for (const key of rest) {
    if (!at) return null;
    const next = child(at, key);
    if (!next) return false;
    at = next.found;
  }
  return at;
}

/** Whether one of these patterns takes out every Go file of the folder. */
function hidesAll(dir, patterns) {
  const files = filesNamed(dir, (name) => name.endsWith('.go'), (name) => NOT_OURS.has(name)).files.map(relative);
  return patterns.some((p) => { const re = new RegExp(p); return files.length > 0 && files.every((f) => re.test(f)); });
}

/** Why golangci-lint must not be started with this configuration, or null. */
function refusal(dir, name) {
  if (!/\.ya?ml$/.test(name)) return `${name} is not read here: only a configuration in YAML is`;
  const { text, problem } = readText(path.join(dir, name));
  if (text === undefined) return problem ?? `${name} is not there`;
  const form = unreadable(text);
  if (form) return `${name} cannot be read here: ${form}`;
  const lines = linesOf(text);
  const formats = under(lines, 'output', 'formats');
  const paths = under(lines, 'linters', 'exclusions', 'paths');
  const rules = under(lines, 'linters', 'exclusions', 'rules');
  if ([formats, paths, rules].includes(false)) return `${name} has a form this check does not read, under output or linters.exclusions`;
  if (formats) return `${name} sets output.formats, which can write reports into the project`;
  if (rules?.lines.some((l) => /^\s*(?:- )?["']?text["']?:\s*(["']?)\^?\.[*+]?\$?\1$/.test(l))) return `${name} has a rule in linters.exclusions that hides every text`;
  const patterns = paths ? items(paths) : [];
  if (!patterns) return `${name} has a form this check does not read in linters.exclusions.paths`;
  try { return hidesAll(dir, patterns) ? `linters.exclusions.paths in ${name} leaves out every Go file` : null; } catch { return `${name} has a pattern this check does not read in linters.exclusions.paths`; }
}

function lint(dir) {
  const name = CONFIGS.find((c) => fs.existsSync(path.join(dir, c)));
  if (!name) return unknown('there is no .golangci.yml here');
  const why = refusal(dir, name);
  if (why) return unknown(`golangci-lint was not started: ${why}`);
  const program = onPath('golangci-lint');
  if (!program) return unknown(notOnPath('golangci-lint'));
  const result = start(program, ['run', '--config', name, ...OPTIONS, './...']);
  if (result.problem) return unknown(`golangci-lint: ${result.problem}`);
  const doc = reportIn(result.stdout, (d) => d.Report && (d.Issues === null || Array.isArray(d.Issues)));
  const total = /^(\d+) issues[.:]$/m.exec(result.stdout)?.[1];
  if (!doc || total === undefined || ![0, 1].includes(result.code)) return unknown(`golangci-lint could not do its work (${reasonOf(result)})`);
  const issues = (doc.Issues ?? []).filter((i) => i.Pos?.Filename);
  const unread = issues.filter((i) => i.FromLinter === 'typecheck');
  const reasons = [
    ...unread.map((i) => `golangci-lint could not read the code: ${String(i.Text).replace(/\s+/g, ' ').trim().slice(0, 300)}`),
    ...(doc.Report.Error ? [`golangci-lint: ${String(doc.Report.Error).slice(0, 300)}`] : []),
    ...(Number(total) === issues.length ? [] : [`golangci-lint counted ${total} and ${issues.length} could be read`]),
    ...(result.code === 1 && !issues.length ? ['golangci-lint reported a problem and named none'] : []),
  ];
  const findings = issues.filter((i) => i.FromLinter !== 'typecheck').map((i) => ({
    file: relative(i.Pos.Filename), ...(i.Pos.Line ? { line: i.Pos.Line } : {}), text: String(i.Text), code: i.FromLinter, severity: /^(?:error|high|critical)$/i.test(i.Severity) ? 'high' : /^(?:low|info|note|minor)$/i.test(i.Severity) ? 'low' : 'medium',
  }));
  return answer(findings, reasons);
}

run({ vet, lint });
