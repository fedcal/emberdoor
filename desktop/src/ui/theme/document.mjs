/** The styles that only the page of a document needs (ui/document.jsx), made from the tokens as those of index.mjs are. */
import { FOOTER, RADIUS, SPACE } from '../look.mjs';

const LINE = 1;
const EDGE = 3;
const WHOLE = '100%';
const ROW = 'row';
const COLUMN = 'column';
const NEVER = 0;
const SHARE = 1;
/** The column of the contents, and what stands above and under the text in a window: the way back, the margins and the foot. */
const CONTENTS = 220;
const AROUND = FOOTER.height + 200;
const LEAST_PANE = 360;

/** The pairs of colours that a document adds, as in index.mjs. */
export const PAIRS = Object.freeze([
  Object.freeze(['text-link', 'surface-raised', 4.5]),
  Object.freeze(['text-muted', 'surface-raised', 4.5]),
  Object.freeze(['text-warning', 'surface-raised', 4.5]),
  Object.freeze(['text-default', 'surface-sunken', 4.5]),
  Object.freeze(['border-strong', 'surface-raised', 3]),
]);

/** With room for both, the text and its contents move each on its own, so that the contents stay in sight. */
export const paneHeight = (height) => ({ height: Math.max(LEAST_PANE, height - AROUND) });
/** How far in a title of the contents stands, by its level. */
export const indentOf = (level) => ({ paddingLeft: SPACE.close * (level - SHARE) });

export const documentStyles = ({ colour }) => ({
  /** The sign of a file and its title: the words turn beside the sign, never under it. */
  titled: { flexDirection: ROW, alignItems: 'flex-start', gap: SPACE.tight, width: WHOLE },
  titledWords: { flexGrow: SHARE, flexShrink: SHARE, flexBasis: NEVER, minWidth: NEVER },
  reader: { flexDirection: ROW, alignItems: 'flex-start', gap: SPACE.wide, width: WHOLE },
  contents: { width: CONTENTS, flexGrow: NEVER, flexShrink: NEVER },
  /** The gap keeps the ring of the focus inside what is scrolled. */
  text: { flexGrow: SHARE, flexShrink: SHARE, flexBasis: NEVER, minWidth: NEVER, width: WHOLE },
  textBody: { gap: SPACE.normal, padding: SPACE.hair, alignItems: 'flex-start' },
  whole: { width: WHOLE, minWidth: NEVER },
  chapter: { width: WHOLE, borderTopWidth: LINE, borderTopColor: colour('border-strong'), paddingTop: SPACE.normal },
  quote: { width: WHOLE, borderLeftWidth: EDGE, borderLeftColor: colour('border-strong'), paddingLeft: SPACE.normal },
  italic: { fontStyle: 'italic' },
  struck: { textDecorationLine: 'line-through' },
  words: { backgroundColor: colour('surface-sunken'), borderRadius: RADIUS.tag },
  link: { color: colour('text-link'), minWidth: NEVER },
  address: { color: colour('text-muted') },
  elsewhere: { color: colour('text-warning') },
  left: { textAlign: 'left' }, center: { textAlign: 'center' }, right: { textAlign: 'right' },
  /** What is deep in lists and quotes has no more space at its side to give away. */
  deep: { flexDirection: COLUMN, paddingLeft: NEVER },
});
