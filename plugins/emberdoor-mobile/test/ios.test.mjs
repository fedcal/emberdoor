// K-I1 to K-I6 (ROADMAP M52): one fixture or more for every row, run through the program.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { check, run } from './helpers.mjs';

const PLIST = 'ios/App/Info.plist';
const PBX = 'ios/App.xcodeproj/project.pbxproj';
const PRIVACY = 'ios/App/PrivacyInfo.xcprivacy';
const SWIFT = 'ios/App/Main.swift';
const WORKFLOW = '.github/workflows/release.yml';

const plist = (dict) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>${dict}</dict></plist>\n`;
const EXPORT = '<key>ITSAppUsesNonExemptEncryption</key><false/>';
const info = (more = '', exportKey = EXPORT) => plist(exportKey + more);
const pbx = (more = '', target = '15.0') => `// !$*UTF8*$!\n{ buildSettings = { IPHONEOS_DEPLOYMENT_TARGET = ${target}; ${more} }; }\n`;
const app = (files = {}) => ({ [PLIST]: info(), [PBX]: pbx(), '.xcode-version': '26.1\n', ...files });
const privacy = (category, reasons = '<string>CA92.1</string>') => plist(`<key>NSPrivacyAccessedAPITypes</key><array><dict>
  <key>NSPrivacyAccessedAPIType</key><string>${category}</string>
  <key>NSPrivacyAccessedAPITypeReasons</key><array>${reasons}</array></dict></array>`);
const DEFAULTS = 'NSPrivacyAccessedAPICategoryUserDefaults';
const usesDefaults = { [SWIFT]: 'let d = UserDefaults.standard\n' };
const ats = (more = '') => `<key>NSAppTransportSecurity</key><dict><key>NSAllowsArbitraryLoads</key><true/>${more}</dict>`;

function expect(files, code, pattern, extra) {
  const r = check('check-ios.mjs', files, extra);
  assert.equal(r.code, code, r.out);
  if (pattern) assert.match(r.out, pattern);
  return r;
}

