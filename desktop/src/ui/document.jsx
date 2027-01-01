/**
 * Draws a document from the tree of the reader (core/tasks/document/read.mjs), as docs/tasks/document-reader.md asks: the
 * address of every link beside its words, the language of a block of code, everything that was left out, and each warning
 * in words. Every text is the child of a text. Nothing here opens an address: a link that is pressed is handed to
 * `onFollow` as its node, and what happens then is decided on the computer's side.
 *
 * `page` is `{ blocks, contents, left, warning }`, with a number `n` on each link. Its texts are those of the part
 * `documents`; it never offers to approve.
 */
import { memo, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { Disclosure, Link } from './controls.jsx';
import { useInterface } from './platform.mjs';
import { Frame, List, Message } from './surfaces.jsx';
import { tooNarrow } from './task-pieces.jsx';
import { Code, Heading, Icon, Words } from './text.jsx';
import { documentStyles, indentOf, paneHeight } from './theme/document.mjs';
import { taskStyles } from './theme/index.mjs';

const AT_ONCE = 50;
/** Past this many contents a narrow window folds them, or the text would begin a long way down. */
const MOST_CONTENTS = 12;
/** Lists and quotes in each other, past which they stand under their sign and no longer beside it. */
const DEEP = 3;
const LOWEST_HEADING = 6;
const DRAWN_HEADING = 4;

const FILE = 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6';
/** The title of a file in a list, beside the sign of a file. A text is wrapped; anything else is shown as it is. */
export function FileTitle({ children }) {
  const { colour } = useInterface();
  const own = documentStyles({ colour });
  return <View style={own.titled}><Icon path={FILE} role="text-muted" /><View style={own.titledWords}>{typeof children === 'string' ? <Words strong>{children}</Words> : children}</View></View>;
}

/** Things that can be very many, some at a time. `items` as in `List`. */
export function InTurns({ items, kind, id }) {
  const { t } = useInterface();
  const [shown, setShown] = useState(AT_ONCE);
  const left = items.length - shown;
  return (
    <>
      <List kind={kind} id={id} items={items.slice(0, shown)} />
      {left > 0 && <Link role="button" onPress={() => setShown(shown + AT_ONCE)}>{t('documents.more', { count: Math.min(AT_ONCE, left), left })}</Link>}
    </>
  );
}

const wordsOf = (nodes) => nodes.map(({ text = '', children }) => (children ? wordsOf(children) : text)).join('');

/** What stands above or below the line is said with a sign, as in a plain text: not every platform can move it. */
const signOf = ({ raised, lowered }) => (raised ? '^' : lowered ? '_' : '');
const flagged = ({ strong, emphasis, struck, inserted }, { styles, own }) => [strong && styles.strong, emphasis && own.italic, inserted && styles.underlined, struck && own.struck].filter(Boolean);

/** A place that the text leads to. It answers to the pointer as every other link. */
function Followed({ children, onPress }) {
  const { styles } = useInterface();
  const [over, setOver] = useState(false);
  return <Pressable role="link" onPress={onPress} onHoverIn={() => setOver(true)} onHoverOut={() => setOver(false)} style={({ pressed }) => [styles.link, over && styles.linkOver, pressed && styles.linkDown]}>{children}</Pressable>;
}

/** The address is always there: only when the words are the address itself, they are it. */
function linkOf(node, key, look) {
  const { styles, own, t, onFollow } = look;
  const { kind, address, host, differs, children } = node;
  const words = wordsOf(children);
  const shown = words.trim() === '' ? address : children.map((one, i) => inlineOf(one, i, look));
  const beside = words === address && kind !== 'refused' ? null : <Text style={own.address}>{` (${t(`documents.address.${kind}`, { address })})`}</Text>;
  return (
    <Text key={key}>
      {kind === 'refused' ? <Text>{shown}</Text> : <Followed onPress={() => onFollow(node)}><Text style={[own.link, styles.underlined]}>{shown}</Text></Followed>}
      {beside}
      {differs && <Text style={[own.elsewhere, styles.strong]}>{` ${t('documents.address.differs', { host })}`}</Text>}
    </Text>
  );
}

function inlineOf(node, key, look) {
  const { platform, own } = look;
  if (node.type === 'break') return '\n';
  if (node.type === 'link') return linkOf(node, key, look);
  const style = flagged(node, look);
  if (node.type === 'code') return <Text key={key} {...platform.semantics({ language: 'en' })} style={[own.words, { fontFamily: platform.monospace }, ...style]}>{node.text}</Text>;
  const text = `${signOf(node)}${node.text}`;
  return style.length > 0 ? <Text key={key} style={style}>{text}</Text> : text;
}
const inlinesOf = (nodes, look) => nodes.map((node, i) => inlineOf(node, i, look));

const Paragraph = ({ nodes, look, style }) => <Text style={[look.styles.text, look.ink, style]}>{inlinesOf(nodes, look)}</Text>;

function Title({ block: { level, id, children }, look, first }) {
  const { platform, styles, own, ink, placeOf } = look;
  const title = <Text id={placeOf(id)} role="heading" {...platform.semantics({ level: Math.min(level + 1, LOWEST_HEADING), focusable: true })} style={[styles.text, styles[`heading${Math.min(level + 1, DRAWN_HEADING)}`], styles.free, ink]}>{inlinesOf(children, look)}</Text>;
  return level <= 2 && !first ? <View style={own.chapter}>{title}</View> : title;
}

function CodeBlock({ block: { language, text }, look }) {
  return <View style={[look.styles.stack, look.styles.hair]}>{language !== '' && <Words quiet small>{look.t('documents.code.language', { language })}</Words>}<Code framed>{text}</Code></View>;
}

function Items({ block: { ordered, start, items }, look, depth }) {
  const { styles, own, ink, t } = look;
  const sign = (checked, i) => {
    if (checked === true || checked === false) return <View role="img" aria-label={t(checked ? 'documents.item.done' : 'documents.item.open')}><Text aria-hidden style={[styles.text, ink]}>{checked ? '☑' : '☐'}</Text></View>;
    return ordered ? null : <Text aria-hidden style={[styles.text, ink]}>•</Text>;
  };
  return (
    <View role="list" style={styles.list}>
      {items.map(({ checked, blocks }, i) => (
        <View key={i} role="listitem" style={[styles.item, styles.hair, depth > DEEP && own.deep]}>
          {ordered && <Text style={[styles.text, ink]}>{`${start + i}. `}</Text>}
          {sign(checked, i)}
          <View style={depth > DEEP ? [styles.stack, styles.tight] : styles.itemBody}><Blocks blocks={blocks} look={look} depth={depth + 1} /></View>
        </View>
      ))}
    </View>
  );
}

/** A row with a cell for each column, empty where it stops short. */
const filled = (cells, columns) => [...cells, ...Array(Math.max(0, columns - cells.length)).fill([])];
/**
 * Columns with room for them, or else a small card for each row with the name of each column: a table never goes past the
 * edge of the text. The header leaves the sight only when a card says all of it: there is a row, and each card names every
 * column, with its marks, also where the row stops short. One that holds a link stays, because it can be reached.
 */
function Cells({ block: { align, head, rows }, look }) {
  const { styles, own, ink, cards: narrow } = look;
  const [width, setWidth] = useState(null);
  const cards = width === null ? narrow : tooNarrow(width, head.length);
  const { card, unseen } = taskStyles({ colour: look.colour });
  const hides = cards && rows.length > 0 && !head.flat().some(({ type }) => type === 'link');
  /** Beside a header that is in sight its words are enough: a link must not be there twice. */
  const nameOf = (nodes) => (hides ? inlinesOf(nodes, look) : wordsOf(nodes));
  const row = (key, role, cells, isHead) => (
    <View key={key} role="row" style={cards ? card : styles.tableRow}>
      {filled(cells, head.length).map((cell, i) => (
        <View key={i} role={role} style={cards ? [styles.stack, styles.hair] : styles.cell}>
          {cards && !isHead && head[i]?.length > 0 && <Text aria-hidden style={[styles.text, styles.small, own.address]}>{nameOf(head[i])}</Text>}
          <Paragraph nodes={cell} look={look} style={[own.whole, isHead && styles.strong, !cards && own[align[i]]]} />
        </View>
      ))}
    </View>
  );
  return (
    <View role="table" onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)} style={cards ? styles.stack : styles.table}>
      <View role="rowgroup" style={hides ? unseen : own.whole}>{row('head', 'columnheader', head, true)}</View>
      {rows.length > 0 && <View role="rowgroup" style={own.whole}>{rows.map((cells, i) => row(i, 'cell', cells, false))}</View>}
    </View>
  );
}

