// K-A1: the target API level of each application module, from Gradle or the source manifest,
// compared with the dated table. An expression that is not resolved is "could not measure".
import path from 'node:path';
import { defect, note, unmeasured } from './report.mjs';
import { inForce, RULES } from './cli.mjs';
import { readText, stripComments } from './files.mjs';

const APPLICATION = /com\.android\.application|applicationId\b|alias\(\s*libs\.plugins\.[\w.]*application/;
const TARGET = /(?<![\w.])targetSdk(?:Version)?(?![\w])\s*(?:=\s*|\(\s*|[ \t]+)([^\n;{}]+)/g;

function catalogue(report, root, files) {
  const name = files.find((f) => /(^|\/)gradle\/libs\.versions\.toml$/.test(f));
  const text = name ? readText(report, 'K-A1', root, name) : null;
  const versions = new Map();
  let section = '';
  for (const line of (text ?? '').split('\n')) {
    const head = /^\s*\[([^\]]+)\]/.exec(line);
    if (head) section = head[1].trim();
    const entry = section === 'versions' && /^\s*([\w-]+)\s*=\s*["'](\d+)["']\s*(?:#.*)?$/.exec(line);
    if (entry) versions.set(entry[1].replace(/[-_]/g, '.'), Number(entry[2]));
  }
  return versions;
}

/** A number, or null when the value is an expression this cannot resolve. */
function resolve(value, versions) {
  let plain = value.trim();
  // The closing bracket of `targetSdkVersion(34)` belongs to the call, not to the value.
  while (plain.endsWith(')') && plain.split(')').length > plain.split('(').length) plain = plain.slice(0, -1).trim();
  if (/^\d{1,4}$/.test(plain)) return Number(plain);
  const ref = /^libs\.versions\.([\w.]+?)(?:\.get\(\))?(?:\.toInt(?:\(\))?)?(?:\s+as\s+\w+)?$/.exec(plain);
  return ref ? versions.get(ref[1].replace(/[-_]/g, '.')) ?? null : null;
}

/** The application modules: { where, dir, values: [number|null] }. */
export function applicationModules(report, root, files) {
  const versions = catalogue(report, root, files);
  const modules = [];
  for (const file of files.filter((f) => /(^|\/)build\.gradle(\.kts)?$/.test(f))) {
    const text = readText(report, 'K-A1', root, file);
    if (text === null) continue;
    const code = stripComments(text).replace(/^.*\bapply\s+false\b.*$/gm, '');
    if (!APPLICATION.test(code)) continue;
    const found = [...code.matchAll(TARGET)].map((m) => ({ raw: m[1].trim(), level: resolve(m[1], versions) }));
    modules.push({ where: file, dir: path.posix.dirname(file) === '.' ? '' : `${path.posix.dirname(file)}/`, found });
  }
  return modules;
}

function judge(report, where, level, form, row) {
  const need = row[form];
  if (level < need) defect(report, 'K-A1', where, `target API ${level} is below ${need}, required for ${form} since ${row.from} (${RULES.playTargetApi.source}, read ${RULES.playTargetApi.checkedOn})`);
}

/** `manifests` are the parsed main manifests. Returns the lowest known target, or null. */
export function checkTargetSdk(report, root, files, manifests, on) {
  const row = inForce(RULES.playTargetApi.levels, on);
  if (!row) unmeasured(report, 'K-A1', 'data/rules.json', `no Play target level is recorded for ${on}`);
  const known = [];
  const modules = applicationModules(report, root, files);
  const targets = modules.length ? modules : manifests.filter((m) => m.main).map((m) => ({ where: m.file, dir: m.file.replace(/(src\/[^/]+\/)?AndroidManifest\.xml$/, ''), found: [] }));
  for (const module of targets) {
    const own = manifests.filter((m) => m.main && m.file.startsWith(module.dir));
    const form = own.map((m) => m.form).find((f) => f !== 'phone') ?? 'phone';
    let values = module.found;
    if (!values.length) values = own.flatMap((m) => (m.targetSdk === undefined ? [] : [{ raw: m.targetSdk, level: /^\d{1,4}$/.test(m.targetSdk) ? Number(m.targetSdk) : null }]));
    // Gradle is read by pattern and not evaluated: a level taken from it is never a pass.
    if (module.found.length) report.heuristic = true;
    if (!values.length) unmeasured(report, 'K-A1', module.where, 'no target API level is written here (a convention plugin or a default may set it)');
    for (const { raw, level } of values) {
      if (level === null) unmeasured(report, 'K-A1', module.where, `target API is the expression "${raw}", which is not resolved from repository files`);
      else {
        known.push(level);
        if (row) judge(report, module.where, level, form, row);
      }
    }
  }
  note(report, 'K-A1 read the repository files only (Tier 0): what the live Play tracks report was not compared. Gradle files are read by pattern, not evaluated');
  return known.length ? Math.min(...known) : null;
}
