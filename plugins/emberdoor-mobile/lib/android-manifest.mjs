// K-A2 to K-A9: the source manifests and their network security configurations.
import path from 'node:path';
import { defect, note, review, unmeasured } from './report.mjs';
import { RULES } from './cli.mjs';
import { readText, stripComments } from './files.mjs';
import { isDay } from './plain-values.mjs';
import { childrenOf, parseXml, walkXml } from './xml.mjs';

const DEBUG_SETS = /^(debug|profile|test.*|androidTest.*)$/i;
const COMPONENTS = ['activity', 'activity-alias', 'service', 'receiver'];
const AUTH_SDK = /firebase-auth|play-services-auth|net\.openid|appauth|auth0|msal|amazonaws[\w.:-]*cognito|okta|supabase/i;
export const SOURCE_ONLY = 'source manifest; merged manifest not seen';

const attr = (node, name) => node.attrs[`android:${name}`];
const sourceSet = (file) => /(^|\/)src\/([^/]+)\//.exec(file)?.[2] ?? 'main';

export function readXml(report, row, root, file) {
  const text = readText(report, row, root, file);
  if (text === null) return null;
  try {
    return parseXml(text);
  } catch {
    unmeasured(report, row, file, 'could not be read: not well formed XML');
    return null;
  }
}

function formFactor(manifest) {
  const features = childrenOf(manifest, 'uses-feature').filter((f) => attr(f, 'required') !== 'false').map((f) => attr(f, 'name'));
  if (features.includes('android.hardware.type.watch')) return 'wear';
  if (features.includes('android.hardware.type.automotive')) return 'automotive';
  return features.includes('android.software.leanback') ? 'tv' : 'phone';
}

export function readManifests(report, root, files) {
  const out = [];
  for (const file of files.filter((f) => /(^|\/)AndroidManifest\.xml$/.test(f))) {
    const xml = readXml(report, 'K-A2', root, file);
    if (!xml) continue;
    note(report, SOURCE_ONLY);
    const main = !DEBUG_SETS.test(sourceSet(file));
    out.push({ file, xml, main, form: formFactor(xml), targetSdk: childrenOf(xml, 'uses-sdk')[0]?.attrs['android:targetSdkVersion'] });
  }
  return out;
}

function isLauncher(component) {
  return childrenOf(component, 'intent-filter').some((filter) => {
    const names = (tag) => childrenOf(filter, tag).map((n) => attr(n, 'name'));
    return names('action').includes('android.intent.action.MAIN') && names('category').some((c) => /\.(LAUNCHER|LEANBACK_LAUNCHER)$/.test(c ?? ''));
  });
}

function checkExported(report, file, application, target) {
  for (const component of application.children.filter((c) => COMPONENTS.includes(c.tag))) {
    if (!childrenOf(component, 'intent-filter').length) continue;
    const name = `${component.tag} ${attr(component, 'name') ?? '(no name)'}`;
    const exported = attr(component, 'exported');
    if (exported === undefined) {
      const late = target === null || target >= RULES.androidManifest.exportedRequiredFrom;
      (late ? defect : review)(report, 'K-A2', file, `${name} has an intent filter and no android:exported`);
    } else if (exported === 'true' && !attr(component, 'permission') && !attr(application, 'permission') && !isLauncher(component)) {
      review(report, 'K-A2', file, `${name} is exported to every app and asks for no permission`);
    }
  }
}

function flag(report, row, file, application, name) {
  const value = attr(application, name);
  if (value === 'true') defect(report, row, file, `android:${name}="true" in a release source set`);
  else if (value !== undefined && value !== 'false') unmeasured(report, row, file, `android:${name} is "${value}": the value is set elsewhere`);
}

const resource = (value) => /^@xml\/([\w.]+)$/.exec(value ?? '')?.[1];

/** The files a resource reference can mean, next to the manifest or in another source set of its module. */
function resourceFiles(files, manifestFile, name) {
  const base = manifestFile.replace(/[^/]+$/, '').replace(/src\/[^/]+\/$/, '');
  return files.filter((f) => f.startsWith(base) && f.endsWith(`/res/xml/${name}.xml`));
}

