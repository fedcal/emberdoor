import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkRows } from '../../emberdoor-core/lib/registers.mjs';
import fs from 'node:fs';
import { put, run, tmp } from './helpers.mjs';

const project = (files, config = {}) => {
  const dir = tmp();
  put(dir, '.emberdoor/config.json', { marketing: config });
  for (const [name, body] of Object.entries(files)) put(dir, name, body);
  return dir;
};
const is = (r, code, text) => { assert.equal(r.code, code, r.out + r.err); if (text) assert.match(r.out, text); };
const eu = { '.emberdoor/compliance/profile.json': { schema: 'emberdoor-legal.profile', facts: { 'markets.eu': true } } };
const registry = { '.emberdoor/registers/metric-registry.json': { rows: ['signups', 'm-spend', 'm-ctr', 'm-cpc', 'm-cpa'].map((id) => ({ id })) } };
const table = (head, ...rows) => `${head}\n${rows.join('\n')}\n`;

test('campaign links: tags, case, medium and personal data, each 0, 1 or 2', () => {
  const links = (text, config = { utmMediums: ['email', 'social'] }) => { const d = project({ 'l.txt': text }, config); return run('check-campaign-links.mjs', ['--root', d, '--links', 'l.txt']); };
  const ok = 'https://example.com/?utm_source=news&utm_medium=email&utm_campaign=launch';
  is(links(ok), 0);
  is(links('https://example.com/?utm_source=news'), 1, /\[tags\] no utm_medium/);
  is(links(`${ok}\n${ok.replace('launch', 'Launch')}`), 1, /\[case\] launch and Launch differ only by case/);
  is(links(ok.replace('=email', '=banner')), 1, /\[medium\]/);
  is(links(ok.replace('=launch', '=ada%40example.com')), 1, /\[personal-data\]/);
  is(links(ok, {}), 2, /utmMediums/);
  is(links('no links here'), 2);
});

const segment = { id: 's1', rule: 'signed up', size: 20, sizeSource: 'export.csv', sizeOn: '2026-12-01', grade: 'B', mailing: true, consentBasis: 'consent/newsletter.md' };
const segments = (over, extra = eu) => run('check-segments.mjs', ['--root', project({ ...extra, 'marketing/segments.json': { segments: [{ ...segment, ...over }] } })]);

test('segments: grade, sourced size and the consent basis in the EU', () => {
  is(segments({}), 0);
  is(segments({ consentBasis: '' }), 1, /no consent basis/);
  is(segments({ grade: undefined }), 1, /no evidence grade/);
  is(segments({ synthetic: true }), 1, /cannot carry a grade/);
  is(segments({ sizeOn: undefined }), 1);
  is(segments({}, {}), 2, /markets\.eu/);
});

test('marketing plan: baseline, known metric and a budget that adds up', () => {
  const plan = { period: '2027-Q1', budget: { amount: 100, currency: 'EUR' }, objectives: [{ id: 'o1', metric: 'signups', baseline: { value: 1, on: '2026-12-01', source: 'x' }, target: 5, by: '2027-03-31' }], segments: ['s1'], channels: [{ id: 'email', budget: 60 }, { id: 'social', budget: 40 }] };
  const check = (p) => run('check-plan.mjs', ['--root', project({ ...registry, 'marketing/segments.json': { segments: [segment] }, ...(p ? { 'marketing/plan.json': p } : {}) })]);
  is(check(plan), 0);
  is(check({ ...plan, objectives: [{ ...plan.objectives[0], baseline: undefined }] }), 1, /o1: has no baseline/);
  is(check({ ...plan, objectives: [{ ...plan.objectives[0], metric: 'none' }] }), 1, /not in the registry/);
  is(check({ ...plan, channels: [{ id: 'email', budget: 60 }] }), 1, /sum to 60/);
  is(check({ ...plan, segments: ['s9'] }), 1, /s9/);
  is(check(null), 2);
});

test('brand kit: named files exist and identity files have rights', () => {
  const files = { 'n.md': 'x', 't.json': '{}', 'v.json': '{}', 'font.woff2': 'x', '.emberdoor/registers/asset-rights.json': { rows: [{ file: 'font.woff2' }] } };
  const kit = { nameRules: 'n.md', tokens: 't.json', voice: 'v.json', identity: ['font.woff2'] };
  const check = (k, f = files) => run('check-brand-kit.mjs', ['--root', project({ ...f, 'marketing/brand-kit.json': k })]);
  is(check(kit), 0);
  is(check(kit, { ...files, '.emberdoor/registers/asset-rights.json': { rows: [] } }), 1, /no row in the asset rights/);
  is(check({ ...kit, tokens: 'gone.json' }), 1, /gone\.json/);
  is(run('check-brand-kit.mjs', ['--root', project({})]), 2);
});

