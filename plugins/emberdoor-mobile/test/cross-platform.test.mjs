// K-R1 to K-R3 and K-F1 to K-F5 (ROADMAP M53): fixtures for every row, run through the program.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { check, gitInit, project, run, DAY } from './helpers.mjs';

const pkg = (deps) => JSON.stringify({ name: 'app', dependencies: deps });
const rn = (version = '0.81.4', more = {}) => ({
  'package.json': pkg({ 'react-native': version }),
  'node_modules/react-native/package.json': JSON.stringify({ name: 'react-native', version }),
  'android/gradle.properties': 'newArchEnabled=true\n',
  'ios/Podfile': "target 'App' do\nend\n",
  ...more,
});
const off = { 'android/gradle.properties': '# x\nnewArchEnabled=false\n' };
const podOff = { 'ios/Podfile': "ENV['RCT_NEW_ARCH_ENABLED'] = '0'\n" };
const pubspec = (body = '', sdk = "  sdk: '>=3.9.0 <4.0.0'\n") => `name: app\npublish_to: none\nversion: 1.0.0+3\nenvironment:\n${sdk}${body}`;
const flutter = (files = {}) => ({ 'pubspec.yaml': pubspec(), 'pubspec.lock': 'packages: {}\n', ...files });

function expect(files, code, pattern) {
  const r = check('check-cross-platform.mjs', files);
  assert.equal(r.code, code, r.out);
  if (pattern) assert.match(r.out, pattern);
  return r;
}

describe('React Native checks', () => {
  test('a clean project has no defect', () => {
    assert.doesNotMatch(expect(rn(), 0).out, /(DEFECT|REVIEW) +K-R/);
  });

  test('K-R1: opting out is for review before 0.82 and a defect from it', () => {
    expect(rn('0.81.4', off), 0, /REVIEW +K-R1/);
    expect(rn('0.82.0', off), 1, /K-R1.*ignored/);
    expect({ ...rn('0.81.4', off), 'package.json': pkg({ 'react-native': 'latest' }), 'node_modules/react-native/package.json': '{}' }, 2, /K-R1.*version/);
  });

  test('K-R2: the same for the Podfile; a commented line does not count', () => {
    expect(rn('0.81.4', podOff), 0, /REVIEW +K-R2/);
    expect(rn('0.83.1', podOff), 1, /K-R2/);
    expect(rn('0.83.1', { 'ios/Podfile': "# ENV['RCT_NEW_ARCH_ENABLED'] = '0'\n" }), 0);
  });

  test('K-R1 and K-R2: an Expo managed project is read from app.json; a script configuration is not measured', () => {
    const expo = (config) => ({ 'package.json': pkg({ 'react-native': '0.82.0', expo: '54.0.0' }), 'node_modules/react-native/package.json': '{"version":"0.82.0"}', 'node_modules/expo/package.json': '{}', ...config });
    expect(expo({ 'app.json': '{"expo":{"newArchEnabled":false}}' }), 1, /K-R1.*app\.json/);
    expect(expo({ 'app.json': '{"expo":{}}' }), 0);
    expect(expo({ 'app.config.js': 'module.exports = {}\n' }), 2, /K-R1.*app\.config\.js/);
  });

  test('K-R3 without node_modules exits 2', () => {
    expect({ 'package.json': pkg({ 'react-native': '0.81.4' }), 'android/gradle.properties': 'newArchEnabled=true\n' }, 2, /K-R3.*node_modules/);
    expect(rn('0.81.4', { 'package.json': pkg({ 'react-native': '0.81.4', 'not-installed': '1.0.0' }) }), 2, /K-R3.*not-installed/);
  });

  test('K-R3: native code without codegenConfig is for review', () => {
    const lib = (manifest) => rn('0.81.4', { 'package.json': pkg({ 'react-native': '0.81.4', 'rn-lib': '1.0.0' }), 'node_modules/rn-lib/package.json': JSON.stringify(manifest), 'node_modules/rn-lib/android/build.gradle': '\n' });
    expect(lib({ name: 'rn-lib' }), 0, /REVIEW +K-R3.*rn-lib/);
    assert.doesNotMatch(expect(lib({ name: 'rn-lib', codegenConfig: {} }), 0).out, /REVIEW +K-R3/);
  });
});

describe('Flutter checks', () => {
  test('a clean package has no finding', () => {
    assert.doesNotMatch(expect(flutter(), 0).out, /DEFECT|REVIEW/);
  });

  test('K-F1: the SDK constraint is required', () => {
    expect(flutter({ 'pubspec.yaml': 'name: app\nenvironment:\n  flutter: ">=3.0.0"\n' }), 1, /K-F1/);
    expect(flutter({ 'pubspec.yaml': 'name: app\n' }), 1, /K-F1/);
    expect(flutter({ 'pubspec.yaml': 'name: app\nenvironment: { sdk: ^3.0.0 }\n' }), 2, /K-F1/);
  });

  test('K-F2: a Flutter upper bound is for review below language version 3.9', () => {
    const bound = "  flutter: '>=3.0.0 <4.0.0'\n";
    expect(flutter({ 'pubspec.yaml': pubspec(bound, "  sdk: '>=3.3.0 <4.0.0'\n") }), 0, /REVIEW +K-F2/);
    assert.doesNotMatch(expect(flutter({ 'pubspec.yaml': pubspec(bound) }), 0).out, /REVIEW +K-F2/);
  });

  test('K-F3: dependency overrides are for review', () => {
    expect(flutter({ 'pubspec.yaml': pubspec('dependency_overrides:\n  http: 1.0.0\n') }), 0, /REVIEW +K-F3.*http/);
  });

  test('K-F4: a versionCode written in Gradle drifts from the pubspec version', () => {
    const gradle = (line) => ({ 'android/app/build.gradle.kts': `android {\n  defaultConfig {\n    ${line}\n  }\n}\n` });
    expect(flutter(gradle('versionCode = 7')), 0, /REVIEW +K-F4/);
    assert.doesNotMatch(expect(flutter(gradle('versionCode = flutter.versionCode')), 0).out, /REVIEW +K-F4/);
  });

  test('K-F5: an application commits its pubspec.lock', () => {
    expect({ 'pubspec.yaml': pubspec() }, 0, /REVIEW +K-F5.*no pubspec\.lock/);
    const root = project(flutter());
    gitInit(root, ['pubspec.yaml']);
    assert.match(run('check-cross-platform.mjs', [root, '--on', DAY]).out, /REVIEW +K-F5.*not tracked/);
    assert.doesNotMatch(expect({ 'pubspec.yaml': 'name: lib\nenvironment:\n  sdk: ^3.9.0\n' }, 0).out, /REVIEW +K-F5/);
  });

  test('a folder with neither is not measured', () => {
    expect({ 'readme.txt': 'x' }, 2, /no React Native or Flutter/);
    assert.equal(run('check-cross-platform.mjs', ['--no-such-option']).code, 2);
  });
});
