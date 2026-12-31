/**
 * The words for an id of the plugin. An id that this app does not know, from a newer plugin, is shown with the plugin's own
 * sentence, marked as English: it is never dropped and never taken apart.
 */
export const sayId = (t, known) => (key, fallback, values) => {
  if (key in known) return t(key, values);
  return fallback ? t('team.english', { text: fallback }) : null;
};

/** The areas in the person's words, one list. */
export const areasSaid = (say, areas) => areas.map((area) => say(`team.area.${area}`, area)).join(', ');

/** Why an agent is called: the rule's words, or, when the analysis does not say, which areas it does not answer. */
export function reasonSaid(say, { rule, answer, areas, text }, t) {
  // The words of a rule say that its area is touched: for a no they would say the opposite.
  if (answer === 'no') return t('team.no', { areas: areasSaid(say, areas) });
  if (answer !== 'not-known') return say(`team.rule.${rule}.why`, text);
  const stays = say(`team.rule.${rule}.unknown`, null);
  return t(stays ? 'team.unknown.stays' : 'team.unknown', { areas: areasSaid(say, areas), stays });
}

/**
 * Why nobody of a department is called, or null when the plugin gives no reason. The areas that the analysis says no about are
 * one sentence, and code of another kind is told as that: "does not touch: code" would be false.
 */
export function reasonsSaid(say, reasons, t) {
  const areasOf = (wanted) => [...new Set(reasons.filter(wanted).flatMap(({ areas }) => areas))];
  const isNo = ({ answer, isOtherCode }) => answer === 'no' && !isOtherCode;
  const [no, yes] = [areasOf(isNo), areasOf(({ answer }) => answer === 'yes')];
  const sentences = [
    reasons.some(({ isOtherCode }) => isOtherCode) && t('team.no.other-code'),
    no.length > 0 && t('team.no', { areas: areasSaid(say, no) }),
    // Of who is not called, a yes is the area that takes the rule out: the words of the rule would say the opposite.
    yes.length > 0 && t('team.yes', { areas: areasSaid(say, yes) }),
    ...reasons.filter(({ answer }) => !['no', 'yes'].includes(answer)).map((one) => reasonSaid(say, one, t)),
  ];
  return [...new Set(sentences.filter(Boolean))].join(' ') || null;
}
