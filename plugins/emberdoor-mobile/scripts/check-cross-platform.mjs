#!/usr/bin/env node
// check-cross-platform.mjs [project folder] [--on YYYY-MM-DD] [--json]
// K-R1 to K-R3 (React Native) and K-F1 to K-F5 (Flutter and Dart). 0: no defect. 1: defects.
// 2: could not measure. Reads files and git's list of tracked files.
import { main } from '../lib/cli.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { listFiles } from '../lib/files.mjs';
import { checkFlutter } from '../lib/flutter.mjs';
import { checkReactNative, reactNativeApps } from '../lib/react-native.mjs';
import { unmeasured } from '../lib/report.mjs';

const NOT_LOOKED_AT = 'what a build resolves or generates; scripts and Gradle logic; the native projects themselves (run the Android and iOS checks on them).';

export function check(report, { target }) {
  const files = listFiles(report, target);
  const apps = reactNativeApps(report, target, files);
  const pubspecs = files.filter((f) => /(^|\/)pubspec\.yaml$/.test(f));
  if (!apps.length && !pubspecs.length && !report.unmeasured.length) unmeasured(report, 'K-R1', target, 'no React Native or Flutter project here');
  checkReactNative(report, target, files, apps);
  checkFlutter(report, target, files, pubspecs);
}

if (startedDirectly(import.meta.url)) main({ title: 'React Native and Flutter checks', notLookedAt: NOT_LOOKED_AT, check });
