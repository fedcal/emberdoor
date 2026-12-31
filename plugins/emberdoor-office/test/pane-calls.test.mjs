/**
 * What the pane may do, read from its source and from the files it imports, and its own tests started in Claude
 * Code's kit. Where there is no `claude` the second part is skipped, and says that it was not measured.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { floorOf, labelOf } from '../lib/floor.mjs';
import { apply, emptyOffice, view } from '../lib/office.mjs';
import { panelsFor } from '../lib/panels.mjs';
import { cellsOf, svgOf } from '../lib/paint.mjs';
import { readProject } from '../lib/project.mjs';
import { PLUGIN } from './helpers.mjs';
import { EVENTS, NOW, TRUTH, memoryReader } from './told-session.mjs';

/** Everything the pane asks of Claude Code. A new call is a decision: add it here with its reason. */
const MAY = new Set([
  'process.hookEnv', // where the record is
  'session.id', 'session.cwd', 'clock.every', 'clock.now', 'command.register',
  'fs.stat', 'fs.read', 'fs.list',
  'fs.remove', // the record, when the plugin is switched off
  'ui.open', 'ui.resolve', 'ui.invalidate',
]);
const HOOKS = ["'session.start'", "'command.run', { command: COMMAND }", "'ui.close', { id: PANE }", "'session.end', { reason: 'unload' }", "'ui.render', { component: 'Pane', requestId: PANE }"];

function filesFrom(entry, seen = new Map()) {
  if (seen.has(entry)) return seen;
  const source = fs.readFileSync(entry, 'utf8');
  seen.set(entry, source);
  for (const [, , to] of source.matchAll(/^(import|export)[^;]*?from\s+'([^']+)'/gm)) {
    assert.ok(to.startsWith('.'), `${path.basename(entry)} imports ${to}, which the pane does not have`);
    filesFrom(path.resolve(path.dirname(entry), to), seen);
  }
  return seen;
}
const code = (source) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

test('the pane calls only what is on the list, and nothing it imports can reach the network', () => {
  const files = filesFrom(path.join(PLUGIN, 'hooks', 'pane.mjs'));
  assert.ok(files.size >= 8, `${files.size} files were read`);
  for (const [file, source] of files) {
    const text = code(source);
    for (const [, noun, verb] of text.matchAll(/\$\.(\w+)\.(\w+)/g)) assert.ok(MAY.has(`${noun}.${verb}`), `${path.basename(file)} calls $.${noun}.${verb}`);
    assert.doesNotMatch(text, /\b(?:fetch|WebSocket|EventSource|XMLHttpRequest|eval|Function)\s*\(|\bimport\s*\(/, path.basename(file));
  }
});

test('the pane adds no hook that could hold a tool call or answer for a person', () => {
  const source = code(fs.readFileSync(path.join(PLUGIN, 'hooks', 'pane.mjs'), 'utf8'));
  const found = [...source.matchAll(/^\s*on\((.*?), (?:async )?\(\$/gm)].map(([, what]) => what);
  assert.deepEqual(found.sort(), [...HOOKS].sort());
});

test('the reducer says the truth of the told session, and both drawings hold every desk', async () => {
  const session = view(EVENTS.reduce(apply, emptyOffice()), NOW).sessions[0];
  const rooms = floorOf(session, NOW, panelsFor(session, EVENTS, await readProject(memoryReader('/p'), '/p')));
  const desks = rooms.flatMap((r) => r.desks);
  assert.deepEqual(desks.map((d) => [d.name, d.pose, d.gate, d.handoff?.status ?? null]), TRUTH);
  for (const width of [10, 37, 80, 512, 900]) {
    const { columns, rows, words } = cellsOf(rooms, width);
    assert.ok(columns >= 1 && columns <= 512 && rows >= 1 && rows <= 256);
    assert.equal(words.length, columns * rows * 3);
  }
  const { columns, words } = cellsOf(rooms, 120);
  const lines = [];
  for (let i = 0; i < words.length; i += 3 * columns) lines.push(Array.from({ length: columns }, (_, c) => String.fromCodePoint(words[i + c * 3])).join(''));
  const drawn = lines.join('\n');
  const svg = svgOf(rooms);
  for (const desk of desks) {
    for (const words of labelOf(desk, 15)) assert.ok(drawn.includes(words), `${words} in the cells`);
    for (const words of labelOf(desk, 12)) assert.ok(svg.includes(words), `${words} in the svg`);
  }
  assert.ok(svg.length < 131_072);
  assert.doesNotMatch(svg, /<(?:script|image|foreignObject)|href|url\(/);
});

const claude = spawnSync('claude', ['--version'], { encoding: 'utf8', timeout: 20_000 });
const skip = claude.status === 0 ? false : 'not measured: there is no claude on this machine';

test('the pane passes its own tests in the kit of Claude Code', { skip }, (t) => {
  const run = spawnSync('claude', ['plugin', 'test', PLUGIN], { encoding: 'utf8', timeout: 100_000, stdio: ['ignore', 'pipe', 'pipe'] });
  const said = `${run.stdout}${run.stderr}`;
  if (/unknown command|not available/i.test(said)) { t.skip(`not measured: ${claude.stdout.trim()} has no plugin test`); return; }
  assert.equal(run.status, 0, said);
  const [, passed] = /(\d+) pass/.exec(said) ?? [];
  assert.equal(Number(passed), 4, said);
  t.diagnostic(`${claude.stdout.trim()}: ${passed} tests of the pane passed`);
});
