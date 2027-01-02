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
 * It reads English and Italian text with figures such as "EUR 40,000 - 50,000", "€40.000-50.000", "40-50k €", "da 1.500 a 1.800 euro".
 * EXIT CODES: 0 nothing found · 1 no pay, a question on past pay, a range outside the band, or no band for the role
 * · 2 could not measure: no ad, no profile answer, or a figure that cannot be compared. Node >= 22, standard library only.
 */
import path from 'node:path';

import { args, createCheck, projectText, sameName } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel, readRegister } from '../lib/kernel.mjs';

const LIMIT = 'This finds figures and words. It does not say that an ad is lawful, and no national law was read.';
const CODES = 'EUR|GBP|USD|CHF|SEK|DKK|NOK|PLN|CZK|HUF|RON|BGN|ISK|CAD|AUD|euros?|pounds?|sterline|dollars?|dollari';
const CUR = `(?:€|£|\\$|\\b(?:${CODES})\\b)`;
const NUM = "(?:\\d{1,3}(?:[.,' \\u00a0\\u202f\\u2019]\\d{3})+|\\d+)(?:[.,]\\d{1,2})?(?!\\d)(?:\\s?k\\b)?";
const PAY = new RegExp(`(${CUR})?\\s?(${NUM})\\s?(${CUR})?(?:\\s?(?:-|–|—|\\/|to|and|a|e)\\s?(${CUR})?\\s?(${NUM})\\s?(${CUR})?)?(?!\\s?(?:m|mln|mio|million|bn|billion|milion\\w*|miliard\\w*)\\b)`, 'gi');
const PAY_WORD = /salar|\bpay\b|compensation|\bwage|remunerat|stipend|\bpaga\b|retribuzion|compenso|\bRAL\b|\blord[oi]\b|\bgross\b/i;
const PER = [['hour', /per hour|an hour|hourly|\/\s?(?:h(?:our)?|ora)\b|all'ora|orari[ao]|l'ora/i], ['month', /per month|a month|monthly|\/\s?(?:month|mese)\b|al mese|mensil/i], ['year', /per year|a year|per annum|annual|yearly|\/\s?(?:year|yr|anno)\b|p\.a\.|all'anno|l'anno|annu[aoi]|\bRAL\b/i]];
const PAST_PAY = /(?:current|previous|past|last|present)\s+(?:salary|pay|compensation|wage)|(?:salary|pay|compensation)\s+history|(?:RAL|retribuzione|stipendio)\s+(?:attuale|precedente|percepit\w)|ultima busta paga|(?:attuale|precedente|ultim[ao])\s+(?:RAL|retribuzione|stipendio)/i;
/** "We do not ask for it" is a promise. "No CV without your current salary" is a demand. */
const PROMISE = /(?:\b(?:not|never|non|mai)|n['\u2019]t)\s+(?!forget|dimentic)(?:\S+\s+){0,3}?(?:ask|request|require|need|want|share|send|tell|include|give|disclose|provide|state|chied|richied|domand|indic|invi|comunic|scriv|serv)\p{L}*|\bno (?:questions?|need)\b|\bnessuna domanda\b|\bsenza chieder/iu;
const SIGNS = { '€': 'EUR', '£': 'GBP', euro: 'EUR', euros: 'EUR', pound: 'GBP', pounds: 'GBP', sterline: 'GBP', $: null, dollar: null, dollars: null, dollari: null };
/** Money that is not the pay of the job, named before the figure or just after it. */
const OTHER_MONEY = /revenue|sales|turnover|profit|margin|fatturato|ricavi|utile|\bbonus|referral|meal|voucher|buon[io] pasto|ticket|welfare|benefit|raised|funding|allowance|rimbors|premio|relocation|(?:training|learning|formazione) budget|budget (?:di |per la )?formazione|charity|raccolto|reimburs|expenses|customers? (?:pays?|spends?)|client[ei] (?:paga|spend)|subscription|abbonament|priced? (?:at|from|is)|prezz[oi] |equipment|attrezzatur|hardware|(?:laptop|computer|portatile|phone|telefono|monitor) (?:of|worth|di|da|up to|fino a)\b/i;
/** The same, when it is the thing right after the figure: "a €1,500 laptop". Not "a desk-based role" or "a phone support position". */
const THING = /^(?:laptop|computer|portatile|phone|telefono|monitor|desk|scrivania|plan|piano)\b(?![-\u2010\u2011]|\s+(?:(?!(?:for|to|with|per|di|in|of|at)\b)\p{L}+\s+){0,2}(?:based|role|position|job|post)\b)/iu;
/** The figure right after the word for pay is the pay, even when a thing follows it: "Salary: €40,000 (desk based)". */
const NAMED = new RegExp(`(?:${PAY_WORD.source})\\p{L}*[\\s:*_|]*(?:(?:of|is|from|up to|di|da|fino a)\\s+)?$`, 'iu');
/** What may stand between a figure and the thing it is for: "200 euro al mese di rimborso". */
const BETWEEN = /^(?:\s|\(|(?:al|all['’]|per|a|an|una?|di|of|for|in|towards?|the|month|mese|anno|year|hour|ora|lord[io]|gross|net|nett[io])(?![\p{L}]))+/iu;
const MORE = /\s(?:and|e|with|con|includ\p{L}+|inclus\p{L}+|oltre)\s/iu;
const LEFT_OUT = /(?:excluding|without|before|not including|esclus[oi]|senza)\s+(?:\p{L}+\s+)?bonus/giu;
const CLAUSE = /,\s|\s\+\s|\s(?:plus|più|and an?|oltre a\p{L}*|e un[ao]?)\s/giu;
const SENTENCE = /(?<![pP]\.[aA])[.;!?]\s+(?=[^\p{Ll}])/gu;

/** The part of `line` between the two nearest boundaries around a place, as { before, after }. */
function around(line, from, to, boundary) {
  const cuts = [...line.matchAll(boundary)];
  const start = Math.max(0, ...cuts.filter((m) => m.index + m[0].length <= from).map((m) => m.index + m[0].length));
  const end = Math.min(line.length, ...cuts.filter((m) => m.index >= to).map((m) => m.index));
  return { before: line.slice(start, from), after: line.slice(to, end) };
}

/** 40.000 and 40,000 are forty thousand: three digits after the sign are thousands in a pay figure. */
function figure(s, thousands) {
  const k = /k$/i.test(s.trim()) || thousands;
  const digits = s.replace(/\s?k$/i, '').replace(/[.,' \u00a0\u202f\u2019](?=\d{3}(?:\D|$))/g, '').replace(',', '.');
  return Number(digits) * (k ? 1000 : 1);
}

/**
 * Every pay figure of the text: { min, max, currency, per, line }. A figure counts when its sentence, its heading, or a label
 * alone on the line above ("Salary:") speaks of pay, and no other money (a bonus, revenue, a meal voucher) is named with it.
 */
export function payIn(text) {
  let heading = '';
  let label = '';
  return text.split(/\r?\n/).flatMap((raw, i) => {
    const line = raw.replace(LEFT_OUT, (s) => ' '.repeat(s.length));
    if (/^#{1,6}\s/.test(line)) heading = line;
    if (!line.trim()) return [];
    const above = label;
    label = PAY_WORD.test(line) && /^[^\d:]{1,40}:?\s*$/.test(line.replace(/[*_|]/g, '').trim()) ? line : '';
    return [...line.matchAll(PAY)].flatMap((m) => {
      const sign = m[1] ?? m[3] ?? m[4] ?? m[6];
      const [from, to] = [m.index, m.index + m[0].length];
      const sentence = around(line, from, to, SENTENCE);
      // "RAL 30-35k" names no currency: it is pay, in a currency nobody wrote.
      if (!sign && !(/\bRAL\b/.test(sentence.before) && /k\b|\d[.,' ]?\d{3}/i.test(m[0]))) return [];
      if (![sentence.before, sentence.after, heading, above].some((s) => PAY_WORD.test(s))) return [];
      const clause = around(line, from, to, CLAUSE);
      const near = around(clause.before + m[0] + clause.after, clause.before.length, clause.before.length + m[0].length, SENTENCE);
      const beside = near.after.split(MORE)[0].replace(BETWEEN, '');
      const after = beside.split(/\s+/).slice(0, 2).join(' ');
      const named = NAMED.test(near.before);
      // "Salary: €40,000 - benefits": after the pay and a dash, another subject begins.
      const other = OTHER_MONEY.test(after) && !(named && /^[-–—]/.test(beside));
      if (other || (THING.test(beside) && !named) || OTHER_MONEY.test(near.before)) return [];
      const bothK = m[5] && /k$/i.test(m[5].trim()) && !/k$/i.test(m[2].trim()) && Number(m[2]) < 1000;
      const min = figure(m[2], bothK);
      const max = m[5] ? figure(m[5]) : min;
      const per = PER.find(([, re]) => re.test(line) || re.test(heading) || re.test(above))?.[0] ?? null;
      const known = sign?.toLowerCase();
      return [{ min, max, currency: !known ? null : known in SIGNS ? SIGNS[known] : known.toUpperCase(), per, line: i + 1 }];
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
  if (read.unreadable) check.unmeasured(read.error);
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
    ad.text.split(/\r?\n/).forEach((line, i) => { if (line.split(SENTENCE).some((s) => PAST_PAY.test(s) && !PROMISE.test(s))) check.find('past-pay', `${file}:${i + 1} asks about current or past pay`); });
    if (bands?.code === 0 && !pay.length) check.fact(`${file} has no pay figure, so nothing was compared with a band`);
    if (bands?.code === 0 && pay.length) compare(check, file, pay, bands.rows, o.role ?? (/^#\s+(.+)$/m.exec(ad.text)?.[1] ?? ad.text.trim().split('\n')[0]).trim(), o.level);
  }
  return done();
}

if (startedDirectly(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
