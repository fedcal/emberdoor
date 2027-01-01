/** Seeds from a brief (REQ-CRAFT-021) and remarks about colour and culture (REQ-CRAFT-027). */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPTS = path.join(PLUGIN, 'skills', 'design-palette', 'scripts');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-brief-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
let n = 0;
const file = (text) => { const f = path.join(tmp, `f${n += 1}`); fs.writeFileSync(f, typeof text === 'string' ? text : JSON.stringify(text)); return f; };
const node = (script, ...args) => { const r = spawnSync(process.execPath, [path.join(SCRIPTS, script), ...args], { encoding: 'utf8' }); return { code: r.status, all: r.stdout + r.stderr }; };

const BRIEF = '# Brief\n\nWe run a night pharmacy. Our visitors are parents who are worried and in a hurry. It must feel calm and\nawake. No red: it looks like an emergency room.\n';
const seeds = (change = {}) => ({ seeds: [
  { colour: '#0f6e84', answers: 'It must feel calm and awake.', reason: 'a deep teal is quiet and stays clear on a phone at night' },
  { colour: '#6a3fa0', answers: 'We run a night pharmacy.', reason: 'a violet near the night sky', ...change },
], avoid: [{ colour: 'red', answers: 'No red: it looks like an emergency room.' }] });
const run = (brief, s) => node('check-seeds.mjs', file(brief), ...(s ? ['--seeds', file(s)] : []));

describe('a brief with something in it', () => {
  test('its sentences are listed, to be quoted', () => {
    const r = run(BRIEF);
    assert.equal(r.code, 0, r.all);
    assert.match(r.all, /It must feel calm and awake\./, 'a sentence over two lines is one sentence');
  });
  test('seeds that quote it pass, and each gets the command that makes its palette', () => {
    const r = run(BRIEF, seeds());
    assert.equal(r.code, 0, r.all);
    assert.match(r.all, /#0f6e84 {2}answers "It must feel calm and awake\."/);
    assert.match(r.all, /generate-palette\.mjs.*--seed '#6a3fa0'/);
  });
  for (const [what, s, said] of [
    ['a sentence that is not in the brief', seeds({ answers: 'Our brand is bold and young.' }), /not in the brief/],
    ['no sentence', seeds({ answers: '' }), /names no sentence/],
    ['no reason', seeds({ reason: ' ' }), /no reason/],
    ['a colour the brief wants to avoid', seeds({ colour: '#c62828' }), /#c62828.*red.*avoid/],
    ['two seeds that are the same colour', seeds({ colour: '#0f6e85' }), /too close/],
    ['one seed only', { seeds: seeds().seeds.slice(0, 1) }, /two or three/],
    ['four seeds', { seeds: [...seeds().seeds, ...seeds().seeds] }, /two or three/],
    ['a remark about a culture with no source', seeds({ reason: 'blue means trust in Western cultures' }), /culture.*source/i],
  ]) test(`${what} is a finding`, () => { const r = run(BRIEF, s); assert.equal(r.code, 1, r.all); assert.match(r.all, said); });
});

describe('a brief with nothing in it gives one question, not a palette', () => {
  for (const [what, brief] of [['empty', ''], ['only headings', '# Brief\n\n## Audience\n\n## Feeling\n'], ['places to fill in', '# Brief\n\nAudience: TBD\n\nFeeling: <describe here>\n\nColours to avoid: ...\n'], ['one word', 'Website.'], ['only comments', '<!-- write who your customers are and how it should feel -->\n']]) test(what, () => {
    for (const s of [null, seeds()]) {
      const r = run(brief, s);
      assert.equal(r.code, 2, r.all);
      assert.match(r.all, /^QUESTION {2}/m);
      assert.equal(r.all.match(/\?/g).length, 1, 'one question');
      assert.doesNotMatch(r.all, /#[0-9a-f]{6}/i, 'no colour');
    }
  });
});

describe('what a colour means in a place', () => {
  const claims = (text) => node('check-colour-claims.mjs', file(text));
  for (const text of ['Red means luck in China.', 'In Japan, white symbolises mourning.', 'Il bianco in Giappone significa lutto.', 'Green is a sacred colour in Islamic culture.', '| Colour | Country | Meaning |\n|---|---|---|\n| Red | China | luck |', 'Purple is associated with mourning in Brazil.']) test(`no source: ${text.slice(0, 40)}`, () => {
    const r = claims(text);
    assert.equal(r.code, 1, r.all);
    assert.match(r.all, /FINDING.*f\d+:\d+/);
  });
  for (const text of ['Il rosso porta fortuna in Cina.', 'In Japan, people read white as mourning.', 'Red is auspicious.', 'Blue builds trust.', 'Il blu trasmette fiducia.', 'Rot bedeutet in China Glück.', 'Weiß steht in Japan für Trauer.', 'Le rouge porte bonheur en Chine.', 'El blanco simboliza el luto en Japón.', 'Purple is the colour of royalty.']) test(`no source either: ${text}`, () => assert.equal(claims(text).code, 1));
  for (const text of ['The gold plan is for lucky customers.', 'Blue is the colour of links.', 'The trust badge is green.', 'Read the red line twice.', 'The red button builds trust in our test.']) test(`still not a claim: ${text}`, () => assert.equal(claims(text).code, 0));
  test('with an address and the day it was read it passes, and it is listed', () => {
    const r = claims('Red means luck in China ([source](https://example.org/a), read 2026-12-31).');
    assert.equal(r.code, 0, r.all);
    assert.match(r.all, /with a source/);
  });
  test('an address with no date, or a date with no address, is not enough', () => {
    assert.equal(claims('Red means luck in China (https://example.org/a).').code, 1);
    assert.equal(claims('Red means luck in China (read 2026-12-31).').code, 1);
  });
  test('a source for another paragraph does not count', () => assert.equal(claims('Red means luck in China.\n\nSee https://example.org, read 2026-12-31.').code, 1));
  for (const text of ['Red means error in this product.', 'The office in China uses the blue badge.', 'Do not say what a colour means in a culture without a source.', 'A green button.']) test(`not a claim: ${text}`, () => assert.equal(claims(text).code, 0));
  test('nothing to read is exit 2', () => assert.equal(node('check-colour-claims.mjs').code, 2));
  test('no page of the design skills makes one', () => {
    const pages = fs.readdirSync(path.join(PLUGIN, 'skills')).filter((s) => /^(design|apply|ux|check-rendered)/.test(s)).flatMap((s) => fs.readdirSync(path.join(PLUGIN, 'skills', s), { recursive: true }).filter((f) => f.endsWith('.md')).map((f) => path.join(PLUGIN, 'skills', s, f)));
    assert.ok(pages.length > 10);
    const r = node('check-colour-claims.mjs', ...pages);
    assert.equal(r.code, 0, r.all);
  });
});
