/** Text of a project, of an agent or of a command, as a person may be shown it. No dependencies. */

const UNSAFE = /[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]+/gu;
/** Without control or direction characters: they could redraw what a person reads before saying yes. */
export const clean = (v) => String(v).replace(UNSAFE, ' ').trim();
export const cut = (s, max) => (s.length <= max ? s : `${s.slice(0, max - 1)}…`);
