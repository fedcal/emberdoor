/**
 * M08 · Read-before-write gate.
 *
 * `track-read.mjs` (PostToolUse) records which files the session has seen; `guard-write.mjs`
 * (PreToolUse) escalates the first write to an existing file the session never read.
 * Every hook is spawned as a real process and judged on its raw stdout, exit code and stderr
 * (AUTHORING.md §1.7). The ledger key function is also unit-tested directly, because the
 * Windows path cases can only be exercised through `path.win32` on a POSIX runner.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { hookResult } from './hook-wire.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { ensureDirs, config, DEFAULT_PROTECTED_PATHS } from '../lib/emberdoor.mjs';
import { ledgerKey, sessionDirName, ledgerFile } from '../lib/read-ledger.mjs';

const HOOKS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'hooks');
const SESSION = '0b1c2d3e-4f50-6172-8394-a5b6c7d8e9f0';
const OTHER_SESSION = 'ffffffff-0000-1111-2222-333333333333';

const tmpRoots = [];
after(() => { for (const r of tmpRoots) fs.rmSync(r, { recursive: true, force: true }); });

/** Anchored with `.git` so projectRoot() stops here. */
function freshRoot() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-rbw-')));
  fs.mkdirSync(path.join(root, '.git'));
  tmpRoots.push(root);
  return root;
}

function initRoot() {
  const root = freshRoot();
  ensureDirs(root);
  return root;
}

function existing(root, rel, body = 'export const a = 1;\n') {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body);
  return file;
}

function runHook(name, input, root) {
  const { stdout, stderr, status, error } = spawnSync('node', [path.join(HOOKS, name)], {
    input: JSON.stringify({ cwd: root, ...input }), encoding: 'utf8', cwd: root,
  });
  return hookResult({ stdout, stderr, status, error }, name);
}

const write = (root, file, session = SESSION, tool = 'Write') =>
  runHook('guard-write.mjs', {
    hook_event_name: 'PreToolUse', session_id: session, tool_name: tool,
    tool_input: tool === 'Edit' ? { file_path: file, old_string: 'a', new_string: 'b' } : { file_path: file, content: 'x\n' },
  }, root);

const read = (root, file, session = SESSION) =>
  runHook('track-read.mjs', {
    hook_event_name: 'PostToolUse', session_id: session, tool_name: 'Read',
    tool_input: { file_path: file }, tool_response: { type: 'text' },
  }, root);

const wrote = (root, file, session = SESSION, tool = 'Write') =>
  runHook('track-read.mjs', {
    hook_event_name: 'PostToolUse', session_id: session, tool_name: tool,
    tool_input: { file_path: file, content: 'x\n' }, tool_response: {},
  }, root);

const decision = (out) => out?.hookSpecificOutput?.permissionDecision;
const configure = (root, cfg) => fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify(cfg));
const override = (root, expires) => fs.writeFileSync(path.join(root, '.emberdoor', 'overrides.json'),
  JSON.stringify({ overrides: [{ gate: 'read-before-write', reason: 'bulk regeneration of fixtures', expires }] }));

