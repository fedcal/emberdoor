#!/usr/bin/env node
/**
 * job-ad-check — does a job ad give the pay, and is it inside the band of the role?
 *
 *   node job-ad-check.mjs <ad.md> [<ad.md>...] [--role <name>] [--level <name>] [--root <dir>] [--json]
 *
 * Pay is looked for when the project profile (`.emberdoor/compliance/profile.json`) says `markets.eu` or
 * `org.employees-in-eu`: Directive (EU) 2023/970, Art. 5, gives applicants the pay or its range before the interview,
 * for example in the ad. National law decides what binds an employer, so a finding is a question, not a ruling.
 * The role is --role, or the first heading of the ad. With a `pay-bands` register the range is compared with its band.
 *
 * It reads English and Italian text with figures such as "EUR 40,000 - 50,000", "€40.000-50.000", "40-50k €".
 * EXIT CODES: 0 nothing found · 1 no pay, a question on past pay, a range outside the band, or no band for the role
 * · 2 could not measure: no ad, no profile answer, or a figure that cannot be compared. Node >= 22, standard library only.
 */
import path from 'node:path';

import { args, createCheck, projectText, sameName } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel, readRegister } from '../lib/kernel.mjs';

const LIMIT = 'This finds figures and words. It does not say that an ad is lawful, and no national law was read.';
const CODES = 'EUR|GBP|USD|CHF|SEK|DKK|NOK|PLN|CZK|HUF|RON|BGN|ISK|CAD|AUD';
const CUR = `(?:€|£|\\$|\\b(?:${CODES})\\b)`;
const NUM = "(?:\\d{1,3}(?:[.,' \\u00a0\\u202f\\u2019]\\d{3})+|\\d+)(?:[.,]\\d{1,2})?(?!\\d)(?:\\s?k\\b)?";
const PAY = new RegExp(`(${CUR})?\\s?(${NUM})\\s?(${CUR})?(?:\\s?(?:-|–|—|to|and|a|e)\\s?(${CUR})?\\s?(${NUM})\\s?(${CUR})?)?(?!\\s?(?:m|mln|mio|million|bn|billion|milion\\w*|miliard\\w*)\\b)`, 'gi');
const PAY_WORD = /salar|\bpay\b|compensation|\bwage|remunerat|stipend|retribuzion|compenso|\bRAL\b|\blord[oi]\b|\bgross\b/i;
const PER = [['hour', /per hour|an hour|hourly|\/\s?h(our)?\b|all'ora|orari[ao]|l'ora/i], ['month', /per month|a month|monthly|\/\s?month|al mese|mensil/i], ['year', /per year|a year|per annum|annual|yearly|\/\s?(year|yr)|p\.a\.|all'anno|annu[aoi]|\bRAL\b/i]];
const PAST_PAY = /(?:current|previous|past|last|present)\s+(?:salary|pay|compensation|wage)|(?:salary|pay|compensation)\s+history|(?:RAL|retribuzione|stipendio)\s+(?:attuale|precedente|percepit\w)|(?:attuale|precedente|ultim[ao])\s+(?:RAL|retribuzione|stipendio)/i;
const NEGATED = /\b(?:not|never|don't|won't|no|non|mai|senza)\b/i;
const SIGNS = { '€': 'EUR', '£': 'GBP' };

/** 40.000 and 40,000 are forty thousand: three digits after the sign are thousands in a pay figure. */
function figure(s, thousands) {
  const k = /k$/i.test(s.trim()) || thousands;
  const digits = s.replace(/\s?k$/i, '').replace(/[.,' \u00a0\u202f\u2019](?=\d{3}(?:\D|$))/g, '').replace(',', '.');
  return Number(digits) * (k ? 1000 : 1);
}

/** Every pay figure of the text: { min, max, currency, per, line }. A line counts when it, or its heading, speaks of pay. */
export function payIn(text) {
  let heading = '';
  return text.split(/\r?\n/).flatMap((line, i) => {
    if (/^#{1,6}\s/.test(line)) heading = line;
    if (!PAY_WORD.test(line) && !PAY_WORD.test(heading)) return [];
    return [...line.matchAll(PAY)].flatMap((m) => {
      const sign = m[1] ?? m[3] ?? m[4] ?? m[6];
      if (!sign) return [];
      const bothK = m[5] && /k$/i.test(m[5].trim()) && !/k$/i.test(m[2].trim()) && Number(m[2]) < 1000;
      const min = figure(m[2], bothK);
      const max = m[5] ? figure(m[5]) : min;
      const per = PER.find(([, re]) => re.test(line) || re.test(heading))?.[0] ?? null;
      return [{ min, max, currency: SIGNS[sign] ?? (sign === '$' ? null : sign.toUpperCase()), per, line: i + 1 }];
    });
  });
}

function compare(check, file, pay, bands, role, level) {
  const mine = bands.filter((b) => sameName(b.role) === sameName(role) && (!level || sameName(b.level) === sameName(level)));
  if (!mine.length) return check.find('review', `${file}: the pay-bands register has no band for ${role}${level ? `, ${level}` : ''}`);
  if (mine.length > 1) return check.unmeasured(`${file}: ${role} has ${mine.length} bands; name one with --level`);
  const [band] = mine;
  return pay.forEach((p) => {
    if (p.currency !== band.currency || p.per !== band.per) return check.unmeasured(`${file}:${p.line}: the ad does not give its pay in ${band.currency} per ${band.per}, so it cannot be compared with the band`);
    if (p.max > band.max || p.min < band.min) check.find('outside-band', `${file}:${p.line}: ${p.min} to ${p.max} ${p.currency} is outside the band ${band.min} to ${band.max}`);
    return null;
  });
}

async function main(argv) {
  const files = argv.filter((a, i) => !a.startsWith('--') && !['--role', '--level', '--root'].includes(argv[i - 1]));
  const o = args(argv.filter((a) => !files.includes(a)), { values: ['role', 'level', 'root'], flags: ['json'] });
  const check = createCheck();
  const done = () => check.finish({ limit: LIMIT, json: o.json });
  if (o.error || !files.length) { check.unmeasured(o.error ?? 'name at least one job ad'); return done(); }
  const root = path.resolve(o.root ?? process.cwd());
  const kernel = await loadKernel();
  if (kernel.error) { check.unmeasured(kernel.error); return done(); }

  const place = path.join(kernel.paths(root).base, 'compliance', 'profile.json');
  const read = projectText(root, place);
  let profile = {};
  try { profile = read.text ? JSON.parse(read.text) : {}; } catch { check.unmeasured('the project profile is not valid JSON'); }
  // The documented file keeps the facts under `facts`; a flat one is read too.
  const facts = profile?.facts ?? profile;
  const answers = ['markets.eu', 'org.employees-in-eu'].map((k) => facts?.[k]);
  const eu = answers.includes(true);
  if (!eu && !answers.includes(false)) check.unmeasured('does the business operate in the EU? The project profile does not say (markets.eu, in .emberdoor/compliance/profile.json)');

  const kept = Boolean(kernel.rowsFile(root, 'pay-bands').file);
  const bands = kept ? readRegister(kernel, 'pay-bands', { root }) : null;
  if (!kept) check.fact('no pay-bands register: no range was compared with a band');
  else if (bands.code !== 0) check.register('pay-bands', bands);

  for (const file of files) {
    const ad = projectText(root, file);
    if (ad.error) { check.unmeasured(ad.error); continue; }
    const pay = payIn(ad.text);
    if (eu && !pay.length) check.find('no-pay', `${file} gives no pay amount or range. Applicants must otherwise receive it before the interview: who sends it, and when?`);
    ad.text.split(/\r?\n/).forEach((line, i) => { if (PAST_PAY.test(line) && !NEGATED.test(line)) check.find('past-pay', `${file}:${i + 1} asks about current or past pay`); });
    if (bands?.code === 0 && !pay.length) check.fact(`${file} has no pay figure, so nothing was compared with a band`);
    if (bands?.code === 0 && pay.length) compare(check, file, pay, bands.rows, o.role ?? (/^#\s+(.+)$/m.exec(ad.text)?.[1] ?? ad.text.trim().split('\n')[0]).trim(), o.level);
  }
  return done();
}

if (startedDirectly(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
