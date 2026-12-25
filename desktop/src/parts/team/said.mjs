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
