/** Where a new task goes on GitHub, what it is and whose: the board, its status, the type and the person. What could not be read says so, and nothing is sent in its place. */
import { visibleLine } from '../../core/tasks/suspect-text.mjs';
import { Button, Choice, Message, Row, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { Why } from './outcome.jsx';

const NONE = '';
const named = (names) => names.map((name) => ({ value: name, text: visibleLine(name) }));
const orNull = (value) => (value === NONE ? null : value);

function Board({ boards, choice }) {
  const { t, session } = useInterface();
  if (boards.state !== 'read') return <Message id="boards-not-read" tone="unmeasured" body={<><Words>{t('taskCreate.boards.not-read')}</Words><Why call={boards} /></>} />;
  const mine = boards.all.filter(({ can }) => can);
  const closed = boards.all.length - mine.length;
  const statuses = mine.find(({ id }) => id === choice.board)?.statuses ?? [];
  return (
    <>
      {mine.length === 0 && <Words id="no-board">{t('taskCreate.boards.none')}</Words>}
      {mine.length > 0 && <Choice name="create-board" label={t('taskCreate.board')} hint={mine.some(({ isOwn }) => isOwn) && mine.some(({ isOwn }) => !isOwn) ? t('taskCreate.board.hint') : undefined} value={choice.board ?? NONE} options={[{ value: NONE, text: t('taskCreate.board.no') }, ...mine.map(({ id, title }) => ({ value: id, text: visibleLine(title) }))]} onChange={(value) => session.chooseCreate({ board: orNull(value) })} />}
      {statuses.length > 0 && <Choice name="create-status" label={t('taskCreate.status')} value={choice.status ?? NONE} options={[{ value: NONE, text: t('taskCreate.status.no') }, ...named(statuses)]} onChange={(value) => session.chooseCreate({ status: orNull(value) })} />}
      {closed > 0 && <Words quiet small>{t('taskCreate.boards.closed', { count: closed })}</Words>}
      {!boards.isWhole && <Words quiet small>{t('taskCreate.boards.more')}</Words>}
    </>
  );
}

function Kind({ kinds, choice }) {
  const { t, session } = useInterface();
  if (kinds.state === 'read') return <Choice name="create-kind" label={t('taskCreate.kind')} hint={t('taskCreate.kind.hint')} value={choice.kind ?? NONE} options={[{ value: NONE, text: t('taskCreate.kind.no') }, ...named(kinds.names)]} onChange={(value) => session.chooseCreate({ kind: orNull(value) })} />;
  return <Message id="no-kind" tone={kinds.state === 'none' ? 'info' : 'unmeasured'} body={<><Words>{t(`taskCreate.kind.${kinds.state}`)}</Words>{kinds.reason && <Why call={kinds} />}</>} />;
}

function Person({ people, choice }) {
  const { t, session } = useInterface();
  if (people.state !== 'read') return <Message id="no-person" tone={people.state === 'none' ? 'info' : 'unmeasured'} body={<><Words>{t(`taskCreate.person.${people.state}`)}</Words>{people.reason && <Why call={people} />}</>} />;
  return (
    <>
      <Choice name="create-person" label={t('taskCreate.person')} hint={t('taskCreate.person.hint')} value={choice.assignee ?? NONE} options={[{ value: NONE, text: t('taskCreate.person.no') }, ...people.all.map(({ id, name }) => ({ value: id, text: visibleLine(name) }))]} onChange={(value) => session.chooseCreate({ assignee: orNull(value) })} />
      {!people.isWhole && <Words quiet small>{t('taskCreate.person.more')}</Words>}
    </>
  );
}

export function NoWays({ ways }) {
  const { t, session } = useInterface();
  if (ways.state === 'no-platform') return <Message id="no-platform" tone="info">{t('taskCreate.no-platform')}</Message>;
  return (
    <Message id="ways-failed" tone="danger" body={(
      <><Words>{t('taskCreate.ways.failed')}</Words>{ways.error ? <Words>{t(`error.${ways.error}`)}</Words> : <Why call={ways} />}<Row><Button id="ways-again" onPress={session.askCreateWays}>{t('taskCreate.again')}</Button></Row></>
    )} />
  );
}

export function Choices({ view: { ways, choice } }) {
  const { t } = useInterface();
  if (!ways) return <Words>{t('taskCreate.loading')}</Words>;
  if (ways.state !== 'ok') return <NoWays ways={ways} />;
  return <><Board boards={ways.boards} choice={choice} /><Kind kinds={ways.kinds} choice={choice} /><Person people={ways.people} choice={choice} /></>;
}
