/** What is said of one task wherever it is shown: its name, its marks, where it is and why. All of it comes from outside, so it is cleaned here. */
import { plain, plainAll } from '../../core/plain.mjs';
import { namesIn, peopleIn, UNPLACED } from '../../core/tasks/order.mjs';
import { sayPeople } from '../../core/tasks/people.mjs';
import { Badge, Link, Row, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

const TONES = { stopped: 'danger', done: 'success', cancelled: 'neutral', 'to-do': 'neutral', 'not-recognised': 'unmeasured', 'not-known': 'unmeasured' };
export const isHere = ({ provider }) => provider === 'local';

/** Opens the page of a task, which is another part. `where` is the part of this page that it is opened from. */
export function useOpenTask(where) {
  const { session } = useInterface();
  return async ({ id }) => { session.leaveTasksAt(id, where); await session.openTask(id); await session.show('task'); };
}

/** What each account in these rows is called. A name that reads like a word of the filter has its account beside it. */
export function useCalls(rows) {
  const { t } = useInterface();
  return sayPeople(t, plain, peopleIn(rows), namesIn(rows), ['me', 'nobody', 'all'].map((one) => t(`tasks.who.${one}`)));
}

export function useTaskWords() {
  const { t } = useInterface();
  const titleOf = ({ title }) => (title === null ? t('tasks.no-title') : plain(title));
  /** The name of a column. */
  const placeOf = (place) => t(UNPLACED.includes(place) ? `tasks.${place}` : `task.step.${place}`);
  const stepOf = ({ place, native }) => (native === null ? placeOf(place) : t('tasks.not-recognised.state', { state: plain(native) }));
  const whyOf = ({ why: [reason, values] }) => t(reason, plainAll(values));
  /** `call` is what an account is called in this list, by `useCalls`. */
  const peopleOf = ({ mine, others }, call) => {
    const people = [...(mine ? [t('tasks.who.me')] : []), ...(others ?? []).map(call)];
    if (people.length > 0) return people.join(', ');
    return t(others === null ? 'tasks.not-known' : 'tasks.who.nobody');
  };
  return { titleOf, placeOf, stepOf, whyOf, peopleOf, nameOf: (row) => t('tasks.named', { key: plain(row.key), title: titleOf(row) }), sayOf: (row) => t('tasks.say', { step: stepOf(row), why: whyOf(row) }) };
}

export function StepBadge({ row }) {
  const { stepOf } = useTaskWords();
  return <Badge tone={TONES[row.place] ?? (row.waitsFor === 'me' ? 'warning' : 'info')} data={{ place: row.place }}>{stepOf(row)}</Badge>;
}

/** That nobody else sees it, in words and not only in a colour. */
export function HereMark() {
  const { t } = useInterface();
  return <Badge tone="info" data={{ mark: 'local' }}>{t('tasks.from.local')}</Badge>;
}

/** The name, that opens the task, and under it where it is from. One that is only here says so in words. `id` is for the keyboard to be taken there. */
export function TaskName({ row, id }) {
  const { t } = useInterface();
  const open = useOpenTask('all');
  const { nameOf } = useTaskWords();
  const marks = [isHere(row) && <HereMark key="here" />, row.toSend && <Badge key="send" tone="warning" data={{ mark: 'to-send' }}>{t('tasks.to-send')}</Badge>].filter(Boolean);
  return (
    <Stack space="hair">
      <Link id={id} onPress={() => open(row)}>{nameOf(row)}</Link>
      {!isHere(row) && <Words quiet small>{t('tasks.source', { platform: t(`tasks.from.${row.provider}`) })}</Words>}
      {marks.length > 0 && <Row>{marks}</Row>}
    </Stack>
  );
}

/** What happens with it, and for one that is only here that nobody else sees it. */
export function TaskWhy({ row }) {
  const { t } = useInterface();
  const { whyOf } = useTaskWords();
  return <Stack space="hair"><Words>{whyOf(row)}</Words>{isHere(row) && <Words quiet small>{t('tasks.unseen')}</Words>}</Stack>;
}
