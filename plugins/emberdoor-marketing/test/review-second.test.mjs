// The second review of 2026-12-31: N1, N4, N5, N7, N8.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

import { put, run, tmp } from './helpers.mjs';

const at = (script, files, config, ...args) => {
  const dir = tmp();
  put(dir, '.emberdoor/config.json', { marketing: config });
  for (const [name, body] of Object.entries(files)) put(dir, name, body);
  return run(script, [...args, '--root', dir]);
};
const is = (r, code, text) => { assert.equal(r.code, code, r.out + r.err); if (text) assert.match(r.out, text); };
const listen = (csv) => at('listen.mjs', { 'p.csv': csv }, { listening: { maxExamples: 3 } }, '--export', 'p.csv');

test('N1: with no post text beside it, a paraphrase is not printed: counts and row numbers only', () => {
  const r = listen('date,theme,handle,paraphrase\n2026-12-01,price,@carla,my boss Carla hates this thing\n');
  is(r, 0, /price: 1/);
  is(r, 0, /row\(s\) 2/);
  assert.doesNotMatch(r.out, /Carla|boss/);
  const body = listen('date,theme,body,paraphrase\n2026-12-01,price,zzz yyy,my boss Carla hates this thing\n');
  assert.doesNotMatch(body.out, /Carla|boss/);
  const half = listen('date,theme,text,paraphrase\n2026-12-01,price,a b c,unhappy with cost\n2026-12-02,price,,my boss Carla hates this thing\n');
  assert.doesNotMatch(half.out, /Carla/);
  assert.match(half.out, /e\.g\. unhappy with cost/);
});

test('N1: a language written without spaces is compared by runs of characters, and a theme cannot carry a post', () => {
  const post = 'この製品は本当にひどいと上司の田中さんも言っています';
  const r = listen(`date,theme,text,paraphrase\n2026-12-01,price,${post},上司の田中さんも言っています\n`);
  is(r, 0, /withheld/);
  assert.doesNotMatch(r.out, /田中/);
  const sentence = 'I hate this thing and my boss Carla does too';
  assert.doesNotMatch(listen(`date,theme,text\n2026-12-01,${sentence},${sentence}\n`).out, /Carla/);
  assert.doesNotMatch(listen(`date,theme\n2026-12-01,${sentence}\n`).out, /Carla/);
  assert.doesNotMatch(listen(`date,theme\n${sentence},price\n`).out, /Carla/);
});

test('N4: newsletter and email can be recorded as permitted channels', () => {
  const register = JSON.parse(fs.readFileSync(new URL('../registers/asset-rights.json', import.meta.url), 'utf8'));
  for (const channel of ['newsletter', 'email']) assert.ok(register.fields.channels.of.values.includes(channel), channel);
});

test('N5: a period alone and a version number are not claims', () => {
  const check = (text) => at('check-replies.mjs', { 'marketing/replies.json': { drafts: [{ id: 'r', text, source: 'none' }] } }, {});
  is(check('Thank you for five years with us!'), 0);
  is(check('Fixed in 1.2.34, please update.'), 0);
  is(check('You can return it within 14 days'), 1);
  is(check('It ships on 31.12.2026'), 1);
});

test('N7: a date with a time and a pair of long ids are not telephone numbers', () => {
  const links = (value) => at('check-campaign-links.mjs', { 'l.txt': `https://example.com/?utm_source=a&utm_medium=email&utm_campaign=${value}` }, { utmMediums: ['email'] }, '--links', 'l.txt');
  is(links('20261231-1530'), 0);
  is(links('1234567890-987654321'), 0);
  is(links('333-1234567'), 1);
  is(links('x'), 0, /bare/);
});

test('N8: a quote inside a regular expression hides no call, and "to do" is no basis', () => {
  const tracking = { calls: ['track('], personalData: ['email'] };
  const plan = { events: [{ name: 'signup', consent: 'a', owner: 'Ada' }] };
  is(at('tracking-check.mjs', { 'src/a.js': "const q = /[\"']/g; track('signup', { email })", 'marketing/tracking-plan.json': plan }, { tracking }, '--source', 'src'), 1, /sends email/);
  is(at('check-contacts.mjs', { 'c.csv': 'source,sourceDate,basis\nform,2026-12-01,to do\n' }, {}, 'c.csv'), 1, /no basis/);
});

test('third look: an excerpt shorter than five words is withheld', () => {
  const r = listen('date,theme,text,paraphrase\n2026-12-01,price,Honestly my boss Carla is furious with you people,boss Carla is furious\n');
  is(r, 0, /withheld/);
  assert.doesNotMatch(r.out, /Carla/);
  assert.doesNotMatch(listen('date,theme,text,paraphrase\n2026-12-01,price,この製品は本当にひどいです,ひどいで\n').out, /ひどい/);
});