function checkPins(report, file, node, on) {
  const pins = childrenOf(node, 'pin').length;
  if (pins < 2) defect(report, 'K-A7', file, `pin-set has ${pins} pin(s): there is no backup key`);
  const until = node.attrs.expiration;
  if (until === undefined) return;
  if (!isDay(until)) unmeasured(report, 'K-A7', file, `pin-set expiration "${until}" is not a day of the calendar`);
  else if (until < on) defect(report, 'K-A7', file, `pin-set expired on ${until}: pinning is off`);
  else review(report, 'K-A7', file, `pin-set expires on ${until}: after that day the pins are not enforced`);
}

function checkNetworkConfig(report, file, xml, on) {
  for (const { node, above } of walkXml(xml)) {
    const debug = above.includes('debug-overrides') || node.tag === 'debug-overrides';
    if (debug) continue;
    const cleartext = node.attrs.cleartextTrafficPermitted === 'true';
    if (cleartext && node.tag === 'base-config') defect(report, 'K-A5', file, 'base-config permits cleartext traffic to every host');
    else if (cleartext) review(report, 'K-A5', file, `cleartext is permitted for ${childrenOf(node, 'domain').map((d) => d.text.trim()).join(', ') || 'a domain'}`);
    if (node.tag === 'certificates' && node.attrs.src === 'user') defect(report, 'K-A6', file, 'user-added certificate authorities are trusted outside debug-overrides');
    if (node.tag === 'certificates' && node.attrs.overridePins === 'true') defect(report, 'K-A6', file, 'overridePins="true" outside debug-overrides');
    if (node.tag === 'pin-set') checkPins(report, file, node, on);
  }
}

function checkBackup(report, root, files, file, application, hasAuth) {
  const rules = ['dataExtractionRules', 'fullBackupContent'].map((n) => attr(application, n)).filter((v) => v !== undefined);
  for (const value of rules) {
    const name = resource(value);
    if (name && !resourceFiles(files, file, name).length) unmeasured(report, 'K-A8', file, `backup rules ${value} are referenced and the file is not there`);
  }
  if (attr(application, 'allowBackup') === 'false' || rules.length) return;
  if (hasAuth) review(report, 'K-A8', file, 'backup is on by default with no rules, and an authentication SDK is a dependency');
  else note(report, `K-A8 ${file}: backup is on by default with no rules; no authentication SDK was recognised`);
}

function hasAuthSdk(report, root, files) {
  return files.filter((f) => /(^|\/)(build\.gradle(\.kts)?|libs\.versions\.toml|package\.json|pubspec\.yaml)$/.test(f))
    .some((f) => AUTH_SDK.test(stripComments(readText(report, 'K-A8', root, f) ?? '')));
}

export function checkManifests(report, root, files, manifests, { on, target }) {
  const auth = hasAuthSdk(report, root, files);
  const configs = new Set();
  for (const { file, xml, main } of manifests.filter((m) => m.main)) {
    const application = childrenOf(xml, 'application')[0];
    if (!application || !main) continue;
    checkExported(report, file, application, target);
    flag(report, 'K-A3', file, application, 'debuggable');
    flag(report, 'K-A4', file, application, 'testOnly');
    const config = attr(application, 'networkSecurityConfig');
    const name = resource(config);
    if (config !== undefined) {
      const found = name ? resourceFiles(files, file, name) : [];
      if (!found.length) unmeasured(report, 'K-A5', file, `network security configuration ${config} is referenced and the file is not there`);
      for (const f of found.filter((x) => !DEBUG_SETS.test(sourceSet(x)))) configs.add(f);
    }
    if (attr(application, 'usesCleartextTraffic') === 'true') {
      (config === undefined ? defect : review)(report, 'K-A5', file, config === undefined ? 'android:usesCleartextTraffic="true" for the whole app' : 'android:usesCleartextTraffic="true" is ignored from API 24 where a network security configuration is present');
    }
    checkBackup(report, root, files, file, application, auth);
    if (attr(application, 'isMonitoringTool') !== undefined) review(report, 'K-A9', file, 'android:isMonitoringTool is declared: publishing needs the Stalkerware policy to be met');
  }
  for (const file of configs) {
    const xml = readXml(report, 'K-A5', root, file);
    if (xml) checkNetworkConfig(report, path.posix.normalize(file), xml, on);
  }
}
