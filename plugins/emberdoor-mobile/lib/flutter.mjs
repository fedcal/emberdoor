// K-F1 to K-F5: pubspec.yaml, the Gradle versionCode and pubspec.lock. The pubspec is read line by
// line; a section written with anchors, aliases or flow maps is "could not measure".
import path from 'node:path';
import { defect, note, review, unmeasured } from './report.mjs';
import { RULES } from './cli.mjs';
import { readText, stripComments } from './files.mjs';
import { runGit } from './safe-git.mjs';

/** { key: { value, children: {name: value}, odd } } for the top level and one level under it. */
export function readPubspec(text) {
  const out = {};
  let top = null;
  let depth = null;
  for (const line of text.split('\n').map((l) => l.replace(/(^|\s)#.*$/, '$1').trimEnd()).filter(Boolean)) {
    const [, indent, key, value = ''] = /^(\s*)([^\s:'"][^:]*|'[^']*'|"[^"]*")\s*:(?:\s+(.*))?$/.exec(line) ?? [];
    const odd = /(^|\s)[&*][\w-]+|^\{|^<</.test(value) || /^\s*<</.test(line);
    if (/^\S/.test(line)) {
      top = key === undefined ? null : key;
      depth = null;
      if (top) out[top] = { value: value.replace(/^(['"])(.*)\1$/, '$2'), children: {}, odd };
    } else if (top) {
      depth ??= line.length - line.trimStart().length;
      if (odd) out[top].odd = true;
      if (key !== undefined && indent.length === depth) out[top].children[key] = value.replace(/^(['"])(.*)\1$/, '$2');
    }
  }
  return out;
}

function checkEnvironment(report, file, spec) {
  const environment = spec.environment;
  if (environment?.odd) return void unmeasured(report, 'K-F1', file, 'the environment section uses anchors or a flow map: it was not read');
  const { sdk, flutter } = environment?.children ?? {};
  if (!sdk) return void defect(report, 'K-F1', file, 'environment has no sdk constraint: pub treats this as an error');
  if (!flutter || !/<|\^/.test(flutter)) return;
  const lower = /^\s*(?:\^|>=)?\s*(\d+)\.(\d+)/.exec(sdk);
  const [major, minor] = RULES.dart.flutterUpperBoundEnforcedFrom.split('.').map(Number);
  if (!lower) unmeasured(report, 'K-F2', file, `the sdk constraint "${sdk}" has no lower bound to take the language version from`);
  else if (Number(lower[1]) < major || (Number(lower[1]) === major && Number(lower[2]) < minor)) review(report, 'K-F2', file, `the flutter upper bound is not enforced below language version ${RULES.dart.flutterUpperBoundEnforcedFrom}`);
  else note(report, `K-F2 ${file}: the flutter upper bound is enforced for a root package from language version ${RULES.dart.flutterUpperBoundEnforcedFrom}`);
}

function checkVersionCode(report, root, files, file, dir, spec) {
  if (!spec.version) return;
  for (const name of ['android/app/build.gradle.kts', 'android/app/build.gradle'].map((n) => `${dir}${n}`).filter((n) => files.includes(n))) {
    const written = /(?<![\w.])versionCode\s*(?:=\s*|\(\s*|[ \t]+)(\d+)/.exec(stripComments(readText(report, 'K-F4', root, name) ?? ''));
    if (written) review(report, 'K-F4', name, `versionCode ${written[1]} is written here and ${file} says version ${spec.version.value}: the build number drifts`);
  }
}

function checkLock(report, root, files, file, dir, spec) {
  if (spec.publish_to?.value !== 'none') return;
  if (spec.resolution?.value === 'workspace') return void note(report, `K-F5 ${file}: a workspace member, its lock file is the workspace's`);
  const lock = `${dir}pubspec.lock`;
  if (!files.includes(lock)) return void review(report, 'K-F5', file, 'an application with no pubspec.lock: builds resolve versions anew');
  let tracked;
  try {
    tracked = runGit(root, ['ls-files', '-z', '--', lock]);
  } catch {
    return void note(report, `K-F5 ${lock} is present; this is not a git repository, so whether it is committed was not seen`);
  }
  if (!tracked) review(report, 'K-F5', lock, 'is present and not tracked by git');
}

export function checkFlutter(report, root, files, pubspecs) {
  for (const file of pubspecs) {
    const text = readText(report, 'K-F1', root, file);
    if (text === null) continue;
    const spec = readPubspec(text);
    const dir = path.posix.dirname(file) === '.' ? '' : `${path.posix.dirname(file)}/`;
    checkEnvironment(report, file, spec);
    const overrides = spec.dependency_overrides;
    if (overrides?.odd) unmeasured(report, 'K-F3', file, 'dependency_overrides uses anchors or a flow map: it was not read');
    else if (overrides && Object.keys(overrides.children).length) review(report, 'K-F3', file, `dependency_overrides replaces ${Object.keys(overrides.children).join(', ')}: see that it is meant to reach the release branch`);
    checkVersionCode(report, root, files, file, dir, spec);
    checkLock(report, root, files, file, dir, spec);
  }
}
