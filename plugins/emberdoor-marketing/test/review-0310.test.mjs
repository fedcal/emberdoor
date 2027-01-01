// The review of 2026-12-31 on wave/customers: each test is one reproduction.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

import { withoutComments } from '../lib/comments.mjs';
import { put, run, tmp } from './helpers.mjs';

const project = (files, config = {}) => {
  const dir = tmp();
  put(dir, '.emberdoor/config.json', { marketing: config });
  for (const [name, body] of Object.entries(files)) put(dir, name, body);
  return dir;
};
const is = (r, code, text) => { assert.equal(r.code, code, r.out + r.err); if (text) assert.match(r.out, text); };
const table = (head, ...rows) => `${head}\n${rows.join('\n')}\n`;
const at = (script, files, config, ...args) => run(script, [...args, '--root', project(files, config)]);
const profile = { '.emberdoor/compliance/profile.json': { schema: 'emberdoor-legal.profile', facts: { 'markets.eu': true } } };
const segment = { id: 's1', rule: 'r', size: 2, sizeSource: 'x', sizeOn: '2026-12-01', grade: 'B', mailing: true };

test('H1: markets.eu is read from the facts of the profile Emberdoor writes', () => {
  is(at('check-segments.mjs', { ...profile, 'marketing/segments.json': { segments: [segment] } }), 1, /no consent basis/);
  const message = { id: 'm', trigger: 't', segment: 's', template: 't.md', claimLedger: 't.md', frequencyCap: '1', stop: 'x', owner: 'Ada' };
  is(at('check-lifecycle.mjs', { ...profile, 't.md': 'x', 'marketing/lifecycle.json': { messages: [message] } }), 1, /no consent basis/);
});

test('H2: a right for social media covers social channels only; a copy file is checked too', () => {
  const rights = { '.emberdoor/registers/asset-rights.json': { rows: [{ file: 'a.png', channels: ['social'] }] } };
  const check = (channel) => at('check-assets.mjs', { ...rights, 'content-calendar.csv': table('channel,asset', `${channel},a.png`) });
  is(check('LinkedIn'), 0);
  is(check('print'), 1, /not permitted on print/);
  is(check('site'), 1);
  is(check('email'), 1);
  const copy = (md) => at('check-assets.mjs', { ...rights, 'a.png': 'x', 'b.png': 'x', 'copy/p.md': md }, {}, '--copy', 'copy');
  is(copy('---\nchannel: linkedin\n---\n![a](../a.png)'), 0);
  is(copy('---\nchannel: print\n---\n![a](../a.png)'), 1, /copy\/p\.md: a\.png is not permitted on print/);
  is(copy('![b](../b.png)'), 1, /b\.png has no row/);
});

test('H3: an excerpt of a post is never printed', () => {
  const post = 'I hate this thing and my boss Carla does too honestly';
  const check = (paraphrase) => at('listen.mjs', { 'p.csv': table('date,theme,handle,text,paraphrase', `2026-12-01,price,@carla,${post},${paraphrase}`) }, { listening: { maxExamples: 2 } }, '--export', 'p.csv');
  for (const excerpt of ['I hate this thing and my boss Carla does too', 'my boss Carla', 'Honestly: I HATE this thing and my boss']) {
    const r = check(excerpt);
    is(r, 0, /1 example\(s\) withheld/);
    assert.doesNotMatch(r.out, /boss|Carla|HATE/);
  }
  is(check('unhappy about the price'), 0, /e\.g\. unhappy about the price/);
  // With no post to compare against, nothing shows that a paraphrase is not the post itself.
  const bare = at('listen.mjs', { 'p.csv': table('date,theme,paraphrase', '2026-12-01,price,my boss Carla hates it') }, { listening: { maxExamples: 2 } }, '--export', 'p.csv');
  assert.doesNotMatch(bare.out, /Carla/);
});

test('M3: minified HTML, a base path, a broken escape, the 404 page and two languages', () => {
  const page = (lang, title, body = '') => `<html lang=${lang}><title>${title}</title><meta name=description content=d><link rel=canonical href=https://example.com/>${body}`;
  const files = { 'dist/index.html': page('en', 'Home', '<a href=/base/it/>it</a><a href="/100%/">x</a>'), 'dist/it/index.html': page('it', 'Home', '<a href=/base/>en</a>'), 'dist/404.html': '<title>No</title>', 'dist/robots.txt': 'x', 'dist/sitemap.xml': 'x' };
  is(at('check-site.mjs', files, { site: { maxDepth: 2, basePath: '/base/' } }, 'dist'), 0);
});

