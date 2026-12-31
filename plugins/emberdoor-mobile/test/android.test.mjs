// K-A1 to K-A10 (ROADMAP M51): one fixture or more for every row, run through the program.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY, check, gitInit, project, run } from './helpers.mjs';

const GRADLE = 'app/build.gradle.kts';
const MANIFEST = 'app/src/main/AndroidManifest.xml';
const NSC = 'app/src/main/res/xml/network_security_config.xml';
const gradle = (sdk = 'targetSdk = 36') => `plugins { id("com.android.application") }\nandroid {\n  defaultConfig {\n    applicationId = "x.y"\n    ${sdk}\n  }\n}\n`;
const manifest = (application = '', body = '', top = '') => `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">${top}
  <application android:allowBackup="false" ${application}>${body}</application>
</manifest>\n`;
const app = (files = {}) => ({ [GRADLE]: gradle(), [MANIFEST]: manifest(), ...files });
const android = (files, extra) => check('check-android.mjs', files, extra);
const filtered = (attrs, action = 'x.VIEW') => `<activity android:name=".A" ${attrs}><intent-filter><action android:name="${action}"/></intent-filter></activity>`;
const nsc = (body) => `<network-security-config>${body}</network-security-config>\n`;
const withNsc = (body) => app({ [MANIFEST]: manifest('android:networkSecurityConfig="@xml/network_security_config"'), [NSC]: nsc(body) });

function expect(files, code, pattern, extra) {
  const r = android(files, extra);
  assert.equal(r.code, code, r.out);
  if (pattern) assert.match(r.out, pattern);
  return r;
}

