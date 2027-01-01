import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { describe, test } from 'node:test';
import { measureLoudness, parseEbur128 } from '../lib/loudness.mjs';
import { parseSubtitles } from '../lib/subtitles.mjs';
import { limitRows, mp4, ON, put, row, run, tmp } from './helpers.mjs';

const srt = (...cues) => cues.map(([a, b, text], i) => `${i + 1}\n00:00:${a} --> 00:00:${b}\n${text}\n`).join('\n');
const GOOD = srt(['00,000', '04,000', 'We wrote a check.'], ['05,000', '09,000', 'It refused the push.']);
const expect = (r, code, ...patterns) => {
  assert.equal(r.code, code, r.out + r.err);
  for (const p of patterns) assert.match(r.out, p);
};

function folder({ change = (v) => v, video = mp4({ audio: true }), subtitles = GOOD, rows, files = {} } = {}) {
  const dir = tmp();
  put(dir, 'v.mp4', video);
  put(dir, 'v.srt', subtitles);
  put(dir, 'script.txt', 'We wrote a check. It refused the push.');
  put(dir, 'description.txt', 'A short demo.');
  for (const [n, d] of Object.entries(files)) put(dir, n, d);
  put(dir, 'asset-rights.json', { rows: rows ?? [row('r1', 'v.mp4')] });
  put(dir, 'video.json', change({
    format: 'video.1', file: 'v.mp4', channel: 'linkedin', rights: 'r1', commercial: true, paid: 'no', madeWith: 'human',
    script: 'script.txt', description: 'description.txt', subtitles: [{ file: 'v.srt', language: 'en' }],
    storyboard: [{ time: '0-10', picture: 'terminal', words: 'We wrote a check.', assets: ['r1'] }],
  }));
  return dir;
}
const check = (dir) => run('check-video.mjs', [dir, '--root', dir, '--on', ON]);

describe('delivery', () => {
  test('a ready video is exit 0', () => expect(check(folder()), 0, /10\.0 s, 1080x1350, with sound/, /Not covered:/));
  test('no video.json is exit 2', () => expect(check(tmp()), 2));
  test('duration and ratio outside the channel', () => expect(check(folder({ video: mp4({ seconds: 2, width: 300, height: 1350 }), subtitles: srt(['00,000', '01,000', 'Hi']) })), 1, /2 seconds/, /0\.222 width\/height/));
  test('a size in bytes outside the channel, over and under', () => {
    expect(check(folder({ video: mp4({ audio: true, pad: 100 }) })), 1, /bytes; limit 75000 bytes/);
    const dir = folder();
    const file = put(dir, 'limits.json', limitRows('linkedin', { 'video.types': ['mp4'], 'video.maxBytes': 50_000 }));
    expect(run('check-video.mjs', [dir, '--root', dir, '--on', ON, '--channels', file]), 1, /bytes; limit 50000 fixture/);
  });
  test('another container, or an index that cannot be read, is exit 2', () => {
    expect(check(folder({ video: 'webm' })), 2, /not a PNG, JPEG, GIF, WebP, MP4 or MOV/);
    expect(check(folder({ video: mp4().subarray(0, 60) })), 2, /cut short/);
  });
});

describe('subtitles', () => {
  test('sound and no file', () => expect(check(folder({ change: (v) => ({ ...v, subtitles: [] }) })), 1, /sound and no subtitle file/));
  test('burned in needs a text file', () => expect(check(folder({ change: (v) => ({ ...v, subtitles: [], burnedIn: true }) })), 1, /burned in, and no text file/));
  test('silent needs none', () => expect(check(folder({ video: mp4(), change: (v) => ({ ...v, subtitles: [] }) })), 0));
  test('overlap, reversed and past the end, with number and time', () => {
    const bad = srt(['00,000', '05,000', 'One two'], ['04,000', '03,000', 'Three'], ['08,000', '12,000', 'Four']);
    expect(check(folder({ subtitles: bad })), 1, /cue 1 at 00:00\.000: overlaps cue 2/, /cue 2 .*ends before it starts/, /cue 3 .*after the video/);
  });
  test('speed, line length and lines with their figures', () => {
    const bad = srt(['00,000', '01,000', 'a'.repeat(50)], ['02,000', '09,000', 'a\nb\nc']);
    expect(check(folder({ subtitles: bad })), 1, /50\.0 characters a second, over 20/, /line of 50 characters, over 42/, /3 lines, over 2/);
  });
  test('a different number is a defect, other words are listed', () => {
    const changed = srt(['00,000', '04,000', 'We wrote 2 checks.']);
    const r = run('check-subtitles.mjs', [put(tmp(), 'a.srt', changed), '--language', 'en', '--script', put(tmp(), 's.txt', 'We wrote 3 checks now.')]);
    expect(r, 1, /numbers differ.*3 \(in the script only\).*2 \(in the subtitles only\)/, /not in the subtitles: now/);
  });
  test('VTT is read, and a broken block is exit 2', () => {
    assert.equal(parseSubtitles('WEBVTT\n\n00:01.000 --> 00:02.500 align:start\n<v A>Hi</v>\n').cues[0].lines[0], 'Hi');
    expect(run('check-subtitles.mjs', [put(tmp(), 'b.srt', 'hello')]), 2, /without a time line/);
  });
  test('the English figures are not applied to another language: not measured; an overlap is a defect all the same', () => {
    const long = srt(['00,000', '04,000', 'a'.repeat(60)]);
    const italian = (v) => ({ ...v, subtitles: [{ file: 'v.srt', language: 'it' }], script: undefined });
    expect(check(folder({ subtitles: long, change: italian })), 2, /no limit for "it"/);
    const bad = srt(['00,000', '05,000', 'uno'], ['04,000', '06,000', 'due']);
    expect(check(folder({ subtitles: bad, change: italian })), 1, /overlaps cue 2/);
    const dir = folder({ subtitles: long, change: italian });
    put(dir, '.emberdoor/config.json', { marketing: { maxLineChars: 80, maxLines: 2, maxCps: 20 } });
    expect(check(dir), 0);
  });
  test('a required language', () => {
    const dir = folder();
    put(dir, '.emberdoor/config.json', { marketing: { languages: ['it'] } });
    expect(check(dir), 1, /no subtitle file in "it"/);
  });
});

