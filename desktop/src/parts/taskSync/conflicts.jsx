/** What changed here and on the platform: both values side by side, and a choice for each field. Nothing is chosen beforehand. */
import { CAN_BE_REWRITTEN } from '../../core/tasks/merge-fields.mjs';
import { Button, Choice, Facts, Field, Frame, Heading, Message, Row, Section, Stack, Tiles, Words } from '../../ui/kit.jsx';
import { missingIn, movedIn } from './part.mjs';
import { differFrom, SameBeginning, useSync, Value } from './values.jsx';

function Side({ id, side, from, conflict: { name, ...values } }) {
  const { field, say } = useSync();
  const title = say(`conflict.${side}`);
  return (
    <Frame well card role="group" labelledBy={`${id}-${side}-title`}>
      <Heading level={4} id={`${id}-${side}-title`}>{title}</Heading>
      <Value id={`${id}-${side}`} name={name} value={values[side === 'mine' ? 'mine' : 'read']} from={from} what={`${field(name)}, ${title}`} />
    </Frame>
  );
}

function Conflict({ conflict }) {
  const { session, picks, asked, field, say } = useSync();
  const { name, base, mine, read } = conflict;
  const from = differFrom(mine, read);
  const id = `sync-${name}`;
  const { keep = null, own = '' } = picks[name] ?? {};
  const canWrite = Object.hasOwn(CAN_BE_REWRITTEN, name);
  const problem = asked?.state === 'wrong' && asked.problems[name];
  const options = ['mine', 'theirs', ...(canWrite ? ['own'] : [])].map((value) => ({ value, text: say(`keep.${value}`) }));
  return (
    <Section id={id} level={3} focusable title={say('conflict', { field: field(name) })}>
      <Facts pairs={[[say('conflict.before'), <Value key="base" id={`${id}-base`} name={name} value={base} from={from} what={`${field(name)}, ${say('conflict.before')}`} />]]} />
      <SameBeginning id={id} values={[mine, read]} from={from} />
      <Tiles><Side id={id} side="mine" conflict={conflict} from={from} /><Side id={id} side="theirs" conflict={conflict} from={from} /></Tiles>
      <Choice inSight name={`${id}-keep`} within={id} label={say('keep')} value={keep} options={options} onChange={(value) => session.pickSync(name, value)} />
      {keep === 'own' && (
        <Field name={`${id}-own`} within={id} label={say('own')} value={own} lines={name === 'text' ? 6 : undefined} onChange={(text) => session.typeSync(name, text)}
          problem={problem ? say(`own.${problem}`, { count: CAN_BE_REWRITTEN[name] }) : undefined} />
      )}
    </Section>
  );
}

/** The values are no longer those that the choice was about. The choice stays, and is not kept before the person has looked. */
function Moved() {
  const { session, say } = useSync();
  return (
    <Message id="sync-moved" tone="warning" role="alert" body={(
      <Stack space="close">
        <Words strong>{say('moved')}</Words>
        <Words>{say('moved.explain')}</Words>
        <Row><Button id="sync-see" onPress={session.seeSync}>{say('moved.see')}</Button></Row>
      </Stack>
    )} />
  );
}

/** What the person typed for a conflict that ended by itself. It is in no record, so it is shown until they put it away. */
export function Left() {
  const { session, left, field, say } = useSync();
  return Object.entries(left).map(([name, text]) => (
    <Message key={name} id={`sync-left-${name}`} tone="warning" body={(
      <Stack space="close">
        <Words strong>{say('left', { field: field(name) })}</Words>
        <Words>{say('left.explain')}</Words>
        <Value id={`sync-left-${name}-text`} name={name} value={text} what={field(name)} />
        <Row><Button id={`sync-left-${name}-away`} name={say('left.away.name', { field: field(name) })} onPress={() => session.putAwaySync(name)}>{say('left.away')}</Button></Row>
      </Stack>
    )} />
  ));
}

function Save() {
  const { session, view, picks, asked, why, say } = useSync();
  const missing = missingIn({ view, picks }).length;
  return (
    <Stack>
      {asked?.state === 'not-read' && <Message id="sync-not-saved" tone="warning" role="alert">{`${say('kept.not-read')} ${why(asked)}`}</Message>}
      {asked?.state === 'wrong' && <Message id="sync-not-saved" tone="danger" role="alert">{say('kept.wrong')}</Message>}
      {missing > 0 && <Words id="sync-missing">{say('missing', { count: missing })}</Words>}
      <Row><Button id="sync-save" starts="taskSync.choose" onPress={session.saveSync}>{say('save')}</Button></Row>
      <Words quiet small>{say('save.explain')}</Words>
    </Stack>
  );
}

export function Conflicts() {
  const { view, picks } = useSync();
  if (view.conflicts.length === 0) return null;
  const hasMoved = movedIn({ view, picks }).length > 0;
  return (
    <>
      {hasMoved && <Moved />}
      {view.conflicts.map((conflict) => <Conflict key={conflict.name} conflict={conflict} />)}
      {!hasMoved && <Save />}
    </>
  );
}
