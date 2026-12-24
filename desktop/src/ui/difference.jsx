/** The difference between two texts, as blocks: a word and a sign say what happens to the lines, and a colour repeats it. */
import { Text, View } from 'react-native';
import { useInterface } from './platform.mjs';
import { Words } from './text.jsx';

const KINDS = { added: { tone: 'success', sign: '+' }, removed: { tone: 'danger', sign: '−' }, same: { tone: null, sign: ' ' } };

/** Lines of the same kind that follow each other are one block, so that a reader hears its name once. */
const blocksOf = (lines) => lines.reduce((blocks, line) => {
  const last = blocks.at(-1);
  if (last && last[0].kind === line.kind && line.kind !== 'skipped') return blocks.with(-1, [...last, line]);
  return [...blocks, [line]];
}, []);

function Line({ text, line, kind, colour }) {
  const { platform, styles, widthClass } = useInterface();
  const font = [styles.text, styles.code, styles.free, { fontFamily: platform.monospace, color: colour }];
  return (
    <View style={styles.diffLine}>
      {widthClass !== 'narrow' && <Text aria-hidden style={[font, styles.diffNumber]}>{line}</Text>}
      <Text aria-hidden style={[font, styles.diffSign]}>{KINDS[kind].sign}</Text>
      <Text {...platform.semantics({ language: 'en' })} style={[font, styles.diffText]}>{text === '' ? ' ' : text}</Text>
    </View>
  );
}

function Block({ lines }) {
  const { t, platform, colour, styles } = useInterface();
  const [{ kind, count }] = lines;
  if (kind === 'skipped') return <View role="listitem" {...platform.semantics({ data: { block: kind } })} style={styles.diffSkipped}><Words quiet small>{t('form.line.skipped', { count })}</Words></View>;
  const { tone } = KINDS[kind];
  const shade = colour(tone ? `text-${tone}` : 'text-default');
  return (
    <View role="listitem" {...platform.semantics({ data: { block: kind } })} style={[styles.diffBlock, tone && { backgroundColor: colour(`surface-${tone}-subtle`), borderLeftColor: colour(`border-${tone}`) }]}>
      {tone && <Words label small style={{ color: shade }}>{t(`form.line.${kind}`)}</Words>}
      {lines.map((line) => <Line key={`${line.kind}-${line.line}`} {...line} colour={shade} />)}
    </View>
  );
}

/** `lines`: `[{ kind: 'same' | 'added' | 'removed' | 'skipped', text, line, count }]`, as core/line-changes.mjs makes them. */
export function Difference({ label, lines }) {
  const { styles } = useInterface();
  return <View role="list" aria-label={label} style={styles.diff}>{blocksOf(lines).map((block, i) => <Block key={i} lines={block} />)}</View>;
}
