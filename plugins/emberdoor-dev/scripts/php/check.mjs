/**
 * The checks of the PHP pack that start a tool. Node standard library only.
 *
 *   check.mjs syntax    php -l on every .php and .phtml file outside vendor. It compiles a file and runs none.
 *   check.mjs phpstan   the PHPStan that Composer installed, with the configuration of the project.
 *
 * Observed with PHP 8.6.1 and PHPStan 2.4.1. php -l takes several files only in newer versions of PHP, an older one reads
 * the first and says nothing: the files it names are counted, and the rest are asked for one by one. PHPStan prints
 * its JSON after whatever a bootstrap file prints, exits 1 for a finding and for a wrong configuration alike, and
 * says "incomplete" on the other stream.
 */

import fs from 'node:fs';
import path from 'node:path';

import { found, nothing, run, unknown } from '../shared/answer.mjs';
import { filesNamed, upwards } from '../shared/settings.mjs';
import { inTemp, notOnPath, onPath, reasonOf, relative, start } from '../shared/tool.mjs';
import { readJson } from '../node-typescript/project.mjs';

const BATCH = 100;
const LINT = ['-d', 'display_errors=1', '-d', 'log_errors=0', '-d', 'html_errors=0', '-d', 'error_reporting=32767', '-l'];
const DIAGNOSTIC = /^(?:PHP )?(Parse error|Fatal error|Warning|Deprecated|Notice): +(.+) in (.+) on line (\d+)$/;
const NOT_OURS = new Set(['vendor', 'node_modules']);

/* ------------------------------------------------------------------ syntax */

/** One run: how many files it judged, and what it said of them. */
function lint(php, files) {
  const result = start(php, [...LINT, ...files]);
  if (result.problem) return result;
  const lines = result.stdout.split(/\r?\n/);
  const judged = lines.filter((l) => /^(?:No syntax errors detected in|Errors parsing) /.test(l)).length;
  const findings = lines.map((l) => DIAGNOSTIC.exec(l)).filter(Boolean)
    .map(([, kind, text, file, line]) => ({ file: relative(file), line: Number(line), text: `${kind}: ${text}`, severity: /error/.test(kind) ? 'high' : 'low' }));
  const broken = lines.filter((l) => l.startsWith('Errors parsing ')).length;
  if (findings.filter((f) => f.severity === 'high').length < broken) return { problem: `php -l found ${broken} files with an error and not every message could be read` };
  return { judged, findings, result };
}

function syntax(dir) {
  const php = onPath('php');
  if (!php) return unknown(notOnPath('php'));
  const { files, problems } = filesNamed(dir, (name) => /\.(?:php|phtml)$/.test(name), (name) => NOT_OURS.has(name));
  if (!files.length) return unknown('there is no PHP file to read', ...problems);
  const names = files.map((f) => path.relative(dir, f));
  const findings = [];
  const reasons = [...problems];
  const read = (batch) => {
    const one = lint(php, batch);
    if (one.problem) return reasons.push(`php -l: ${one.problem}`);
    if (one.judged === batch.length) return findings.push(...one.findings);
    if (batch.length === 1) return reasons.push(`php -l gave no answer for ${batch[0]} (${reasonOf(one.result)})`);
    return batch.forEach((name) => read([name]));
  };
  for (let i = 0; i < names.length && !reasons.length; i += BATCH) read(names.slice(i, i + BATCH));
  return { findings, unknown: [...new Set(reasons)] };
}

/* ----------------------------------------------------------------- PHPStan */

/** vendor/bin/phpstan here or above, where composer.json says the folder is. */
function installed(dir) {
  for (const folder of upwards(dir)) {
    const config = readJson(path.join(folder, 'composer.json')).doc?.config ?? {};
    const vendor = typeof config['vendor-dir'] === 'string' ? config['vendor-dir'] : 'vendor';
    const bin = typeof config['bin-dir'] === 'string' ? config['bin-dir'].replace('{$vendor-dir}', vendor) : `${vendor}/bin`;
    const file = path.resolve(folder, bin, 'phpstan');
    if (fs.existsSync(file)) return file;
  }
  return null;
}

/** The report: the last line that is a JSON object with totals. */
function report(stdout) {
  for (const line of stdout.split(/\r?\n/).reverse()) {
    try { const doc = JSON.parse(line); if (doc?.totals && doc.files) return doc; } catch { /* a line of a bootstrap file */ }
  }
  return null;
}

/** A message in a trait names the class too: `T.php (in context of class A)`. */
const plainFile = (name) => relative(name.replace(/ \(in context of .+\)$/, ''));

function phpstan(dir) {
  const php = onPath('php');
  if (!php) return unknown(notOnPath('php'));
  const program = installed(dir);
  if (!program) return unknown('PHPStan is not in vendor/bin: install the packages of the project, then run this again');
  const result = inTemp((temp) => start(php, [program, 'analyse', '--no-progress', '--no-ansi', '--error-format=json'], { env: { TMPDIR: temp, TMP: temp, TEMP: temp } }));
  if (result.problem) return unknown(`PHPStan: ${result.problem}`);
  if (/No files found/i.test(`${result.stderr}${result.stdout}`)) return unknown('PHPStan found no file to analyse: its paths and excludePaths leave none');
  const doc = report(result.stdout);
  if (!doc || ![0, 1].includes(result.code)) return unknown(`PHPStan could not do its work (${reasonOf(result)})`);
  const findings = Object.entries(doc.files).flatMap(([file, { messages }]) => messages.map((m) => ({
    file: plainFile(file), ...(m.line ? { line: m.line } : {}), text: m.message.split(/\r?\n/)[0],
    ...(m.identifier ? { code: m.identifier } : {}), severity: m.identifier === 'phpstan.parse' ? 'high' : 'medium',
  })));
  const reasons = (Array.isArray(doc.errors) ? doc.errors : []).map((e) => `PHPStan stopped: ${String(e).split(/\r?\n/)[0]}`);
  if (/incomplete/i.test(result.stderr)) reasons.push('PHPStan says that its result is incomplete');
  if (findings.length !== doc.totals.file_errors) reasons.push(`PHPStan counted ${doc.totals.file_errors} and ${findings.length} could be read`);
  if (result.code === 1 && !findings.length && !reasons.length) reasons.push('PHPStan reported a problem and named none');
  return reasons.length ? { findings, unknown: reasons } : findings.length ? found(...findings) : nothing;
}

run({ syntax, phpstan });
