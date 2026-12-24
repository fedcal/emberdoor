/**
 * The few components the screens are made of. Only React Native's own components and props are used
 * here; what a platform says in its own way goes through `platform.semantics`.
 */
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { isWorking } from '../core/session.mjs';
import { useInterface } from './platform.mjs';
import { styles } from './theme.mjs';

const MARKS = { success: '✓', danger: '✕', warning: '!', info: 'i', neutral: '–' };

/** Text. `quiet` is for help, `tone` for a state, `language` for words that are not in the window's language. */
export function Words({ children, id, quiet, small, strong, label, tone, role, onPress, style, hidden, meaning = {} }) {
  const { platform, colour } = useInterface();
  const shade = tone ? colour(`text-${tone}`) : colour(quiet ? 'text-muted' : 'text-default');
  return (
    <Text id={id} role={role} aria-hidden={hidden} onPress={onPress} {...platform.semantics(meaning)}
      style={[styles.text, (quiet || small) && styles.small, strong && styles.strong, label && styles.label, { color: shade }, style]}>
      {children}
    </Text>
  );
}

export function Heading({ children, level, id, focusable }) {
  return <Words id={id} role="heading" strong style={styles[`heading${level}`]} meaning={{ level, focusable }}>{children}</Words>;
}

/** A part of a page, named by its own heading. */
export function Section({ children, id, title, level = 2, focusable }) {
  return (
    <View role="region" aria-labelledby={id} style={styles.stack}>
      <Heading level={level} id={id} focusable={focusable}>{title}</Heading>
      {children}
    </View>
  );
}

export function Stack({ children, space, data, id, role, labelledBy }) {
  const { platform } = useInterface();
  return <View id={id} role={role} aria-labelledby={labelledBy} {...platform.semantics({ data })} style={[styles.stack, space && styles[space]]}>{children}</View>;
}

export const Row = ({ children }) => <View style={styles.row}>{children}</View>;

/** A card or a group of fields: a frame, with an optional name for the reader. */
export function Frame({ children, role, labelledBy, data, raised, card, space }) {
  const { platform, colour } = useInterface();
  const look = { borderColor: colour('border-default'), backgroundColor: colour(raised ? 'surface-raised' : 'surface-default') };
  return <View role={role} aria-labelledby={labelledBy} {...platform.semantics({ data })} style={[styles.stack, styles.box, look, space && styles[space], card && styles.card]}>{children}</View>;
}

/**
 * `starts` is the command a button starts. While it goes on the button looks and says so, and keeps the focus:
 * pressing it again says that it is still going on.
 */
export function Button({ children, id, onPress, primary, name, disabled = false, expanded, tab, starts, meaning = {} }) {
  const { platform, colour, state } = useInterface();
  const working = Boolean(starts) && isWorking(state, starts);
  const [over, setOver] = useState(false);
  const look = () => {
    if (disabled || working) return { box: { backgroundColor: colour('action-disabled'), borderColor: colour('border-default') }, text: 'text-muted' };
    if (primary) return { box: { backgroundColor: colour(over ? 'action-primary-hover' : 'action-primary'), borderColor: colour('action-primary') }, text: 'text-on-accent' };
    if (tab) return { box: { backgroundColor: colour(meaning.current ? 'surface-selected' : 'surface-sunken'), borderColor: colour(meaning.current ? 'border-selected' : 'surface-sunken') }, text: 'text-default' };
    return { box: { backgroundColor: colour('surface-raised'), borderColor: colour('border-strong') }, text: 'text-default' };
  };
  const { box, text } = look();
  return (
    <Pressable role="button" id={id} aria-label={name} aria-expanded={expanded} disabled={disabled} onPress={onPress}
      onHoverIn={() => setOver(true)} onHoverOut={() => setOver(false)} {...platform.semantics({ ...meaning, working })} style={[styles.button, tab && styles.tab, box]}>
      <Text style={[styles.text, styles.label, { color: colour(text) }, over && !disabled && !working && styles.underlined]}>{children}</Text>
    </Pressable>
  );
}

const Mark = ({ tone, style }) => <Text aria-hidden style={[styles.text, styles.mark, style]}>{MARKS[tone]}</Text>;
const toned = (colour, tone) => ({ box: { backgroundColor: colour(`surface-${tone}-subtle`), borderColor: colour(`border-${tone}`) }, text: { color: colour(`text-${tone}`) } });

/** A state: a shape, a word and a colour, in that order of importance (WCAG 2.2 SC 1.4.1). */
export function Badge({ tone, children, data }) {
  const { platform, colour } = useInterface();
  const { box, text } = toned(colour, tone);
  return <View {...platform.semantics({ data })} style={[styles.badge, box]}><Mark tone={tone} style={text} /><Text style={[styles.text, styles.label, text]}>{children}</Text></View>;
}

/** `children` of a message is one text, or `body` holds more than a sentence. */
export function Message({ tone, children, body, id, role, labelledBy, focusable }) {
  const { platform, colour } = useInterface();
  const { box, text } = toned(colour, tone);
  return (
    <View id={id} role={role} aria-labelledby={labelledBy} {...platform.semantics({ focusable })} style={[styles.message, box]}>
      <Mark tone={tone} style={text} />
      {body ? <View style={styles.itemBody}>{body}</View> : <Text style={[styles.text, text]}>{children}</Text>}
    </View>
  );
}

