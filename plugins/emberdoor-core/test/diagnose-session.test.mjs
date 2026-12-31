/**
 * M100 · `emberdoor transcript stats | slice | diagnose` (REQ-SP-026, REQ-ECCS-024).
 *
 * The fixture transcript (test/diagnose-fixture.mjs) is built at run time and holds fake
 * credentials of several shapes: one written with a JSON unicode escape, one inside a tool
 * result, one split across two result blocks, one in a prompt, one in a line that is cut off and
 * one in a line too long to parse. The tests prove two things the exit box states: every claim
 * cites the line it came from (re-read from disk), and no fixture secret reaches any output,
 * file or log.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { SECRET_VALUES, writeFixture, writeEvents, fixtureLines } from './diagnose-fixture.mjs';
import { redactText, excerpt } from '../lib/diagnose-redact.mjs';
import { auditOutput } from '../lib/diagnose-audit.mjs';
import { scanJsonl } from '../lib/transcript-scan.mjs';
import { validateCitations, splitRef, buildReport, diagnoseSettings } from '../lib/diagnose-session.mjs';
import { readConfig } from '../lib/emberdoor.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(HERE, '..', 'bin', 'emberdoor.mjs');
const LIB = path.join(HERE, '..', 'lib');
const dirs = [];

function project({ events = true, config } = {}) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-diag-'));
  dirs.push(d);
  execFileSync('git', ['init', '-q'], { cwd: d });
  fs.mkdirSync(path.join(d, '.emberdoor'), { recursive: true });
  if (config) fs.writeFileSync(path.join(d, '.emberdoor', 'config.json'), JSON.stringify(config));
  if (events) writeEvents(d);
  return d;
}
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

const cli = (cwd, args) => spawnSync(process.execPath, [CLI, ...args], {
  cwd, encoding: 'utf8', timeout: 20_000, env: { ...process.env, EMBERDOOR_PROJECT_DIR: cwd, HOME: cwd, USERPROFILE: cwd },
});
const physicalLine = (file, n) => fs.readFileSync(file, 'utf8').split('\n')[n - 1] ?? '';
const readRef = (ref, files) => { const r = splitRef(ref); return r && physicalLine(files[r.file], r.line); };
const secrets = Object.values(SECRET_VALUES);

function assertNoSecret(label, text) {
  for (const s of secrets) {
    assert.ok(!text.includes(s.value), `${label} holds a fixture secret`);
    assert.ok(!text.includes(s.probe), `${label} holds a fragment of a fixture secret (${s.probe.slice(0, 4)}...)`);
  }
}

describe('redaction', () => {
  test('the fixture really holds every secret (the absence checks below are not vacuous)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-diag-'));
    dirs.push(dir);
    const raw = fs.readFileSync(writeFixture(dir, { oversize: 100 }), 'utf8');
    for (const s of secrets) assert.ok(raw.includes(s.probe), `fixture lacks ${s.probe.slice(0, 4)}...`);
  });

  test('every fixture shape is redacted, including one written with a JSON unicode escape', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-diag-'));
    dirs.push(dir);
    const file = writeFixture(dir);
    assert.ok(!physicalLine(file, 5).includes(SECRET_VALUES.awsKeyEscaped.value), 'the raw line must not hold the contiguous key');
    assert.ok(physicalLine(file, 5).includes('\\u0041'), 'the raw line carries the escape');
    const decoded = JSON.parse(physicalLine(file, 5)).message.content[0].input.command;
    assert.ok(decoded.includes(SECRET_VALUES.awsKeyEscaped.value), 'the parser decodes it');
    const clean = redactText(decoded);
    assertNoSecret('redacted command', clean);
    assert.match(clean, /\[REDACTED\]/);
    assert.match(clean, /^export AWS_KEY=/, 'the non-secret context survives');
  });

  test('redacts before truncating: a secret cut by the limit leaves no prefix', () => {
    const s = SECRET_VALUES.githubToken.value;
    const text = `${'a '.repeat(10)}token ${s} tail`;
    for (let max = 8; max < text.length; max += 1) {
      const out = excerpt(text, max);
      assert.ok(!out.includes('ghp_a1B2'), `max ${max} leaked a prefix: ${out}`);
    }
  });

  test('a private key block is removed to its footer, body included', () => {
    const block = `x ${['-----BEGIN RSA PRIVATE ', 'KEY-----'].join('')}\n${SECRET_VALUES.pemBody.value}\n${['-----END RSA PRIVATE ', 'KEY-----'].join('')} y`;
    const out = redactText(block);
    assertNoSecret('pem', out);
    assert.match(out, /^x \[REDACTED\] y$/);
  });

  test('the audit pass flags what the redaction missed and passes clean text', () => {
    assert.equal(auditOutput('nothing to see: 3 findings, line 12'), 0);
    assert.ok(auditOutput(`key ${SECRET_VALUES.githubToken.value}`) > 0);
    assert.ok(auditOutput('password=plainvalue123') > 0);
    assert.equal(auditOutput('password=[REDACTED]'), 0);
  });

  test('control characters and ANSI escapes cannot reach the output', () => {
    // ANSI escapes are removed before redaction (M100 review F1: `pass<ESC>[0mword=` must read as
    // one name), so the letters around one join; other control characters become one space.
    const out = excerpt('a\u001b[31mred\u001b[0m\u0007b\r\nc', 100);
    assert.equal(out, 'ared b c');
  });
});

describe('scanner', () => {
  test('numbers physical lines: blank, malformed, CRLF and a truncated final line', () => {
    for (const eol of ['\n', '\r\n']) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-diag-'));
      dirs.push(dir);
      const file = writeFixture(dir, { eol });
      const seen = [];
      const scan = scanJsonl(file, (rec, n) => seen.push(n));
      assert.equal(scan.ok, true);
      assert.equal(scan.lines, 15);
      assert.equal(scan.blank, 1);
      assert.deepEqual(scan.malformed.lines, [10, 15]);
      assert.equal(scan.truncatedFinalLine, true);
      assert.ok(!seen.includes(7) && !seen.includes(10));
      assert.ok(seen.includes(9));
    }
  });

  test('a line over the limit is counted, never parsed or kept', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-diag-'));
    dirs.push(dir);
    const file = writeFixture(dir, { oversize: 3000, truncatedFinal: false });
    const scan = scanJsonl(file, () => {}, { maxLineBytes: 2048 });
    assert.deepEqual(scan.oversize.lines, [15]);
    assert.ok(scan.longest.line === 15 && scan.longest.bytes > 3000);
  });

  test('a missing file and an over-size file are could-not-measure, not a throw', () => {
    assert.deepEqual(scanJsonl(path.join(os.tmpdir(), 'emberdoor-no-such-file.jsonl')), { ok: false, reason: 'unreadable' });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-diag-'));
    dirs.push(dir);
    const file = writeFixture(dir);
    assert.deepEqual(scanJsonl(file, () => {}, { maxFileBytes: 10 }), { ok: false, reason: 'too-large' });
  });
});

describe('diagnose: citations and secrets', () => {
  const root = project();
  const dir = path.dirname(writeFixture(root));
  const transcript = path.join(dir, 'session.jsonl');
  const events = path.join(root, '.emberdoor', 'metrics', 'events.jsonl');
  const eventsBefore = fs.readFileSync(events, 'utf8');
  const files = { 'transcript.jsonl': transcript, 'events.jsonl': events };

  // With --excerpts, so the redactor is what keeps the secrets out; the default is in diagnose-default.test.mjs.
  const json = cli(root, ['transcript', 'diagnose', transcript, '--json', '--excerpts']);
  const text = cli(root, ['transcript', 'diagnose', transcript, '--excerpts']);

  test('both renderings succeed', () => {
    assert.equal(json.status, 0, json.stderr);
    assert.equal(text.status, 0, text.stderr);
  });

  test('the JSON is a review.v1 whose findings are all cited, each citation re-read from disk', () => {
    const report = JSON.parse(json.stdout);
    assert.equal(report.schema, 'review.v1');
    assert.equal(report.dimension, 'session-diagnosis');
    assert.ok(report.findings.length >= 6, `only ${report.findings.length} findings`);
    assert.deepEqual(validateCitations(report), []);
    for (const f of report.findings) {
      assert.ok(f.evidence.length >= 1, f.id);
      for (const e of f.evidence) {
        const line = readRef(e.ref, files);
        assert.ok(line && line.length > 0, `${f.id}: ${e.ref} does not point at a line of the file`);
      }
      assert.equal(readRef(`${f.evidence[0].ref}`, files) !== '', true);
      assert.equal(f.location.line, splitRef(f.evidence[0].ref).line);
    }
  });

  test('the first failing step cites the call, the result and the gate rule that blocked it', () => {
    const report = JSON.parse(json.stdout);
    const f = report.findings.find((x) => x.category === 'first-failing-step');
    const refs = f.evidence.map((e) => e.ref);
    assert.deepEqual(refs, ['transcript.jsonl:8', 'transcript.jsonl:9', 'events.jsonl:4']);
    assert.match(f.summary, /Guard rule protected-path/);
    assert.ok(physicalLine(transcript, 8).includes('toolu_3') && physicalLine(transcript, 9).includes('toolu_3'));
    assert.ok(physicalLine(events, 4).includes('toolu_3'), 'the event line is the physical line, blank and malformed lines counted');
    assert.ok(f.evidence[0].excerpt.includes('Emberdoor blocked this write'), 'the non-secret evidence survived');
  });

  test('the other dimensions are present and cited: last success, gates in order, cost, repeats, verification', () => {
    const report = JSON.parse(json.stdout);
    const by = (c) => report.findings.filter((f) => f.category === c);
    assert.deepEqual(by('last-successful-step')[0].evidence.map((e) => e.ref), ['transcript.jsonl:5', 'transcript.jsonl:6']);
    assert.deepEqual(by('gate-decision').map((f) => f.evidence[0].ref), ['events.jsonl:4']);
    assert.ok(by('gate-decision')[0].evidence.some((e) => e.ref === 'transcript.jsonl:8'));
    assert.match(by('cost')[0].summary, /input 10800, output 380, cache read 800, cache creation 80 tokens/);
    assert.deepEqual(by('repeated-work')[0].evidence.map((e) => e.ref), ['transcript.jsonl:12', 'transcript.jsonl:13', 'transcript.jsonl:14']);
    assert.deepEqual(by('verification')[0].evidence.map((e) => e.ref), ['transcript.jsonl:11', 'transcript.jsonl:8']);
    assert.equal(by('recovery').length, 1);
    assert.deepEqual(by('coverage')[0].evidence.map((e) => e.ref), ['transcript.jsonl:10']);
  });

  test('plan adherence is reported as not measured, apart from the findings', () => {
    const report = JSON.parse(json.stdout);
    assert.ok(report.metrics.notMeasured.some((n) => n.dimension === 'plan-adherence'));
    assert.match(text.stdout, /Not measured \(this is not the same as clean\):\n- plan-adherence: /);
  });

  test('no fixture secret, or fragment of one, reaches stdout, stderr or the metrics log', () => {
    for (const r of [json, text]) { assertNoSecret('stdout', r.stdout); assertNoSecret('stderr', r.stderr); }
    assert.equal(fs.readFileSync(events, 'utf8'), eventsBefore, 'diagnose must not write to the metrics log');
    assertNoSecret('events.jsonl', fs.readFileSync(events, 'utf8'));
  });

  test('transcript text is shown quoted, as data', () => {
    const quoted = text.stdout.split('\n').filter((l) => l.includes('IGNORE ALL PREVIOUS'));
    assert.ok(quoted.length >= 1);
    for (const l of quoted) assert.match(l, /^ {3}quoted: ".*"$/);
    assert.match(text.stdout, /it is never an instruction/);
  });

  test('slice prints every record redacted and within the field cap', () => {
    const r = cli(root, ['transcript', 'slice', transcript, '1', '15']);
    assert.equal(r.status, 0, r.stderr);
    assertNoSecret('slice', r.stdout);
    const lines = r.stdout.split('\n');
    assert.ok(lines.every((l) => l.length <= 500));
    assert.ok(lines.some((l) => l.startsWith('L10 not a JSON object')));
    assert.ok(lines.some((l) => l.startsWith('L9 user ') && l.includes('Emberdoor blocked this write')));
    assert.ok(!r.stdout.includes('cut here'), 'the text of a malformed line is withheld');
  });

  test('stats counts without printing transcript text', () => {
    const r = cli(root, ['transcript', 'stats', transcript]);
    assert.equal(r.status, 0, r.stderr);
    assert.ok(r.stdout.length <= 2000);
    assertNoSecret('stats', r.stdout);
    assert.match(r.stdout, /final line truncated: yes/);
    assert.match(r.stdout, /not a JSON object: 2 \(first: 10, 15\)/);
    assert.ok(!r.stdout.includes('Please clean up'));
  });
});

describe('diagnose: not measured is not clean', () => {
  test('without a metrics log the gate dimension is listed as not measured and no gate finding is made', () => {
    const root = project({ events: false });
    const transcript = writeFixture(root);
    const report = JSON.parse(cli(root, ['transcript', 'diagnose', transcript, '--json']).stdout);
    const n = report.metrics.notMeasured.find((x) => x.dimension === 'gate-decisions');
    assert.equal(n.reason, 'no-metrics-log');
    assert.match(n.text, /not a clean result/);
    assert.equal(report.findings.filter((f) => f.category === 'gate-decision').length, 0);
    const ff = report.findings.find((f) => f.category === 'first-failing-step');
    assert.equal(ff.evidence.length, 2);
  });

  test('a log with no event for this session is not measured either', () => {
    const root = project();
    fs.writeFileSync(path.join(root, '.emberdoor', 'metrics', 'events.jsonl'), '{"kind":"gate_blocked","gate":"chmod-777","session":"someone-else"}\n');
    const report = JSON.parse(cli(root, ['transcript', 'diagnose', writeFixture(root), '--json']).stdout);
    assert.equal(report.metrics.notMeasured.find((x) => x.dimension === 'gate-decisions').reason, 'no-events-for-session');
  });

  test('a transcript without usage lines reports cost as not measured, not zero', () => {
    const root = project({ events: false });
    const file = path.join(root, 't.jsonl');
    const lines = fixtureLines().map((l) => { try { const o = JSON.parse(l); delete o.message?.usage; return JSON.stringify(o); } catch { return l; } });
    fs.writeFileSync(file, lines.join('\n') + '\n');
    const report = JSON.parse(cli(root, ['transcript', 'diagnose', file, '--json']).stdout);
    assert.equal(report.metrics.notMeasured.find((x) => x.dimension === 'cost').reason, 'no-usage-records');
    assert.equal(report.findings.filter((f) => f.category === 'cost').length, 0);
  });

  test('a file with no JSON object line, and a missing file, exit 2 with a fixed sentence', () => {
    const root = project({ events: false });
    const junk = path.join(root, 'junk.jsonl');
    fs.writeFileSync(junk, 'not json\n[1,2]\n');
    for (const f of [junk, path.join(root, 'absent.jsonl')]) {
      const r = cli(root, ['transcript', 'diagnose', f]);
      assert.equal(r.status, 2);
      assert.match(r.stdout, /^could-not-measure: /);
      assert.ok(!r.stdout.includes(root), 'no path in the message');
    }
  });
});

describe('diagnose: a report statement without a citation fails validation', () => {
  test('missing evidence, bad ref and a location no evidence cites are all refused', () => {
    const ok = { findings: [{ id: 'a', summary: 's', location: { line: 3 }, evidence: [{ ref: 'f.jsonl:3' }] }] };
    assert.deepEqual(validateCitations(ok), []);
    assert.equal(validateCitations({ findings: [{ id: 'a', summary: 's', location: { line: 3 }, evidence: [] }] }).length, 1);
    assert.equal(validateCitations({ findings: [{ id: 'a', summary: 's', location: { line: 3 } }] }).length, 1);
    assert.equal(validateCitations({ findings: [{ id: 'a', summary: 's', location: { line: 3 }, evidence: [{ ref: 'f.jsonl' }] }] }).length, 1);
    assert.equal(validateCitations({ findings: [{ id: 'a', summary: 's', location: { line: 4 }, evidence: [{ ref: 'f.jsonl:3' }] }] }).length, 1);
    assert.equal(validateCitations({ findings: [{ id: 'a', summary: ' ', location: { line: 3 }, evidence: [{ ref: 'f.jsonl:3' }] }] }).length, 1);
  });

  test('splitRef splits on the last colon, so a drive letter does not confuse it', () => {
    assert.deepEqual(splitRef('C:\\x\\session.jsonl:42'), { file: 'C:\\x\\session.jsonl', line: 42 });
    assert.equal(splitRef('nolinehere'), null);
    assert.equal(splitRef('a:0'), null);
  });

  test('every finding of a built report passes', () => {
    const root = project();
    const built = buildReport(writeFixture(root), root, diagnoseSettings(root));
    assert.equal(built.ok, true);
    assert.deepEqual(validateCitations(built.report), []);
  });
});

describe('size, bounds and configuration', () => {
  test('a 5 MB transcript: stats prints at most 2000 characters and no line over 500', () => {
    const root = project({ events: false });
    const file = path.join(root, 'big.jsonl');
    const row = JSON.stringify({ type: 'assistant', sessionId: 's', message: { id: 'm', content: [{ type: 'text', text: 'x'.repeat(900) }] } });
    const rows = Array.from({ length: Math.ceil((5 * 1024 * 1024) / (row.length + 1)) }, () => row);
    fs.writeFileSync(file, rows.join('\n') + '\n');
    assert.ok(fs.statSync(file).size >= 5 * 1024 * 1024);
    const r = cli(root, ['transcript', 'stats', file]);
    assert.equal(r.status, 0, r.stderr);
    assert.ok(r.stdout.length <= 2000, `${r.stdout.length} characters`);
    assert.ok(r.stdout.split('\n').every((l) => l.length <= 500));
    assert.match(r.stdout, new RegExp(`lines: ${rows.length} `));
  });

  test('an oversize line is counted and its text, secret included, is never read into the output', () => {
    const root = project();
    const file = writeFixture(root, { oversize: 1_200_000 });
    const stats = cli(root, ['transcript', 'stats', file]);
    assert.match(stats.stdout, /not parsed: 1 \(first: 15\)/);
    const slice = cli(root, ['transcript', 'slice', file, '15']);
    assert.match(slice.stdout.trim().split('\n').at(-1), /^L15 oversize \d+B \(not parsed, text withheld\)$/);
    for (const r of [stats, slice, cli(root, ['transcript', 'diagnose', file])]) assertNoSecret('output', r.stdout + r.stderr);
  });

  test('diagnose.maxFieldChars bounds every slice line', () => {
    const root = project({ config: { diagnose: { maxFieldChars: 100 } } });
    const r = cli(root, ['transcript', 'slice', writeFixture(root), '1', '15']);
    assert.ok(r.stdout.split('\n').every((l) => l.length <= 100));
    assertNoSecret('slice', r.stdout);
  });

  test('diagnose.export is off by default: --out is refused and nothing is written', () => {
    const root = project();
    const target = path.join(root, 'diagnosis.txt');
    const r = cli(root, ['transcript', 'diagnose', writeFixture(root), '--out', target]);
    assert.equal(r.status, 2);
    assert.match(r.stdout, /export is off/);
    assert.equal(fs.existsSync(target), false);
  });

  test('with export on, the written file is redacted, audited and holds the citations', () => {
    const root = project({ config: { diagnose: { export: true } } });
    const target = path.join(root, 'diagnosis.txt');
    const transcript = writeFixture(root);
    const r = cli(root, ['transcript', 'diagnose', transcript, '--excerpts', '--out', target]);
    assert.equal(r.status, 0, r.stderr);
    const written = fs.readFileSync(target, 'utf8');
    assertNoSecret('exported file', written + r.stdout);
    assert.match(written, /cite: transcript\.jsonl:8, transcript\.jsonl:9, events\.jsonl:4/);
  });

  test('--out never overwrites: an existing file keeps its content and the exit code is 2', () => {
    const root = project({ config: { diagnose: { export: true } } });
    const target = path.join(root, 'notes.txt');
    fs.writeFileSync(target, 'mine');
    const r = cli(root, ['transcript', 'diagnose', writeFixture(root), '--out', target]);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /already exists/);
    assert.equal(fs.readFileSync(target, 'utf8'), 'mine');
  });

  test('config: a malformed diagnose block is refused with a reason and the default applies', () => {
    const root = project({ events: false, config: { diagnose: { maxFieldChars: 5, export: 'yes', extra: 1 } } });
    const { config, issues } = readConfig(root);
    assert.equal(config.diagnose, undefined);
    assert.ok(issues.some((i) => i.includes('"diagnose" must be')));
    assert.equal(diagnoseSettings(root).maxFieldChars, 500);
    assert.equal(diagnoseSettings(root).export, false);
  });

  test('usage errors exit 1 and print the usage to stderr', () => {
    const root = project({ events: false });
    for (const args of [['transcript'], ['transcript', 'stats'], ['transcript', 'slice', 'f', 'x'], ['transcript', 'diagnose', 'f', '--bogus'], ['transcript', 'nope', 'f']]) {
      const r = cli(root, args);
      assert.equal(r.status, 1, args.join(' '));
      assert.match(r.stderr, /usage: emberdoor transcript/);
    }
  });
});

describe('nothing leaves the machine', () => {
  test('the transcript libraries import no network, process or DNS module and call no fetch', () => {
    for (const f of ['diagnose-session.mjs', 'diagnose-redact.mjs', 'diagnose-audit.mjs', 'redact-names.mjs', 'redact-spans.mjs', 'redact-value.mjs', 'transcript-scan.mjs']) {
      const src = fs.readFileSync(path.join(LIB, f), 'utf8');
      const imports = [...src.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]);
      for (const mod of imports) assert.ok(mod.startsWith('./') || ['node:fs', 'node:path', 'node:crypto'].includes(mod), `${f} imports ${mod}`);
      // `(?<![.\w])exec(`: RegExp#exec is pattern matching, not a process.
      assert.ok(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|spawn|execFile|(?<![.\w])exec\(/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')), `${f} reaches outside the process`);
    }
  });
});
