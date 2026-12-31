/**
 * The checks of the Ruby pack that start a tool. Node standard library only.
 *
 *   check.mjs syntax     Ruby compiles every .rb, .rake, .gemspec and .ru file, Gemfile and Rakefile, and runs none.
 *   check.mjs rubocop    the RuboCop of the bundle, with the configuration of the project.
 *   check.mjs brakeman   the Brakeman of the bundle, for a Rails application.
 *
 * Observed with Ruby 3.4.13, Bundler 2.6.9, RuboCop 1.93.0 and Brakeman 8.1.1. `ruby -c` reads only the first file it is
 * given, so the files go through RubyVM::InstructionSequence. RuboCop and Brakeman exit 0 when they read no file: their
 * counts are read. A cop that crashes leaves exit 1 and no offense. A file named .rubocop holds options, and -A
 * there rewrites the project; inherit_from may be an address; output_files in config/brakeman.yml writes files.
 */

import fs from 'node:fs';
import path from 'node:path';

import { run, unknown } from '../shared/answer.mjs';
import { filesNamed, upwards } from '../shared/settings.mjs';
import { notOnPath, onPath, reasonOf, relative, reportIn, start } from '../shared/tool.mjs';
import { block, items, linesOf, unreadable } from '../shared/yaml-lite.mjs';
import { readText } from '../node-typescript/project.mjs';

const BATCH = 200;
const RUBY_FILE = /\.(?:rb|rake|gemspec|ru)$|^(?:Gemfile|Rakefile)$/;
const NOT_OURS = new Set(['vendor', 'node_modules', 'tmp', '.bundle']);
const MAX_CONFIGS = 500;

const shownFrom = (dir) => (file) => path.relative(dir, file).split(path.sep).join('/');
const answer = (findings, reasons) => ({ findings, unknown: [...new Set(reasons)] });

/* ------------------------------------------------------------------ syntax */

const COMPILE = 'ARGV.each { |f| e = nil; begin; RubyVM::InstructionSequence.compile_file(f); rescue SyntaxError => e; end; puts JSON.generate([RUBY_VERSION, f, e && e.message.dup.force_encoding("UTF-8").scrub]) }';

/** The version the project asks for, as [major, minor], from .ruby-version or .tool-versions; or null. */
function wantedRuby(dir) {
  for (const folder of upwards(dir)) {
    const own = /^\s*(?:ruby-)?(\d+)\.(\d+)/.exec(readText(path.join(folder, '.ruby-version')).text ?? '');
    const tools = /^ruby\s+(\d+)\.(\d+)/m.exec(readText(path.join(folder, '.tool-versions')).text ?? '');
    if (own ?? tools) return (own ?? tools).slice(1, 3).join('.');
  }
  return null;
}

/** The first line says where; what is wrong follows a caret, or the place in an older Ruby. */
function syntaxFinding(file, message, version) {
  const line = /:(\d+): /.exec(message)?.[1];
  const what = /\^[~^]* (.+)/.exec(message)?.[1] ?? /:\d+: (?!syntax errors? found)(.+)/.exec(message)?.[1] ?? message.split('\n')[0];
  return { file: relative(file), ...(line ? { line: Number(line) } : {}), text: `Ruby ${version} cannot read it: ${what}` };
}

function syntax(dir) {
  const ruby = onPath('ruby');
  if (!ruby) return unknown(notOnPath('ruby'));
  const { files, problems } = filesNamed(dir, (name) => RUBY_FILE.test(name), (name) => NOT_OURS.has(name));
  if (!files.length) return unknown('there is no Ruby file to read', ...problems);
  const wanted = wantedRuby(dir);
  const names = files.map(shownFrom(dir));
  const findings = [];
  for (let i = 0; i < names.length; i += BATCH) {
    const batch = names.slice(i, i + BATCH);
    const result = start(ruby, ['--disable=gems', '-W0', '-rjson', '-e', COMPILE, '--', ...batch]);
    if (result.problem) return answer(findings, [...problems, `ruby: ${result.problem}`]);
    const said = result.stdout.split(/\r?\n/).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }).filter((x) => Array.isArray(x) && x.length === 3);
    if (result.code !== 0 || said.length !== batch.length) return answer(findings, [...problems, `ruby answered for ${said.length} files of ${batch.length} (${reasonOf(result)})`]);
    const version = said[0][0];
    if (wanted && !version.startsWith(`${wanted}.`)) return unknown(`the project asks for Ruby ${wanted} and Ruby ${version} is on PATH: what it cannot read says nothing about the project`);
    findings.push(...said.filter(([, , message]) => message).map(([, file, message]) => syntaxFinding(file, message, version)));
  }
  return answer(findings, problems);
}