describe('Android checks', () => {
  test('a clean project exits 0 and says the source manifest only was read', () => {
    const r = expect(app(), 0);
    assert.ok(r.out.includes('source manifest; merged manifest not seen'), r.out);
  });

  test('a level read from Gradle is for review, not a pass', () => {
    assert.equal(JSON.parse(android(app(), ['--json']).out).heuristic, true);
  });

  test('a manifest-only project states that the merged manifest was not seen', () => {
    const r = android({ [MANIFEST]: manifest('', '', '<uses-sdk android:targetSdkVersion="36"/>') });
    assert.equal(r.code, 0, r.out);
    assert.ok(r.out.includes('source manifest; merged manifest not seen'), r.out);
  });

  test('K-A1: a target below the dated level is a defect', () => {
    expect(app({ [GRADLE]: gradle('targetSdk = 35') }), 1, /K-A1.*35.*36/);
    expect({ [MANIFEST]: manifest('', '', '<uses-sdk android:targetSdkVersion="30"/>') }, 1, /K-A1/);
    expect(app({ [GRADLE]: gradle('targetSdkVersion 35'), [MANIFEST]: manifest('', '', '<uses-feature android:name="android.hardware.type.watch"/>') }), 0);
  });

  test('K-A1: an expression that cannot be resolved is not measured', () => {
    for (const sdk of ['targetSdk = flutter.targetSdkVersion', 'targetSdk = rootProject.ext.targetSdkVersion', 'targetSdk = libs.versions.targetSdk.get().toInt()', 'minSdk = 24']) {
      expect(app({ [GRADLE]: gradle(sdk) }), 2, /K-A1/);
    }
  });

  test('K-A1: a version catalogue is read', () => {
    const files = (n) => app({ [GRADLE]: gradle('targetSdk = libs.versions.target.sdk.get().toInt()'), 'gradle/libs.versions.toml': `[versions]\ntarget-sdk = "${n}"\n` });
    expect(files(36), 0);
    expect(files(34), 1, /K-A1/);
  });

  test('K-A1: a date before the table has no known level', () => {
    const r = run('check-android.mjs', [project(app()), '--on', '2026-01-01']);
    assert.equal(r.code, 2, r.out);
  });

  test('K-A2: an intent filter without android:exported is a defect; an open export is for review', () => {
    expect(app({ [MANIFEST]: manifest('', filtered('')) }), 1, /K-A2/);
    expect(app({ [MANIFEST]: manifest('', filtered('android:exported="true"')) }), 0, /REVIEW +K-A2/);
    assert.doesNotMatch(expect(app({ [MANIFEST]: manifest('', filtered('android:exported="false"')) }), 0).out, /K-A2/);
    const launcher = '<activity android:name=".M" android:exported="true"><intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter></activity>';
    assert.doesNotMatch(expect(app({ [MANIFEST]: manifest('', launcher) }), 0).out, /K-A2/);
  });

  test('K-A3: debuggable in the main source set is a defect, in debug it is not', () => {
    expect(app({ [MANIFEST]: manifest('android:debuggable="true"') }), 1, /K-A3/);
    expect(app({ 'app/src/debug/AndroidManifest.xml': manifest('android:debuggable="true"') }), 0);
    expect(app({ [MANIFEST]: manifest('android:debuggable="${isDebug}"') }), 2, /K-A3/);
  });

  test('K-A4: testOnly is a defect', () => {
    expect(app({ [MANIFEST]: manifest('android:testOnly="true"') }), 1, /K-A4/);
  });

  test('K-A5: cleartext for the whole app is a defect, for one domain it is for review', () => {
    expect(app({ [MANIFEST]: manifest('android:usesCleartextTraffic="true"') }), 1, /K-A5/);
    expect(withNsc('<base-config cleartextTrafficPermitted="true"/>'), 1, /K-A5/);
    expect(withNsc('<domain-config cleartextTrafficPermitted="true"><domain>x.test</domain></domain-config>'), 0, /REVIEW +K-A5/);
    expect(app({ [MANIFEST]: manifest('android:networkSecurityConfig="@xml/absent"') }), 2, /K-A5/);
  });

  test('K-A6: user certificates and overridePins outside debug-overrides are defects', () => {
    expect(withNsc('<base-config><trust-anchors><certificates src="user"/></trust-anchors></base-config>'), 1, /K-A6/);
    expect(withNsc('<base-config><trust-anchors><certificates src="system" overridePins="true"/></trust-anchors></base-config>'), 1, /K-A6/);
    expect(withNsc('<debug-overrides><trust-anchors><certificates src="user"/></trust-anchors></debug-overrides>'), 0);
  });

  test('K-A7: a pin-set needs a backup and a date that has not passed', () => {
    const pins = (attrs, n = 2) => withNsc(`<domain-config><domain>x.test</domain><pin-set ${attrs}>${'<pin digest="SHA-256">a=</pin>'.repeat(n)}</pin-set></domain-config>`);
    expect(pins('', 1), 1, /K-A7.*backup/);
    expect(pins('expiration="2026-12-24"'), 1, /K-A7.*expired/);
    expect(pins('expiration="2030-01-01"'), 0, /REVIEW +K-A7/);
    expect(pins('expiration="soon"'), 2, /K-A7/);
    expect(pins(''), 0);
  });

  test('K-A8: the default backup is for review when an authentication SDK is there', () => {
    const open = manifest().replace('android:allowBackup="false" ', '');
    const auth = `${gradle()}dependencies { implementation("com.google.firebase:firebase-auth:1") }\n`;
    expect(app({ [MANIFEST]: open, [GRADLE]: auth }), 0, /REVIEW +K-A8/);
    expect(app({ [MANIFEST]: open }), 0, /K-A8/);
    expect(app({ [MANIFEST]: manifest('android:dataExtractionRules="@xml/absent"') }), 2, /K-A8/);
  });

  test('K-A9: a monitoring tool is flagged for the Stalkerware policy', () => {
    expect(app({ [MANIFEST]: manifest('android:isMonitoringTool="parental_control"') }), 0, /REVIEW +K-A9.*Stalkerware/);
  });

  test('K-A10: a tracked keystore is a defect, an untracked one is not', () => {
    const files = app({ 'keys/release.jks': 'x', 'key.properties': 'storePassword=x\n' });
    const tracked = project(files);
    gitInit(tracked, ['.']);
    const r = run('check-android.mjs', [tracked, '--on', DAY]);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /K-A10.*release\.jks/);
    assert.match(r.out, /K-A10.*key\.properties/);
    const clean = project(files);
    gitInit(clean, [GRADLE, MANIFEST]);
    assert.equal(run('check-android.mjs', [clean, '--on', DAY]).code, 0);
  });

  test('K-A10: a keystore outside a git repository is not measured', () => {
    expect(app({ 'release.keystore': 'x' }), 2, /K-A10/);
  });

  test('a manifest that does not parse, and a folder with no Android project, are not measured', () => {
    expect(app({ [MANIFEST]: '<manifest><application></manifest>' }), 2, /could not be read|not well formed/);
    expect({ 'readme.txt': 'x' }, 2, /no Android project/);
  });

  test('an unknown option is not measured', () => {
    assert.equal(run('check-android.mjs', ['--no-such-option']).code, 2);
  });
});

test('K-A10: the debug keystore of the React Native template is for review', () => {
  const root = project(app({ 'android/app/debug.keystore': 'x' }));
  gitInit(root, ['android/app/debug.keystore']);
  const r = run('check-android.mjs', [root, '--on', DAY]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /REVIEW\s+K-A10.*debug/);
});
