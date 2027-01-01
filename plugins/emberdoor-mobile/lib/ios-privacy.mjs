// K-I3 (privacy manifest) and K-I4 (purpose strings). Both match names in source text, so a
// clean answer is for review and never a pass.
import fs from 'node:fs';
import path from 'node:path';
import { defect, note, unmeasured } from './report.mjs';
import { RULES } from './cli.mjs';
import { readBytes, readText, stripComments } from './files.mjs';
import { readPlist } from './ios-plist.mjs';

const SOURCE = /\.(swift|m|mm|h)$/;
const BINARY = /^(.*?[^/]+\.(xc)?framework)(\/|$)/;
const PLACEHOLDER = /^\s*$|^\s*(todo|tbd|fixme|xxx)\b|\$\(PRODUCT_NAME\)\s*needs|^\s*<.*>\s*$/i;

const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const mentions = (code, symbol) => new RegExp(`(?<![A-Za-z0-9_])${escaped(symbol)}${symbol.endsWith('(') ? '' : '(?![A-Za-z0-9_])'}`).test(code);

export function readSources(report, root, files) {
  return files.filter((f) => SOURCE.test(f) && !BINARY.test(f))
    .map((file) => ({ file, code: stripComments(readText(report, 'K-I3', root, file) ?? '') }));
}

/** Frameworks inside Pods, which the file walk leaves out. Names only. */
function podBinaries(files, root) {
  const bases = [...new Set(files.filter((f) => /(^|\/)Podfile$/.test(f)).map((f) => path.posix.dirname(f)).concat('.', 'ios'))];
  const found = [];
  const walk = (rel, depth) => {
    let entries;
    try { entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true }); } catch { return; }
    for (const e of entries.filter((x) => x.isDirectory())) {
      const name = path.posix.join(rel, e.name);
      if (/\.(xc)?framework$/.test(e.name)) found.push(name);
      else if (depth < 4) walk(name, depth + 1);
    }
  };
  for (const base of bases) walk(path.posix.join(base, 'Pods'), 0);
  return found;
}

function checkManifestFile(report, root, file, declared) {
  const bytes = readBytes(report, 'K-I3', root, file);
  if (bytes === null) return;
  if (!bytes.toString('utf8').trim()) return void defect(report, 'K-I3', file, 'the privacy manifest is an empty file');
  const dict = readPlist(report, 'K-I3', root, file);
  if (!dict) return;
  for (const entry of dict.NSPrivacyAccessedAPITypes ?? []) {
    const type = entry?.NSPrivacyAccessedAPIType;
    const reasons = entry?.NSPrivacyAccessedAPITypeReasons;
    if (!Array.isArray(reasons) || !reasons.some((r) => String(r).trim())) defect(report, 'K-I3', file, `${type ?? 'an entry'} has no reason`);
    else declared.add(type);
  }
}

export function checkPrivacyManifest(report, root, files, sources) {
  report.heuristic = true;
  const binaries = new Set([...files.map((f) => BINARY.exec(f)?.[1]).filter(Boolean), ...podBinaries(files, root)]);
  for (const binary of [...binaries].sort()) unmeasured(report, 'K-I3', binary, 'is a binary dependency: what it calls cannot be read');
  const manifests = files.filter((f) => f.endsWith('.xcprivacy') && !BINARY.test(f));
  const declared = new Set();
  for (const file of manifests) checkManifestFile(report, root, file, declared);
  if (manifests.length) note(report, 'K-I3 a privacy manifest that is present is not proof of compliance');
  note(report, `K-I3 categories and names read ${RULES.apple.requiredReason.checkedOn}; code of packages and pods was not read`);
  for (const [category, symbols] of Object.entries(RULES.apple.requiredReason.categories)) {
    const use = sources.flatMap((s) => symbols.filter((sym) => mentions(s.code, sym)).map((sym) => `${sym.replace('(', '')} in ${s.file}`))[0];
    if (!use) continue;
    if (!manifests.length) defect(report, 'K-I3', category, `${use}, and there is no PrivacyInfo.xcprivacy`);
    else if (!declared.has(category)) defect(report, 'K-I3', category, `${use}, and no privacy manifest declares this category with a reason`);
  }
}

export function checkPurposeStrings(report, sources, lists) {
  const apps = lists.filter((l) => !l.extension);
  if (!apps.length) return;
  for (const { key, symbols, alternatives = [] } of RULES.apple.purposeStrings.keys) {
    const user = sources.find((s) => symbols.some((sym) => mentions(s.code, sym)));
    if (!user) continue;
    const texts = apps.flatMap((l) => [key, ...alternatives].map((k) => l.dict[k])).filter((v) => v !== undefined);
    if (!texts.some((t) => typeof t === 'string' && !PLACEHOLDER.test(t))) defect(report, 'K-I4', user.file, `uses ${symbols.join(', ')} and ${key} is ${texts.length ? 'empty or a placeholder' : 'absent'}`);
  }
}