describe('read-before-write: exit criteria (ROADMAP M08)', () => {
  test('the first Write to an unread existing file escalates (PreToolUse/ask)', () => {
    const root = initRoot();
    const file = existing(root, 'src/a.ts');
    const out = write(root, file);
    assert.equal(out.hookSpecificOutput.hookEventName, 'PreToolUse');
    assert.equal(decision(out), 'ask');
    assert.match(out.hookSpecificOutput.permissionDecisionReason, /src\/a\.ts/);
    assert.match(out.hookSpecificOutput.permissionDecisionReason, /read-before-write/, 'the escalation names its override gate id');
    const events = fs.readFileSync(path.join(root, '.emberdoor', 'metrics', 'events.jsonl'), 'utf8');
    assert.match(events, /"gate":"read-before-write"/, 'every escalation is counted');
  });

  test('an Edit to an unread existing file is a warning in context, never an ask (M100, REQ-BENCH-E-005)', () => {
    const root = initRoot();
    const out = write(root, existing(root, 'src/a.ts'), SESSION, 'Edit');
    assert.equal(decision(out), undefined);
    assert.match(out.hookSpecificOutput.additionalContext, /read-before-write/);
    const log = fs.readFileSync(path.join(root, '.emberdoor', 'metrics', 'events.jsonl'), 'utf8');
    assert.match(log, /"kind":"gate_warned","gate":"read-before-write"/);
    assert.doesNotMatch(log, /"kind":"gate_escalated","gate":"read-before-write"/);
  });

  test('F8: an Edit that can touch text it does not name still asks: replace_all, or an empty old_string', () => {
    const edit = (input) => {
      const root = initRoot();
      return decision(runHook('guard-write.mjs', { hook_event_name: 'PreToolUse', session_id: SESSION, tool_name: 'Edit', tool_input: { file_path: existing(root, 'src/a.ts'), new_string: 'y', ...input } }, root));
    };
    assert.equal(edit({ old_string: 'e', replace_all: true }), 'ask');
    assert.equal(edit({ old_string: '' }), 'ask');
    assert.equal(edit({}), 'ask');
    assert.equal(edit({ old_string: 'const a = 1', replace_all: false }), undefined);
  });

  test('M100 replay of the two definite misses: Read then Edit across roots, Write then Edit across roots', () => {
    const main = initRoot();
    const sibling = initRoot();
    const readFile = existing(sibling, 'src/r.ts');
    const wroteFile = existing(sibling, 'src/w.ts');
    // The session's cwd is the main checkout while it reads and writes in the sibling worktree.
    read(main, readFile);
    wrote(main, wroteFile);
    // The edit arrives with the sibling as cwd (a subagent, or a `cd`): another ledger root.
    const asked = (file) => decision(runHook('guard-write.mjs', {
      hook_event_name: 'PreToolUse', session_id: SESSION, tool_name: 'Write', tool_input: { file_path: file, content: 'x\n' },
    }, sibling));
    assert.equal(asked(readFile), undefined, 'Read in one root, write checked in the file\'s own root');
    assert.equal(asked(wroteFile), undefined, 'Write in one root, write checked in the file\'s own root');
  });

  test('M100: an unread whole-file Write still escalates', () => {
    const root = initRoot();
    assert.equal(decision(write(root, existing(root, 'src/u.ts'))), 'ask');
  });

  test('silent after a Read of the same file', () => {
    const root = initRoot();
    const file = existing(root, 'src/a.ts');
    assert.equal(read(root, file), null, 'the tracker never speaks');
    assert.equal(write(root, file), null);
  });

  test('silent before `emberdoor init` — and the tracker creates no .emberdoor tree', () => {
    const root = freshRoot();
    const file = existing(root, 'src/a.ts');
    assert.equal(read(root, existing(root, 'src/b.ts')), null);
    assert.equal(write(root, file), null);
    assert.ok(!fs.existsSync(path.join(root, '.emberdoor')), 'a project that never opted in gets no state written');
  });

  test('silent under enforcement: off', () => {
    const root = initRoot();
    configure(root, { enforcement: 'off' });
    assert.equal(write(root, existing(root, 'src/a.ts')), null);
  });

  test('silent under its own flag: readBeforeWrite: false', () => {
    const root = initRoot();
    configure(root, { readBeforeWrite: false });
    assert.equal(write(root, existing(root, 'src/a.ts')), null);
  });

  test('still fires under enforcement: warn — a level never disables a gate whose flag is on (fact-0009)', () => {
    const root = initRoot();
    configure(root, { enforcement: 'warn' });
    assert.equal(decision(write(root, existing(root, 'src/a.ts'))), 'ask');
  });

  test('silent under an unexpired override', () => {
    const root = initRoot();
    override(root, '2099-12-31');
    assert.equal(write(root, existing(root, 'src/a.ts')), null);
  });

  test('fires under an expired override', () => {
    const root = initRoot();
    override(root, '2000-01-01');
    assert.equal(decision(write(root, existing(root, 'src/a.ts'))), 'ask');
  });

  test('writing a new file is never gated', () => {
    const root = initRoot();
    assert.equal(write(root, path.join(root, 'src', 'brand-new.ts')), null);
    assert.equal(write(root, path.join(root, 'brand-new.md'), undefined), null);
  });
});

