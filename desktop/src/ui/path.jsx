/** The line of the cycle, and what goes with it: where a step is, whose turn it is, what proves it. */
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useInterface } from './platform.mjs';
import { standsUpright } from './theme.mjs';
import { Words } from './text.jsx';

/** What each state of a step looks like. Its word is the text `path.<state>`. */
const NODES = {
  done: { look: 'nodeDone', sign: '✓', text: 'text-default' }, run: { look: 'nodeRun', sign: '···', text: 'text-default' }, wait: { look: 'nodeWait', text: 'text-on-accent' },
  stop: { look: 'nodeStop', sign: '✕', text: 'text-on-danger' }, blind: { look: 'nodeBlind', sign: '?', text: 'text-on-unmeasured' }, todo: { look: 'nodeTodo', sign: '', text: 'text-default' },
};
export const STEP_STATES = Object.freeze(Object.keys(NODES));

function Node({ step, onOpen }) {
  const { t, colour, styles } = useInterface();
  const [over, setOver] = useState(false);
  const { look, sign = t('path.you'), text } = NODES[step.state];
  const drawn = <Text aria-hidden style={[styles.text, styles.label, { color: colour(text) }]}>{sign}</Text>;
  if (!onOpen) return <View aria-hidden style={[styles.node, styles[look]]}>{drawn}</View>;
  return (
    <Pressable role="button" id={`step-${step.id}`} aria-label={t('path.open', { step: step.name, state: step.say })} onPress={() => onOpen(step.id)}
      onHoverIn={() => setOver(true)} onHoverOut={() => setOver(false)} style={[styles.node, styles[look], over && styles.nodeOver]}>{drawn}</Pressable>
  );
}

/** How the stretch after a step looks: lit when it was walked, copper towards the person, broken where nobody knows. */
function trackOf(step, next) {
  if (step.state === 'done') return next.state === 'wait' ? 'trackCall' : 'trackLit';
  return ['stop', 'blind', 'wait'].includes(step.state) ? 'trackUnknown' : null;
}

/** `steps`: `{ id, name, say, state }`, as many as there are. Upright when a step would not have room for its name. */
export function CycleLine({ steps, label, onOpen }) {
  const { platform, styles, widthClass } = useInterface();
  const [width, setWidth] = useState(null);
  const upright = width === null ? widthClass === 'narrow' : standsUpright(width, steps.length);
  const step = (one, i) => {
    const next = steps[i + 1];
    const track = next && trackOf(one, next);
    return (
      <View key={one.id} role="listitem" {...platform.semantics({ data: { step: one.id, state: one.state } })} style={[styles.step, upright && styles.stepUpright]}>
        <View style={[styles.stepLine, upright && styles.stepLineUpright]}>
          <Node step={one} onOpen={onOpen} />
          {next && <View aria-hidden style={[upright ? styles.trackUpright : styles.track, track && styles[track]]} />}
        </View>
        <View style={[styles.stepWords, upright && styles.stepWordsUpright]}><Words label>{one.name}</Words><Words quiet small>{one.say}</Words></View>
      </View>
    );
  };
  return <View role="list" aria-label={label} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)} style={[styles.path, upright && styles.pathUpright]}>{steps.map(step)}</View>;
}

const PLACES = { first: 'env-development', middle: 'env-acceptance', last: 'env-production' };

/** Where something runs: how far along the row of environments, in bars, then its name. No hue, because a place is no verdict. */
export function Place({ name, index, count }) {
  const { t, colour, styles } = useInterface();
  const role = PLACES[index === count - 1 ? 'last' : index === 0 ? 'first' : 'middle'];
  const ink = colour(`text-on-${role}`);
  return (
    <View style={[styles.place, { backgroundColor: colour(`surface-${role}`), borderColor: colour(`border-${role}`) }]}>
      <View role="img" aria-label={t('path.place', { index: index + 1, count })} style={styles.bars}>
        {Array.from({ length: count }, (_, i) => <View key={i} style={[styles.bar, { borderColor: ink }, i <= index && { backgroundColor: ink }]} />)}
      </View>
      <Text style={[styles.text, styles.label, { color: ink }]}>{name}</Text>
    </View>
  );
}

/** The same four questions wherever something is in progress: now, whose turn, if nothing is done, how to go back. */
export function FourAnswers({ now, whose, nothing, back }) {
  const { t, styles } = useInterface();
  return (
    <View style={[styles.stack, styles.well, styles.answers]}>
      {Object.entries({ now, whose, nothing, back }).map(([name, answer]) => (
        <View key={name} style={styles.answer}><Words role="term" quiet small>{t(`path.answer.${name}`)}</Words><Words role="definition">{answer}</Words></View>
      ))}
    </View>
  );
}