function Quote({ block: { blocks }, look, depth }) {
  return <View role="group" aria-label={look.t('documents.quote')} style={[look.styles.stack, look.styles.close, look.own.quote, depth > DEEP && look.own.deep]}><Blocks blocks={blocks} look={look} depth={depth + 1} /></View>;
}

const DRAWN = { heading: Title, paragraph: ({ block, look }) => <Paragraph nodes={block.children} look={look} />, list: Items, quote: Quote, code: CodeBlock, table: Cells };
function Blocks({ blocks, look, depth = 1 }) {
  return blocks.map((block, i) => { const Drawn = DRAWN[block.type]; return <Drawn key={block.mark ?? i} block={block} look={look} depth={depth} first={i === 0} />; });
}

/** Drawn again only when the page or the look changes: a notice at the foot must not wait for thousands of words. */
const Body = memo(Blocks);

/** Everything that is not in the text, with its words, and the kinds that were only counted. */
function LeftOut({ left: { omitted, ...counts } }) {
  const { t, styles } = useInterface();
  const kinds = Object.entries(counts).filter(([, count]) => count > 0);
  if (kinds.length === 0 && omitted.length === 0) return null;
  const said = kinds.map(([kind, count]) => t('documents.left.count', { kind: t(`documents.left.${kind}`), count })).join(', ');
  const items = omitted.map(({ kind, text, line }, i) => ({
    key: i, content: <><Words small quiet>{line === null || line === undefined ? t(`documents.left.${kind}`) : t('documents.left.at', { kind: t(`documents.left.${kind}`), line })}</Words><Code>{text}</Code></>,
  }));
  return (
    <Message id="document-left" tone="warning" body={(
      <View style={[styles.stack, styles.tight]}>
        <Words strong>{t('documents.left')}</Words>
        <Words>{said}</Words>
        {items.length > 0 && <Disclosure id="document-left-show" title={t('documents.left.show', { count: items.length })}><InTurns kind="lines" items={items} /></Disclosure>}
      </View>
    )} />
  );
}

