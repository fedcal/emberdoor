/** Phase 4 gate: every stack of ROADMAP §1 has a check, a pipeline template and a lifecycle entry. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PLUGINS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DEV = 'emberdoor-dev/scripts';
const MOBILE = 'emberdoor-mobile/scripts';

const STACKS = {
  Java: [`${DEV}/jvm/check.mjs`, ['java-maven.yml', 'java-gradle.yml'], ['java']],
  Angular: [`${DEV}/angular/check.mjs`, ['node-angular.yml'], ['angular']],
  'React/Next.js': [`${DEV}/react-next/check.mjs`, ['react-next.yml'], ['react', 'nextjs']],
  'React Native': [`${MOBILE}/check-cross-platform.mjs`, ['react-native.yml'], ['reactNative']],
  Flutter: [`${MOBILE}/check-cross-platform.mjs`, ['flutter.yml'], ['flutter', 'dart']],
  iOS: [`${MOBILE}/check-ios.mjs`, ['ios.yml', 'ios-release.yml'], ['xcode', 'iosDeploymentTarget']],
  Android: [`${MOBILE}/check-android.mjs`, ['android.yml'], ['agp', 'androidTargetSdk']],
  Node: [`${DEV}/node-typescript/check.mjs`, ['node-angular.yml'], ['node']],
  Python: [`${DEV}/python/check.mjs`, ['python.yml'], ['python']],
  Go: [`${DEV}/go/check.mjs`, ['go.yml'], ['go']],
  '.NET': [`${DEV}/dotnet/check.mjs`, ['dotnet.yml'], ['dotnet']],
};

test('the eleven stacks each have a check, a pipeline template and lifecycle data', () => {
  const { products } = JSON.parse(fs.readFileSync(path.join(PLUGINS, 'emberdoor-core', 'data', 'stack-lifecycle.json'), 'utf8'));
  assert.equal(Object.keys(STACKS).length, 11);
  for (const [stack, [check, templates, lifecycle]] of Object.entries(STACKS)) {
    assert.ok(fs.existsSync(path.join(PLUGINS, check)), `${stack}: no check ${check}`);
    for (const t of templates) assert.ok(fs.existsSync(path.join(PLUGINS, 'emberdoor-ops', 'skills', 'scaffold-pipeline', 'references', t)), `${stack}: no template ${t}`);
    for (const id of lifecycle) assert.ok(products[id], `${stack}: no lifecycle entry ${id}`);
  }
});
