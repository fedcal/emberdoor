/** The styles of the room of the agents (ui/room.jsx), made from the tokens. They leave the package with the switch of the engine. */
import { MENU, RADIUS, SPACE, TARGET } from '../look.mjs';

const LINE = 1;
const EDGE = 2;
const SHARE = 1;
const NEVER = 0;
const ROW = 'row';
const WRAP = 'wrap';
const WHOLE = '100%';
const FIGURE = 200;
/** The least width of a desk: two stand side by side in the narrowest window that has room for their words. */
const DESK = 168;
/** A room is as wide as its desks, up to this many: then they go on under each other. */
const ABREAST = 4;

/** Pairs of colours as in theme/document.mjs, `[in front, behind, the least ratio]`. A name and a state stand on a plate, not on the wall. */
export const PAIRS = Object.freeze([
  Object.freeze(['text-default', 'surface-raised', 4.5]), Object.freeze(['text-muted', 'surface-raised', 4.5]),
  Object.freeze(['border-strong', 'surface-raised', 3]), Object.freeze(['action-primary', 'surface-raised', 3]),
]);

export const roomStyles = ({ colour }) => ({
  house: { flexDirection: ROW, flexWrap: WRAP, gap: SPACE.tight, width: WHOLE },
  room: { flexGrow: SHARE, flexShrink: SHARE, minWidth: MENU.least, maxWidth: WHOLE, gap: SPACE.tight, padding: SPACE.close, borderWidth: LINE, borderColor: colour('border-strong'), borderRadius: RADIUS.inner, backgroundColor: colour('surface-sunken') },
  /** Somebody is at work there. The words say it too. */
  lit: { backgroundColor: colour('surface-selected') },
  sign: { flexDirection: ROW, flexWrap: WRAP, alignItems: 'center', alignSelf: 'flex-start', gap: SPACE.tight, maxWidth: WHOLE, paddingHorizontal: SPACE.close, paddingVertical: SPACE.hair, borderWidth: LINE, borderColor: colour('border-strong'), borderRadius: RADIUS.tag, backgroundColor: colour('surface-raised') },
  desks: { flexDirection: ROW, flexWrap: WRAP, gap: SPACE.tight },
  place: { flexGrow: SHARE, flexShrink: SHARE, flexBasis: DESK, minWidth: NEVER },
  desk: { flexGrow: SHARE, alignItems: 'center', justifyContent: 'center', minHeight: TARGET.main, borderRadius: RADIUS.control },
  figure: { width: FIGURE, maxWidth: WHOLE },
  plate: { width: WHOLE, alignItems: 'center', gap: SPACE.hair, padding: SPACE.tight, borderWidth: LINE, borderColor: colour('border-strong'), borderRadius: RADIUS.control, backgroundColor: colour('surface-raised') },
  plateCalls: { borderWidth: EDGE, borderColor: colour('action-primary') },
  plateOver: { borderColor: colour('text-default'), boxShadow: [{ offsetX: 0, offsetY: 0, blurRadius: 0, spreadDistance: LINE, color: colour('text-default'), inset: true }] },
  /** An empty chair is no desk that somebody has. */
  void: { borderStyle: 'dashed' },
  state: { flexDirection: ROW, flexWrap: WRAP, alignItems: 'center', justifyContent: 'center', gap: SPACE.hair },
  centre: { textAlign: 'center' },
});
/** How wide a room with so many desks would like to be. */
export const widthOf = (desks) => ({ flexBasis: Math.max(MENU.least, Math.min(desks, ABREAST) * (DESK + SPACE.normal)), flexGrow: Math.max(SHARE, Math.min(desks, ABREAST)) });
