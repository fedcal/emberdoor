/** All the tasks, with the filter, as a list or in columns. Thousands of them are drawn a part at a time. */
import { useState } from 'react';
import { columnsOf, isFiltered, matching, peopleIn, providersIn, readingsOf } from '../../core/tasks/order.mjs';
import { when } from '../../core/when.mjs';
import { Button, Choice, Field, Fields, Frame, Heading, Link, List, Row, Section, Stack, Tiles, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { TaskList } from '../../ui/task-pieces.jsx';
import { columnId, idIn, LIST, neededFor } from './places.mjs';
import { StepBadge, TaskName, TaskWhy, useCalls, useTaskWords } from './row.jsx';

const IN_LIST = 50;
const IN_COLUMN = 10;

function Filter({ rows, filter, call }) {
  const { t, session } = useInterface();
  const from = [{ value: '', text: t('tasks.from.all') }, ...providersIn(rows).map((value) => ({ value, text: t(`tasks.from.${value}`) }))];
  const people = peopleIn(rows).map((one) => ({ value: `person ${one}`, text: call(one) })).toSorted((one, other) => one.text.localeCompare(other.text));
  const who = [{ value: '', text: t('tasks.who.all') }, { value: 'me', text: t('tasks.who.me') }, ...people, { value: 'nobody', text: t('tasks.who.nobody') }];
  return (
    <Fields>
      <Field name="tasks-text" label={t('tasks.search')} hint={t('tasks.search.hint')} value={filter.text} onChange={(text) => session.filterTasks({ text })} />
      <Choice name="tasks-from" label={t('tasks.from')} value={filter.from} options={from} onChange={(value) => session.filterTasks({ from: value })} />
      <Choice name="tasks-who" label={t('tasks.who')} value={filter.who} options={who} onChange={(value) => session.filterTasks({ who: value })} />
    </Fields>
  );
}

/**
 * How many of a long list are drawn, always with the task that the person comes back from. More of them take the keyboard to the
 * first new one, because the button may go away.
 */
function useShown(step, prefix, rows) {
  const { session, state } = useInterface();
  const [asked, setAsked] = useState(step);
  const most = Math.max(asked, neededFor(state, rows));
  return { most, idOf: (i) => idIn(prefix, i), onMore() { setAsked(most + step); session.moveTo(idIn(prefix, most)); } };
}

/** How many are drawn, and the way to more of them. `name` is where, for who hears only the button. */
function More({ shown, all, name, onMore }) {
  const { t } = useInterface();
  if (shown >= all) return null;
  return <><Words quiet small>{t('tasks.shown', { count: shown, all })}</Words><Row><Button name={t('tasks.more.name', { name })} onPress={onMore}>{t('tasks.more')}</Button></Row></>;
}

function AsList({ rows, call }) {
  const { t } = useInterface();
  const { peopleOf } = useTaskWords();
  const { most, idOf, onMore } = useShown(IN_LIST, LIST, rows);
  const cells = (row, i) => [<TaskName id={idOf(i)} row={row} />, <StepBadge row={row} />, peopleOf(row, call), <TaskWhy row={row} />];
  return (
    <>
      <TaskList label={t('tasks.all')} columns={['task', 'step'].map((name) => t(`tasks.column.${name}`)).concat(t('tasks.who'), t('tasks.column.why'))} rows={rows.slice(0, most).map((row, i) => ({ key: row.id, cells: cells(row, i) }))} />
      <More shown={Math.min(most, rows.length)} all={rows.length} name={t('tasks.all')} onMore={onMore} />
    </>
  );
}

function Column({ id, rows }) {
  const { t } = useInterface();
  const { placeOf } = useTaskWords();
  const { most, idOf, onMore } = useShown(IN_COLUMN, columnId(id), rows);
  const name = placeOf(id);
  return (
    <Frame well card role="group" labelledBy={columnId(id)} data={{ column: id }}>
      <Heading level={3} id={columnId(id)}>{t('tasks.column', { name, count: rows.length })}</Heading>
      {rows.length === 0 ? <Words quiet>{t('tasks.column.none')}</Words> : <List kind="lines" items={rows.slice(0, most).map((row, i) => ({ key: row.id, content: <TaskName id={idOf(i)} row={row} /> }))} />}
      <More shown={Math.min(most, rows.length)} all={rows.length} name={name} onMore={onMore} />
    </Frame>
  );
}

function ReadAt({ rows }) {
  const { t, state: { settings: { language } } } = useInterface();
  return readingsOf(rows).map(({ provider, from, to }) => {
    const [first, last] = [from, to].map((iso) => when(iso, language));
    const platform = t(`tasks.from.${provider}`);
    return <Words key={provider} quiet small>{first === last ? t('tasks.read-at', { platform, time: last }) : t('tasks.read-between', { platform, from: first, to: last })}</Words>;
  });
}

export function AllTasks({ rows }) {
  const { t, session, state: { tasksLook: { filter, view } } } = useInterface();
  const seen = matching(rows, filter);
  const call = useCalls(rows);
  const looks = ['list', 'columns'].map((value) => ({ value, text: t(`tasks.look.${value}`) }));
  return (
    <Section id="tasks-all" title={t('tasks.all')}>
      <Filter rows={rows} filter={filter} call={call} />
      <Row apart>
        <Row>
          <Stack role="status" id="tasks-count"><Words>{isFiltered(filter) ? t('tasks.count.filtered', { count: seen.length, hidden: rows.length - seen.length }) : t('tasks.count', { count: seen.length })}</Words></Stack>
          {isFiltered(filter) && <Link id="clear-filter" role="button" onPress={session.showAllTasks}>{t('tasks.clear')}</Link>}
        </Row>
        <Choice inSight name="tasks-look" label={t('tasks.look')} value={view} options={looks} onChange={session.lookAtTasks} />
      </Row>
      {seen.length === 0 && rows.length > 0 && <Words quiet>{t('tasks.no-match')}</Words>}
      {seen.length > 0 && view === 'list' && <AsList rows={seen} call={call} />}
      {seen.length > 0 && view === 'columns' && <Tiles>{columnsOf(seen).map(({ id, rows: some }) => <Column key={id} id={id} rows={some} />)}</Tiles>}
      <ReadAt rows={rows} />
    </Section>
  );
}
