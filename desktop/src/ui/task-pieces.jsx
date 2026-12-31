/**
 * The pieces that the approved screens of the task pages use more than once. Every word comes from the screen that uses
 * a piece, from its own dictionary. A text of a task or of a platform is drawn as the child of a text and never as
 * anything else. Only the screens of the task pages import this file: it leaves the package with their switch.
 */
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Choice, Disclosure, Field, Link } from './controls.jsx';
import { useInterface } from './platform.mjs';
import { Badge, Facts, Frame, List, Message } from './surfaces.jsx';
import { Code, Heading, Mark, Words } from './text.jsx';
import { taskStyles } from './theme/index.mjs';
import { standsUpright } from './theme.mjs';

/** A string is drawn as words; anything else is what it is. */
const asWords = (content, props) => (typeof content === 'string' ? <Words {...props}>{content}</Words> : content);

/** The states of a step are those of `CycleLine`. The word of each stands under the name of the step. */
const NODES = {
  done: { look: 'nodeDone', sign: '✓', ink: 'text-default' }, run: { look: 'nodeRun', ink: 'text-default' }, wait: { look: 'nodeWait', ink: 'text-on-accent' },
  stop: { own: 'nodeHalt', sign: '‖', ink: 'text-on-neutral' }, blind: { look: 'nodeBlind', sign: '?', ink: 'text-on-unmeasured' }, todo: { look: 'nodeTodo', ink: 'text-default' },
};
/** What stands in the circle of a step: a sign that says how it is, or else its number. */
export const signOf = (state, index) => NODES[state].sign ?? String(index + 1);

const trackOf = (step, next) => {
  if (step.state === 'done') return next.state === 'wait' ? 'trackCall' : 'trackLit';
  return ['stop', 'blind', 'wait'].includes(step.state) ? 'trackUnknown' : null;
};

/** The states in which the task is at a step. */
const PRESENT = ['run', 'wait', 'stop', 'blind'];

function Station({ step, index, next, upright, current }) {
  const { platform, colour, styles } = useInterface();
  const { look, own, ink } = NODES[step.state];
  const track = next && trackOf(step, next);
  return (
    <View role="listitem" {...platform.semantics({ data: { step: step.id, state: step.state }, current: current ? 'step' : undefined })} style={[styles.step, upright && styles.stepUpright]}>
      <View style={[styles.stepLine, upright && styles.stepLineUpright]}>
        <View aria-hidden style={[styles.node, own ? taskStyles({ colour })[own] : styles[look]]}><Text style={[styles.text, styles.label, { color: colour(ink) }]}>{signOf(step.state, index)}</Text></View>
        {next && <View aria-hidden style={[upright ? styles.trackUpright : styles.track, track && styles[track]]} />}
      </View>
      <View style={[styles.stepWords, upright && styles.stepWordsUpright]}><Words small strong>{step.name}</Words><Words quiet small>{step.say}</Words></View>
    </View>
  );
}

/** The steps of a task, numbered. `steps`: `{ id, name, say, state }`. Upright when a step would not have room for its name. */
export function TaskStrip({ steps, label }) {
  const { styles, widthClass } = useInterface();
  const [width, setWidth] = useState(null);
  const upright = width === null ? widthClass === 'narrow' : standsUpright(width, steps.length);
  // `stripOf` lights one station, or says `blind` of all of them when nobody knows where the task is: then none is it.
  const here = steps.filter(({ state }) => PRESENT.includes(state));
  const present = here.length === 1 ? steps.indexOf(here[0]) : -1;
  return (
    <View role="list" aria-label={label} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)} style={[styles.path, upright && styles.pathUpright]}>
      {steps.map((step, i) => <Station key={step.id} step={step} index={i} next={steps[i + 1]} upright={upright} current={i === present} />)}
    </View>
  );
}

const SIGNS = { agent: 'info', person: 'warning', 'not-known': 'unmeasured', 'not-enforced': 'warning' };
/** The mark of an agent, of a person, of what is not known and of what nothing enforces: a shape, a character and a word. */
export function Sign({ sign, children }) {
  return <Badge tone={SIGNS[sign]} data={{ sign }}>{children}</Badge>;
}

const PAGE_STATES = {
  loading: { role: 'status' }, empty: { tone: 'neutral' }, unknown: { tone: 'unmeasured' },
  error: { tone: 'danger', role: 'alert' }, offline: { tone: 'warning', role: 'alert' },
};

/**
 * A part of a page that has nothing to show, and why. `word` names the kind of state beside its sign, `kept` says what
 * was left as it was, `actions` what can be done.
 */