describe('read-before-write: "first" write and session scope', () => {
  test('a file this session wrote is not gated on the next Edit (new file, then Edit)', () => {
    const root = initRoot();
    const file = path.join(root, 'src', 'created.ts');
    assert.equal(write(root, file), null, 'new file: not gated');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'x\n'); // the Write the runtime performs
    assert.equal(wrote(root, file), null, 'PostToolUse records the successful write');
    assert.equal(write(root, file, SESSION, 'Edit'), null, 'the session already knows this file');
  });

  test('once an escalated write has gone through, the second write is silent', () => {
    const root = initRoot();
    const file = existing(root, 'src/a.ts');
    assert.equal(decision(write(root, file)), 'ask');
    wrote(root, file); // the user approved; PostToolUse fires only on success
    assert.equal(write(root, file), null);
  });

  test('a write the user declined is asked again (nothing was recorded)', () => {
    const root = initRoot();
    const file = existing(root, 'src/a.ts');
    assert.equal(decision(write(root, file)), 'ask');
    assert.equal(decision(write(root, file)), 'ask');
  });

  test('a Read in one session does not satisfy another session', () => {
    const root = initRoot();
    const file = existing(root, 'src/a.ts');
    read(root, file, SESSION);
    assert.equal(decision(write(root, file, OTHER_SESSION)), 'ask');
  });

  test('reading a different file does not satisfy this one', () => {
    const root = initRoot();
    read(root, existing(root, 'src/b.ts'));
    assert.equal(decision(write(root, existing(root, 'src/a.ts'))), 'ask');
  });

  test('a relative file_path and its absolute form are the same file', () => {
    const root = initRoot();
    const file = existing(root, 'src/a.ts');
    read(root, 'src/a.ts');
    assert.equal(write(root, file), null);
  });

  test('Grep on a single file counts as reading it; Grep on a directory marks nothing beneath it', () => {
    const root = initRoot();
    const a = existing(root, 'src/a.ts');
    const b = existing(root, 'src/b.ts');
    const grep = (p) => runHook('track-read.mjs', {
      hook_event_name: 'PostToolUse', session_id: SESSION, tool_name: 'Grep',
      tool_input: { pattern: 'export', path: p }, tool_response: {},
    }, root);
    assert.equal(grep(path.join(root, 'src')), null);
    assert.equal(decision(write(root, b)), 'ask', 'a directory grep is not a read of every file under it');
    assert.equal(grep(a), null);
    assert.equal(write(root, a), null);
  });

  test('no session_id: the gate stays silent and the tracker records nothing', () => {
    const root = initRoot();
    const file = existing(root, 'src/a.ts');
    assert.equal(runHook('guard-write.mjs', { tool_name: 'Write', tool_input: { file_path: file, content: 'x' } }, root), null);
    assert.equal(runHook('track-read.mjs', { tool_name: 'Read', tool_input: { file_path: file } }, root), null);
    assert.ok(!fs.existsSync(path.join(root, '.emberdoor', 'scratch', 'no-session')));
  });

  test('a secret is still denied first, before the read check', () => {
    const root = initRoot();
    const file = existing(root, 'src/a.ts');
    const out = runHook('guard-write.mjs', {
      session_id: SESSION, tool_name: 'Write',
      tool_input: { file_path: file, content: `const k = "AKIA${'1234567890ABCDEF'}";` },
    }, root);
    assert.equal(decision(out), 'deny');
  });
});

describe('read-before-write: the ledger records paths only as hashes', () => {
  test('the ledger holds neither file content nor a plaintext path', () => {
    const root = initRoot();
    const secretBody = 'TOP-SECRET-BODY-7f3a\n';
    const file = existing(root, 'src/very-distinctive-name.ts', secretBody);
    read(root, file);
    const ledger = ledgerFile(root, SESSION);
    assert.ok(ledger && fs.existsSync(ledger), 'the read was recorded');
    assert.ok(ledger.startsWith(path.join(root, '.emberdoor', 'scratch') + path.sep), 'state lives in scratch, which init gitignores');
    const text = fs.readFileSync(ledger, 'utf8');
    assert.ok(!text.includes('TOP-SECRET-BODY'), 'no content');
    assert.ok(!text.includes('very-distinctive-name'), 'no plaintext path');
    for (const line of text.trim().split('\n')) assert.match(line, /^[0-9a-f]{64}$/);
  });

  test('a hostile session_id cannot escape the scratch directory', () => {
    for (const id of ['../../etc', '..', 'a/b', 'C:\\x', '', ' '.repeat(3), 'x'.repeat(500)]) {
      const name = sessionDirName(id);
      if (!String(id).trim()) { assert.equal(name, null); continue; }
      assert.match(name, /^[A-Za-z0-9_-]{1,128}$/, `unsafe session id ${JSON.stringify(id)} became ${name}`);
    }
    assert.equal(sessionDirName(SESSION), SESSION, 'a UUID is used as is');
  });
});