describe('iOS checks', () => {
  test('a clean project has no defect and is for review, not a pass', () => {
    const r = expect(app(), 0, /This is for review, not a pass/);
    assert.match(r.out, /Tier 0/);
    assert.equal(JSON.parse(check('check-ios.mjs', app(), ['--json']).out).heuristic, true);
  });

  test('K-I1: arbitrary loads is a defect, and ineffective beside a narrower key', () => {
    expect(app({ [PLIST]: info(ats()) }), 1, /K-I1/);
    expect(app({ [PLIST]: info(ats('<key>NSAllowsLocalNetworking</key><true/>')) }), 0, /REVIEW +K-I1.*ignored/);
  });

  test('a binary property list is not measured', () => {
    const binary = Buffer.concat([Buffer.from('bplist00'), Buffer.from([0xd1, 0x01, 0x02])]);
    expect(app({ [PLIST]: binary }), 2, /binary property list/);
    expect(app({ [PRIVACY]: binary }), 2, /K-I3.*binary/);
  });

  test('K-I1 and K-I2: keys written as build settings are read, and no plist at all is not measured', () => {
    const generated = (more) => ({ [PBX]: pbx(`GENERATE_INFOPLIST_FILE = YES; ${more}`), '.xcode-version': '26\n' });
    expect(generated('INFOPLIST_KEY_ITSAppUsesNonExemptEncryption = NO;'), 0);
    expect(generated('INFOPLIST_KEY_ITSAppUsesNonExemptEncryption = YES;'), 0, /REVIEW +K-I2/);
    expect({ [PBX]: pbx(), '.xcode-version': '26\n' }, 2, /no Info.plist/);
  });

  test('K-I2: an absent key, and YES without the code, are for review', () => {
    expect(app({ [PLIST]: info('', '') }), 0, /REVIEW +K-I2/);
    expect(app({ [PLIST]: info('', '<key>ITSAppUsesNonExemptEncryption</key><true/>') }), 0, /REVIEW +K-I2/);
    expect(app({ [PLIST]: info('<key>ITSEncryptionExportComplianceCode</key><string>abc</string>', '<key>ITSAppUsesNonExemptEncryption</key><true/>') }), 0);
  });

  test('K-I3: a required-reason API needs a privacy manifest that declares its category with reasons', () => {
    expect(app(usesDefaults), 1, /K-I3.*no PrivacyInfo/);
    expect(app({ ...usesDefaults, [PRIVACY]: privacy(DEFAULTS) }), 0, /not proof of compliance/);
    expect(app({ ...usesDefaults, [PRIVACY]: privacy(DEFAULTS, '') }), 1, /K-I3.*no reason/);
    expect(app({ ...usesDefaults, [PRIVACY]: privacy('NSPrivacyAccessedAPICategoryDiskSpace') }), 1, /K-I3.*UserDefaults/);
    expect(app({ [PRIVACY]: '' }), 1, /K-I3.*empty/);
    expect(app({ [SWIFT]: '// UserDefaults is not used\n' }), 0);
  });

  test('K-I3: a binary framework is named as not measured', () => {
    expect(app({ 'ios/Vendor/Ads.xcframework/Info.plist': plist('') }), 2, /K-I3.*Ads\.xcframework/);
    expect(app({ 'ios/Pods/Track/Track.framework/Track': 'x' }), 2, /K-I3.*Track\.framework/);
  });

  test('K-I4: a framework in use needs its purpose string, with words in it', () => {
    const camera = { [SWIFT]: 'let s: AVCaptureDevice? = nil\n' };
    const usage = (text) => `<key>NSCameraUsageDescription</key><string>${text}</string>`;
    expect(app(camera), 1, /K-I4.*NSCameraUsageDescription/);
    expect(app({ ...camera, [PLIST]: info(usage('')) }), 1, /K-I4/);
    expect(app({ ...camera, [PLIST]: info(usage('TODO')) }), 1, /K-I4/);
    expect(app({ ...camera, [PLIST]: info(usage('Scans the code on your ticket.')) }), 0);
    expect(app({ ...camera, [PBX]: pbx('INFOPLIST_KEY_NSCameraUsageDescription = "Scans your ticket.";') }), 0);
  });

  test('K-I5: a deployment target below 13 is a defect', () => {
    expect(app({ [PBX]: pbx('', '12.4') }), 1, /K-I5.*12\.4/);
    expect(app({ [PBX]: pbx('', '"$(inherited)"') }), 2, /K-I5/);
    expect(app({ [PBX]: '{}' }), 2, /K-I5/);
  });

  test('K-I6: an Xcode below the floor in an App Store lane is a defect', () => {
    const lane = (version, step) => `jobs:\n  b:\n    steps:\n      - uses: maxim-lobanov/setup-xcode@v1\n        with:\n          xcode-version: ${version}\n      - run: ${step}\n`;
    const only = (files) => ({ [PLIST]: info(), [PBX]: pbx(), ...files });
    expect(only({ [WORKFLOW]: lane("'15.4'", 'fastlane ios beta') }), 1, /K-I6.*15/);
    expect(only({ [WORKFLOW]: lane("'15.4'", 'xcodebuild test') }), 0, /REVIEW +K-I6/);
    expect(only({ [WORKFLOW]: lane("'26.0'", 'fastlane ios release') }), 0);
    expect(only({ '.xcode-version': '16.2\n' }), 1, /K-I6/);
    expect(only({ [WORKFLOW]: lane('${{ matrix.xcode }}', 'xcodebuild test') }), 2, /K-I6/);
    expect(only({ [WORKFLOW]: lane('latest-stable', 'xcodebuild test') }), 2, /K-I6/);
    expect(only({}), 2, /K-I6.*runner/);
  });

  test('a folder with no iOS project is not measured', () => {
    expect({ 'readme.txt': 'x' }, 2, /no iOS project/);
    assert.equal(run('check-ios.mjs', ['--no-such-option']).code, 2);
  });
});