describe('what travels with it', () => {
  test('an asset without a row and a person without consent', () => {
    const change = (v) => ({ ...v, storyboard: [{ words: 'x', assets: ['music'], people: ['Ada'] }] });
    expect(check(folder({ change })), 1, /"music" is not in the asset-rights register/, /"Ada" is recognisable and has no consent reference/);
  });
  test('a consent reference is said to be unverified', () => {
    const change = (v) => ({ ...v, storyboard: [{ words: 'x', assets: [], people: ['Ada'] }], people: [{ who: 'Ada', consent: 'file 3' }] });
    expect(check(folder({ change })), 0, /recorded, not verified/);
  });
  test('paid: wording in the description and in the first scene', () => {
    const paid = (v) => ({ ...v, paid: 'yes' });
    expect(check(folder({ change: paid })), 1, /does not open with accepted wording/, /first scene carry no accepted wording/);
    const good = folder({ change: (v) => ({ ...paid(v), storyboard: [{ words: 'ADV', assets: [] }] }), files: { 'description.txt': 'ADV A short demo.' } });
    expect(check(good), 0);
  });
  test('realistic AI on YouTube without a label', () => {
    const change = (v) => ({ ...v, channel: 'youtube', madeWith: 'ai-generated', realistic: true });
    expect(check(folder({ change })), 1, /no label planned for youtube/);
    const dir = folder({ change });
    const file = put(dir, 'limits.json', limitRows('youtube', { 'video.types': ['mp4'], 'video.maxBytes': 1_000_000 }));
    expect(run('check-video.mjs', [dir, '--root', dir, '--on', ON, '--channels', file]), 1, /no label planned for youtube.*"We require creators/);
  });
  const MODEL = [{ madeWith: 'ai-generated', realistic: false }, { madeWith: 'ai-assisted', realistic: true }];
  test('content a model made says so in the first scene and in the description', () => {
    for (const made of MODEL) {
      expect(check(folder({ change: (v) => ({ ...v, ...made }) })), 1, /description: made by a model/, /storyboard\[0\]: made by a model/);
      const half = folder({ change: (v) => ({ ...v, ...made }), files: { 'description.txt': 'A short demo. AI-generated.' } });
      expect(check(half), 1, /storyboard\[0\]: made by a model/);
      assert.doesNotMatch(check(half).out, /description: made by a model/);
      const both = folder({
        change: (v) => ({ ...v, ...made, storyboard: [{ words: 'Made with AI. We wrote a check.', assets: ['r1'] }] }),
        files: { 'description.txt': 'A short demo, generato con l’IA.' },
      });
      expect(check(both), 0);
    }
  });
  test('a person’s work, or help that does not look real, asks for no wording', () => {
    expect(check(folder({ change: (v) => ({ ...v, madeWith: 'ai-assisted', realistic: false }) })), 0);
  });
});

const has = spawnSync('ffmpeg', ['-version']).status === 0;
/** CI sets this where it has installed ffmpeg, so that a run without it fails there instead of being skipped. */
const required = process.env.EMBERDOOR_FFMPEG_REQUIRED === '1';

describe('loudness', () => {
  test('one real run of ffmpeg reads the loudness of a sound it made', {
    skip: !has && !required && 'ffmpeg is not installed here: the real run was NOT made',
  }, () => {
    const wav = path.join(tmp(), 'tone.wav');
    const made = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=1000:duration=3', wav], { encoding: 'utf8' });
    assert.equal(made.status, 0, made.stderr ?? 'ffmpeg is required here and did not start');
    const measured = measureLoudness(wav);
    assert.equal(measured.error, undefined);
    assert.ok(measured.integrated < -5 && measured.integrated > -40, String(measured.integrated));
    assert.ok(measured.truePeak <= 0, String(measured.truePeak));
  });
  test('a target and no ffmpeg is exit 2', () => {
    const dir = folder();
    put(dir, '.emberdoor/config.json', { marketing: { loudnessTarget: -23 } });
    expect(run('check-video.mjs', [dir, '--root', dir, '--on', ON, '--ffmpeg', 'no-such-ffmpeg-here']), 2, /ffmpeg is not installed/);
  });
  // Written by hand after the layout of ffmpeg's summary; not recorded from a real run.
  test('the summary is read', () => {
    const log = 'frame\n[Parsed_ebur128_0 @ 0x1] Summary:\n\n  Integrated loudness:\n    I:         -16.2 LUFS\n\n  True peak:\n    Peak:       -1.4 dBFS\n';
    assert.deepEqual(parseEbur128(log), { integrated: -16.2, truePeak: -1.4 });
    assert.equal(parseEbur128('nothing'), null);
  });
});