test('M4: a page that cannot be reached from the home page is found, and a redirect is followed', () => {
  const page = (title, body = '') => `<title>${title}</title><meta name="description" content="d"><link rel="canonical" href="https://example.com/">${body}`;
  const base = { 'dist/robots.txt': 'x', 'dist/sitemap.xml': 'x', 'dist/en/index.html': page('En') };
  is(at('check-site.mjs', { ...base, 'dist/index.html': '<title>r</title><link rel="canonical" href="https://example.com/en/"><meta http-equiv="refresh" content="0; url=/en/">' }, { site: { maxDepth: 2 } }, 'dist'), 0);
  is(at('check-site.mjs', { ...base, 'dist/index.html': page('Home', '<a href="/en/">en</a>'), 'dist/a.html': page('A', '<a href="/b.html">b</a>'), 'dist/b.html': page('B', '<a href="/a.html">a</a>') }, { site: { maxDepth: 2 } }, 'dist'), 1, /a\.html: \[unreachable\]/);
});

test('M5: nested properties are read; comments, other functions and strings are not calls', () => {
  const tracking = { calls: ['track(', "gtag('event',"], personalData: ['email', 'name'] };
  const plan = { events: [{ name: 'signup', consent: 'a', owner: 'Ada' }] };
  const check = (code, file = 'src/a.js') => at('tracking-check.mjs', { [file]: code, 'marketing/tracking-plan.json': plan }, { tracking }, '--source', 'src');
  is(check("track('signup', { plan: 'a', user: { email: e } })"), 1, /sends email/);
  is(check("gtag('event', 'signup', { name })"), 1, /sends name/);
  is(check("track('signup', { label: 'name, email', list: [email] }); untrack('cookie'); // track('x')\n/* track('y') */"), 0);
  is(check("<p>don't</p><script>track('signup')</script><p>track('z')</p>", 'src/a.html'), 0);
});

test('M8: reply drafts: periods, month names, currency codes and old versions', () => {
  const check = (text, source = 'none') => at('check-replies.mjs', { 'policy/r.md': 'version: 3\n', 'docs/a.md': 'x', 'marketing/replies.json': { drafts: [{ id: 'r', text, source }] } });
  for (const text of ['You can return it within 14 days', 'It ships on December 31, 2026', 'It is EUR 10', 'Rimborso entro 14 gg', 'Entro il 31 dicembre']) is(check(text), 1, /no source/);
  is(check('Refund within 14 days', 'policy/r.md@3'), 0);
  is(check('Refund within 14 days', 'policy/r.md@2'), 1, /version 3/);
  is(check('Refund within 14 days', 'policy/r.md'), 1, /version/);
  is(check('See the page from 2026-12-01', 'docs/a.md'), 0);
});

test('M9: a value nobody recognises is never read as fine', () => {
  is(at('check-segments.mjs', { ...profile, 'marketing/segments.json': { segments: [{ ...segment, mailing: 'yes' }] } }), 2, /mailing/);
  const { mailing, ...silent } = segment;
  is(at('check-segments.mjs', { ...profile, 'marketing/segments.json': { segments: [silent] } }), 2);
  is(at('check-segments.mjs', { ...profile, 'marketing/segments.json': { segments: [{ ...segment, mailing: false, synthetic: 'true' }] } }), 2, /synthetic/);
  const def = { name: 's', event: 'e', source: 'a', model: 'm', window: 'w', metric: 'x' };
  is(at('check-conversions.mjs', { 'marketing/tracking-plan.json': { conversions: [def] }, 'r.json': { figures: [{ conversion: 's', kind: 'roas' }] } }, {}, 'r.json'), 2, /roas/);
  const field = { name: 'email', personal: true, systemOfRecord: true, deletion: 'None' };
  const map = { 'marketing/customer-data-map.json': { tools: [{ id: 'crm', fields: [field] }] } };
  is(at('check-data-map.mjs', { ...map, 'c.json': { connectors: [{ id: 'crm' }] } }, {}, '--catalogue', 'c.json'), 1, /no deletion path/);
  is(at('check-data-map.mjs', { ...map, 'c.json': { crm: {} } }, {}, '--catalogue', 'c.json'), 1, /UNMEASURED .*connectors/);
  const head = 'date,slot,channel,owner,status,asset,text,sponsored,disclosure';
  const cal = (...rows) => at('check-calendar.mjs', { 'content-calendar.csv': table(head, ...rows) }, { channelLimits: { x2: 100 } }, '--on', '2026-12-31');
  is(cal('2026-12-01,09:00,x2,Ada,Scheduled,a,t,no,'), 1, /past-scheduled/);
  is(cal('2027-01-01,9:00,x2,Ada,draft,a,t,no,', '2027-01-01,09:00,x2,Ada,draft,a,t,no,'), 1, /collision/);
  is(cal('2027-01-01,09:00,x2,Ada,queued,a,t,no,'), 2, /queued/);
  const report = { attributionModels: ['last-click'] };
  is(at('campaign-report.mjs', { 'r.json': { attributionModel: 'magic' } }, { report }, '--check', 'r.json'), 1, /magic/);
  is(at('check-partners.mjs', { 'content-calendar.csv': table('channel,sponsored,partner,market', 'x,maybe,,it'), 'marketing/partners.json': { partners: [] } }), 2, /maybe/);
});

