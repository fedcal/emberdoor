// The logic of the film player (src/lib/film.mjs) and the step that fetches the films for the build.
// Run: node --test site/test/film.test.mjs
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { chapterAt, clock, filmFiles, keyAction, megabytes, parseVtt, readChoices, spoken, writeChoices } from '../src/lib/film.mjs';
import { fetchFilm } from '../scripts/fetch-film.mjs';
import film from '../src/data/film.json' with { type: 'json' };

test('clock: minutes and two digits of seconds, never a negative or a NaN', () => {
  assert.deepEqual([0, 5.9, 65.7, 272, 3600, -1, NaN, undefined].map(clock), ['0:00', '0:05', '1:05', '4:32', '60:00', '0:00', '0:00', '0:00']);
});

test('spoken time says the units in both languages', () => {
  assert.equal(spoken(83, 'en'), '1 minute 23 seconds');
  assert.equal(spoken(121, 'en'), '2 minutes 1 second');
  assert.equal(spoken(40, 'it'), '40 secondi');
  assert.equal(spoken(61, 'it'), '1 minuto 1 secondo');
  assert.equal(spoken(0, 'en'), '0 seconds');
});

test('the manifest: seven chapters from the start, in order, inside the film, named in both languages', () => {
  assert.equal(film.chapters.length, 7);
  assert.equal(film.chapters[0].start, 0);
  for (const [i, c] of film.chapters.entries()) {
    assert.ok(c.name.it && c.name.en);
    assert.ok(c.start < film.seconds && (i === 0 || c.start > film.chapters[i - 1].start));
  }
});

test('the chapter at a time', () => {
  const at = (t) => chapterAt(film.chapters, t).name.en;
  assert.equal(at(0), 'Why');
  assert.equal(at(40.79), 'Why');
  assert.equal(at(40.8), 'How it works');
  assert.equal(at(999), 'Try it');
  assert.equal(at(NaN), 'Why');
});

const store = (start) => {
  const data = new Map(start === undefined ? [] : [['emberdoor-film', start]]);
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), data };
};
const DEFAULTS = { muted: false, volume: 1, subtitles: 'off', speed: 1 };

test('choices: defaults when nothing is kept, and what was kept comes back', () => {
  assert.deepEqual(readChoices(() => store()), DEFAULTS);
  const s = store();
  writeChoices(() => s, { muted: true, volume: 0.4, subtitles: 'en', speed: 1.5 });
  assert.deepEqual(readChoices(() => s), { muted: true, volume: 0.4, subtitles: 'en', speed: 1.5 });
});

test('choices: a value that is not one of ours is dropped, one by one', () => {
  assert.deepEqual(readChoices(() => store('{"muted":"yes","volume":7,"subtitles":"fr","speed":3}')), DEFAULTS);
  assert.deepEqual(readChoices(() => store('{"volume":0,"speed":0.75,"extra":1}')), { ...DEFAULTS, volume: 0, speed: 0.75 });
  for (const bad of ['not json', 'null', '[1]', '3']) assert.deepEqual(readChoices(() => store(bad)), DEFAULTS);
});

test('choices: storage that cannot be reached is not an error', () => {
  const refused = () => { throw new Error('SecurityError'); };
  assert.deepEqual(readChoices(refused), DEFAULTS);
  assert.equal(writeChoices(refused, DEFAULTS), false);
  assert.equal(writeChoices(() => ({ setItem: refused }), DEFAULTS), false);
});

const press = (key, on = 'player', more = {}) => keyAction({ key, ...more }, on);

test('keys of the player', () => {
  assert.deepEqual(press(' '), { do: 'toggle' });
  assert.deepEqual(press('K'), { do: 'toggle' });
  assert.deepEqual(press('ArrowLeft'), { do: 'seek', by: -5 });
  assert.deepEqual(press('ArrowRight', 'timeline'), { do: 'seek', by: 5 });
  assert.deepEqual(press('j'), { do: 'seek', by: -10 });
  assert.deepEqual(press('l'), { do: 'seek', by: 10 });
  assert.deepEqual(press('ArrowUp'), { do: 'volume', by: 0.1 });
  assert.deepEqual(press('ArrowDown'), { do: 'volume', by: -0.1 });
  assert.deepEqual(press('ArrowUp', 'timeline'), { do: 'seek', by: 5 });
  assert.deepEqual(press('m'), { do: 'music' });
  assert.deepEqual(press('c'), { do: 'subtitles' });
  assert.deepEqual(press('f'), { do: 'fullscreen' });
  assert.deepEqual(press('0'), { do: 'part', share: 0 });
  assert.deepEqual(press('7'), { do: 'part', share: 0.7 });
  assert.deepEqual(press('Home'), { do: 'part', share: 0 });
  assert.deepEqual(press('End'), { do: 'part', share: 1 });
});

