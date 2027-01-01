/** Where a new task goes on a platform, what it is and whose: the board, its status, the type and the person. What could not be read says so, and nothing is sent in its place. */
import { visibleLine } from '../../core/tasks/suspect-text.mjs';
import { Button, Choice, Loading, Message, Row, Words } from '../../ui/kit.jsx';
import { wayOf } from './flow.mjs';
import { Why } from './outcome.jsx';
import { useSay } from './say.jsx';

const NONE = '';
const named = (names) => names.map((name) => ({ value: name, text: visibleLine(name) }));
const orNull = (value) => (value === NONE ? null : value);

function Board({ way: { provider, boards }, choice }) {
  const { t, session } = useSay(provider);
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

/** GitHub says its types by name and can do without; Jira gives each a number and always wants one. */
function Kind({ way: { provider, kinds }, choice, problem }) {
  const { t, session } = useSay(provider);
  const all = kinds.all?.map(({ id, name }) => ({ value: id, text: visibleLine(name) })) ?? named(kinds.names ?? []);
  if (kinds.state === 'read') return <Choice name="create-kind" label={t('taskCreate.kind')} hint={t(kinds.isNeeded ? 'taskCreate.kind.needed' : 'taskCreate.kind.hint')} problem={problem && t('taskCreate.kind.missing')} value={choice.kind ?? NONE} options={[{ value: NONE, text: t(kinds.isNeeded ? 'taskCreate.kind.choose' : 'taskCreate.kind.no') }, ...all]} onChange={(value) => session.chooseCreate({ kind: orNull(value) })} />;
  return <Message id="no-kind" tone={kinds.state === 'none' ? 'info' : 'unmeasured'} body={<><Words>{t(`taskCreate.kind.${kinds.state}`)}</Words>{kinds.reason && <Why call={kinds} />}</>} />;
}

function Person({ way: { provider, people }, choice }) {
  const { t, session } = useSay(provider);
  if (people.state !== 'read') return <Message id="no-person" tone={['none', 'later'].includes(people.state) ? 'info' : 'unmeasured'} body={<><Words>{t(`taskCreate.person.${people.state}`)}</Words>{people.reason && <Why call={people} />}</>} />;
  return (
    <>
      <Choice name="create-person" label={t('taskCreate.person')} hint={t('taskCreate.person.hint')} value={choice.assignee ?? NONE} options={[{ value: NONE, text: t('taskCreate.person.no') }, ...people.all.map(({ id, name }) => ({ value: id, text: visibleLine(name) }))]} onChange={(value) => session.chooseCreate({ assignee: orNull(value) })} />
      {!people.isWhole && <Words quiet small>{t('taskCreate.person.more')}</Words>}
    </>
  );
}

/** There is no platform, it could not be read, or the file of the project does not say enough. */
export function NoWays({ view }) {
  const way = wayOf(view);
  const { t, session } = useSay(way?.provider);
  const { error } = view.ways;
  if (!way && !error) return <Message id="no-platform" tone="info">{t('taskCreate.no-platform')}</Message>;
  if (way && !way.place) return <Message id="ways-failed" focusable tone="warning">{t(`taskCreate.ways.${way.state}`)}</Message>;
  return (
    <Message id="ways-failed" focusable tone="danger" body={(
      <><Words>{t(way ? 'taskCreate.ways.failed' : 'taskCreate.ways.error')}</Words>{way ? <Why call={way} /> : <Words>{t(`error.${error}`)}</Words>}<Row><Button id="ways-again" onPress={session.askCreateWays}>{t('taskCreate.again')}</Button></Row></>
    )} />
  );
}

export function Choices({ view }) {
  const { ways, choice, problems } = view;
  const { t } = useSay();
  if (!ways) return <Loading title={t('taskCreate.loading')} />;
  const way = wayOf(view);
  if (way?.state !== 'ok') return <NoWays view={view} />;
  return <>{way.boards && <Board way={way} choice={choice} />}<Kind way={way} choice={choice} problem={problems.kind} /><Person way={way} choice={choice} /></>;
}
