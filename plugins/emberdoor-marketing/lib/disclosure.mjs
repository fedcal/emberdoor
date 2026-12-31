// Paid relationship and AI use, as declared. A sentence of each platform's page is quoted here,
// with its address and the day it was read. No conclusion about whether a duty applies is drawn.
import { fileURLToPath } from 'node:url';
import { defect, note, readJson, unmeasured } from './report.mjs';

export const NOTICE = 'This is not legal or professional advice.';

export const DISCLOSURE_FILE = fileURLToPath(new URL('../data/disclosure.json', import.meta.url));
const DATA = readJson(DISCLOSURE_FILE).value ?? {};
/** Empty when the data file cannot be read: a paid text is then not measured. */
export const DEFAULT_WORDING = Object.freeze(Array.isArray(DATA.wording) ? [...DATA.wording] : []);

const AGCOM = `${DATA.source}, read ${DATA.readOn}, ${DATA.url}`;

const EN = Array.isArray(DATA.aiWording) ? DATA.aiWording : [];
const IT = { madeBy: DATA.aiWordingItalian?.madeBy ?? [], by: DATA.aiWordingItalian?.by ?? [] };
/** The English wordings, then every Italian form: one "made" word followed by one way of naming the model. */
export const DEFAULT_AI_WORDING = Object.freeze([...EN, ...IT.madeBy.flatMap((made) => IT.by.map((by) => `${made} ${by}`))]);
/** The same list, short enough to print in a finding. */
export const AI_WORDING_SHOWN = `${EN.join(', ')}; in Italian one of ${IT.madeBy.join(', ')} followed by one of ${IT.by.join(', ')}`;

/** Platforms whose page states a labelling duty for realistic AI content, with a sentence of that page. */
export const AI_LABEL_RULES = Object.freeze({
  youtube: {
    name: 'YouTube',
    quote: 'We require creators to disclose AI-generated or altered content that seems realistic.',
    readOn: '2026-12-31',
    url: 'https://support.google.com/youtube/answer/14328491',
  },
  tiktok: {
    name: 'TikTok',
    quote: 'we require creators to label AI-generated or significantly edited content that shows realistic-looking scenes or people',
    readOn: '2026-12-31',
    url: 'https://www.tiktok.com/community-guidelines/en/integrity-authenticity',
  },
});

export const MADE_WITH = Object.freeze(['human', 'ai-assisted', 'ai-generated']);

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const startsWithWording = (text, wording) => wording.some((w) => new RegExp(`^[\\s\\[(]*${escape(w)}(?![\\p{L}\\p{N}])`, 'iu').test(text));

/** `paid` is "yes", "no" or "unknown". The wording must open the text. */
export function checkPaid(report, where, { paid, text, wording = DEFAULT_WORDING }) {
  if (paid === 'no') return;
  if (paid !== 'yes') { unmeasured(report, where, 'who pays is not known: "paid" must be "yes" or "no"'); return; }
  if (!wording.length) { unmeasured(report, where, 'no accepted wording could be read from data/disclosure.json'); return; }
  if (startsWithWording(text, wording)) return;
  const collaboration = /in collaborazione con|in partnership with/iu.test(text);
  defect(report, where, `paid, and the text does not open with accepted wording (${wording.join(', ')}).${
    collaboration ? ` AGCOM does not accept "in collaborazione con" or "in partnership with" for a commissioned post, because the advertising is not made clear. ${AGCOM}` : ` See ${AGCOM}`}`);
}

export function checkMadeWith(report, where, item, channels) {
  if (!MADE_WITH.includes(item.madeWith)) { unmeasured(report, where, `"madeWith" must be one of ${MADE_WITH.join(', ')}`); return; }
  if (item.madeWith === 'human') return;
  if (typeof item.realistic !== 'boolean') { unmeasured(report, where, 'made with AI: say whether it looks realistic, "realistic": true or false'); return; }
  if (!item.realistic) return;
  for (const { channel, aiLabel } of channels) {
    const rule = AI_LABEL_RULES[channel];
    if (!rule) note(report, `no label rule of ${channel} is recorded here: read the channel's page before publishing realistic AI content`);
    if (rule && aiLabel !== true) defect(report, where, `realistic AI content and no label planned for ${channel} ("aiLabel": true). ${rule.name}'s page says "${rule.quote}" Read ${rule.readOn}, ${rule.url}`);
  }
}

/** Content a model made: generated, or helped by a model and looking real. */
export const modelMade = (item) => item?.madeWith === 'ai-generated' || (item?.madeWith === 'ai-assisted' && item.realistic === true);

/** One spelling of apostrophes and hyphens, so "AI generated" and "AI-generated" are the same words. */
const plain = (s) => s.replace(/’/g, "'").replace(/[-‐‑]/g, ' ');
/** A word that denies what follows it, in the same clause. A list, not an understanding of the sentence. */
const DENIAL = /(?:(?<![\p{L}\p{N}])(?:not|no|never|without|nothing|none|zero|neither|nor|0 ?%|non|senza|mai|niente|nulla|né|nessun[oa']?)|n't)(?![\p{L}])[^.!?,;:\n]{0,30}$/iu;

/** Words that say a model made it, as whole words and not denied. */
export function saysModelMade(text, wording = DEFAULT_AI_WORDING) {
  const read = plain(text);
  return wording.some((w) => [...read.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])${escape(plain(w))}(?![\\p{L}\\p{N}])`, 'giu'))]
    .some((m) => !DENIAL.test(read.slice(0, m.index))));
}
