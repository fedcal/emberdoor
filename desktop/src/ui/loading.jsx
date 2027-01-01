/**
 * What shows that something is going on: one bar for the whole app, the sentence that says what is being done, and the
 * shape of what arrives.
 *
 * The bar is where the person looks. A page or a panel that has nothing else to show has it in place (`Loading`); work
 * that goes on beside what is already there has it in the strip above the foot, which never scrolls away (frame.jsx).
 * The same work never has two: while a page says it, the strip does not. Only the bar moves, and only while things may move.
 */
import { useLayoutEffect, useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { WAIT } from './look.mjs';
import { useInterface } from './platform.mjs';
import { Words } from './text.jsx';

const NONE = Object.freeze([]);
let shown = NONE;
const listeners = new Set();
const keep = (next) => { shown = Object.freeze(next); for (const listener of listeners) listener(); };
const follow = (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** The sentences of the loadings that the page shows now, for the one place that a screen reader listens to. */
export const useShown = () => useSyncExternalStore(follow, () => shown, () => NONE);
function useShowing(text) {
  useLayoutEffect(() => {
    const one = { text };
    keep([...shown, one]);
    return () => keep(shown.filter((other) => other !== one));
  }, [text]);
}

const isAmount = (value, max) => Number.isFinite(value) && Number.isFinite(max) && max > 0;

/**
 * The bar. With `value` and `max`, both true numbers, it is filled that far, and `say` is how it is read. Without them it
 * moves from side to side and no amount is given, neither drawn nor read. Where nothing may move it is cut into equal pieces.
 */
export function Bar({ label, value, max, say }) {
  const { platform, moves, styles } = useInterface();
  if (isAmount(value, max)) {
    const done = Math.min(Math.max(value, 0), max);
    return (
      <View role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={done} aria-valuetext={say} style={styles.waitBar}>
        <View style={[styles.waitLit, { flexGrow: done }]} />
        <View style={{ flexGrow: max - done }} />
      </View>
    );
  }
  return (
    <View role="progressbar" aria-label={label} style={[styles.waitBar, !moves && styles.waitStill]}>
      {moves ? <View {...platform.semantics({ sweeping: true })} style={[styles.waitLit, styles.waitPart]} />
        : Array.from({ length: WAIT.still }, (_, i) => <View key={i} style={[styles.waitLit, styles.waitPiece]} />)}
    </View>
  );
}

const SHAPES = { lines: 4, cards: 2, tiles: 3 };
const Line = ({ size }) => { const { styles } = useInterface(); return <View style={[styles.shapeLine, styles[size]]} />; };

/** The shape of what arrives: `lines` of a list, `cards` one under the other, or `tiles` side by side. It is not read out. */
export function Shape({ of }) {
  const { styles } = useInterface();
  const one = (_, i) => (of === 'lines' ? <Line key={i} size={i % 2 === 0 ? 'shapeLong' : 'shapeHalf'} />
    : <View key={i} style={[styles.shapeCard, of === 'tiles' && styles.tile]}><Line size="shapeShort" /><Line size="shapeLong" /><Line size="shapeHalf" /></View>);
  return <View aria-hidden style={[styles.shape, of === 'tiles' && styles.tiles]}>{Array.from({ length: SHAPES[of] }, one)}</View>;
}

/** Work that the page has nothing to show for yet. `title` says what is being done; `shape` is that of what arrives, when it is known. */
export function Loading({ title, shape }) {
  const { styles } = useInterface();
  useShowing(title);
  return (
    <View style={styles.wait}>
      <Words>{title}</Words>
      <Bar label={title} />
      {shape && <Shape of={shape} />}
    </View>
  );
}

/** The same sentence and shape in a part of a page that may be out of sight: the bar is in the strip above the foot. */
export function Awaited({ title, shape }) {
  const { styles } = useInterface();
  return <View style={styles.wait}><Words>{title}</Words><Shape of={shape} /></View>;
}

/** For a piece that draws the sentence in its own way, such as a heading: the bar, and the sentence for a screen reader. */
export function LoadingBar({ title }) {
  useShowing(title);
  return <Bar label={title} />;
}
