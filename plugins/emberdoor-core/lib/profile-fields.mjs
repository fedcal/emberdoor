/** How a profile fact is written (ROADMAP M106). No imports: the writer of facts and the reader both use it. */
export const VALUE_LINE = /^Value:[ \t]*(\S.*?)[ \t]*$/m;

export const tagsOf = (fact) => (Array.isArray(fact.tags) ? fact.tags.map((t) => String(t).trim().toLowerCase()) : []);

/** Refuses a sensitive profile field that no question could ever protect. */
export function refuseUnprotectable(fact) {
  const tags = tagsOf(fact);
  if (!tags.includes('profile') || !tags.includes('sensitive') || !tags.some((t) => t.startsWith('field:'))) return;
  if (VALUE_LINE.test(String(fact.body ?? ''))) return;
  throw new Error('a sensitive profile field needs one line "Value: <value>" in its body: without it nothing can be compared, '
    + 'so the value would leave the machine without a question');
}
