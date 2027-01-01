/** What a person presses, chooses and fills in. */
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { isWorking } from '../core/session.mjs';
import { CONTROL, SPACE, TYPE } from './look.mjs';
import { useInterface } from './platform.mjs';
import { Icon, Mark, Words } from './text.jsx';

/** The sign of a button that works: in the place of its icon, or before its words. The width stays. */
function Busy({ inPlace }) {
  const { colour, moves, styles } = useInterface();
  return <View aria-hidden style={inPlace ? styles.busyIcon : styles.busy}><ActivityIndicator size={CONTROL.busy} animating={moves} hidesWhenStopped={false} color={colour('text-muted')} /></View>;
}

const KINDS = { primary: 'text-on-accent', danger: 'text-on-danger', secondary: 'text-default' };

/**
 * One action. `primary` is the main one of a page, `danger` the one that cannot be undone. `starts` is the command it
 * starts: while that goes on the button looks and says so, keeps its words, its width and the focus, and pressing it
 * again says that it is still going on. A button that cannot be used now has its reason in words beside it.
 */
export function Button({ children, id, onPress, onFocus, onBlur, primary, danger, name, disabled = false, expanded, starts, icon, wide, meaning = {}, foot, edged, unavailable = false }) {
  const { platform, colour, state, styles } = useInterface();
  const working = Boolean(starts) && isWorking(state, starts);
  const [over, setOver] = useState(false);
  const kind = danger ? 'danger' : primary ? 'primary' : 'secondary';
  const idle = disabled || working;
  const text = idle ? 'text-muted' : KINDS[kind];
  const look = foot
    ? ({ pressed }) => [styles.footButton, edged && styles.leave, over && !unavailable && styles.footOver, pressed && !unavailable && styles.footDown, unavailable && styles.footOff]
    : ({ pressed }) => [styles.button, icon && styles.withIcon, working && !icon && styles.withBusy, wide && styles.wideButton, styles[kind], over && styles[`${kind}Over`], pressed && styles[`${kind}Down`], idle && styles.idle];
  return (
    <Pressable role="button" id={id} aria-label={name} aria-expanded={expanded} disabled={disabled || undefined} onPress={onPress} onFocus={onFocus} onBlur={onBlur}
      onHoverIn={() => setOver(true)} onHoverOut={() => setOver(false)} {...platform.semantics(foot ? { unavailable } : { ...meaning, working })} style={look}>
      {working && <Busy inPlace={Boolean(icon)} />}
      {!foot && !(working && icon) && <Icon path={icon} role={text} size={CONTROL.buttonIcon} />}
      <Text style={[styles.text, foot ? styles.small : styles.label, { color: colour(foot ? (unavailable ? 'text-muted' : 'text-default') : text) }]}>{children}</Text>
    </Pressable>
  );
}

/** A control of the foot: a line of text that is pressed. `edged` has a border, for the way out of something. */
export const FootButton = (given) => <Button foot {...given} />;

/** Goes to another place of the app, or opens something that has its own place. It looks like a link and names where it goes. */
export function Link({ children, id, onPress, name, tone, expanded, role = 'link', meaning = {} }) {
  const { platform, colour, styles } = useInterface();
  const [over, setOver] = useState(false);
  return (
    <Pressable role={role} id={id} aria-label={name} aria-expanded={expanded} onPress={onPress} onHoverIn={() => setOver(true)} onHoverOut={() => setOver(false)}
      {...platform.semantics(meaning)} style={({ pressed }) => [styles.link, over && styles.linkOver, pressed && styles.linkDown]}>
      <Text style={[styles.text, styles.label, styles.underlined, { color: colour(tone ? `text-${tone}` : 'text-link') }]}>{children}</Text>
    </Pressable>
  );
}

/** Something that is there for who wants it, under a line that says what it is. */
export function Disclosure({ id, title, name, children }) {
  const [open, setOpen] = useState(false);
  return <><Link id={id} role="button" name={name} expanded={open} meaning={{ controls: open ? `${id}-content` : undefined }} onPress={() => setOpen(!open)}>{title}</Link>{open && <View id={`${id}-content`}>{children}</View>}</>;
}

export function Problem({ id, children }) {
  const { styles } = useInterface();
  return <View style={styles.row}><Mark tone="danger" /><Words id={id} tone="danger" label>{children}</Words></View>;
}

const described = (name, hint, problem) => [hint && `${name}-hint`, problem && `${name}-error`].filter(Boolean).join(' ') || undefined;

/** `within` is the id of a heading that is read before the label: which item of a list the field belongs to. */
const labelled = (name, within) => (within ? `${within} ${name}-label` : `${name}-label`);

/** React Native has a number of rows on Android only, so the lines are a height, with the space above and below them. */
const heightOf = (lines) => lines * TYPE.body.line + 2 * SPACE.tight;

/** `lines` is how many are in sight, for a text that has more than one: there Enter starts another line and sends nothing. */
export function Field({ name, within, label, hint, problem, required, lines, value, onChange, onSubmit }) {
  const { platform, styles } = useInterface();
  return (
    <View style={styles.field}>
      <Words id={`${name}-label`} label onPress={() => platform.focus(name)}>{label}</Words>
      {hint && <Words id={`${name}-hint`} quiet small>{hint}</Words>}
      <TextInput id={name} aria-labelledby={labelled(name, within)} value={value} onChangeText={onChange} onSubmitEditing={onSubmit} submitBehavior={lines ? 'newline' : 'submit'} multiline={Boolean(lines)}
        autoComplete="off" autoCapitalize="none" autoCorrect={false} spellCheck={false} {...platform.semantics({ describedBy: described(name, hint, problem), invalid: Boolean(problem), required })}
        style={[styles.input, lines && { minHeight: heightOf(lines) }, problem && styles.wrong]} />
      {problem && <Problem id={`${name}-error`}>{problem}</Problem>}
    </View>
  );
}

/** Choices all in sight, one of them taken. */
function Options({ name, labelledBy, value, options, onChange, describedBy }) {
  const { platform, colour, styles } = useInterface();
  return (
    <View id={name} role="radiogroup" aria-labelledby={labelledBy} {...platform.semantics({ describedBy })} style={styles.options}>
      {options.map((option) => {
        const chosen = option.value === value;
        return (
          <View key={option.value} style={[styles.option, chosen && styles.optionChosen]}>
            <View aria-hidden style={[styles.dot, chosen && styles.dotOn]} />
            <Text aria-hidden {...platform.semantics({ language: option.language })} style={[styles.text, styles.label, styles.optionText, { color: colour('text-default') }]}>{option.text}</Text>
            <platform.Radio id={`${name}-${option.value}`} group={name} label={option.text} language={option.language} checked={chosen} onPick={() => onChange(option.value)} />
          </View>
        );
      })}
    </View>
  );
}

/** One choice out of a few, with its label above it. `inSight` shows them all side by side: for seven at most, and short. */
export function Choice({ inSight, name, within, label, hint, problem, value, options, onChange }) {
  const { platform, styles } = useInterface();
  const describedBy = described(name, hint, problem);
  const Shape = inSight ? Options : platform.Select;
  return (
    <View style={styles.field}>
      <Words id={`${name}-label`} label>{label}</Words>
      {hint && <Words id={`${name}-hint`} quiet small>{hint}</Words>}
      <Shape id={name} name={name} labelledBy={labelled(name, within)} describedBy={describedBy} invalid={Boolean(problem)} value={value} options={options} onChange={onChange} />
      {problem && <Problem id={`${name}-error`}>{problem}</Problem>}
    </View>
  );
}