/* ------------------------------------------------------------------ Bundler */

/** What to start a gem of the bundle with: { args(gem, args), env }, or { why }. Bundler runs the Gemfile, which is a program. */
function bundled(dir, gem) {
  const folder = upwards(dir).find((d) => ['Gemfile', 'gems.rb'].some((name) => fs.existsSync(path.join(d, name))));
  if (!folder) return { why: `there is no Gemfile, so it is not known which ${gem} this project uses` };
  const lock = ['Gemfile.lock', 'gems.locked'].map((name) => readText(path.join(folder, name)).text).find(Boolean);
  if (!lock) return { why: 'there is no Gemfile.lock: install the gems of the project, then run this again' };
  if (!new RegExp(`^ {4}${gem} \\(`, 'm').test(lock)) return { why: `${gem} is not in Gemfile.lock: add it to the Gemfile` };
  const config = readText(path.join(folder, '.bundle', 'config')).text ?? '';
  const setting = /^BUNDLE_(?:AUTO_INSTALL: *(?![ "']*false)|FROZEN: *["']?false).*$/m.exec(config)?.[0];
  if (setting) return { why: `.bundle/config sets ${setting.split(':')[0]}, with which Bundler could install a gem or write Gemfile.lock` };
  const bundle = onPath('bundle');
  return bundle ? { bundle } : { why: notOnPath('bundle') };
}

const runGem = (bundle, args) => start(bundle, ['exec', ...args], { env: { BUNDLE_AUTO_INSTALL: 'false', BUNDLE_FROZEN: 'true' } });

/* ------------------------------------------------------------------ RuboCop */

/** The options that change neither what is written nor what is reported. */
const HARMLESS = new Set(['-P', '--parallel', '--no-parallel', '-D', '--display-cop-names', '--no-display-cop-names', '-E', '--extra-details', '-S', '--display-style-guide', '--color', '--no-color', '--display-time', '--force-exclusion']);

const optionsIn = (text) => text.split(/\s+/).filter(Boolean).filter((word) => !HARMLESS.has(word));

/** Why RuboCop must not start with what these files say. */
function rubocopSettings(dir) {
  const shown = shownFrom(dir);
  const reasons = [];
  const own = path.join(dir, '.rubocop');
  const options = fs.existsSync(own) && !fs.statSync(own).isDirectory() ? optionsIn(readText(own).text ?? '?') : [];
  if (options.length) reasons.push(`.rubocop gives RuboCop the option ${options[0]}, which could change files or what is reported`);
  const environment = optionsIn(process.env.RUBOCOP_OPTS ?? '');
  if (environment.length) reasons.push(`RUBOCOP_OPTS gives RuboCop the option ${environment[0]}, which could change files or what is reported`);
  const { files, problems } = filesNamed(dir, (name) => name === '.rubocop.yml', (name) => NOT_OURS.has(name));
  const queue = [...files.map((file) => [file]), ...upwards(dir).slice(1).map((d) => [path.join(d, '.rubocop.yml')])];
  const seen = new Set();
  while (queue.length && seen.size < MAX_CONFIGS) {
    const [file, namedBy] = queue.shift();
    if (seen.has(file)) continue;
    seen.add(file);
    const { text, missing, problem } = readText(file);
    if (missing) { if (namedBy) reasons.push(`${namedBy} takes its settings from ${shown(file)}, which is not there`); continue; }
    if (text === undefined) { reasons.push(`${shown(file)}: ${problem}`); continue; }
    const form = text.includes('<%') ? 'it holds ERB, which RuboCop runs first' : unreadable(text);
    if (form) { reasons.push(`${shown(file)} cannot be read here: ${form}`); continue; }
    const inherit = block(linesOf(text), 'inherit_from', true);
    const named = inherit ? items(inherit) : [];
    if (!named || named.some((value) => /[*{[?\\]/.test(value))) reasons.push(`${shown(file)}: inherit_from has a form this check does not read`);
    else if (named.some((value) => /^https?:/i.test(value))) reasons.push(`${shown(file)} takes its settings from an address, which uses the network`);
    else queue.push(...named.map((value) => [path.resolve(path.dirname(file), value), shown(file)]));
  }
  if (queue.length) reasons.push(`more than ${MAX_CONFIGS} configurations`);
  return [...reasons, ...problems];
}

const COP_SEVERITY = { fatal: 'high', error: 'high', warning: 'medium' };

function rubocop(dir) {
  const refused = rubocopSettings(dir);
  if (refused.length) return unknown(...refused.map((why) => `RuboCop was not started: ${why}`));
  const { why, bundle } = bundled(dir, 'rubocop');
  if (why) return unknown(why);
  const result = runGem(bundle, ['rubocop', '--format', 'json', '--cache', 'false', '--no-server']);
  if (result.problem) return unknown(`RuboCop: ${result.problem}`);
  const doc = reportIn(result.stdout, (d) => d.summary && Array.isArray(d.files));
  if (!doc || ![0, 1].includes(result.code)) return unknown(`RuboCop could not do its work (${reasonOf(result)})`);
  const { target_file_count: target, inspected_file_count: read, offense_count: counted, error_count: failed = 0 } = doc.summary;
  if (!read) return unknown('RuboCop inspected no file: its configuration leaves none');
  const findings = doc.files.flatMap((f) => f.offenses.map((o) => ({ file: relative(f.path), line: o.location.start_line ?? o.location.line, text: o.message.split(/\r?\n/)[0], code: o.cop_name, severity: COP_SEVERITY[o.severity] ?? 'low' })));
  const reasons = [];
  if (read !== target) reasons.push(`RuboCop inspected ${read} files of ${target}`);
  if (findings.length !== counted) reasons.push(`RuboCop counted ${counted} and ${findings.length} could be read`);
  if (failed || /An error occurred while/.test(result.stderr)) reasons.push('a cop of RuboCop crashed, so its answer is not whole');
  if (result.code === 1 && !findings.length && !reasons.length) reasons.push('RuboCop reported a problem and named none');
  return answer(findings, reasons);
}

/* ----------------------------------------------------------------- Brakeman */

const CONFIDENCE = { High: 'high', Medium: 'medium', Weak: 'low' };

function brakemanSettings(dir) {
  const { text, missing, problem } = readText(path.join(dir, 'config', 'brakeman.yml'));
  if (missing) return null;
  const form = text === undefined ? problem : unreadable(text);
  if (form) return `config/brakeman.yml cannot be read here: ${form}`;
  const lines = linesOf(text);
  return [':output_files', 'output_files'].some((key) => block(lines, key, true)) ? 'config/brakeman.yml sets output_files, which writes files' : null;
}

function brakeman(dir) {
  if (!fs.existsSync(path.join(dir, 'config', 'application.rb'))) return unknown('config/application.rb is not in this folder: run the pack in the folder of the Rails application, with --at');
  const refused = brakemanSettings(dir);
  if (refused) return unknown(`Brakeman was not started: ${refused}`);
  const { why, bundle } = bundled(dir, 'brakeman');
  if (why) return unknown(why);
  const result = runGem(bundle, ['brakeman', '--quiet', '--no-pager', '--format', 'json']);
  if (result.problem) return unknown(`Brakeman: ${result.problem}`);
  let doc = null;
  try { doc = JSON.parse(result.stdout.slice(result.stdout.indexOf('{\n'))); } catch { /* said below */ }
  if (!doc?.scan_info || !Array.isArray(doc.warnings)) return unknown(`Brakeman could not do its work (${reasonOf(result)})`);
  const { number_of_controllers: controllers, number_of_models: models, number_of_templates: templates, security_warnings: counted } = doc.scan_info;
  const findings = doc.warnings.map((w) => ({ file: relative(w.file), ...(w.line ? { line: w.line } : {}), text: w.message.split(/\r?\n/)[0], code: w.check_name, severity: CONFIDENCE[w.confidence] ?? 'medium' }));
  const reasons = (doc.errors ?? []).map((e) => `Brakeman could not read a part: ${String(e.error).split(/\r?\n/)[0].slice(0, 200)}`);
  if (!(controllers + models + templates > 0)) reasons.push('Brakeman read no controller, model or template');
  if (counted !== findings.length) reasons.push(`Brakeman counted ${counted} and ${findings.length} could be read`);
  if (![0, 3].includes(result.code) && !reasons.length) reasons.push(`Brakeman could not do its work (${reasonOf(result)})`);
  return answer(findings, reasons);
}

run({ syntax, rubocop, brakeman });
