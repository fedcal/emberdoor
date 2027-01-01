/**
 * The styles of the components, made from the tokens. Each group gets `{ roles, aspect, dark, widthClass, density,
 * pressed, mark }` from theme.mjs, which is the only file that uses this one. A number here is a proportion of a
 * component (a hairline, a side that has nothing); every size, space and colour comes from a token.
 */
import { PATH_SIZE } from './aspect.mjs';
import { MENU_WIDTH, MOST, SPANS, spacing, TITLES } from './layout.mjs';
import { CONTROL, DENSITY, ELEVATION, FOOTER, MENU, RADIUS, SPACE, TARGET, TYPE, WAIT } from './look.mjs';

const WHOLE = '100%';
const COLUMNS = 12;
/** Part of the row that the panels claim before they share the rest: what is left is room for the gaps. */
const CLAIMED = 90;
const LINE = 1;
/** Behind what floats in the middle of the window. */
const VEIL = 'rgba(0, 0, 0, 0.5)';
const BAR = 3;

const font = ({ size, line, weight }) => ({ fontSize: size, lineHeight: line, fontWeight: weight });
/** The same colour with a part of its strength. A colour with no strength of its own is not changed. */
const part = (colour, share) => colour.replace(/rgba\((.+), ([\d.]+)\)$/, (_, rgb, alpha) => `rgba(${rgb}, ${Number(alpha) * share})`);
/** A shadow as React Native takes it on every platform. An empty list would leave the shadow of the style before. */
const cast = (color, { x = 0, y = 0, blur = 0, spread = 0, inset = false } = {}) => ({ offsetX: x, offsetY: y, blurRadius: blur, spreadDistance: spread, color, inset });
const NONE = [cast('transparent')];
const shadow = ({ offset, radius, opacity }) => [cast(`rgba(0, 0, 0, ${opacity})`, { y: offset, blur: radius })];
const glow = (colour, size) => (colour === 'transparent' ? NONE : [cast(colour, { blur: size })]);
const isSolid = (aspect) => aspect.shine === 'transparent';
const row = { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' };

export const textStyles = ({ widthClass }) => ({
  text: { ...font(TYPE.body), flexShrink: 1, maxWidth: MOST.text },
  small: { ...font(TYPE.detail), maxWidth: MOST.detail },
  strong: { fontWeight: '600' },
  label: font(TYPE.label),
  code: font(TYPE.detail),
  free: { maxWidth: WHOLE },
  underlined: { textDecorationLine: 'underline' },
  display: { ...font(TITLES[widthClass].display), letterSpacing: -1.4, maxWidth: MOST.choice },
  heading1: { ...font(TITLES[widthClass].title), letterSpacing: -0.9, maxWidth: WHOLE },
  lead: { ...font(TITLES[widthClass].lead), letterSpacing: -0.4 },
  heading2: font(TYPE.heading),
  heading3: font({ ...TYPE.body, weight: '600' }),
  heading4: font(TYPE.label),
});

export const surfaceStyles = ({ roles, aspect, dark, widthClass, density }) => {
  const space = spacing(widthClass, density);
  const solid = isSolid(aspect);
  const depth = dark ? cast('rgba(0, 0, 0, 0.45)', { y: 24, blur: 60, spread: -24 }) : cast('rgba(30, 45, 70, 0.35)', { y: 28, blur: 56, spread: -28 });
  const rim = [cast(aspect.shine, { y: 1, inset: true }), cast(part(aspect.shine, dark ? 0.45 : 1), { spread: 1, inset: true })];
  const spans = Object.fromEntries(Object.entries(SPANS[widthClass]).map(([name, columns]) => [name, { flexGrow: columns, flexShrink: 1, flexBasis: `${(columns / COLUMNS) * CLAIMED}%`, minWidth: 0 }]));
  return {
    ...spans,
    stack: { gap: space.gap, alignItems: 'flex-start', width: WHOLE },
    normal: { gap: SPACE.normal }, close: { gap: SPACE.close }, tight: { gap: SPACE.tight }, hair: { gap: SPACE.hair }, joined: { gap: 0 },
    row: { ...row, gap: SPACE.close, maxWidth: WHOLE },
    apart: { justifyContent: 'space-between', width: WHOLE },
    grow: { flex: 1, minWidth: 0 },
    panels: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap: space.gap, width: WHOLE },
    fill: { flexGrow: 1, alignSelf: 'stretch' },
    tiles: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap: space.gap },
    tile: { flexGrow: 1, flexShrink: 1, flexBasis: MENU.least, width: 'auto' },
    sheet: { gap: SPACE.normal, padding: space.card, borderWidth: LINE, borderColor: aspect.edge, borderRadius: RADIUS.card, backgroundColor: aspect.sheet, boxShadow: solid ? shadow(ELEVATION.raised) : [...rim, depth] },
    calls: { borderColor: roles['action-primary'], borderWidth: LINE, boxShadow: solid ? shadow(ELEVATION.raised) : [...rim, cast(aspect.callGlow, { y: 30, blur: 80, spread: -26 })] },
    well: { gap: SPACE.close, padding: SPACE.normal, borderWidth: LINE, borderColor: solid ? aspect.edge : roles['border-default'], borderRadius: RADIUS.inner, backgroundColor: aspect.well },
    badge: { ...row, flexWrap: 'nowrap', gap: SPACE.tight, paddingVertical: 3, paddingLeft: SPACE.hair, paddingRight: SPACE.close, borderWidth: LINE, borderRadius: RADIUS.round, maxWidth: WHOLE },
    dashed: { borderStyle: 'dashed' },
    mark: { width: FOOTER.icon + SPACE.hair, height: FOOTER.icon + SPACE.hair, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
    circle: { borderRadius: RADIUS.round }, square: { borderRadius: SPACE.hair }, diamond: { borderRadius: SPACE.hair, transform: [{ rotate: '45deg' }, { scale: 0.82 }] }, upright: { transform: [{ rotate: '-45deg' }] },
    sign: { ...font({ ...TYPE.detail, line: FOOTER.icon, weight: '700' }), textAlign: 'center' },
    message: { flexDirection: 'row', gap: SPACE.close, width: WHOLE, maxWidth: MOST.choice, paddingVertical: SPACE.close, paddingHorizontal: SPACE.normal, borderWidth: LINE, borderRadius: RADIUS.control },
    command: { width: WHOLE, paddingVertical: SPACE.tight, paddingHorizontal: SPACE.close, borderWidth: LINE, borderColor: roles['border-default'], borderRadius: RADIUS.control, backgroundColor: aspect.well },
    list: { gap: SPACE.close, width: WHOLE },
    item: { flexDirection: 'row', width: WHOLE },
    bullet: { width: SPACE.wide },
    itemBody: { flex: 1, minWidth: 0, gap: SPACE.tight, alignItems: 'flex-start' },
    line: { paddingVertical: DENSITY[density].row, borderBottomWidth: LINE, borderBottomColor: roles['border-subtle'] },
    last: { borderBottomWidth: 0 },
    answers: { flexDirection: 'row', flexWrap: 'wrap', columnGap: SPACE.wide, rowGap: SPACE.normal },
    answer: { flexGrow: 1, flexShrink: 1, flexBasis: MENU.least / 2 + SPACE.wide, gap: SPACE.hair },
    table: { width: WHOLE }, tableRow: { flexDirection: 'row', width: WHOLE, borderBottomWidth: LINE, borderBottomColor: roles['border-subtle'] },
    cell: { flex: 1, minWidth: 0, paddingVertical: DENSITY[density].row, paddingRight: SPACE.normal }, wideCell: { flex: 2 },
  };
};