/** A link inside the app: it moves the reader and opens no address. */
export function InnerLink({ children, onPress, tone }) {
  const { colour } = useInterface();
  return <Pressable role="link" onPress={onPress}><Text style={[styles.text, styles.underlined, { color: colour(`text-${tone}`) }]}>{children}</Text></Pressable>;
}

/** Terms and what they are, as `[term, content]`. A text is wrapped; anything else is shown as it is. */
export function Facts({ pairs }) {
  return (
    <View style={[styles.stack, styles.facts]}>
      {pairs.map(([term, content]) => (
        <View key={term} style={[styles.stack, styles.joined]}>
          <Words role="term" quiet>{term}</Words>
          <View role="definition" style={[styles.stack, styles.close]}>{typeof content === 'string' ? <Words>{content}</Words> : content}</View>
        </View>
      ))}
    </View>
  );
}

/** `kind`: `numbers`, `bullets`, `lines` (a rule under each) or none. An item is `{ key, content, data }`. */
export function List({ items, kind, id }) {
  const { platform, colour } = useInterface();
  const marker = (i) => (kind === 'numbers' ? `${i + 1}.` : '•');
  return (
    <View role="list" id={id} style={[styles.stack, styles.tight]}>
      {items.map(({ key, content, data }, i) => (
        <View key={key} role="listitem" {...platform.semantics({ data })} style={[styles.item, kind === 'lines' && [styles.line, { borderBottomColor: colour('border-subtle') }]]}>
          {(kind === 'numbers' || kind === 'bullets') && <Words hidden={kind === 'bullets'} style={styles.bullet}>{marker(i)}</Words>}
          <View style={styles.itemBody}>{content}</View>
        </View>
      ))}
    </View>
  );
}

/** Words of a program: never translated, in a font of fixed width. */
export function Code({ children, framed }) {
  const { platform, colour } = useInterface();
  const text = <Text {...platform.semantics({ language: 'en' })} style={[styles.text, styles.code, { fontFamily: platform.monospace, color: colour(framed ? 'text-default' : 'text-muted') }]}>{children}</Text>;
  return framed ? <View style={[styles.command, { borderColor: colour('border-default'), backgroundColor: colour('surface-sunken') }]}>{text}</View> : text;
}

export function Problem({ id, children }) {
  const { colour } = useInterface();
  return <View style={styles.item}><Mark tone="danger" style={{ color: colour('text-danger') }} /><Words id={id} tone="danger" label>{children}</Words></View>;
}

export function Field({ name, label, hint, problem, required, value, onChange, onSubmit }) {
  const { platform, colour } = useInterface();
  const describedBy = [hint && `${name}-hint`, problem && `${name}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <View style={[styles.stack, styles.close]}>
      <Words id={`${name}-label`} label onPress={() => platform.focus(name)}>{label}</Words>
      {hint && <Words id={`${name}-hint`} quiet>{hint}</Words>}
      {problem && <Problem id={`${name}-error`}>{problem}</Problem>}
      <TextInput id={name} aria-labelledby={`${name}-label`} value={value} onChangeText={onChange} onSubmitEditing={onSubmit} submitBehavior="submit"
        autoComplete="off" autoCapitalize="none" autoCorrect={false} spellCheck={false} {...platform.semantics({ describedBy, invalid: Boolean(problem), required })}
        style={[styles.input, { color: colour('text-default'), backgroundColor: colour('surface-raised'), borderColor: colour(problem ? 'border-danger' : 'border-strong') }, problem && styles.wrong]} />
    </View>
  );
}

/** One choice out of a few, with its label above it. */
export function Choice({ name, label, problem, value, options, onChange }) {
  const { platform, colour } = useInterface();
  return (
    <View style={[styles.stack, styles.close]}>
      <Words id={`${name}-label`} label>{label}</Words>
      {problem && <Problem id={`${name}-error`}>{problem}</Problem>}
      <platform.Select id={name} labelledBy={`${name}-label`} describedBy={problem ? `${name}-error` : undefined} value={value} options={options} onChange={onChange} colour={colour} />
    </View>
  );
}

/** `rows`: `{ key, cells }`, one text for each column; the first names the row. */
export function Table({ labelledBy, columns, rows }) {
  const { colour } = useInterface();
  const row = (key, role, cells, strong) => (
    <View key={key} role="row" style={[styles.tableRow, { borderBottomColor: colour('border-default') }]}>
      {cells.map((text, i) => <View key={columns[i]} role={role(i)} style={[styles.cell, i === 0 && styles.wideCell]}><Words strong={strong}>{text}</Words></View>)}
    </View>
  );
  return (
    <View role="table" aria-labelledby={labelledBy} style={styles.table}>
      <View role="rowgroup">{row('head', () => 'columnheader', columns, true)}</View>
      <View role="rowgroup">{rows.map(({ key, cells }) => row(key, (i) => (i === 0 ? 'rowheader' : 'cell'), cells, false))}</View>
    </View>
  );
}
