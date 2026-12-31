// Review of 2026-12-24, M1 to M4, M12, L1.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { figuresIn } from '../lib/claim-rule.mjs';
import { measureLoudness } from '../lib/loudness.mjs';
import { createReport, inside } from '../lib/report.mjs';
import { checkRights } from '../lib/rights.mjs';
import { writeTexts } from '../scripts/check-post.mjs';
import { ON, PLUGIN, png, put, run, tmp } from './helpers.mjs';

const project = (marketing) => { const root = tmp(); put(root, '.emberdoor/config.json', { marketing }); return root; };
const srt = '1\n00:00:00,000 --> 00:00:04,000\nHello.\n\n2\n00:01:25,000 --> 00:01:30,000\nLate.\n';
const imageSet = (body, extra = {}) => {
  const dir = tmp();
  put(dir, 'a.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080">${body}</svg>`);
  put(dir, 'a.png', png(1080, 1080));
  put(dir, 'image-set.json', { format: 'image-set.1', commercial: true, formats: [{ id: 'sq', width: 1080, height: 1080, source: 'a.svg', export: 'a.png', texts: [{ id: 't', box: [80, 120, 900, 120], plate: '#000000' }] }], ...extra });
  return dir;
};

test('M1: a setting of the wrong type answers 2, it does not switch its check off', () => {
  for (const marketing of [{ phoneWidth: '360px' }, { minTextPx: '11px' }, { approvers: 'Mario Rossi' }, { maxCps: '20' }, { loudnessTolerance: null }]) {
    const root = project(marketing);
    const dir = imageSet('<text id="t" x="80" y="200" font-size="24" fill="#fff">Small</text>');
    const r = run('check-image-set.mjs', [dir, '--root', root, '--on', ON]);
    assert.equal(r.code, /^ +DEFECT/m.test(r.out) ? 1 : 2, `${JSON.stringify(marketing)}: ${r.out}`);
    assert.match(r.out, /UNMEASURED/);
    assert.match(r.out, new RegExp(`marketing\\.${Object.keys(marketing)[0]}`));
  }
});

test('M2: common claims are seen', () => {
  for (const [text, fragment] of [['We are #1 in Europe', '1'], ['No.1 pick', '1'], ['1.000.000 di clienti', '1.000.000'], ['Save up-to-70% now', '70%'], ['answers in sub-50ms', '50'], ['only USD500', '500']]) {
    assert.ok(figuresIn(text).some((f) => f.fragment.includes(fragment)), `${text}: ${JSON.stringify(figuresIn(text))}`);
  }
  for (const text of ['Release 1.4.2 is out', 'MP4 and Apache-2.0, ES2022, H.264', '#launch2026 #web3']) assert.deepEqual(figuresIn(text), [], text);
});

test('M3: what cannot be read is said, not passed', () => {
  for (const body of ['<foreignObject><p>99% of banks use us</p></foreignObject>', '<text id="t" x="80" y="200" font-size="60" fill="#fff" opacity="abc">Hi</text>']) {
    const dir = imageSet(body);
    const r = run('check-image-set.mjs', [dir, '--root', dir, '--on', ON]);
    assert.equal(r.code, 2, `${body}: ${r.out}`);
    assert.match(r.out, /foreignObject|opacity/);
  }
  const faint = imageSet('<text id="t" x="80" y="200" font-size="60" fill="#fff" opacity="5%">Hi</text>');
  assert.match(run('check-image-set.mjs', [faint, '--root', faint, '--on', ON]).out, /translucent/);
});

test('M3: the end date of the licence counts as well as the end date of the row', () => {
  const report = createReport();
  const rows = [{ id: 'r', origin: 'licensed', commercialUse: 'allowed', channels: ['social'], licence: { title: 'CC-BY-4.0', expires: '2020-01-01' } }];
  checkRights(report, 'media', { rights: { rows }, ref: 'r', use: 'social', commercial: true, on: ON });
  assert.match(report.findings.map((f) => f.message).join(' '), /expired on 2020-01-01/);
});

describe('M4: what cannot be read is 2, never 1 and never a stack', () => {
  const two = (r) => { assert.equal(r.code, 2, r.out + r.err); assert.doesNotMatch(r.err, /\n\s+at /); };
  const withFile = (name, value) => { const dir = tmp(); put(dir, name, value); return dir; };
  test('malformed files', () => {
    two(run('check-post.mjs', [withFile('post.json', { format: 'post.1', posts: [{ channel: 'linkedin', text: 'x', media: 'x' }], media: 'x' }), '--on', ON]));
    two(run('check-video.mjs', [withFile('video.json', { format: 'video.1', people: [null], storyboard: [{}] }), '--on', ON]));
    two(run('check-image-set.mjs', [withFile('image-set.json', { format: 'image-set.1', formats: [null] }), '--on', ON]));
    two(run('check-image-set.mjs', [imageSet(`${'<g>'.repeat(9000)}${'</g>'.repeat(9000)}`), '--on', ON]));
  });
  test('options that are unknown or do not parse', () => {
    const file = put(tmp(), 'a.srt', srt);
    for (const extra of [['--strcit', 'x'], ['--duration', '60s'], ['--duration'], ['--on', 'banana']]) two(run('check-subtitles.mjs', [file, '--language', 'en', ...extra]));
    assert.equal(run('check-subtitles.mjs', [file, '--language', 'en', '--duration', '60']).code, 1);
  });
});

describe('M12: protections that had no test', () => {
  const linked = (target, at, type) => { try { fs.symlinkSync(target, at, type); return true; } catch { return false; } };
  test('a package file may not be a link that leads outside', (t) => {
    const dir = tmp();
    const outside = put(tmp(), 'secret.txt', 'x');
    if (!linked(outside, path.join(dir, 'a.txt'), 'file')) return t.skip('this system refuses links');
    return assert.match(inside(dir, 'a.txt').error, /leads outside/);
  });
  test('publish may not be a link, so nothing is written elsewhere', (t) => {
    const dir = tmp();
    const elsewhere = tmp();
    if (!linked(elsewhere, path.join(dir, 'publish'), 'junction')) return t.skip('this system refuses links');
    const report = createReport();
    writeTexts(report, dir, [{ channel: 'linkedin', text: 'hi' }], true);
    assert.equal(report.unmeasured.length, 1);
    return assert.deepEqual(fs.readdirSync(elsewhere), []);
  });
  test('ffmpeg has a time limit', { skip: process.platform === 'win32' && 'needs a script the system can start' }, () => {
    const slow = put(tmp(), 'ffmpeg', `#!${process.execPath}\nsetTimeout(() => {}, 8000);\n`);
    fs.chmodSync(slow, 0o755);
    const started = Date.now();
    const r = measureLoudness('x.mp4', slow, 500);
    assert.match(r.error, /did not run/);
    assert.ok(Date.now() - started < 5000);
  });
});

test('L1: Mastodon takes a GIF, as the page cited says', () => {
  const rows = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'data', 'channels.json'), 'utf8')).rows;
  assert.ok(rows.find((r) => r.channel === 'mastodon' && r.limit === 'image.types').value.includes('gif'));
});
