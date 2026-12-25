/**
 * The styles that only the pieces of the task screens need (ui/task-pieces.jsx), made from the tokens. They are not in
 * theme-styles.mjs, so that a build without the task pages does not change by one byte. A slice with a drawing of its
 * own has a style file of its own beside this one, and imports it itself: nothing is added here for it.
 */
import { MENU, RADIUS, SPACE, TARGET } from '../look.mjs';

const LINE = 1;
const EDGE = 2;
const BOX = SPACE.wide - SPACE.hair;
const WHOLE = '100%';
const ROW = 'row';
const WRAP = 'wrap';
const NEVER = 0;
const SHARE = 1;

/**
 * The pairs of colours that these pieces add, as `[in front, behind, the least ratio]`: 4.5 for text, 3 for the edge
 * of a control and for a drawing that says something (WCAG 2.2 SC 1.4.3, 1.4.11). The test measures them in every theme.
 */
export const PAIRS = Object.freeze([
  Object.freeze(['text-default', 'surface-raised', 4.5]),
  Object.freeze(['text-muted', 'surface-raised', 4.5]),
  Object.freeze(['text-on-accent', 'action-primary', 4.5]),
  Object.freeze(['border-strong', 'surface-raised', 3]),
  Object.freeze(['action-primary', 'surface-raised', 3]),
  Object.freeze(['action-primary', 'surface-sunken', 3]),
  Object.freeze(['border-strong', 'surface-sunken', 3]),
  Object.freeze(['text-on-neutral', 'surface-neutral', 4.5]),
  Object.freeze(['border-neutral', 'surface-raised', 3]),
]);

/** `colour(role)` is that of the theme in use. */
export const taskStyles = ({ colour }) => ({
  /** Over the node of the path: a task that stopped is no failure, and is not red. */
  nodeHalt: { borderColor: colour('border-neutral'), backgroundColor: colour('surface-neutral'), borderRadius: RADIUS.tag },
  /** The words of a line ask for a readable width: what stands at its end goes under them when both have no room. */
  lineTitle: { flexGrow: SHARE, flexShrink: SHARE, flexBasis: MENU.least, minWidth: NEVER },
  end: { flexDirection: ROW, flexWrap: WRAP, alignItems: 'center', gap: SPACE.tight, flexShrink: SHARE, maxWidth: WHOLE },
  /** A row of a table that has no room: its cells one under the other. */
  card: { width: WHOLE, gap: SPACE.close, paddingVertical: SPACE.normal, borderBottomWidth: LINE, borderBottomColor: colour('border-strong') },
  /** Not seen, and still there for a screen reader: the headers of a table that is drawn as cards. */
  unseen: { position: 'absolute', width: LINE, height: LINE, overflow: 'hidden' },
  tick: { flexDirection: ROW, alignItems: 'center', gap: SPACE.close, minHeight: TARGET.least + SPACE.close, minWidth: TARGET.least, maxWidth: WHOLE, borderRadius: RADIUS.tag },
  box: { width: BOX, height: BOX, flexShrink: NEVER, alignItems: 'center', justifyContent: 'center', borderWidth: EDGE, borderColor: colour('border-strong'), borderRadius: RADIUS.tag, backgroundColor: colour('surface-raised') },
  boxOn: { borderColor: colour('action-primary'), backgroundColor: colour('action-primary') },
  unticked: { borderStyle: 'dashed' },
  bar: { flexDirection: ROW, width: WHOLE, height: SPACE.close, borderWidth: LINE, borderColor: colour('border-strong'), borderRadius: RADIUS.round, backgroundColor: colour('surface-sunken'), overflow: 'hidden' },
  barFill: { backgroundColor: colour('action-primary') },
});