/** An edge that gets thicker inwards, so that nothing changes place. The mark of the keyboard is outside, with a gap. */
const thicker = (colour) => cast(colour, { spread: LINE, inset: true });

/** At rest, with the pointer on it (`Over`) and held down (`Down`), for each kind. `idle` comes last and wins over them. */
const press = ({ roles, aspect, pressed }) => {
  const solid = isSolid(aspect);
  return {
    primary: { backgroundColor: roles['action-primary'], borderColor: roles['action-primary'], boxShadow: solid ? NONE : [cast('rgba(255, 255, 255, 0.35)', { y: 1, inset: true }), cast(aspect.callGlow, { y: 12, blur: 30, spread: -12 })] },
    primaryOver: { backgroundColor: roles['action-primary-hover'], borderColor: roles['action-primary-hover'], boxShadow: solid ? [thicker(roles['text-on-accent'])] : [cast(aspect.callGlow, { y: 10, blur: 34, spread: -8 })] },
    primaryDown: { backgroundColor: roles['action-primary-active'], borderColor: roles['action-primary-active'], boxShadow: NONE },
    danger: { backgroundColor: roles['surface-danger'], borderColor: roles['surface-danger'], boxShadow: NONE },
    dangerOver: { backgroundColor: pressed.danger.over, borderColor: pressed.danger.over, boxShadow: solid ? [thicker(roles['text-on-danger'])] : shadow(ELEVATION.pressable) },
    dangerDown: { backgroundColor: pressed.danger.down, borderColor: pressed.danger.down, boxShadow: NONE },
    secondary: { backgroundColor: roles['surface-raised'], borderColor: roles['border-strong'], boxShadow: NONE },
    secondaryOver: { backgroundColor: pressed.secondary.over, borderColor: roles['text-default'], boxShadow: [thicker(roles['text-default'])] },
    secondaryDown: { backgroundColor: pressed.secondary.down, borderColor: roles['text-default'], boxShadow: [thicker(roles['text-default'])] },
    idle: { backgroundColor: roles['action-disabled'], borderColor: roles['border-default'], borderStyle: 'dashed', boxShadow: NONE },
  };
};

