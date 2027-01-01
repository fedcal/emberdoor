// The information property lists of the app, and the keys Xcode writes from build settings:
// K-I1 (transport security) and K-I2 (export compliance).
import { defect, review, unmeasured } from './report.mjs';
import { RULES } from './cli.mjs';
import { readBytes, readText } from './files.mjs';
import { isBinaryPlist, parsePlist } from './plist.mjs';

const INFO = /(^|\/)([^/]*-)?Info\.plist$/;
const NOT_THE_APP = /(^|\/)[^/]*Tests?\/|\.(xc)?framework\/|\.bundle\//;
const SETTING = /INFOPLIST_KEY_(\w+)\s*=\s*("(?:\\.|[^"\\\n])*"|[^;\n]+);/g;
const ENCRYPTION = 'ITSAppUsesNonExemptEncryption';

/** A property list file as an object, or null with the reason reported under `row`. */
export function readPlist(report, row, root, file) {
  const bytes = readBytes(report, row, root, file);
  if (bytes === null) return null;
  if (isBinaryPlist(bytes)) return void unmeasured(report, row, file, 'is a binary property list: it was not decoded') ?? null;
  try {
    return parsePlist(bytes.toString('utf8').replace(/^\uFEFF/, ''));
  } catch {
    return void unmeasured(report, row, file, 'could not be read: not a well formed XML property list') ?? null;
  }
}

export function readProjects(report, root, files) {
  return files.filter((f) => f.endsWith('.pbxproj') && !NOT_THE_APP.test(f))
    .map((file) => ({ file, text: readText(report, 'K-I5', root, file) ?? '' }));
}

function buildSettingKeys(projects) {
  const keys = {};
  for (const { text } of projects) {
    for (const [, key, raw] of text.matchAll(SETTING)) {
      const plain = raw.trim().replace(/^"(.*)"$/s, '$1');
      // A YES in any configuration counts: it is the one that needs the other key.
      if (keys[key] !== true) keys[key] = plain === 'YES' ? true : plain === 'NO' ? false : plain;
    }
  }
  return keys;
}

/** The app's property lists, each with the build-setting keys under it. Extensions are marked. */
export function appPlists(report, root, files, projects) {
  const settings = buildSettingKeys(projects);
  const found = files.filter((f) => INFO.test(f) && !NOT_THE_APP.test(f));
  const lists = [];
  for (const file of found) {
    const dict = readPlist(report, 'K-I1', root, file);
    if (dict) lists.push({ file, dict: { ...settings, ...dict }, extension: 'NSExtension' in dict });
  }
  const generated = projects.filter((p) => /GENERATE_INFOPLIST_FILE\s*=\s*YES|INFOPLIST_KEY_/.test(p.text));
  if (!found.length && generated.length) lists.push({ file: generated[0].file, dict: settings, extension: false });
  if (!found.length && !generated.length) unmeasured(report, 'K-I1', root, 'no Info.plist was found and no project generates one');
  return lists;
}

export function checkTransport(report, lists) {
  for (const { file, dict } of lists) {
    const ats = dict.NSAppTransportSecurity;
    if (ats?.NSAllowsArbitraryLoads !== true) continue;
    const narrower = RULES.apple.atsNarrowerKeys.filter((k) => k in ats);
    if (narrower.length) review(report, 'K-I1', file, `NSAllowsArbitraryLoads is ignored because ${narrower.join(', ')} is present: the exception has no effect as written`);
    else defect(report, 'K-I1', file, 'NSAllowsArbitraryLoads is true: transport security is off for every host');
  }
}

export function checkEncryption(report, lists) {
  for (const { file, dict } of lists.filter((l) => !l.extension)) {
    if (!(ENCRYPTION in dict)) review(report, 'K-I2', file, `${ENCRYPTION} is absent: the export compliance questionnaire is asked on every upload`);
    else if (dict[ENCRYPTION] === true && !dict.ITSEncryptionExportComplianceCode) review(report, 'K-I2', file, `${ENCRYPTION} is true and there is no ITSEncryptionExportComplianceCode: Apple says such an app typically provides one`);
    else if (![true, false].includes(dict[ENCRYPTION])) unmeasured(report, 'K-I2', file, `${ENCRYPTION} is not true or false`);
  }
}