const WARNINGS = ['html-not-proven', 'label-defined-twice', 'link-not-certain'];

function Contents({ contents, onHeading, folded }) {
  const { t, styles } = useInterface();
  const list = <InTurns items={contents.map(({ id, level, text }) => ({ key: id, content: <View style={indentOf(level)}><Link onPress={() => onHeading(id)}>{text}</Link></View> }))} />;
  return (
    <View role="navigation" aria-label={t('documents.contents')} style={[styles.stack, styles.tight]}>
      {folded ? <Disclosure id="document-contents" title={t('documents.contents.show', { count: contents.length })}>{list}</Disclosure> : <><Words strong>{t('documents.contents')}</Words>{list}</>}
    </View>
  );
}

const useLook = (placeOf, onFollow) => {
  const { platform, t, colour, styles, widthClass, state: { settings: { language } } } = useInterface();
  // `t` is another function at each drawing, and says the same until the language changes.
  return useMemo(() => ({ platform, t, colour, styles, placeOf, onFollow, own: documentStyles({ colour }), ink: { color: colour('text-default') }, cards: widthClass === 'narrow' }), [platform, language, styles, placeOf, onFollow]);
};

/**
 * `children` stand at the top of the sheet, above the text. `name` is what the text is called for a screen reader. `placeOf`
 * makes the id of a heading in the window from its id in the document, which comes from the words of a stranger: it must
 * never give one of the app's own. With `onFollow` it stays the same function from one drawing to the next.
 */
export function DocumentPage({ page, name, placeOf, onFollow, onHeading, children }) {
  const { t, styles, widthClass } = useInterface();
  const { height } = useWindowDimensions();
  const look = useLook(placeOf, onFollow);
  const { blocks, contents, left, warning } = page;
  const wide = ['wide', 'widest'].includes(widthClass) && contents.length > 1;
  const pane = wide && paneHeight(height);
  // The same tree in both looks: what has the focus keeps it when the window changes.
  return (
    <View style={wide ? look.own.reader : styles.stack}>
      {contents.length > 1 && <ScrollView style={wide ? [look.own.contents, pane] : look.own.whole} contentContainerStyle={look.own.textBody}><Contents contents={contents} onHeading={onHeading} folded={!wide && contents.length > MOST_CONTENTS} /></ScrollView>}
      <ScrollView role="region" aria-label={name} tabIndex={wide ? 0 : undefined} style={[wide ? look.own.text : look.own.whole, pane]}>
        <Frame>
          {children}
          {warning && <Message id="document-warning" tone="warning">{t(`documents.warning.${WARNINGS.includes(warning) ? warning : 'unnamed'}`)}</Message>}
          <LeftOut left={left} />
          <Words quiet small>{t('documents.only-here')}</Words>
          <Body blocks={blocks} look={look} />
        </Frame>
      </ScrollView>
    </View>
  );
}