export function PageState({ id, kind, word, title, children, kept, actions, level = 3 }) {
  const { colour, moves, styles } = useInterface();
  const { tone, role } = PAGE_STATES[kind];
  return (
    <View role={role} style={[styles.stack, styles.well]}>
      {!tone && <View aria-hidden><ActivityIndicator animating={moves} hidesWhenStopped={false} color={colour('text-muted')} /></View>}
      {tone && (word ? <Badge tone={tone}>{word}</Badge> : <Mark tone={tone} />)}
      <Heading level={level} id={`${id}-title`}>{title}</Heading>
      {children && asWords(children)}
      {kept && <Words quiet>{kept}</Words>}
      {actions && <View style={styles.row}>{actions}</View>}
    </View>
  );
}

const LONG = 600;
/** Where a cut text begins, so that its character number `from` is in sight with some of what stands before it. 0 is the beginning. */
export function cutFrom(text, from, most = LONG) {
  const { length } = Array.from(text);
  const before = Math.floor(most / 4);
  return length > most && from > most - before ? Math.min(from, length) - before : 0;
}
/** The part of a text that is shown when it is too long to be shown at once, or null when it is not. No character is cut in two. */
export function cutAt(text, most, from = 0) {
  const characters = Array.from(text);
  if (characters.length <= most) return null;
  const start = cutFrom(text, from, most);
  return `${start > 0 ? '…' : ''}${characters.slice(start, start + most).join('')}${start + most < characters.length ? '…' : ''}`;
}

/** A text of any length. When it is cut, the button under it says so and shows the rest. `from` is the character that has to be in sight. `unknown` is said for null. */
export function LongText({ id, text, from, limit = LONG, more, less, unknown }) {
  const [open, setOpen] = useState(false);
  const { styles } = useInterface();
  if (text === null) return <Sign sign="not-known">{unknown}</Sign>;
  const part = cutAt(text, limit, from);
  return (
    <View style={[styles.stack, styles.close]}>
      <Words id={id}>{part && !open ? part : text}</Words>
      {part && <Link id={`${id}-more`} role="button" expanded={open} meaning={{ controls: id }} onPress={() => setOpen(!open)}>{open ? less : more}</Link>}
    </View>
  );
}

/** A line of a list: what it is, a sentence or more under it, and at its end the marks and buttons. */
export function Line({ title, under, end }) {
  const { colour, styles } = useInterface();
  return (
    <View style={[styles.row, styles.apart]}>
      <View style={[styles.stack, styles.hair, taskStyles({ colour }).lineTitle]}>
        {asWords(title, { strong: true })}
        {under && asWords(under, { quiet: true })}
      </View>
      {end && <View style={taskStyles({ colour }).end}>{asWords(end)}</View>}
    </View>
  );
}

/**
 * The band of the next step: its name, a sentence, and the button at the end. `why` stands beside a button that cannot be
 * used now, under the id `${id}-why`, which the button names as its description.
 */
export function NextBand({ id, title, say, why, children }) {
  const { colour, styles } = useInterface();
  const look = taskStyles({ colour });
  return (
    <Frame role="region" labelledBy={id} calls>
      <View style={[styles.row, styles.apart]}>
        <View style={[styles.stack, styles.hair, look.lineTitle]}><Words id={id} role="heading" quiet small meaning={{ level: 2 }}>{title}</Words><Words>{say}</Words></View>
        <View style={look.end}>{children}{why && <Words id={`${id}-why`} quiet small>{why}</Words>}</View>
      </View>
    </Frame>
  );
}

/** A column needs the room of a step and a half, and the first one, which names the row, twice that. */
export const tooNarrow = (width, columns) => standsUpright(width, (columns + 1) * 1.5);

/**
 * Columns and rows, the first cell of a row naming it. Where they have no room each row is a small card that names its
 * values. It is one tree in both looks, only its styles change: what has the focus keeps it when the window changes.
 */
function Grid({ label, columns, rows }) {
  const { colour, styles, widthClass } = useInterface();
  const [width, setWidth] = useState(null);
  const cards = width === null ? widthClass === 'narrow' : tooNarrow(width, columns.length);
  const look = taskStyles({ colour });
  const row = (key, roleOf, cells, head) => (
    <View key={key} role="row" style={cards ? look.card : styles.tableRow}>
      {cells.map((cell, i) => (
        <View key={columns[i]} role={roleOf(i)} style={cards ? [styles.stack, styles.hair] : [styles.cell, i === 0 && styles.wideCell]}>
          {/* In a card the name of the column is seen here; a reader has it from the header. */}
          {cards && !head && <View aria-hidden><Words quiet small>{columns[i]}</Words></View>}
          {/* A mark or a link is as wide as its words, not as its column. */}
          <View style={styles.stack}>{asWords(cell, { strong: head })}</View>
        </View>
      ))}
    </View>
  );
  return (
    <View role="table" aria-label={label} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)} style={cards ? styles.stack : styles.table}>
      <View role="rowgroup" style={cards && look.unseen}>{row('head', () => 'columnheader', columns, true)}</View>
      <View role="rowgroup">{rows.map(({ key, cells }) => row(key, (i) => (i === 0 ? 'rowheader' : 'cell'), cells, false))}</View>
    </View>
  );
}