test('content inventory: how it was made and its review date', () => {
  const d = JSON.parse(fs.readFileSync(new URL('../registers/content-inventory.json', import.meta.url), 'utf8'));
  const row = (over) => ({ id: 'a', where: 'a.md', madeWith: 'human', reviewBy: '2026-12-31', ...over });
  const code = (rows) => checkRows(d, rows, { on: '2026-12-31', files: false }).code;
  assert.equal(code([row({})]), 0);
  assert.equal(code([row({ madeWith: undefined })]), 1);
  assert.equal(code([row({ reviewBy: '2026-12-30' })]), 1);
  assert.equal(code([]), 2);
});

test('reply drafts: a price or term needs a source', () => {
  const check = (draft) => run('check-replies.mjs', ['--root', project({ 'policy/refunds.md': 'version: 3', 'marketing/replies.json': { drafts: [{ id: 'r1', ...draft }] } })]);
  is(check({ text: 'You can get a refund.', source: 'policy/refunds.md@3' }), 0);
  is(check({ text: 'It costs €10.', source: 'none' }), 1, /states a price with no source/);
  is(check({ text: 'Thank you!', source: 'none' }), 0);
  is(run('check-replies.mjs', ['--root', project({})]), 2);
});

test('listening digest: counts only, no handle and no post', () => {
  const rows = Array.from({ length: 40 }, (_, i) => `2026-12-01,${i % 2 ? 'price' : 'setup'},@user${i},verbatim post ${i},people ask about it`);
  const d = project({ 'p.csv': table('date,theme,handle,text,paraphrase', ...rows) }, { listening: { maxExamples: 1 } });
  const r = run('listen.mjs', ['--root', d, '--export', 'p.csv']);
  is(r, 0, /price: 20[\s\S]*setup: 20|setup: 20[\s\S]*price: 20/);
  assert.doesNotMatch(r.out, /@user|verbatim/);
  is(run('listen.mjs', ['--root', d]), 2);
});

const rules = { 'r.json': { rules: [{ channel: 'linkedin', market: 'it', text: 'x', source: 'https://example.com', readOn: '2026-12-31' }] } };
const partner = { id: 'p1', given: 'payment', agreement: 'a.pdf', channels: ['linkedin'], contentApprovedBy: 'Ada' };
const partners = (row, p = partner) => run('check-partners.mjs', ['--root', project({ ...rules, 'marketing/partners.json': { partners: [p] }, 'content-calendar.csv': table('channel,sponsored,partner,market', row) }, { disclosure: { rulesFile: 'r.json' } })]);

test('partnerships: a sponsored row resolves and has a dated rule', () => {
  is(partners('linkedin,yes,p1,it'), 0);
  is(partners('linkedin,yes,,it'), 1, /no partner row/);
  is(partners('linkedin,no,p1,it'), 1, /not flagged sponsored/);
  is(partners('linkedin,yes,p1,us'), 2, /no dated disclosure rule was found/);
});

test('conversions: defined once, and a return names its model and window', () => {
  const def = { name: 'signup', event: 'sign_up', source: 'app', model: 'last-click', window: '30d', metric: 'signups' };
  const check = (figure, conversions = [def]) => run('check-conversions.mjs', ['rep.json', '--root', project({ 'marketing/tracking-plan.json': { conversions }, 'rep.json': { figures: [figure] } })]);
  is(check({ conversion: 'signup', kind: 'count', value: 3 }), 0);
  is(check({ conversion: 'buy', kind: 'count', value: 3 }), 1);
  is(check({ conversion: 'signup', kind: 'return', value: 2 }), 1, /no attribution model/);
  is(check({ conversion: 'signup', kind: 'count' }, [def, def]), 1, /defined twice/);
  is(run('check-conversions.mjs', ['--root', project({})]), 2);
});

test('customer data map: deletion path, one system of record, every tool of the catalogue', () => {
  const field = { name: 'email', personal: true, systemOfRecord: true, deletion: 'delete_contact' };
  const check = (tools, catalogue = { connectors: [{ id: 'crm' }] }) => run('check-data-map.mjs', ['--catalogue', 'c.json', '--root', project({ 'marketing/customer-data-map.json': { tools }, 'c.json': catalogue })]);
  is(check([{ id: 'crm', fields: [field] }]), 0);
  is(check([{ id: 'crm', fields: [{ ...field, deletion: 'none' }] }]), 1, /no deletion path/);
  is(check([{ id: 'crm', fields: [field] }, { id: 'mail', fields: [field] }]), 1, /2 systems of record/);
  is(check([{ id: 'mail', fields: [field] }]), 1, /crm: is in the connector catalogue/);
  is(run('check-data-map.mjs', ['--root', project({})]), 2);
});

