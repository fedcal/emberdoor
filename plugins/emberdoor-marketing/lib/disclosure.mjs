// Paid relationship and AI use, as declared. What each page says is paraphrased here, with its
// address; read 2026-12-24. No conclusion about whether a duty applies is drawn.
import { defect, unmeasured } from './report.mjs';

export const NOTICE = 'This is not legal or professional advice.';

export const DEFAULT_WORDING = Object.freeze(['Pubblicità', 'Advertising', 'ADV', '#adv', 'Sponsorizzato da']);

const AGCOM = 'AGCOM FAQ, read 2026-12-24, https://www.agcom.it/sites/default/files/media/allegato/2026/Allegato_B_operativo_influencer.pdf';

/** Platforms whose page states a labelling duty for realistic AI content. */
export const AI_LABEL_RULES = Object.freeze({
  youtube: { says: 'YouTube asks creators to disclose realistic content made or altered with AI.', url: 'https://support.google.com/youtube/answer/14328491' },
  tiktok: { says: 'TikTok asks creators to label realistic scenes or people made or significantly edited with AI.', url: 'https://www.tiktok.com/community-guidelines/en/integrity-authenticity' },
});

export const MADE_WITH = Object.freeze(['human', 'ai-assisted', 'ai-generated']);

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const startsWithWording = (text, wording) => wording.some((w) => new RegExp(`^[\\s\\[(]*${escape(w)}(?![\\p{L}\\p{N}])`, 'iu').test(text));

/** `paid` is "yes", "no" or "unknown". The wording must open the text. */
export function checkPaid(report, where, { paid, text, wording = DEFAULT_WORDING }) {
  if (paid === 'no') return;
  if (paid !== 'yes') { unmeasured(report, where, 'who pays is not known: "paid" must be "yes" or "no"'); return; }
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
    if (rule && aiLabel !== true) defect(report, where, `realistic AI content and no label planned for ${channel} ("aiLabel": true). ${rule.says} Read 2026-12-24, ${rule.url}`);
  }
}