describe('read-before-write: Windows paths', () => {
  const win = { platform: 'win32' };

  test('drive-letter case, separators and relative forms map to one key', () => {
    const k1 = ledgerKey('C:\\Repo\\src\\a.ts', 'C:\\Repo', win);
    assert.equal(ledgerKey('c:/repo/src/a.ts', 'C:\\Repo', win), k1);
    assert.equal(ledgerKey('src\\a.ts', 'C:\\Repo', win), k1);
    assert.equal(ledgerKey('src/A.TS', 'c:\\repo', win), k1, 'NTFS is case-insensitive');
    assert.equal(ledgerKey('C:\\Repo\\src\\..\\src\\a.ts', 'C:\\Repo', win), k1);
  });

  test('different Windows files keep different keys', () => {
    assert.notEqual(ledgerKey('C:\\Repo\\src\\a.ts', 'C:\\Repo', win), ledgerKey('C:\\Repo\\src\\b.ts', 'C:\\Repo', win));
    assert.notEqual(ledgerKey('C:\\Repo\\a.ts', 'C:\\Repo', win), ledgerKey('D:\\Repo\\a.ts', 'C:\\Repo', win));
  });

  test('POSIX keys stay case-sensitive', () => {
    const posix = { platform: 'linux' };
    assert.notEqual(ledgerKey('/repo/A.ts', '/repo', posix), ledgerKey('/repo/a.ts', '/repo', posix));
    assert.equal(ledgerKey('a.ts', '/repo', posix), ledgerKey('/repo/./a.ts', '/repo', posix));
  });
});

describe('protectedPaths: lint, formatter and coverage-threshold configs', () => {
  test('the defaults cover lint, formatter and coverage-threshold configs', () => {
    const globs = config(freshRoot()).protectedPaths;
    assert.deepEqual(globs, DEFAULT_PROTECTED_PATHS);
    for (const g of ['.github/workflows/**', '**/*.lock', 'package-lock.json', 'db/migrations/**']) {
      assert.ok(globs.includes(g), `the original default ${g} is kept`);
    }
  });

  const cases = [
    '.eslintrc.json', 'packages/web/.eslintrc.cjs', 'eslint.config.mjs', '.eslintrc',
    '.prettierrc', '.prettierrc.yaml', 'prettier.config.js', 'biome.json', '.editorconfig',
    '.stylelintrc.json', 'ruff.toml', '.flake8', '.pylintrc', '.golangci.yml', 'rustfmt.toml',
    '.nycrc', '.nycrc.json', '.c8rc.json', '.coveragerc', 'codecov.yml', 'jest.config.ts',
    'apps/api/vitest.config.mts', 'karma.conf.js',
  ];
  for (const rel of cases) {
    test(`a write to ${rel} escalates as a protected path`, () => {
      const root = initRoot();
      const out = runHook('guard-write.mjs', {
        tool_name: 'Write', tool_input: { file_path: path.join(root, rel), content: '{}' },
      }, root);
      assert.equal(decision(out), 'ask');
      assert.match(out.hookSpecificOutput.permissionDecisionReason, /protected pattern/);
    });
  }

  test('regression: a double-star-slash glob matches at the root and nested (`**/*.lock` never matched before M08)', () => {
    const root = initRoot();
    for (const rel of ['yarn.lock', 'packages/a/Cargo.lock']) {
      const out = runHook('guard-write.mjs', {
        tool_name: 'Write', tool_input: { file_path: path.join(root, rel), content: '{}' },
      }, root);
      assert.equal(decision(out), 'ask', `${rel} must match **/*.lock`);
    }
  });

  test('ordinary source files and manifests are not protected paths', () => {
    const root = initRoot();
    for (const rel of ['src/eslint-rules.ts', 'package.json', 'pyproject.toml', 'docs/prettier.md']) {
      const out = runHook('guard-write.mjs', {
        tool_name: 'Write', tool_input: { file_path: path.join(root, rel), content: '{}' },
      }, root);
      assert.equal(out, null, `${rel} must not escalate`);
    }
  });
});

describe('track-read.mjs is wired on PostToolUse', () => {
  test('hooks.json registers track-read for Read and Grep, and for the writes that make a file known', () => {
    const cfg = JSON.parse(fs.readFileSync(path.join(HOOKS, 'hooks.json'), 'utf8'));
    const entry = cfg.hooks.PostToolUse.find((e) => e.hooks.some((h) => (h.args || []).some((a) => a.endsWith('/hooks/track-read.mjs'))));
    assert.ok(entry, 'track-read.mjs is registered on PostToolUse');
    const tools = entry.matcher.split('|');
    for (const t of ['Read', 'Grep', 'Write', 'Edit', 'NotebookEdit']) assert.ok(tools.includes(t), `matcher includes ${t}`);
  });
});
