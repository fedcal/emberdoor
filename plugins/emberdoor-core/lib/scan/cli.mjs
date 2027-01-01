/** The `emberdoor scan` command: arguments, output and exit code. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { scan } from './engine.mjs';
import { loadCatalogue, PRESETS } from './catalogue.mjs';
import { writeBaseline } from './decisions.mjs';
import { toSarif } from './sarif.mjs';
import { toText } from './format.mjs';
import { toReview, toCheckResult } from './contracts.mjs';
import { SEVERITIES } from './limits.mjs';
import { safe } from './safe-text.mjs';
import { isDay } from '../plain-values.mjs';
import { stateFiles } from '../state-folders.mjs';

export const USAGE = `usage: emberdoor scan [--path <dir>] [--scope user|project|all] [--format text|json|sarif] [--json]
       [--fail-on ${SEVERITIES.join('|')}] [--fail-on-templates] [--rules ${PRESETS.join('|')}]
       [--config <file>] [--baseline <file>] [--no-baseline] [--write-baseline] [--suppressions <file>]
       [--out <file>] [--review <file>] [--check-result <file>] [--today YYYY-MM-DD] | --list-rules [--json]
exit 0 no known pattern found (not a statement that the tree is safe), 1 a finding at or above the
threshold, 2 could not measure`;

const VALUES = {
  '--path': 'target', '--scope': 'scope', '--format': 'format', '--fail-on': 'failOn', '--rules': 'preset', '--config': 'configFile',
  '--baseline': 'baselineFile', '--suppressions': 'suppressionsFile', '--out': 'out', '--review': 'review', '--check-result': 'checkResult', '--today': 'today',
};
const FLAGS = { '--fail-on-templates': 'failOnTemplates', '--no-baseline': 'noBaseline', '--write-baseline': 'write', '--list-rules': 'listRules', '--json': 'json', '--help': 'help' };
const ALLOWED = { scope: ['user', 'project', 'all'], format: ['text', 'json', 'sarif'], failOn: SEVERITIES, preset: PRESETS };

function parse(args) {
  const o = {};
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (FLAGS[a]) o[FLAGS[a]] = true;
    else if (VALUES[a] && args[i + 1] !== undefined && !args[i + 1].startsWith('--')) o[VALUES[a]] = args[++i];
    else return { error: VALUES[a] ? `${a} takes a value` : `unknown option ${safe(a, 60)}` };
  }
  for (const [key, allowed] of Object.entries(ALLOWED)) {
    if (o[key] !== undefined && !allowed.includes(o[key])) return { error: `${key} is one of ${allowed.join(', ')}` };
  }
  if (o.today !== undefined && !isDay(o.today)) return { error: `--today takes a day of the calendar, YYYY-MM-DD, not ${safe(o.today, 60)}` };
  if (o.target !== undefined && o.scope !== undefined) return { error: '--path reads one directory; it takes no --scope' };
  if (o.target !== undefined && !(fs.existsSync(o.target) && fs.statSync(o.target).isDirectory())) return { error: '--path takes an existing directory' };
  if (o.write && o.target !== undefined && o.baselineFile === undefined) return { error: '--write-baseline with --path needs --baseline <file>' };
  return { o };
}

function listRules(json) {
  const rules = loadCatalogue();
  if (json) return `${JSON.stringify({ count: rules.length, rules }, null, 2)}\n`;
  const rows = rules.map((r) => `  ${r.id.padEnd(26)} ${r.severity.padEnd(8)} ${r.surface}${r.heuristic ? '  (heuristic)' : ''}`);
  return `${rules.length} rules\n${rows.join('\n')}\n`;
}

const writeJson = (file, value) => fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

/** Returns the exit code. A failure of the scanner is "could not measure", never "findings". */
export function scanCommand(args, options) {
  try {
    return command(args, options);
  } catch (e) {
    console.error(`emberdoor scan could not finish (${safe(e?.code ?? e?.name ?? 'error', 60)}); nothing was established`);
    return 2;
  }
}

function command(args, { root, home = os.homedir() }) {
  const startedAt = new Date();
  const { o, error } = parse(args);
  if (error) { console.error(`${error}\n${USAGE}`); return 2; }
  if (o.help) { console.log(USAGE); return 0; }
  if (o.listRules) { process.stdout.write(listRules(o.json)); return 0; }
  const resolve = (f) => (f === undefined ? undefined : path.resolve(f));
  const report = scan({
    ...o, root, home,
    target: resolve(o.target), configFile: resolve(o.configFile), suppressionsFile: resolve(o.suppressionsFile),
    baselineFile: o.write ? undefined : resolve(o.baselineFile), noBaseline: o.noBaseline || o.write,
  });
  if (o.write && report.rules) {
    const file = resolve(o.baselineFile) ?? stateFiles(root, 'scan-baseline.json')[0];
    const shown = o.baselineFile ?? `${path.basename(path.dirname(file))}/${path.basename(file)}`;
    const n = writeBaseline(file, report.findings.filter((f) => f.ruleId !== 'secret-literal'), report.today);
    console.log(`baseline written to ${safe(shown, 300)}: ${n} finding(s). Credential findings are never baselined.`);
    console.log('It is applied only when named: pass --baseline <file> on later runs.');
    return report.couldNotMeasure.length ? 2 : 0;
  }
  const format = o.format ?? (o.json ? 'json' : 'text');
  const output = format === 'text' ? toText(report) : `${JSON.stringify(format === 'sarif' ? toSarif(report) : report, null, 2)}\n`;
  if (o.out) fs.writeFileSync(path.resolve(o.out), output); else process.stdout.write(output);
  if (o.review) writeJson(path.resolve(o.review), toReview(report));
  if (o.checkResult) writeJson(path.resolve(o.checkResult), toCheckResult(report, { argv: args, startedAt, finishedAt: new Date() }));
  return report.exitCode;
}