test('keys left to the browser: modifiers, lists, the volume slider, Space on a control, Tab and Escape', () => {
  for (const mod of ['ctrlKey', 'metaKey', 'altKey']) assert.equal(press('f', 'player', { [mod]: true }), null);
  for (const key of [' ', 'k', 'm', 'ArrowDown', '3', 'Home']) assert.equal(press(key, 'select'), null);
  for (const key of ['ArrowLeft', 'ArrowUp', 'Home', 'End']) assert.equal(press(key, 'volume'), null);
  assert.deepEqual(press('m', 'volume'), { do: 'music' });
  assert.equal(press(' ', 'control'), null);
  assert.deepEqual(press('k', 'control'), { do: 'toggle' });
  for (const key of ['Tab', 'Escape', 'Enter', 'x', 'Shift']) assert.equal(press(key), null);
});

test('subtitles are read into cues', () => {
  const cues = parseVtt('WEBVTT\r\n\r\n00:00:00.000 --> 00:00:06.800\r\nOne.\r\n\r\n2\r\n00:01:06.867 --> 00:01:18.200 line:0\r\nTwo\r\n[<i>note</i> &amp; more]\r\n\r\nNOTE nothing\r\n');
  assert.deepEqual(cues, [
    { start: 0, lines: ['One.'] },
    { start: 66.867, lines: ['Two', '[note & more]'] },
  ]);
});

test('file names are those the film is made with, and a size is in decimal megabytes', () => {
  const f = filmFiles('it');
  assert.deepEqual([f.video, f.silent, f.poster, f.subtitles.en], ['emberdoor-v1-it.mp4', 'emberdoor-v1-it-muto.mp4', 'emberdoor-v1-it-poster.jpg', 'emberdoor-v1-it.en.vtt']);
  assert.equal(megabytes(23_786_758), '24');
});

// ---- the films at build time ----
const NAMES = ['it', 'en'].flatMap((l) => { const f = filmFiles(l); return [f.video, f.silent, f.poster, f.subtitles.it, f.subtitles.en]; });
const sha = (v) => createHash('sha256').update(v).digest('hex');
const manifest = { release: 'film-v1', sha256: Object.fromEntries(NAMES.map((n) => [n, sha(n)])) };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'film-'));
const served = (body) => async (url) => new Response(body(url.split('/').pop()), { status: 200 });

test('no release named: nothing is fetched and nothing is written', async () => {
  const out = path.join(tmp(), 'film');
  assert.deepEqual(await fetchFilm({ release: null, sha256: {} }, out, () => assert.fail('a request was made')), []);
  assert.equal(fs.existsSync(out), false);
});

test('every file of the release is fetched, checked, and not fetched again', async () => {
  const out = tmp();
  assert.equal((await fetchFilm(manifest, out, served((name) => name))).length, NAMES.length);
  assert.deepEqual(fs.readdirSync(out).sort(), [...NAMES].sort());
  assert.deepEqual(await fetchFilm(manifest, out, () => assert.fail('fetched again')), []);
  fs.rmSync(out, { recursive: true, force: true });
});

test('a wrong checksum, a missing checksum or a missing file stops the build and leaves no file', async () => {
  for (const [m, get] of [
    [manifest, served(() => 'other bytes')],
    [{ release: 'film-v1', sha256: { [NAMES[0]]: sha(NAMES[0]) } }, served((name) => name)],
    [manifest, async () => new Response('', { status: 404 })],
    [{ ...manifest, release: '../../x' }, served((name) => name)],
  ]) {
    const out = tmp();
    await assert.rejects(fetchFilm(m, out, get));
    assert.deepEqual(fs.readdirSync(out), []);
    fs.rmSync(out, { recursive: true, force: true });
  }
});