export const controlStyles = ({ roles, aspect, pressed, density }) => {
  const { control } = DENSITY[density];
  const field = { minHeight: control, borderWidth: LINE, borderRadius: RADIUS.control, borderColor: roles['border-strong'], backgroundColor: roles['surface-raised'] };
  return {
    ...press({ roles, aspect, pressed }),
    button: { minHeight: control, minWidth: control, maxWidth: WHOLE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: CONTROL.iconGap, paddingVertical: SPACE.hair + 2, paddingHorizontal: CONTROL.side, borderWidth: CONTROL.edge, borderRadius: RADIUS.control },
    withIcon: { paddingLeft: CONTROL.iconSide },
    /** What the turning sign and its gap take is taken from the two sides, half each. */
    withBusy: { paddingHorizontal: CONTROL.side - (CONTROL.busy + CONTROL.iconGap) / 2 },
    busy: { width: CONTROL.busy, height: CONTROL.busy, flexShrink: 0 },
    busyIcon: { width: CONTROL.buttonIcon, height: CONTROL.buttonIcon, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
    icon: { flexShrink: 0 },
    link: { minHeight: TARGET.least, justifyContent: 'center', borderRadius: RADIUS.tag, maxWidth: WHOLE },
    /** The air around the words is a shadow of the same colour, so nothing beside the link moves. */
    linkOver: { backgroundColor: pressed.plain.over, boxShadow: [cast(pressed.plain.over, { spread: SPACE.hair })] },
    linkDown: { backgroundColor: pressed.plain.down, boxShadow: [cast(pressed.plain.down, { spread: SPACE.hair })] },
    field: { gap: CONTROL.labelGap, width: WHOLE, maxWidth: MOST.form, alignItems: 'flex-start' },
    fields: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', columnGap: SPACE.wide, rowGap: SPACE.normal, width: WHOLE },
    fieldPlace: { flexGrow: 1, flexShrink: 1, flexBasis: MENU.least, minWidth: 0 },
    input: { ...field, ...font(TYPE.body), width: WHOLE, color: roles['text-default'], paddingVertical: SPACE.hair + 2, paddingHorizontal: SPACE.normal - 2 },
    wrong: { borderWidth: 2, borderColor: roles['border-danger'] },
    options: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.hair, padding: SPACE.hair, borderWidth: LINE, borderColor: roles['border-strong'], borderRadius: RADIUS.control + SPACE.hair, backgroundColor: roles['surface-raised'], maxWidth: WHOLE },
    option: { position: 'relative', flexGrow: 1, flexShrink: 1, maxWidth: WHOLE, minHeight: control - SPACE.tight, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.tight, paddingHorizontal: SPACE.normal, borderRadius: RADIUS.control, borderWidth: LINE, borderColor: 'transparent' },
    dot: { width: SPACE.close, height: SPACE.close, borderRadius: RADIUS.round, borderWidth: 2, borderColor: roles['border-strong'], flexShrink: 0 },
    optionText: { flexShrink: 1 },
    dotOn: { borderWidth: SPACE.hair, borderColor: roles['border-selected'], backgroundColor: roles['surface-raised'] },
    optionChosen: { backgroundColor: roles['surface-selected'], borderColor: roles['border-selected'] },
    menuPanel: { gap: SPACE.normal, width: WHOLE, maxWidth: MENU.most, padding: SPACE.normal, borderWidth: LINE, borderColor: aspect.menuEdge, borderRadius: RADIUS.card, backgroundColor: aspect.menu, boxShadow: shadow(ELEVATION.floating) },
    veil: { flex: 1, backgroundColor: VEIL },
    veilBody: { alignItems: 'center', paddingVertical: SPACE.wide, paddingHorizontal: SPACE.close },
    wideButton: { width: WHOLE, justifyContent: 'flex-start' },
  };
};