/**
 * Tasks, one to a row. `rows`: `{ key, cells }`, a cell for each column: words, or a link, a mark and words. Of more
 * than `limit` rows the first are shown: `more` is `{ say, show, less }`, the sentence that counts them and the button.
 */
export function TaskList({ label, columns, rows, limit, more }) {
  const [open, setOpen] = useState(false);
  const { styles } = useInterface();
  const long = Boolean(limit) && rows.length > limit;
  return (
    <View style={[styles.stack, styles.close]}>
      <Grid label={label} columns={columns} rows={long && !open ? rows.slice(0, limit) : rows} />
      {long && !open && <Words quiet>{more.say}</Words>}
      {long && <Link role="button" expanded={open} onPress={() => setOpen(!open)}>{open ? more.less : more.show}</Link>}
    </View>
  );
}

/** A value of a platform: null is one that nobody knows, and an empty one is said. Neither is ever a blank. */
function Value({ value, unknown, blank }) {
  if (value === null) return <Sign sign="not-known">{unknown}</Sign>;
  return value === '' ? <Words quiet>{blank}</Words> : <Words>{value}</Words>;
}

/**
 * What is about to be written outside the computer, before and after. `rows`: `{ key, field, before, after }`. `adds` is
 * `{ title, items }`, `facts` pairs such as how to go back, `note` what happens next, `done` what was read again after it.
 * A `before` or `after` that is null is one nobody knows: where there was or will be nothing, the screen gives ''.
 */
export function WriteReview({ id, title, what, columns, rows, adds, facts, note, done, unknown, blank }) {
  const { styles } = useInterface();
  const value = (one) => <Value value={one} unknown={unknown} blank={blank} />;
  return (
    <View role="group" aria-labelledby={`${id}-title`} style={[styles.stack, styles.well]}>
      <Heading level={3} id={`${id}-title`}>{title}</Heading>
      {what && <Words>{what}</Words>}
      {rows?.length > 0 && <Grid label={title} columns={columns} rows={rows.map(({ key, field, before, after }) => ({ key, cells: [field, value(before), value(after)] }))} />}
      {adds && <><Words strong>{adds.title}</Words><List kind="bullets" items={adds.items.map((item, i) => ({ key: i, content: <Words>{item}</Words> }))} /></>}
      {/* Its place is always there, so that the words that come into it are announced. */}
      <View role="status">{done && <Message tone="success">{done}</Message>}</View>
      {facts && <Facts pairs={facts} />}
      {!done && note && <Words quiet small>{note}</Words>}
    </View>
  );
}

/**
 * Who does a step. `items`: `{ key, kind: 'agent' | 'person', word, say, missing }`, where `missing` is what the
 * framework cannot do yet. `details` is `{ title, pairs }`, the names of the programs behind the sentences.
 */
export function ByWhom({ id, title, items, details }) {
  const { styles } = useInterface();
  return (
    <View role="group" aria-labelledby={`${id}-title`} style={[styles.stack, styles.close]}>
      <Heading level={3} id={`${id}-title`}>{title}</Heading>
      <List items={items.map(({ key, kind, word, say, missing }) => ({ key, content: <><Sign sign={missing ? 'not-known' : kind}>{word}</Sign><Words>{say}</Words></> }))} />
      {details && <Disclosure id={`${id}-details`} title={details.title}><Facts pairs={details.pairs.map(([say, name]) => [say, <Code key={name}>{name}</Code>])} /></Disclosure>}
    </View>
  );
}

const moment = (styles) => ({ key, when, title, text, word, tone = 'neutral' }) => ({
  key,
  content: (
    <>
      <View style={[styles.row, styles.tight]}>{word ? <Badge tone={tone}>{word}</Badge> : <Mark tone={tone} />}<Words quiet small>{when}</Words></View>
      <Words strong>{title}</Words>
      {text && <Words>{text}</Words>}
    </>
  ),
});

/**
 * Facts in the order of time, given oldest first and shown newest first. `first` are seen at once, `earlier` names the
 * rest. The sign of a `tone` is not read out, so a fact that has one says it in its `word`.
 */
