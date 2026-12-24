/**
 * How everything looks, in one place: sizes, spacing and, by role, the colours of `colours.mjs`. The
 * components of kit.jsx and frame.jsx use these names; the screens use only the components. A new design
 * changes this file, its colours and those components, and no screen and no logic.
 */
import { StyleSheet } from 'react-native';
import { COLOURS } from './colours.mjs';

const TOUCH_TARGET = 44;
const heading = (fontSize) => ({ fontSize, lineHeight: Math.round(fontSize * 1.25) });

/** The colour of each role for a light or dark window, with more contrast when the person asked the system for it. */
export function coloursFor({ dark, more }) {
  const roles = COLOURS[more ? (dark ? 'hc-dark' : 'hc') : (dark ? 'dark' : 'light')];
  return (role) => roles[role];
}

export const styles = StyleSheet.create({
  text: { fontSize: 16, lineHeight: 24, flexShrink: 1, maxWidth: '100%' },
  small: { fontSize: 15, lineHeight: 22 },
  strong: { fontWeight: '700' },
  label: { fontWeight: '600' },
  stack: { gap: 16, alignItems: 'flex-start', width: '100%' },
  tight: { gap: 8 },
  close: { gap: 4 },
  cards: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center' },
  button: { minHeight: TOUCH_TARGET, minWidth: TOUCH_TARGET, maxWidth: '100%', paddingVertical: 8, paddingHorizontal: 14, borderWidth: 1, borderRadius: 6, justifyContent: 'center' },
  underlined: { textDecorationLine: 'underline' },
  input: { width: '100%', maxWidth: 576, minHeight: TOUCH_TARGET, paddingVertical: 8, paddingHorizontal: 14, borderWidth: 1, borderRadius: 6, fontSize: 16 },
  box: { padding: 16, borderWidth: 1, borderRadius: 8 },
  badge: { flexDirection: 'row', paddingVertical: 2, paddingHorizontal: 8, borderWidth: 1, borderRadius: 4, maxWidth: '100%' },
  message: { flexDirection: 'row', width: '100%', paddingVertical: 12, paddingHorizontal: 16, borderWidth: 1, borderLeftWidth: 6, borderRadius: 4 },
  mark: { minWidth: 16, marginRight: 6, fontWeight: '700', textAlign: 'center' },
  command: { width: '100%', marginTop: 4, paddingVertical: 8, paddingHorizontal: 12, borderWidth: 1, borderRadius: 4 },
  code: { fontSize: 14, lineHeight: 20 },
  item: { flexDirection: 'row', width: '100%' },
  bullet: { width: 24 },
  itemBody: { flex: 1, gap: 4, alignItems: 'flex-start' },
  line: { width: '100%', paddingVertical: 8, borderBottomWidth: 1 },
  tableRow: { flexDirection: 'row', width: '100%', borderBottomWidth: 1 },
  cell: { flex: 1, paddingVertical: 8, paddingHorizontal: 12 },
  wideCell: { flex: 2 },
  heading1: heading(28),
  heading2: heading(20),
  heading3: heading(16),
  heading4: heading(16),
  card: { flexGrow: 1, flexShrink: 1, flexBasis: 256, width: 'auto' },
  facts: { gap: 12 },
  joined: { gap: 0 },
  tab: { borderBottomWidth: 4 },
  wrong: { borderWidth: 2 },
  table: { width: '100%' },

  window: { flex: 1 },
  page: { flex: 1 },
  pageBody: { flexGrow: 1 },
  header: { paddingVertical: 12, paddingHorizontal: 16, gap: 12, borderBottomWidth: 1 },
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 24, rowGap: 8 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 24, rowGap: 8, maxWidth: '100%' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '100%' },
  nav: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  main: { flexGrow: 1, width: '100%', maxWidth: 960, alignSelf: 'center', paddingTop: 24, paddingHorizontal: 16, paddingBottom: 48, gap: 24, alignItems: 'flex-start' },
  skip: { position: 'absolute', left: 8, top: -100, zIndex: 1, paddingVertical: 8, paddingHorizontal: 16 },
  skipShown: { top: 8 },
  status: { flexShrink: 0 },
  statusShown: { paddingVertical: 12, paddingHorizontal: 16, borderTopWidth: 1 },
  footer: { paddingVertical: 12, paddingHorizontal: 16, gap: 8, borderTopWidth: 1, alignItems: 'flex-start' },
  skipText: { fontSize: 16 },
});