export const pathStyles = ({ roles, aspect, dark }) => {
  const { node, line } = PATH_SIZE;
  const track = { height: line, borderRadius: RADIUS.round };
  return {
    path: { flexDirection: 'row', width: WHOLE }, pathUpright: { flexDirection: 'column' },
    step: { flex: 1, minWidth: 0, gap: SPACE.tight }, stepUpright: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', flexDirection: 'row', gap: SPACE.close, width: WHOLE },
    stepLine: { flexDirection: 'row', alignItems: 'center', gap: SPACE.hair + 1, paddingRight: SPACE.hair + 1 }, stepLineUpright: { flexDirection: 'column', paddingRight: 0, paddingBottom: SPACE.hair + 1 },
    stepWords: { gap: SPACE.hair / 2, paddingRight: SPACE.tight, alignItems: 'flex-start' }, stepWordsUpright: { flex: 1, minWidth: 0, paddingBottom: SPACE.normal },
    node: { width: node, height: node, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: aspect.track, borderRadius: RADIUS.round, backgroundColor: aspect.well },
    nodeDone: { borderColor: aspect.lit, backgroundColor: dark ? 'rgba(201, 220, 247, 0.1)' : 'rgba(51, 80, 122, 0.08)', boxShadow: glow(aspect.glow, 18) },
    nodeRun: { borderColor: aspect.lit, boxShadow: glow(aspect.glow, 26) },
    nodeWait: { borderColor: aspect.call, backgroundColor: aspect.call, boxShadow: glow(aspect.callGlow, 40) },
    nodeStop: { borderColor: roles['border-danger'], backgroundColor: roles['surface-danger'], borderRadius: RADIUS.inner },
    nodeBlind: { borderColor: roles['border-unmeasured'], backgroundColor: roles['surface-unmeasured'], borderRadius: RADIUS.inner },
    nodeTodo: { borderStyle: 'dashed' },
    track: { ...track, flex: 1, borderWidth: LINE, borderColor: aspect.track }, trackUpright: { flex: 1, width: line, minHeight: SPACE.close, borderRadius: RADIUS.round, borderWidth: LINE, borderColor: aspect.track },
    trackLit: { borderColor: aspect.lit, backgroundColor: aspect.lit, boxShadow: glow(aspect.glow, 16) },
    trackCall: { borderColor: aspect.call, backgroundColor: aspect.call, boxShadow: glow(aspect.callGlow, 20) },
    trackUnknown: { borderStyle: 'dashed' },
    place: { ...row, flexWrap: 'nowrap', gap: SPACE.tight, paddingVertical: SPACE.hair, paddingHorizontal: SPACE.tight + 2, borderWidth: LINE, borderRadius: RADIUS.tag, maxWidth: WHOLE },
    bars: { flexDirection: 'row', gap: 2, flexShrink: 0 }, bar: { width: SPACE.hair + 1, height: SPACE.close, borderWidth: LINE },
  };
};

/**
 * The bar of a loading, and the shape of what arrives under it. The bar has the colour of what is lit, as the path: copper
 * is for what can be pressed or is chosen. The shape is quiet and never moves.
 */
