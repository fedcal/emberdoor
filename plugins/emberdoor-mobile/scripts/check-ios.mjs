#!/usr/bin/env node
// check-ios.mjs [project folder] [--on YYYY-MM-DD] [--json]
// K-I1 to K-I6. 0: no defect (for review, never a pass). 1: defects. 2: could not measure.
// Reads files only.
import { main } from '../lib/cli.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { listFiles } from '../lib/files.mjs';
import { appPlists, checkEncryption, checkTransport, readProjects } from '../lib/ios-plist.mjs';
import { checkPrivacyManifest, checkPurposeStrings, readSources } from '../lib/ios-privacy.mjs';
import { checkDeploymentTarget, checkXcodeVersion } from '../lib/ios-toolchain.mjs';
import { note, unmeasured } from '../lib/report.mjs';

const NOT_LOOKED_AT = 'the built archive and its merged property list; configuration files (.xcconfig); packages and pods; App Store Connect.';

export function check(report, { target, on }) {
  const files = listFiles(report, target);
  if (!files.some((f) => /\.(pbxproj|xcprivacy)$|(^|\/)([^/]*-)?Info\.plist$/.test(f))) {
    unmeasured(report, 'K-I1', target, 'no iOS project here: no project.pbxproj, Info.plist or privacy manifest');
    return;
  }
  note(report, 'repository files only (Tier 0): build processing and the export compliance state in App Store Connect were not read');
  const projects = readProjects(report, target, files);
  const lists = appPlists(report, target, files, projects);
  checkTransport(report, lists);
  checkEncryption(report, lists);
  const sources = readSources(report, target, files);
  checkPrivacyManifest(report, target, files, sources);
  checkPurposeStrings(report, sources, lists);
  checkDeploymentTarget(report, projects, on);
  checkXcodeVersion(report, target, files, on);
}

if (startedDirectly(import.meta.url)) main({ title: 'iOS checks K-I1 to K-I6', notLookedAt: NOT_LOOKED_AT, check });