export function Timeline({ id = 'timeline', items, first, earlier, none }) {
  const { styles } = useInterface();
  if (items.length === 0) return <Words quiet>{none}</Words>;
  const newest = [...items].reverse();
  return (
    <>
      <List kind="lines" items={newest.slice(0, first).map(moment(styles))} />
      {newest.length > first && <Disclosure id={`${id}-earlier`} title={earlier}><List kind="lines" items={newest.slice(first).map(moment(styles))} /></Disclosure>}
    </>
  );
}

/** A new list with the id in it or out of it. The one that was given stays as it was. */
export const toggled = (chosen, id) => (chosen.includes(id) ? chosen.filter((one) => one !== id) : [...chosen, id]);

/** In a row a tick is as wide as its words; alone on a line it has the whole width. */
function Tick({ group, item, ticked, onPress, inRow }) {
  const { platform, colour, styles } = useInterface();
  const look = taskStyles({ colour });
  const { id, label, help, disabled } = item;
  return (
    <View style={inRow ? styles.hair : [styles.stack, styles.hair]}>
      <Pressable role="checkbox" id={`${group}-${id}`} aria-label={label} aria-checked={ticked} disabled={disabled} onPress={onPress}
        {...platform.semantics({ describedBy: help ? `${group}-${id}-help` : undefined })} style={look.tick}>
        <View aria-hidden style={[look.box, ticked && look.boxOn, disabled && look.unticked]}>
          {ticked && <Text style={[styles.text, styles.sign, { color: colour('text-on-accent') }]}>✓</Text>}
        </View>
        <Text style={[styles.text, { color: colour(disabled ? 'text-muted' : 'text-default') }]}>{label}</Text>
      </Pressable>
      {help && <Words id={`${group}-${id}-help`} quiet small>{help}</Words>}
    </View>
  );
}

/** Things to tick, each with a sentence under it. `chosen` are the ids that are ticked, `onChange` gets a new list. `inRow` puts a few short ones side by side. */
export function TickList({ id, label, items, chosen, onChange, inRow }) {
  const { styles } = useInterface();
  return (
    <View role="group" aria-label={label} style={inRow ? [styles.row, styles.normal] : [styles.stack, styles.close]}>
      {items.map((item) => <Tick key={item.id} group={id} item={item} inRow={inRow} ticked={chosen.includes(item.id)} onPress={() => onChange(toggled(chosen, item.id))} />)}
    </View>
  );
}

function Point({ name, point, number, answers, readOnly, noteLabel, onAnswer, onNote }) {
  const { styles } = useInterface();
  const { id, text, how, answer, note = '' } = point;
  const given = answers.find(({ value }) => value === answer);
  const label = `${number}. ${text}`;
  if (readOnly) {
    return (
      <>
        <Words strong>{label}</Words>
        {how && <Words quiet small>{how}</Words>}
        {given && <Badge tone={given.tone}>{given.text}</Badge>}
        {note && <Words>{note}</Words>}
      </>
    );
  }
  return (
    <View style={[styles.stack, styles.close]}>
      <Choice inSight name={`${name}-${id}`} label={label} hint={how} value={answer} options={answers} onChange={(value) => onAnswer(id, value)} />
      {/* The name of a note starts with its point: several of them ask the same question. */}
      {given?.asks && <Field name={`${name}-${id}-note`} within={`${name}-${id}-label`} label={noteLabel} value={note} onChange={(value) => onNote(id, value)} />}
    </View>
  );
}

/**
 * Points to try by hand. `points`: `{ id, text, how, answer, note }`. `answers`: `{ value, text, tone, asks }`, where
 * `asks` opens a note for what was seen. `readOnly` shows what was answered.
 */
export function Criteria({ points, ...shared }) {
  return <List kind="lines" items={points.map((point, i) => ({ key: point.id, content: <Point {...shared} point={point} number={i + 1} /> }))} />;
}

/** How far something got, when there is a true number. Without one, a `PageState` that is loading says it. */
export function Progress({ label, value, max, say }) {
  const { colour, styles } = useInterface();
  const look = taskStyles({ colour });
  const done = Math.min(Math.max(value, 0), max);
  return (
    <View style={[styles.stack, styles.hair]}>
      <View style={[styles.row, styles.apart]}><Words>{label}</Words><Words strong>{say}</Words></View>
      <View role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={done} aria-valuetext={say} style={look.bar}>
        <View style={[look.barFill, { flexGrow: done }]} />
        <View style={{ flexGrow: max - done }} />
      </View>
    </View>
  );
}