export const waitStyles = ({ roles, aspect }) => ({
  wait: { gap: SPACE.tight, width: WHOLE, alignItems: 'flex-start' },
  waitBar: { flexDirection: 'row', width: WHOLE, maxWidth: MOST.form, height: WAIT.height, borderWidth: LINE, borderColor: roles['border-strong'], borderRadius: RADIUS.round, backgroundColor: roles['surface-sunken'], overflow: 'hidden' },
  waitLit: { backgroundColor: aspect.lit },
  waitPart: { width: `${WAIT.part * 100}%`, borderRadius: RADIUS.round },
  waitStill: { gap: SPACE.wide },
  waitPiece: { flexGrow: 1, flexBasis: 0, borderRadius: RADIUS.round },
  shape: { width: WHOLE, gap: SPACE.close, paddingTop: SPACE.close },
  shapeCard: { gap: SPACE.close, padding: SPACE.normal, borderWidth: LINE, borderColor: roles['border-default'], borderRadius: RADIUS.inner },
  shapeLine: { height: WAIT.line, borderRadius: RADIUS.tag, backgroundColor: roles['border-subtle'] },
  shapeLong: { width: '92%' }, shapeHalf: { width: '64%' }, shapeShort: { width: '38%' },
  /** Not seen, and still there for a screen reader. */
  unseen: { position: 'absolute', width: LINE, height: LINE, overflow: 'hidden' },
});

/** Lines of a file: what is added and what goes away, each with a bar at its side. */
export const differenceStyles = ({ roles, aspect }) => ({
  diff: { width: WHOLE, borderWidth: LINE, borderColor: roles['border-default'], borderRadius: RADIUS.control, backgroundColor: aspect.well, overflow: 'hidden' },
  diffBlock: { width: WHOLE, paddingVertical: SPACE.hair, paddingHorizontal: SPACE.close, borderLeftWidth: BAR, borderLeftColor: 'transparent' },
  diffSkipped: { width: WHOLE, paddingVertical: SPACE.hair, paddingHorizontal: SPACE.normal, borderTopWidth: LINE, borderBottomWidth: LINE, borderColor: roles['border-subtle'] },
  diffLine: { flexDirection: 'row', width: WHOLE },
  diffNumber: { width: SPACE.wide + SPACE.close, flexShrink: 0, textAlign: 'right', paddingRight: SPACE.tight },
  diffSign: { width: SPACE.normal, flexShrink: 0 },
  diffText: { flex: 1, minWidth: 0 },
});

