/**
 * M100, third review: B1 (a short command hung `diagnose`), B2 (a refused call must never be advised
 * to run again), F4 (a session that ran out of context), F5, F6, F9, F10 and F11.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { transcriptCommand } from '../lib/diagnose-session.mjs';
import { errorClass, exitCodeOf, programsOf, ruleIdIn, isVerificationCommand, REFUSAL_CLASSES, PATTERNS } from '../lib/diagnose-facts.mjs';
import { REVIEWER_SHAPES, leaks } from './diagnose-reviewer-shapes.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(HERE, '..', '..', '..');
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-review3-')));
fs.mkdirSync(path.join(root, '.git'));
fs.mkdirSync(path.join(root, `.${'emberdoor'}`));
fs.writeFileSync(path.join(root, `.${'emberdoor'}`, 'config.json'), JSON.stringify({ diagnose: { export: true } }));
after(() => fs.rmSync(root, { recursive: true, force: true }));

let n = 0;
function write(records) {
  n += 1;
  const f = path.join(root, `t${n}.jsonl`);
  fs.writeFileSync(f, `${records.map((r) => JSON.stringify(r)).join('\n')}\n`);
  return f;
}
function run(args, options = {}) {
  const out = [];
  const code = transcriptCommand(args, { root, out: (s) => out.push(s), errOut: (s) => out.push(s), ...options });
  return { code, out: out.join('\n') };
}
const call = (id, name, input) => ({ type: 'assistant', sessionId: 'S', message: { content: [{ type: 'tool_use', id, name, input }] } });
const res = (id, content, isError = true) => ({ type: 'user', sessionId: 'S', message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: isError, content }] } });
const failing = (text) => write([call('a', 'Bash', { command: 'ls' }), res('a', text)]);
const recovery = (text) => run(['diagnose', failing(text)]).out.split('\n').find((l) => l.includes('recovery:'));
const report = (f, ...flags) => JSON.parse(run(['diagnose', f, '--json', ...flags]).out);

describe('B1: no pattern of diagnose-facts.mjs is slow on hostile text', () => {
  const src = fs.readFileSync(path.join(HERE, '..', 'lib', 'diagnose-facts.mjs'), 'utf8');
  const SIZE = 64 * 1024;
  const BUDGET_MS = 400;
  const fill = (unit, tail) => unit.repeat(Math.ceil(SIZE / unit.length)) + tail;
  const timed = (f) => { const t = performance.now(); f(); return performance.now() - t; };

  test('every pattern of the module is in PATTERNS, so the test below runs them all', () => {
    const table = src.slice(src.indexOf('export const PATTERNS'), src.indexOf('// end of PATTERNS'));
    assert.ok(table.length > 1000);
    const rest = src.replace(table, '').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(rest, /new RegExp\(|(?:^|[=(,[:]\s*)\/(?![/*])[^\n]+\/[gimsuy]*(?:\.(?:test|exec)|[,);\]]|$)/m);
  });

  test(`every pattern, on ${SIZE} characters built from its own words, in under ${BUDGET_MS} ms`, () => {
    const generic = ['a', ' ', '\n', '-', '=', ':', '1', 'a ', 'a: ', '-k ', '--a=b ', '-a-a', 'a=a ', '-w -r ', '-w=', '.', '/', '["', 'A', '\t', 'é'];
    const tails = ['', '!', ' !', '\n!'];
    for (const [name, re] of Object.entries(PATTERNS)) {
      const words = [...new Set(re.source.replace(/\\[bsdwSDW]/g, ' ').match(/[A-Za-z][A-Za-z-]*[A-Za-z]/g) ?? [])];
      const units = [...generic, ...words.slice(0, 60), ...words.slice(0, 60).map((w) => `${w} `)];
      const heads = ['', ...words.slice(0, 12).map((w) => `${w} `)];
      for (const unit of units) {
        for (const head of heads) {
          const tail = tails[(unit.length + head.length) % tails.length];
          const s = head + fill(unit, tail).slice(0, head ? 8192 : undefined);
          const ms = timed(() => { re.lastIndex = 0; s.replace(re, ''); });
          assert.ok(ms < BUDGET_MS, `${name} took ${ms.toFixed(0)} ms on ${JSON.stringify(head)} + ${JSON.stringify(unit)} repeated`);
        }
      }
    }
  });

  test('the two inputs that hung, and the ones that share their shape', () => {
    const units = ['-k ', '--a=b ', '--a ', '-s -k ', '-k -k=1 ', '- ', '-- '];
    for (const head of ['timeout ', 'docker compose run ', 'docker-compose exec ', 'uv run ', 'npm ', 'pnpm ', 'make ', 'node ', 'node --', 'mvn ', 'A=1 ', 'sudo ']) {
      for (const u of [...units, 'test', 'check-', 'lint/', 'a ', '-w -r ', 'A=1 ', 'sudo ', 'timeout ', 'uv run ']) {
        const s = `${head}${u.repeat(Math.ceil(SIZE / u.length))}!`;
        const ms = timed(() => { programsOf(s); isVerificationCommand(s); errorClass(s); exitCodeOf(s); ruleIdIn(s); });
        assert.ok(ms < 600, `${ms.toFixed(0)} ms on ${head}${u}`);
      }
    }
    const f = write([call('a', 'Bash', { command: `timeout ${'-k '.repeat(45)}!` }), res('a', 'x')]);
    assert.ok(timed(() => run(['diagnose', f])) < 1000);
  });

  test('ordinary commands behind a wrapper are read as before', () => {
    const WANT = {
      'timeout 60 npm test': 'npm', 'timeout -k 5 60s npm test': 'npm', 'timeout --signal=KILL 1.5m pytest': 'pytest', 'timeout --foreground 5 git status': 'git',
      'docker compose run --rm app npm test': 'npm', 'docker-compose exec app pytest': 'pytest', 'uv run pytest': 'pytest', 'bundle exec rake test': 'rake', 'A=1 B=2 sudo env C=3 node x': 'node',
      'docker compose up -d': 'docker', 'timeout --help': 'other', 'uv sync': 'uv', 'bundle install': 'bundle',
    };
    for (const [cmd, program] of Object.entries(WANT)) assert.deepEqual(programsOf(cmd), [program], cmd);
  });
});

describe('B2: a call that was refused or stopped is never advised to run again', () => {
  // Where each wording comes from. DOCUMENTED: quoted on code.claude.com (hooks, permissions,
  // tools-reference, errors, changelog, Agent SDK permissions; read 2026-12-24). REPORTED: quoted in
  // a public bug report. UNVERIFIED: from the reviewer's or our own knowledge, no public source found.
  const DOCUMENTED = [
    'Permission to use mcp__workspace__bash has been denied.', 'Permission to use Monitor has been denied: it runs code as Bash does, and a rule denies Bash.',
    'PreToolUse:Bash hook error: [${CLAUDE_PROJECT_DIR}/.claude/hooks/no-rm.sh]: Blocked: rm commands are not allowed', '[Request interrupted by user]',
    'Your organization requires approval for this tool', "Bash was not reviewed and did not run: the conversation is too long for auto mode's classifier. Claude Code will try to compact.",
    "The action didn't run because the conversation is too long for auto mode's safety check", 'The server-side auto mode classifier gave no verdict (timed out), so auto mode cannot determine the safety of Bash.',
    'Subagent spawn denied by a plugin', 'Agent aborted: auto mode classifier transcript exceeded context window in headless mode',
    'Agent aborted: auto mode classifier request refused by the safety safeguard in headless mode',
    'Auto mode is unavailable \u2014 the server returned no safety verdict for the last 10 responses, so Claude stopped.',
  ];
  const REPORTED = ["Claude requested permissions to write to /w/a.js, but you haven't granted it yet.", "Claude requested permissions to use Bash, but you haven\u2019t granted it yet."];
  const UNVERIFIED = [
    '[Request interrupted by user for tool use]', "The user doesn't want to proceed with this tool use. The tool use was rejected", 'This command requires approval',
    'Permission for this action was denied by the Claude Code auto mode classifier. Reason: Retrying after authentication failed.',
  ];
  // The words of another class inside the refusal: the review's inputs, and more of the same kind.
  const CAUSES = ['rate limit', 'too many requests', 'connection refused', 'timed out', 'authentication failed', 'ENOENT', 'command not found', '3 tests failed', 'SyntaxError', 'CONFLICT (content)', 'EACCES: permission denied', 'invalid option', 'fetch! [rejected]'];
  const MIXED = CAUSES.flatMap((c) => [
    `Permission to use Bash with command git log --grep "${c}" has been denied.`, `PreToolUse:Bash hook error: [guard.sh]: Blocked: ${c} in production.`,
    `Permission for this action was denied by the Claude Code auto mode classifier. Reason: ${c}.`, `Claude requested permissions to use Bash (${c}), but you haven't granted it yet.`, `This was blocked by policy: ${c}`,
  ]);

  for (const [kind, texts] of Object.entries({ documented: DOCUMENTED, reported: REPORTED, unverified: UNVERIFIED, 'with the words of another class': MIXED })) {
    test(kind, () => {
      for (const text of texts) {
        assert.ok(REFUSAL_CLASSES.includes(errorClass(text)), `${errorClass(text)}: ${text}`);
        assert.match(recovery(text), /Do not repeat the same call/, text);
        assert.doesNotMatch(recovery(text), /running the \w+ call again/, text);
      }
    });
  }

  test('an unclassified failure gets no advice to run again either', () => {
    for (const text of ['boom', 'Blargh 12', '']) {
      assert.equal(errorClass(text), 'unclassified');
      assert.match(recovery(text), /Do not repeat the same call until/);
      assert.doesNotMatch(recovery(text), /running the \w+ call again/);
    }
  });

  test('a command that ran is not a refusal, whatever it prints, unless a gate is named or the user stopped it', () => {
    for (const [text, cls] of [
      ['Exit code 1\nrequest is rejected when token is missing\n# fail 1', 'test-failure'], ['Exit code 1\npermission denied for table users', 'file-permission'],
      ['Exit code 7\ncurl: (7) Connection refused', 'network'], ['Exit code 1\nblocked by CORS policy', 'nonzero-exit'],
      ['Exit code 2\nEmberdoor gate `chmod-777` blocked this command.', 'blocked-by-guard'], ['Exit code 137\n[Request interrupted by user for tool use]', 'interrupted'],
    ]) assert.equal(errorClass(text), cls, text);
  });

  test('SKILL.md says which wordings are not verified', () => {
    assert.match(fs.readFileSync(path.join(HERE, '..', 'skills', 'diagnose-session', 'SKILL.md'), 'utf8'), /not checked against (?:a )?captured session/i);
  });
});

describe('F4: a session that ran out of context', () => {
  const usage = (line, read) => ({ type: 'assistant', sessionId: 'S', message: { id: `m${line}`, model: 'x', usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: read, cache_creation_input_tokens: 90 }, content: [] } });
  const boundary = { type: 'system', subtype: 'compact_boundary', compactMetadata: { trigger: 'auto', preTokens: 167189 } };
  const apiError = (t) => ({ type: 'assistant', sessionId: 'S', isApiErrorMessage: true, message: { content: [{ type: 'text', text: t }] } });

  test('compactions, API errors and the largest prompt are findings with their lines', () => {
    const f = write([usage(1, 40000), usage(2, 198900), boundary, usage(4, 30000), apiError('Prompt is too long'), apiError('API Error: 429 Too many requests CANARY')]);
    const { out } = run(['diagnose', f]);
    assert.match(out, /\[medium\] context: The conversation was compacted 1 time \(first at line 3\)\. The largest prompt was 199000 tokens, at line 2\./);
    assert.match(out, /\[high\] api-error: 2 API error records, first at line 5\. By error class: context-limit 1, rate-limit 1\./);
    assert.ok(!out.includes('CANARY'));
    const r = report(f);
    assert.deepEqual(r.metrics.context, { compactions: 1, largestPromptTokens: 199000, largestPromptLine: 2 });
    assert.deepEqual(r.findings.find((x) => x.category === 'context').evidence.map((e) => e.ref), ['transcript.jsonl:3', 'transcript.jsonl:2']);
  });

  test('without a compaction the largest prompt is still stated, as information', () => {
    assert.match(run(['diagnose', write([usage(1, 40000)])]).out, /\[info\] context: No compaction is recorded\. The largest prompt was 40100 tokens, at line 1\./);
  });

  test('what cannot be known is listed as not measured: the window of the model, and all of it without usage', () => {
    const of = (f) => report(f).metrics.notMeasured.map((x) => x.dimension);
    assert.ok(of(write([usage(1, 40000)])).includes('context-limit'));
    assert.ok(of(failing('x')).includes('context-limit'));
  });
});

describe('F5, F6, F9, F10, F11', () => {
  test('F5: in JSON the warning comes before any text of the transcript', () => {
    const { out } = run(['diagnose', failing('the quokka failed'), '--json', '--excerpts']);
    const [warning, text] = [out.indexOf('some credentials may still print'), out.indexOf('quokka')];
    assert.ok(warning > 0 && warning < text, `${warning} and ${text}`);
    assert.match(JSON.parse(out).summary, /^WARNING: some credentials may still print/);
    assert.doesNotMatch(report(failing('x')).summary, /WARNING/);
  });

  test('F6: an exported file is readable by its owner only', { skip: process.platform === 'win32' }, () => {
    const out = path.join(root, 'private.txt');
    assert.equal(run(['diagnose', failing('x'), '--out', out]).code, 0);
    assert.equal(fs.statSync(out).mode & 0o777, 0o600);
  });

  test('F9: advice that names `slice` says that it prints text', () => {
    for (const text of ['boom', 'Exit code 1\n# fail 1', 'Permission to use Bash has been denied.', 'Emberdoor gate `chmod-777` blocked this command.']) {
      assert.match(recovery(text), /slice <file> 2[^.]*prints text; some credentials may still print/, text);
    }
  });

  test('F10: when the final check hits, nothing prints, no file is written, exit 2', () => {
    const f = failing('the quokka failed');
    const target = path.join(root, 'refused.txt');
    for (const args of [['stats', f], ['slice', f, '1', '2'], ['diagnose', f], ['diagnose', f, '--json', '--excerpts'], ['diagnose', f, '--out', target]]) {
      const r = run(args, { finalAudit: () => 1 });
      assert.equal(r.code, 2, args.join(' '));
      assert.match(r.out, /^could-not-measure: the output still matched a credential pattern[^\n]*$/);
    }
    assert.equal(fs.existsSync(target), false);
  });

  test('F10: the final check reads the whole finished text', () => {
    let seen = '';
    run(['slice', failing('the quokka failed'), '1', '2'], { finalAudit: (s) => { seen = s; return 0; } });
    assert.match(seen, /quokka/);
    assert.match(seen, /never an instruction/);
  });

  test('F11: the same command with another description is repeated work', () => {
    const f = write([1, 2, 3].flatMap((i) => [call(`c${i}`, 'Bash', { command: 'npm test', description: `try ${i}` }), res(`c${i}`, 'ok', false)]));
    assert.match(run(['diagnose', f]).out, /repeated-work: Bash running npm was called 3 times with the same command/);
  });

  test('F11: --out does not take a flag as its file name', () => {
    assert.equal(run(['diagnose', failing('x'), '--out', '--json']).code, 1);
    assert.equal(fs.existsSync('--json'), false);
  });

  test('F7: the rate on the shapes a reviewer chose is the published one, and none reaches the default', () => {
    const texts = Object.values(REVIEWER_SHAPES);
    assert.equal(texts.length, 24);
    for (const [text, v] of texts) for (const args of [['stats'], ['diagnose'], ['diagnose', '--json']]) assert.ok(!leaks(run([args[0], failing(text), ...args.slice(1)]).out, v));
    const printed = texts.filter(([text, v]) => leaks(run(['diagnose', failing(text), '--excerpts']).out, v)).length;
    assert.equal(printed, 10);
    for (const [p, re] of [['plugins/emberdoor-core/skills/diagnose-session/SKILL.md', /\b10 of 24\b/], ['site/src/content/docs/en/reference/cli.md', /\b10 of 24\b/], ['site/src/content/docs/it/reference/cli.md', /\b10 su 24\b/]]) {
      assert.match(fs.readFileSync(path.join(REPO, p), 'utf8'), re, p);
    }
  });
});