test('M9: a figure written the Italian way is not read as a smaller one', () => {
  const report = { attributionModel: 'm', attributionModels: ['m'], columns: { channel: 'channel', spend: 'spend', currency: 'currency', clicks: 'clicks' }, metrics: {} };
  is(at('campaign-report.mjs', { 'e.csv': table('channel,spend,currency,clicks', 'ads,1.000,EUR,5') }, { report }, '--export', 'e.csv'), 2, /1\.000/);
  is(at('campaign-report.mjs', { 'e.csv': table('channel,spend,currency,clicks', 'ads,10,EUR,many') }, { report }, '--export', 'e.csv'), 2, /many/);
});

test('M11 and M12: no personal data is printed, and a campaign number is not a telephone', () => {
  const config = { utmMediums: ['email'] };
  const links = (value, extra = '') => at('check-campaign-links.mjs', { 'l.txt': `https://example.com/?utm_medium=email&utm_campaign=${value}${extra}` }, config, '--links', 'l.txt');
  const r = links('Ada.Rossi%40example.com');
  is(r, 1, /line 1: \[personal-data\]/);
  assert.doesNotMatch(r.out + r.err, /rossi/i);
  const source = '&utm_source=a';
  is(links('12345678901', `${source}&utm_id=2026-12-31-01`), 0);
  is(links('2026-12-31-01', source), 0);
  for (const phone of ['%2B393331234567', '333-1234567', '02.123.4567.89', '+39+333+1234567']) is(links(phone, source), 1, /personal-data/);
});

test('M14: the dated limit of a published page wins over a larger one in the configuration', () => {
  const head = 'date,slot,channel,owner,status,asset,text,sponsored,disclosure';
  const check = (length, limits) => at('check-calendar.mjs', { 'content-calendar.csv': table(head, `2027-01-01,09:00,linkedin,Ada,draft,a,${'x'.repeat(length)},no,`) }, { channelLimits: limits }, '--on', '2026-12-31');
  is(check(4000, { linkedin: 9000 }), 1, /limit of linkedin is 3000/);
  is(check(2000, {}), 0);
  is(check(200, { linkedin: 100 }), 1, /is 100/);
});

test('L2: an allowed destination is a host, not the beginning of a text', () => {
  const url = 'https://example.com.evil.test/?utm_source=g&utm_medium=c&utm_campaign=x';
  is(at('check-paid-search.mjs', { 'dist/index.html': 'x', 'e.csv': table('campaign,url', `x,${url}`), 'media-plan.csv': table('campaign', 'x') }, { siteHosts: [], allowedDestinations: ['https://example.com'] }, '--export', 'e.csv', '--site', 'dist'), 1, /not in the built site/);
});

test('M8: both plugins carry the same patterns for a price, a period and a date', () => {
  const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
  assert.equal(read('../lib/statements.mjs'), read('../../emberdoor-support/lib/statements.mjs'));
});

test('a script tag closed with a space or a word after its name closes the script', () => {
  const tracking = { calls: ['track('], personalData: ['email'] };
  const plan = { events: [{ name: 'signup', consent: 'a', owner: 'Ada' }] };
  const check = (code) => at('tracking-check.mjs', { 'src/a.html': code, 'marketing/tracking-plan.json': plan }, { tracking }, '--source', 'src');
  is(check("<script>track('signup', { email })</script >"), 1, /sends email/);
  is(check("<script>track('signup', { email })</script data-x>"), 1, /sends email/);
  is(check("<!-- <script>track('signup', { email })</script> --><p>"), 1, /never emitted/);
});

test('comments are read once: `--!>` ends one, an open one runs to the end, a script holds text', () => {
  assert.equal(withoutComments('a<!-- b -->c<!-- d --!>e<!-->f<!--->g'), 'a c e f g');
  assert.equal(withoutComments('a<!--!> b'), 'a ');
  assert.equal(withoutComments('a<!<!-- -->-- b'), 'a<! -- b');
  assert.equal(withoutComments('<script>"<!--"</script><!-- x -->y'), '<script>"<!--"</script> y');
});
