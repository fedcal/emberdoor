// K-I5 (deployment target) and K-I6 (the Xcode a lane is built with).
import { defect, note, review, unmeasured } from './report.mjs';
import { inForce, RULES } from './cli.mjs';
import { readText } from './files.mjs';

const STORE_LANE = /altool|upload_to_app_store|upload_to_testflight|\bpilot\b|\bdeliver\b|testflight|app[-_ ]?store|exportArchive|fastlane\s+(ios\s+)?(release|beta)/i;
const DECLARATIONS = [/\bxcode-version\s*:\s*([^\n#]+)/g, /\/Applications\/Xcode[_-]([^/\s'"]+?)\.app/g];

const olderThan = (a, b) => {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  return x[0] !== y[0] ? x[0] < y[0] : (x[1] ?? 0) < (y[1] ?? 0);
};

export function checkDeploymentTarget(report, projects, on) {
  if (!projects.length) return void unmeasured(report, 'K-I5', 'project', 'there is no project.pbxproj to read the deployment target from');
  const row = inForce(RULES.iosMinimum.levels, on);
  if (!row) return void note(report, `K-I5 no minimum deployment target is recorded for ${on}`);
  for (const { file, text } of projects) {
    const values = new Set([...text.matchAll(/IPHONEOS_DEPLOYMENT_TARGET\s*=\s*([^;\n]+);/g)].map((m) => m[1].trim().replace(/^"(.*)"$/, '$1')));
    if (!values.size) unmeasured(report, 'K-I5', file, 'IPHONEOS_DEPLOYMENT_TARGET is not written here (a configuration file may set it)');
    for (const value of values) {
      if (!/^\d+(\.\d+)*$/.test(value)) unmeasured(report, 'K-I5', file, `IPHONEOS_DEPLOYMENT_TARGET is "${value}"`);
      else if (olderThan(value, row.ios)) defect(report, 'K-I5', file, `deployment target ${value} is below ${row.ios}, required for uploads since ${row.from} (read ${RULES.iosMinimum.checkedOn})`);
    }
  }
}

function declarationsIn(report, root, file) {
  const text = readText(report, 'K-I6', root, file);
  if (text === null) return [];
  if (file.endsWith('.xcode-version')) return [{ file, raw: text.trim(), store: true }];
  const code = text.replace(/(^|\s)#[^\n]*/g, '$1');
  const store = STORE_LANE.test(code);
  return DECLARATIONS.flatMap((re) => [...code.matchAll(re)].map((m) => ({ file, raw: m[1].trim(), store })));
}

export function checkXcodeVersion(report, root, files, on) {
  const row = inForce(RULES.xcodeFloor.levels, on);
  if (!row) return void unmeasured(report, 'K-I6', 'data/rules.json', `no Xcode floor is recorded for ${on}`);
  const sources = files.filter((f) => /(^|\/)\.xcode-version$/.test(f) || /^\.github\/workflows\/[^/]+\.ya?ml$/.test(f));
  const found = sources.flatMap((f) => declarationsIn(report, root, f));
  if (!found.length) return void unmeasured(report, 'K-I6', 'project', 'no Xcode version is declared: the runner or the machine chooses it');
  for (const { file, raw, store } of found) {
    // A list, as in a matrix, is read value by value.
    for (const value of raw.replace(/^\[(.*)\]$/, '$1').split(',').map((v) => v.trim().replace(/^['"](.*)['"]$/, '$1'))) {
      const major = /^(\d+)([._]\d+)*(\.x)?$/.exec(value)?.[1];
      if (major === undefined) unmeasured(report, 'K-I6', file, `the Xcode version "${value}" is not a number`);
      else if (Number(major) < row.xcode) {
        const why = `Xcode ${value} is below ${row.xcode}, required for uploads since ${row.from} (read ${RULES.xcodeFloor.checkedOn})`;
        if (store) defect(report, 'K-I6', file, why);
        else review(report, 'K-I6', file, `${why}; this file shows no upload step`);
      }
    }
  }
}
