/**
 * A command the project's stack declares (data/stacks.json), run as written from the top of the
 * project, is the whole of its kind: the gate proposes it, so it cannot call it a part. The table is
 * read from the data, so a new entry is checked without a row here. What widens nothing: the same
 * command from another folder, with an option or a filter of its own, or failing.
 */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { loadStacks, verifyProfile } from '../lib/stacks.mjs';
import { project, user, edit, sh, failed, stop, cleanUp } from './gate-harness.mjs';

after(cleanUp);
const data = loadStacks();
const SAID = { test: 'All tests pass.', build: 'The build is green.', lint: 'Lint is clean.', typecheck: 'The type check passes.' };
/** What makes a `line` condition of the data hold, by file. */
const LINES = { 'CMakeLists.txt': 'enable_testing()\n', 'meson.build': "test('a', a)\n", Makefile: 'test:\nbuild:\nlint:\n', makefile: 'test:\nbuild:\nlint:\n', GNUmakefile: 'test:\nbuild:\nlint:\n' };

/** The files that make one condition of one entry hold. */
function satisfying(when) {
  if (!when) return {};
  if (when.any) return satisfying(when.any[0]);
  if (when.json) return { [when.json]: JSON.stringify(when.path.split('.').reduceRight((v, key) => ({ [key]: v }), 'x')) };
  if (when.text) return { [when.text]: `${when.contains}\n` };
  if (when.line) return { [when.line]: LINES[when.line] };
  return { [when.file]: '' };
}

const marker = (name) => (name.startsWith('*.') ? `App${name.slice(1)}` : name);
/** One row per entry of the data: its stack, its kind, a project where it holds, and the command as proposed there. */
const ENTRIES = data.stacks.flatMap((stack) => Object.entries(stack.profile).flatMap(([kind, entries]) => entries.map((entry) => {
  // The marker the condition names, where it names one; else the first of the stack.
  const met = satisfying(entry.when);
  const files = { ...(stack.markers.some((m) => m in met) ? {} : { [marker(stack.markers[0])]: '' }), ...met };
  const root = project({ files });
  const written = entry.cmd.split(/\{\w+\}/);
  const found = verifyProfile(root, {}, data).declared.find((d) => d.kind === kind && written.every((part) => d.cmd.includes(part)));
  return { id: stack.id, ext: stack.extensions?.[0] ?? 'js', kind, files, cmd: found?.cmd ?? null, written: entry.cmd };
})));

/** A passing output in the words of the runner. */
const OUTPUT = {
  'meson test -C build': '1/3 a OK 0.01s\n\nOk:                 3   \nFail:               0   \n',
  'ctest --test-dir build': '100% tests passed, 0 tests failed out of 5',
  'ninja -C build test': '100% tests passed, 0 tests failed out of 5',
};
const run = (row, line, output = OUTPUT[row.cmd] ?? '3 tests passed', call = sh(line, output)) => {
  const root = project({ files: row.files });
  // The continuation of a stop: a tool 0.3.5 did not know is refused once there, and the receipt follows.
  // An edit would claim the work done too, which only a test backs.
  const edits = row.kind === 'test' ? [edit(path.join(root, `src/a.${row.ext}`))] : [];
  return stop(root, SAID[row.kind], [user('do it'), ...edits, call], { stop_hook_active: true });
};

/** The edited file is in a language of the stack. */
describe('every command data/stacks.json declares is verified as written', () => {
  for (const row of ENTRIES) {
    test(`${row.id} ${row.kind}: ${row.written}`, () => {
      assert.ok(row.cmd, 'declared where its condition holds');
      const r = run(row, row.cmd);
      assert.equal(r.state, 'verified', r.receipt?.limitations.join(' ') ?? r.why ?? '');
    });
  }
});

describe('a declared command widens nothing', () => {
  const meson = ENTRIES.find((r) => r.written === 'meson test -C build');
  const ninja = ENTRIES.find((r) => r.written === 'ninja -C build test');
  for (const row of [meson, ninja]) {
    test(`${row.written}: from another folder, with an option or a filter, or failing`, () => {
      const root = row.cmd;
      for (const line of [`cd sub && ${root}`, `${root} --suite one`, `${root} -k one`, `${root} one`, root.replace('-C build', '-C other')]) {
        assert.notEqual(run(row, line).state, 'verified', line);
      }
      assert.notEqual(run(row, root, '', failed(root)).state, 'verified');
    });
  }
});