export const frameStyles = ({ roles, aspect, mark, pressed, widthClass, density }) => {
  const space = spacing(widthClass, density);
  const under = widthClass === 'medium';
  const { control } = DENSITY[density];
  const arch = { width: 20, height: 20, thick: 4 };
  return {
    window: { flex: 1, backgroundColor: aspect.base },
    lights: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden', pointerEvents: 'none' },
    body: { flex: 1, minHeight: 0, flexDirection: widthClass === 'narrow' ? 'column' : 'row' },
    rail: { flexGrow: 0, flexShrink: 0, width: MENU_WIDTH[widthClass], backgroundColor: aspect.side, borderRightWidth: LINE, borderRightColor: isSolid(aspect) ? roles['border-default'] : aspect.shine },
    railBody: { gap: under ? SPACE.close : SPACE.normal + 2, paddingVertical: under ? SPACE.normal - 2 : SPACE.wide - 2, paddingHorizontal: under ? SPACE.hair : SPACE.normal - 2 },
    strip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.close, paddingVertical: SPACE.tight, paddingHorizontal: space.page, backgroundColor: aspect.side, borderBottomWidth: LINE, borderBottomColor: isSolid(aspect) ? roles['border-default'] : aspect.shine },
    brand: { flexDirection: under ? 'column' : 'row', alignItems: 'center', gap: under ? SPACE.hair : SPACE.close, paddingHorizontal: under ? 0 : SPACE.close },
    brandMark: { width: 32, height: 32, alignItems: 'center', borderWidth: LINE, borderColor: roles['border-default'], borderRadius: RADIUS.tag, backgroundColor: roles['surface-overlay'] },
    brandArch: { position: 'absolute', top: 5, width: arch.width, height: arch.height, borderColor: roles['text-default'], borderTopWidth: arch.thick, borderLeftWidth: arch.thick, borderRightWidth: arch.thick, borderTopLeftRadius: arch.width / 2, borderTopRightRadius: arch.width / 2 },
    brandBall: { position: 'absolute', top: 13, width: arch.thick * 2, height: arch.thick * 2, borderRadius: RADIUS.round, backgroundColor: mark },
    group: { gap: SPACE.hair / 2 },
    groupName: { ...font(TYPE.detail), paddingHorizontal: SPACE.close, paddingBottom: SPACE.hair },
    nav: { flexDirection: under ? 'column' : 'row', alignItems: 'center', justifyContent: under ? 'center' : 'flex-start', gap: under ? SPACE.hair / 2 : SPACE.close, minHeight: under ? Math.max(control, 52) : control, paddingVertical: SPACE.hair, paddingHorizontal: under ? 0 : SPACE.close, borderWidth: LINE, borderColor: 'transparent', borderLeftWidth: BAR, borderRadius: RADIUS.control },
    navOver: { backgroundColor: pressed.plain.over, borderLeftColor: roles['border-strong'] },
    navDown: { backgroundColor: pressed.plain.down, borderLeftColor: roles['text-default'] },
    navCurrent: { backgroundColor: roles['surface-selected'], borderColor: isSolid(aspect) ? roles['border-selected'] : aspect.shine, borderLeftColor: roles['border-selected'] },
    /** The entry of the page that is shown keeps its colour: only its edge answers. */
    navCurrentOver: { borderColor: roles['border-selected'], boxShadow: [thicker(roles['border-selected'])] },
    navWords: { ...font(under ? { ...TYPE.detail, size: 13, line: 18 } : TYPE.body), letterSpacing: under ? -0.2 : 0, textAlign: under ? 'center' : 'left', maxWidth: WHOLE },
    count: { minWidth: TARGET.least, height: TARGET.least, alignItems: 'center', justifyContent: 'center', paddingHorizontal: SPACE.tight - 2, borderRadius: RADIUS.round, backgroundColor: roles['action-primary'] },
    countWords: font({ ...TYPE.detail, weight: '700' }),
    page: { flex: 1, minWidth: 0 },
    pageBody: { flexGrow: 1 },
    content: { flexGrow: 1, width: WHOLE, paddingTop: space.section, paddingHorizontal: space.page, paddingBottom: space.section * 2, gap: space.section, alignItems: 'flex-start' },
    headWords: { gap: SPACE.tight, maxWidth: WHOLE },
    skip: { position: 'absolute', left: SPACE.tight, top: -100, zIndex: 2, paddingVertical: SPACE.tight, paddingHorizontal: SPACE.normal, borderRadius: RADIUS.control, backgroundColor: roles['surface-overlay'] },
    skipShown: { top: SPACE.tight },
    notice: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
    noticeShown: { gap: SPACE.close, paddingVertical: SPACE.tight, paddingHorizontal: space.page, backgroundColor: roles['surface-overlay'], borderTopWidth: LINE, borderTopColor: roles['border-strong'] },
    noticeWords: { flex: 1, minWidth: 0 }, noticeWork: { gap: SPACE.tight },
    foot: { ...row, flexShrink: 0, justifyContent: 'space-between', columnGap: SPACE.normal, rowGap: SPACE.hair, minHeight: FOOTER.height, paddingVertical: SPACE.hair, paddingHorizontal: space.page, backgroundColor: aspect.side, borderTopWidth: LINE, borderTopColor: isSolid(aspect) ? roles['border-default'] : aspect.shine },
    footSide: { ...row, columnGap: SPACE.normal, rowGap: 0, flexShrink: 1 },
    footButton: { minHeight: TARGET.least + 2, minWidth: TARGET.least, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.hair + 2, paddingHorizontal: SPACE.tight, borderRadius: RADIUS.tag },
    footOver: { backgroundColor: pressed.plain.over },
    footDown: { backgroundColor: pressed.plain.down }, footOff: { opacity: 0.6 },
    zoom: { flexDirection: 'row', alignItems: 'center', borderWidth: LINE, borderColor: roles['border-strong'], borderRadius: RADIUS.tag, backgroundColor: roles['surface-raised'] },
    zoomNow: { ...font({ ...TYPE.detail, weight: '600' }), minWidth: 46, textAlign: 'center' },
    leave: { borderWidth: LINE, borderColor: roles['border-strong'] },
  };
};
