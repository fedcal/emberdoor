/**
 * The check of the Swift pack that must answer before SwiftLint is started. Node standard library only.
 *
 *   check.mjs settings   would the configuration of this project make SwiftLint use the network or write a file?
 *
 * Tried with SwiftLint 0.65.1: write_baseline writes a file into the project; parent_config and child_config may be
 * an address, which is fetched; check_for_updates asks for the latest version. A local parent or child is followed.
 * With an address written ${NAME}, or with an escape, it is fetched all the same, so a value of that kind is not read.
 * A .swiftlint.yml counts in the folder checked and in each one below it, not in a folder above.
 */

import path from 'node:path';

import { nothing, run, unknown } from '../shared/answer.mjs';
import { filesNamed } from '../shared/settings.mjs';
import { block, items, linesOf, unreadable } from '../shared/yaml-lite.mjs';
import { readText } from '../node-typescript/project.mjs';

const MAX_CONFIGS = 500;

/** What one configuration asks for: { reasons, next: [[path of a configuration it names, its own name]] }. */
function read(file, shown, namedBy) {
  const { text, missing, problem } = readText(file);
  if (missing) return { reasons: namedBy ? [`${namedBy} names ${shown}, which is not there`] : [], next: [] };
  if (text === undefined) return { reasons: [`${shown}: ${problem}`], next: [] };
  const form = unreadable(text);
  if (form) return { reasons: [`${shown} cannot be read here: ${form}`], next: [] };
  const lines = linesOf(text);
  const reasons = [];
  if (block(lines, 'write_baseline', true)) reasons.push(`${shown} sets write_baseline, which writes a file into the project`);
  const updates = block(lines, 'check_for_updates', true);
  if (updates && !/^(?:false|no|off)$/i.test(updates.value)) reasons.push(`${shown} sets check_for_updates, which uses the network`);
  const next = [];
  for (const key of ['parent_config', 'child_config']) {
    const found = block(lines, key, true);
    if (!found) continue;
    const named = items(found);
    const written = named?.some((value) => /[$\\]/.test(value)) ? null : named;
    if (!written) reasons.push(`${shown}: ${key} has a form this check does not read`);
    for (const value of written ?? []) {
      if (/^[a-z][a-z0-9+.-]+:/i.test(value) && !/^[a-z]:[\\/]/i.test(value)) reasons.push(`${shown} takes its ${key} from an address, which uses the network`);
      else next.push([path.resolve(path.dirname(file), value), shown]);
    }
  }
  return { reasons, next };
}

function settings(dir) {
  const { files, problems } = filesNamed(dir, (name) => name === '.swiftlint.yml');
  const reasons = [...problems];
  const seen = new Set();
  const queue = files.map((file) => [file]);
  while (queue.length) {
    const [file, namedBy] = queue.shift();
    if (seen.has(file)) continue;
    if (seen.size === MAX_CONFIGS) { reasons.push(`more than ${MAX_CONFIGS} configurations`); break; }
    seen.add(file);
    const one = read(file, path.relative(dir, file).split(path.sep).join('/'), namedBy);
    reasons.push(...one.reasons);
    queue.push(...one.next);
  }
  return reasons.length ? unknown(...reasons) : nothing;
}

run({ settings });
