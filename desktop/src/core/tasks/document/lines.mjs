/** What a single line is. No pattern here searches further than the line, or twice over it. */
export const leading = (line) => { let at = 0; while (line[at] === ' ') at += 1; return at; };
export const tabsAsSpaces = (line) => line.replace(/^[ \t]+/, (space) => space.replaceAll('\t', '    '));

/** The first sign is looked at before the whole line is: most lines are not rules. */
export function isRule(line) {
  const at = leading(line);
  if (at >= 4 || !['-', '*', '_'].includes(line[at])) return false;
  return /^([-*_])\1{2,}$/.test(line.replace(/[ \t]+/g, ''));
}

/** What ends a paragraph without an empty line between. */
export const startsBlock = (line) => isRule(line) || /^ {0,3}(?:#{1,6}(?:[ \t]|$)|>|```|~~~|<!--|(?:[-+*]|1[.)])[ \t]+\S)/.test(line);
