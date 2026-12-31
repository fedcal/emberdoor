// K-R1 to K-R3: the New Architecture opt-out and native dependencies without codegenConfig.
import fs from 'node:fs';
import path from 'node:path';
import { defect, note, review, unmeasured } from './report.mjs';
import { RULES } from './cli.mjs';
import { readText } from './files.mjs';

const NPM_NAME = /^(@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/i;

const inDir = (dir, name) => (dir === '.' ? name : `${dir}/${name}`);

function json(report, row, root, file) {
  const text = readText(report, row, root, file);
  if (text === null) return null;
  try {
    return JSON.parse(text);
  } catch {
    return void unmeasured(report, row, file, 'could not be read: not valid JSON') ?? null;
  }
}

/** The package.json files that depend on react-native. */
export function reactNativeApps(report, root, files) {
  return files.filter((f) => /(^|\/)package\.json$/.test(f))
    .map((file) => ({ file, dir: path.posix.dirname(file), manifest: json(report, 'K-R1', root, file) }))
    .filter((a) => a.manifest?.dependencies?.['react-native'] !== undefined);
}

/** A package read from node_modules of the app folder or a folder above it, inside the project. */
function installed(root, dir, name) {
  for (let at = dir; ; at = path.posix.dirname(at)) {
    const folder = path.join(root, at, 'node_modules', name);
    try {
      return { folder, manifest: JSON.parse(fs.readFileSync(path.join(folder, 'package.json'), 'utf8')) };
    } catch { /* look higher */ }
    if (at === '.') return null;
  }
}

/** [major, minor] of the React Native in use; null when nothing says it. */
function version(root, app) {
  const written = installed(root, app.dir, 'react-native')?.manifest.version ?? app.manifest.dependencies['react-native'];
  const m = /^[~^=v]?\s*(\d+)\.(\d+)(\.(\d+|x))?(-[\w.]+)?$/.exec(String(written).trim());
  return m ? [Number(m[1]), Number(m[2])] : null;
}

function optOut(report, root, app, row, file, found) {
  if (!found) return;
  const v = version(root, app);
  if (!v) return void unmeasured(report, row, file, 'the New Architecture is switched off and the React Native version cannot be resolved');
  const [major, minor] = RULES.reactNative.optOutIgnoredFrom.split('.').map(Number);
  if (v[0] > major || (v[0] === major && v[1] >= minor)) defect(report, row, file, `the opt-out from the New Architecture is ignored from React Native ${RULES.reactNative.optOutIgnoredFrom} (read ${RULES.reactNative.checkedOn}): this is ${v.join('.')}`);
  else review(report, row, file, `the New Architecture is switched off on React Native ${v.join('.')}: from ${RULES.reactNative.optOutIgnoredFrom} this is ignored`);
}

function checkOptOut(report, root, files, app) {
  const at = (name) => inDir(app.dir, name);
  const read = (row, name) => (files.includes(at(name)) ? readText(report, row, root, at(name)) : null);
  const native = files.some((f) => f.startsWith(at('android/')) || f.startsWith(at('ios/')));
  if (!native && app.manifest.dependencies.expo !== undefined) {
    for (const name of ['app.config.js', 'app.config.ts'].filter((n) => files.includes(at(n)))) {
      unmeasured(report, 'K-R1', at(name), 'the configuration is a program: it is not run, so the opt-out cannot be read');
    }
    const config = files.includes(at('app.json')) ? json(report, 'K-R1', root, at('app.json')) : null;
    optOut(report, root, app, 'K-R1', at('app.json'), config?.expo?.newArchEnabled === false);
    return;
  }
  const properties = read('K-R1', 'android/gradle.properties');
  optOut(report, root, app, 'K-R1', at('android/gradle.properties'), /^[ \t]*newArchEnabled[ \t]*[=:][ \t]*false[ \t]*$/m.test(properties ?? ''));
  const podfile = (read('K-R2', 'ios/Podfile') ?? '').replace(/^[ \t]*#.*$/gm, '');
  optOut(report, root, app, 'K-R2', at('ios/Podfile'), /RCT_NEW_ARCH_ENABLED['"]?\]?\s*=\s*['"]0['"]/.test(podfile));
}

const hasNativeCode = (folder) => {
  try {
    return fs.readdirSync(folder).some((n) => n === 'android' || n === 'ios' || n.endsWith('.podspec'));
  } catch { return false; }
};

function checkNativeModules(report, root, app) {
  report.heuristic = true;
  if (!installed(root, app.dir, 'react-native')) return void unmeasured(report, 'K-R3', app.file, 'node_modules is absent: what the dependencies contain cannot be read');
  for (const name of Object.keys(app.manifest.dependencies).filter((n) => n !== 'react-native')) {
    const found = NPM_NAME.test(name) ? installed(root, app.dir, name) : null;
    if (!found) unmeasured(report, 'K-R3', app.file, `${name} is a dependency and is not installed`);
    else if (hasNativeCode(found.folder) && !found.manifest.codegenConfig) review(report, 'K-R3', app.file, `${name} has native code and no codegenConfig: it may rely on the interop layer`);
  }
  note(report, 'K-R3 is a heuristic over direct dependencies, not a statement by their authors');
}

export function checkReactNative(report, root, files, apps) {
  for (const app of apps) {
    checkOptOut(report, root, files, app);
    checkNativeModules(report, root, app);
  }
}
