// Paid relationship and AI use, as declared. Sentences in quotation marks are copied from the
// pages named beside them, read 2026-12-24. No conclusion about whether a duty applies is drawn.
import { defect, unmeasured } from './report.mjs';

export const NOTICE = 'This is not legal or professional advice.';

export const DEFAULT_WORDING = Object.freeze(['Pubblicità', 'Advertising', 'ADV', '#adv', 'Sponsorizzato da']);

const AGCOM = 'AGCOM FAQ, https://www.agcom.it/sites/default/files/media/allegato/2026/Allegato_B_operativo_influencer.pdf';
const AGCOM_COLLAB = '"Per i rapporti di committenza non sono considerate diciture idonee perché non rendono chiara la natura pubblicitaria."';

/** Platforms whose page states a labelling duty for realistic AI content. */
export const AI_LABEL_RULES = Object.freeze({
  youtube: { sentence: '"We require creators to disclose AI-generated or altered content that seems realistic."', url: 'https://support.google.com/youtube/answer/14328491' },
  tiktok: { sentence: '"we require creators to label AI-generated or significantly edited content that shows realistic-looking scenes or people"', url: 'https://www.tiktok.com/community-guidelines/en/integrity-authenticity' },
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
    collaboration ? ` "In collaborazione con" is not accepted: ${AGCOM_COLLAB} ${AGCOM}` : ` See ${AGCOM}`}`);
}

export function checkMadeWith(report, where, item, channels) {
  if (!MADE_WITH.includes(item.madeWith)) { unmeasured(report, where, `"madeWith" must be one of ${MADE_WITH.join(', ')}`); return; }
  if (item.madeWith === 'human') return;
  if (typeof item.realistic !== 'boolean') { unmeasured(report, where, 'made with AI: say whether it looks realistic, "realistic": true or false'); return; }
  if (!item.realistic) return;
  for (const { channel, aiLabel } of channels) {
    const rule = AI_LABEL_RULES[channel];
    if (rule && aiLabel !== true) defect(report, where, `realistic AI content and no label planned for ${channel} ("aiLabel": true). ${rule.sentence} ${rule.url}`);
  }
}
