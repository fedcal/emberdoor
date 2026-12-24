/** What things stand on: sheets, wells, messages, lists and tables. */
import { Children } from 'react';
import { Text, View } from 'react-native';
import { useInterface } from './platform.mjs';
import { Heading, Mark, Words } from './text.jsx';

export function Stack({ children, space, data, id, role, labelledBy, grow }) {
  const { platform, styles } = useInterface();
  return <View id={id} role={role} aria-labelledby={labelledBy} {...platform.semantics({ data })} style={[styles.stack, space && styles[space], grow && styles.grow]}>{children}</View>;
}

/** Things side by side, that go on a new line when there is no room. `apart` puts the last one at the end. */
export function Row({ children, apart }) {
  const { styles } = useInterface();
  return <View style={[styles.row, apart && styles.apart]}>{children}</View>;
}

/** Cards of the same kind, as many side by side as there is room for. */
export function Tiles({ children, id, role }) {
  const { styles } = useInterface();
  return <View id={id} role={role} style={[styles.stack, styles.tiles]}>{children}</View>;
}

/** Fields of a form, two beside each other where there is room. They are read and reached from left to right, then down. */
export function Fields({ children }) {
  const { styles } = useInterface();
  return <View style={styles.fields}>{Children.map(children, (one) => one && <View style={styles.fieldPlace}>{one}</View>)}</View>;
}

/** The columns of a page, and what stands in them: `main`, `side`, `third` or `half`. */
export function Panels({ children }) {
  const { styles } = useInterface();
  return <View style={styles.panels}>{children}</View>;
}
export function Panel({ children, as }) {
  const { styles } = useInterface();
  return <View style={[styles.stack, styles[as]]}>{children}</View>;
}

/**
 * A sheet, with an optional name for the reader. `calls` is for the one that waits for the person, `well` for what lies
 * inside another one, `card` for one of several side by side, `fill` for one as tall as its neighbour.
 */
export function Frame({ children, role, labelledBy, data, calls, well, card, fill, space }) {
  const { platform, styles } = useInterface();
  return (
    <View role={role} aria-labelledby={labelledBy} {...platform.semantics({ data })}
      style={[styles.stack, well ? styles.well : styles.sheet, calls && styles.calls, space && styles[space], card && styles.tile, fill && styles.fill]}>
      {children}
    </View>
  );
}

/** A part of a page, named by its own heading, on a sheet of its own. `bare` is for a part whose content has its own sheets, `lead` for the first of a page. */
export function Section({ children, id, title, level = 2, focusable, bare, calls, fill, lead, badge }) {
  const { styles } = useInterface();
  return (
    <View role="region" aria-labelledby={id} style={[styles.stack, !bare && styles.sheet, calls && styles.calls, fill && styles.fill]}>
      {badge}
      <Heading level={level} id={id} focusable={focusable} lead={lead}>{title}</Heading>
      {children}
    </View>
  );
}

const toned = (colour, tone) => ({ box: { backgroundColor: colour(`surface-${tone}-subtle`), borderColor: colour(`border-${tone}`) }, text: { color: colour(`text-${tone}`) } });

/** A state: a shape, a word and a colour, in that order of importance (WCAG 2.2 SC 1.4.1). */
export function Badge({ tone, children, data }) {
  const { platform, colour, styles } = useInterface();
  const { box, text } = toned(colour, tone);
  return <View {...platform.semantics({ data })} style={[styles.badge, box, tone === 'demo' && styles.dashed]}><Mark tone={tone} /><Text style={[styles.text, styles.label, text]}>{children}</Text></View>;
}

/** `children` of a message is one text, or `body` holds more than a sentence. */
export function Message({ tone, children, body, id, role, labelledBy, focusable, data }) {
  const { platform, colour, styles } = useInterface();
  const { box, text } = toned(colour, tone);
  return (
    <View id={id} role={role} aria-labelledby={labelledBy} {...platform.semantics({ focusable, data })} style={[styles.message, box, tone === 'demo' && styles.dashed]}>
      <Mark tone={tone} />
      {body ? <View style={styles.itemBody}>{body}</View> : <Text style={[styles.text, text]}>{children}</Text>}
    </View>
  );
}

/** Terms and what they are, as `[term, content]`. A text is wrapped; anything else is shown as it is. */
export function Facts({ pairs }) {
  const { styles } = useInterface();
  return (
    <View style={[styles.stack, styles.close]}>
      {pairs.map(([term, content]) => (
        <View key={term} style={[styles.stack, styles.joined]}>
          <Words role="term" quiet small>{term}</Words>
          <View role="definition" style={[styles.stack, styles.hair]}>{typeof content === 'string' ? <Words>{content}</Words> : content}</View>
        </View>
      ))}
    </View>
  );
}

/** `kind`: `numbers`, `bullets`, `lines` (a rule between them) or none. An item is `{ key, content, data }`. */
export function List({ items, kind, id }) {
  const { platform, styles } = useInterface();
  const marker = (i) => (kind === 'numbers' ? `${i + 1}.` : '•');
  return (
    <View role="list" id={id} style={[styles.list, kind === 'lines' && styles.joined]}>
      {items.map(({ key, content, data }, i) => (
        <View key={key} role="listitem" {...platform.semantics({ data })} style={[styles.item, kind === 'lines' && [styles.line, i === items.length - 1 && styles.last]]}>
          {(kind === 'numbers' || kind === 'bullets') && <Words hidden={kind === 'bullets'} style={styles.bullet}>{marker(i)}</Words>}
          <View style={styles.itemBody}>{content}</View>
        </View>
      ))}
    </View>
  );
}

/** `rows`: `{ key, cells }`, one text for each column; the first names the row. In a narrow window each row becomes a small card. */
export function Table({ labelledBy, columns, rows }) {
  const { styles, widthClass } = useInterface();
  if (widthClass === 'narrow') return <List kind="lines" items={rows.map(({ key, cells }) => ({ key, content: <Facts pairs={cells.map((text, i) => [columns[i], text])} /> }))} />;
  const row = (key, role, cells, strong) => (
    <View key={key} role="row" style={styles.tableRow}>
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
