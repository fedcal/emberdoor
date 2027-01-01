/** Words, and the signs that go with them. */
import { Text, View } from 'react-native';
import { CONTROL } from './look.mjs';
import { useInterface } from './platform.mjs';
import { CUES } from './theme.mjs';

/** Text. `quiet` is for help, `tone` for a state, `language` for words that are not in the window's language, `free` for a line that may be long. */
export function Words({ children, id, quiet, small, strong, label, lead, free, tone, role, onPress, style, hidden, meaning = {} }) {
  const { platform, colour, styles } = useInterface();
  const shade = tone ? colour(`text-${tone}`) : colour(quiet ? 'text-muted' : 'text-default');
  return (
    <Text id={id} role={role} aria-hidden={hidden} onPress={onPress} {...platform.semantics(meaning)}
      style={[styles.text, small && styles.small, strong && styles.strong, label && styles.label, lead && styles.lead, free && styles.free, { color: shade }, style]}>
      {children}
    </Text>
  );
}

export function Heading({ children, level, id, focusable, lead, display }) {
  const { styles } = useInterface();
  return <Words id={id} role="heading" free style={[styles[`heading${level}`], lead && styles.lead, display && styles.display]} meaning={{ level, focusable }}>{children}</Words>;
}

/** Words of a program: never translated, in a font of fixed width. */
export function Code({ children, framed }) {
  const { platform, colour, styles } = useInterface();
  const text = <Text {...platform.semantics({ language: 'en' })} style={[styles.text, styles.code, styles.free, { fontFamily: platform.monospace, color: colour(framed ? 'text-default' : 'text-muted') }]}>{children}</Text>;
  return framed ? <View style={styles.command}>{text}</View> : text;
}

/** The sign of a state: a shape and a character, so that the colour is never alone. */
export function Mark({ tone }) {
  const { colour, styles } = useInterface();
  const { mark, shape } = CUES[tone];
  return (
    <View aria-hidden style={[styles.mark, styles[shape] ?? styles.circle, { backgroundColor: colour(`surface-${tone}`) }]}>
      <Text style={[styles.sign, shape === 'diamond' && styles.upright, { color: colour(`text-on-${tone}`) }]}>{mark}</Text>
    </View>
  );
}

/** A small drawing beside a word. It says nothing on its own, and keeps its size when the words take more lines. */
export function Icon({ path, role = 'text-default', size = CONTROL.icon }) {
  const { platform, colour, styles } = useInterface();
  return path ? <View aria-hidden style={styles.icon}><platform.Icon path={path} colour={colour(role)} size={size} /></View> : null;
}