test('lifecycle messages: stop, owner, basis and ledger', () => {
  const message = { id: 'm1', trigger: 'signup', segment: 's1', consentBasis: 'c', template: 't.md', claimLedger: 't.claims.json', frequencyCap: '1/week', stop: 'unsubscribe', owner: 'Ada' };
  const check = (over, extra = eu) => run('check-lifecycle.mjs', ['--root', project({ ...extra, 't.md': 'x', 't.claims.json': '[]', 'marketing/lifecycle.json': { messages: [{ ...message, ...over }] } })]);
  is(check({}), 0);
  is(check({ stop: '' }), 1, /no stop mechanism/);
  is(check({ consentBasis: '' }), 1, /no consent basis/);
  is(check({ stop: '' }, {}), 1, /no stop mechanism[\s\S]*UNMEASURED/);
});

test('contacts: source and basis, by row number, never by address', () => {
  const check = (text) => run('check-contacts.mjs', ['c.csv', '--root', project({ 'c.csv': text })]);
  is(check(table('email,source,sourceDate,basis', 'a@example.com,their site,2026-12-01,legitimate-interest.md')), 0, /100%/);
  const r = check(table('email,source,sourceDate,basis', 'a@example.com,,,x'));
  is(r, 1, /row 2: has no source/);
  assert.doesNotMatch(r.out, /a@example/);
  is(check(''), 2);
});

test('paid search: destination, tags and a media plan row', () => {
  const url = 'https://example.com/a?utm_source=g&utm_medium=cpc&utm_campaign=x';
  const check = (row, extra = { 'dist/a.html': 'x' }) => run('check-paid-search.mjs', ['--export', 'e.csv', '--site', 'dist', '--root', project({ ...extra, 'e.csv': table('campaign,url', row), 'media-plan.csv': table('campaign', 'x') }, { siteHosts: ['example.com'] })]);
  is(check(`x,${url}`), 0);
  is(check(`x,${url.replace('/a?', '/gone?')}`), 1, /not in the built site/);
  is(check(`y,${url}`), 1, /no row in the media plan/);
  is(check(`x,${url}`, {}), 2);
});

const report = { attributionModel: 'last-click', attributionModels: ['last-click'], columns: { channel: 'channel', spend: 'spend', currency: 'currency', clicks: 'clicks' }, metrics: { spend: 'm-spend', ctr: 'm-ctr', cpc: 'm-cpc', cpa: 'm-cpa' } };

test('campaign report: the model travels with the figures', () => {
  const check = (args, files = {}) => run('campaign-report.mjs', [...args, '--root', project({ ...registry, ...files }, { report })]);
  is(check(['--export', 'e.csv'], { 'e.csv': table('channel,spend,currency,clicks', 'ads,10,EUR,5') }), 0, /attribution model: last-click[\s\S]*m-cpc 2\.0000/);
  is(check(['--check', 'r.json'], { 'r.json': { attributionModel: '' } }), 1);
  is(check(['--export', 'e.csv'], { 'e.csv': table('channel,currency,clicks', 'ads,EUR,5') }), 2, /no column spend/);
});

test('tracking plan against the code', () => {
  const tracking = { calls: ['track('], personalData: ['email'] };
  const plan = { events: [{ name: 'signup', properties: ['plan'], consent: 'analytics', owner: 'Ada' }] };
  const check = (code, p = plan) => run('tracking-check.mjs', ['--source', 'src', '--root', project({ 'src/a.js': code, ...(p ? { 'marketing/tracking-plan.json': p } : {}) }, { tracking })]);
  is(check("track('signup', { plan: 'a' })"), 0);
  is(check("track('signup'); track('other')"), 1, /other: is emitted and not in the plan/);
  is(check("track('signup', { email: e })"), 1, /personal data/);
  is(check('nothing()'), 1, /never emitted/);
  is(check("track('signup')", null), 2);
});

test('built site: orphan, duplicate title, broken JSON-LD and empty folder', () => {
  const page = (title, body = '', head = '') => `<title>${title}</title><meta name="description" content="d"><link rel="canonical" href="https://example.com/">${head}${body}`;
  const base = { 'dist/index.html': page('Home', '<a href="/a/">a</a>'), 'dist/a/index.html': page('A', '<a href="/">home</a>'), 'dist/robots.txt': 'x', 'dist/sitemap.xml': 'x' };
  const check = (files, config = { site: { maxDepth: 2 } }) => run('check-site.mjs', ['dist', '--root', project(files, config)]);
  is(check(base), 0);
  is(check({ ...base, 'dist/lost.html': page('Lost') }), 1, /lost\.html: \[orphan\]/);
  is(check({ ...base, 'dist/a/index.html': page('Home') }), 1, /\[duplicate-title\]/);
  is(check({ ...base, 'dist/a/index.html': page('A', '', '<script type="application/ld+json">{nope</script>') }), 1, /\[json-ld\]/);
  is(check(base, {}), 2, /maxDepth/);
  is(run('check-site.mjs', ['dist', '--root', project({ 'dist/x.txt': '' })]), 2);
});
