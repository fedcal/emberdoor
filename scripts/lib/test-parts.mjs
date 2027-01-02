/**
 * The unit tests of a system, cut into parts that run side by side (issue #445). The parts are balanced by
 * the time each file took, and every test file is in exactly one of them.
 *
 *   testFiles(root)                     every file that `node --test 'plugins/<plugin>/test/<name>.test.mjs'` takes
 *   partsOf(files, count, seconds, otherwise)  `count` lists, the longest file first into the lightest list
 *   faultsOf(files, parts)              what is in no part, in two, or is not a test file: [] when whole
 *   legsOf(node, config)                the CI matrix: one leg for each system, Node line and part
 */
import fs from 'node:fs';
import path from 'node:path';

export const CONFIG_REL = 'scripts/data/test-parts.json';

export function loadParts(root) {
  const config = JSON.parse(fs.readFileSync(path.join(root, ...CONFIG_REL.split('/')), 'utf8'));
  const whole = (n) => Number.isInteger(n) && n > 0;
  if (!Object.values(config.parts ?? {}).every(whole) || !(config.otherwise > 0) || !config.seconds) {
    throw new Error(`${CONFIG_REL}: "parts" holds whole numbers, "otherwise" a number of seconds, and "seconds" is there`);
  }
  return config;
}

const entries = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []);

export function testFiles(root) {
  return entries(path.join(root, 'plugins')).filter((p) => p.isDirectory() && !p.name.startsWith('.'))
    .flatMap((p) => entries(path.join(root, 'plugins', p.name, 'test'))
      .filter((f) => !f.isDirectory() && !f.name.startsWith('.') && f.name.endsWith('.test.mjs'))
      .map((f) => `plugins/${p.name}/test/${f.name}`))
    .sort();
}

export function partsOf(files, count, seconds = {}, otherwise = 1) {
  const cost = (f) => seconds[f] ?? otherwise;
  const parts = Array.from({ length: count }, () => ({ total: 0, files: [] }));
  // Ties are settled by name and by the number of the part: every leg computes the same cut on every system.
  for (const file of [...files].sort((a, b) => cost(b) - cost(a) || (a < b ? -1 : 1))) {
    const lightest = parts.reduce((best, part) => (part.total < best.total ? part : best));
    lightest.total += cost(file);
    lightest.files.push(file);
  }
  return parts.map((part) => [...part.files].sort());
}

export function faultsOf(files, parts) {
  const times = new Map();
  for (const file of parts.flat()) times.set(file, (times.get(file) ?? 0) + 1);
  return [
    ...files.filter((f) => !times.has(f)).map((f) => `in no part: ${f}`),
    ...[...times].filter(([, n]) => n > 1).map(([f, n]) => `in ${n} parts: ${f}`),
    ...[...times.keys()].filter((f) => !files.includes(f)).map((f) => `not a test file: ${f}`),
    ...parts.flatMap((part, i) => (part.length ? [] : [`part ${i + 1} is empty`])),
  ];
}

export function legsOf(node, config) {
  return Object.entries(config.parts).flatMap(([os, parts]) =>
    node.flatMap((line) => Array.from({ length: parts }, (_, i) => ({ os, node: line, part: i + 1, parts }))));
}
