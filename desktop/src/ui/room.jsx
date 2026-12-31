/**
 * The house where the agents work: a room for each department, a desk for each agent. It draws what it is given and knows
 * no event. What a figure shows is written under it, so nobody has to see the picture, and nothing is said by it alone.
 */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { keyOf } from '../core/engine/handoffs.mjs';
import { nameOf } from '../core/engine/places.mjs';
import { plain } from '../core/plain.mjs';
import { stripOf } from '../core/tasks/page.mjs';
import { when } from '../core/when.mjs';
import { Button } from './controls.jsx';
import { Figure, FIGURES } from './figures.jsx';
import { CycleLine } from './path.jsx';
import { useInterface } from './platform.mjs';
import { Heading, Mark, Words } from './text.jsx';
import { roomStyles, widthOf } from './theme/room.mjs';

/** A page that is there: a way that leads nowhere is not shown. */
export const useIsThere = () => { const { parts } = useInterface(); return (id) => parts.some((part) => part.id === id && part.screen); };

const TONES = { seated: 'neutral', working: 'info', waiting: 'info', asking: 'warning', delivered: 'success', ended: 'neutral', stopped: 'danger', 'not-known': 'unmeasured' };
/** The word of a state is not enough for two figures that look the same: which of the facts it is stands under it. */
function factOf({ state, status, at, unsure, unread, document: paper }, t, time) {
  if ((unsure || unread) && !paper && ['ended', 'stopped'].includes(state)) return t(`workspace.fact.${unsure ? 'unsure' : 'unread'}`, { time });
  if (state === 'delivered') return paper;
  if (state === 'stopped') return t(paper ? 'workspace.fact.stopped-with' : 'workspace.fact.stopped', { document: paper, time });
  if (state === 'not-known') return at && status === null ? t('workspace.fact.silent', { time }) : t('workspace.fact.end-not-known');
  return t(`workspace.fact.${state}`, { time });
}

/** What is said of a desk, the same words on every page. `several` tasks are told apart by their key. */
export function useSay(several) {
  const { t, state: { settings: { language } } } = useInterface();
  const nameIn = (agent) => (agent === null ? t('workspace.helper') : plain(nameOf(agent)));
  const say = (desk) => {
    const state = t(desk.left ? 'workspace.state.left' : desk.state === 'stopped' ? `workspace.state.${desk.status}` : `workspace.state.${desk.state}`);
    const fact = desk.left ? t('workspace.fact.left') : factOf({ ...desk, document: desk.document && plain(desk.document) }, t, desk.at && when(desk.at, language, 'hour'));
    return { name: nameIn(desk.agent), ...(desk.agent === null ? {} : { language: 'en' }), state, tone: desk.left ? 'neutral' : TONES[desk.state], more: several ? t('workspace.of-task', { key: plain(keyOf(desk.taskId)), fact }) : fact };
  };
  return { say, nameIn };
}

/** `say(desk)` answers `{ name, language, state, tone, more }`: who sits there, how it is, and the fact behind it. */
function Desk({ desk, say, word, turn, onOpen }) {
  const { platform, colour } = useInterface();
  const [over, setOver] = useState(false);
  const look = roomStyles({ colour });
  const { name, language, state, tone, more } = say(desk);
  const shown = (
    <>
      <View style={look.figure}><Figure desk={desk} word={word} turn={turn} /></View>
      <View style={[look.plate, desk.state === 'asking' && look.plateCalls, over && look.plateOver]}>
        <Words strong style={look.centre} meaning={{ language }}>{name}</Words>
        <View style={look.state}><Mark tone={tone} /><Words small strong>{state}</Words></View>
        {more && <Words quiet small style={look.centre}>{more}</Words>}
      </View>
    </>
  );
  if (!onOpen) return <View {...platform.semantics({ data: { desk: desk.id, state: desk.state } })} style={look.desk}>{shown}</View>;
  return <Pressable role="button" id={`open-${desk.id}`} onPress={() => onOpen(desk)} onHoverIn={() => setOver(true)} onHoverOut={() => setOver(false)} {...platform.semantics({ data: { desk: desk.id, state: desk.state } })} style={look.desk}>{shown}</Pressable>;
}

const LIT = ['working', 'waiting', 'asking'];

function Room({ room: { id, desks }, title, tally, empty, turnOf, ...shared }) {
  const { platform, colour } = useInterface();
  const look = roomStyles({ colour });
  const isLit = desks.some(({ state, left }) => !left && LIT.includes(state));
  return (
    <View role="region" aria-labelledby={`room-${id}`} {...platform.semantics({ data: { room: id, lit: isLit ? 'yes' : 'no' } })} style={[look.room, isLit && look.lit, widthOf(desks.length)]}>
      <View style={look.sign}><Heading level={3} id={`room-${id}`}>{title}</Heading>{tally && <Words quiet small>{tally}</Words>}</View>
      {desks.length === 0 && <View style={[look.plate, look.void]}><Words quiet small>{empty}</Words></View>}
      {desks.length > 0 && <View role="list" aria-labelledby={`room-${id}`} style={look.desks}>{desks.map((desk) => <View key={desk.id} role="listitem" style={look.place}><Desk desk={desk} turn={turnOf(desk)} {...shared} /></View>)}</View>}
    </View>
  );
}

/** What holds figures: it adopts their sheet, moves them, and marks the theme and a stop, which are the same for all of them. */
function Ground({ children, style }) {
  const { platform, moves, theme } = useInterface();
  const root = platform.useDrawings(FIGURES);
  return <View ref={root} {...platform.semantics({ data: { look: theme, motion: moves ? undefined : 'none' } })} style={style}>{children}</View>;
}

/** The desk of one worker, on a page of its own. */
export const Stage = ({ desk, word }) => <Ground><Figure desk={desk} word={word} turn={0} alone /></Ground>;

/** The choice "Movement" of the settings, where one needs it. When the computer asks for less motion there is nothing to stop, unless "Always on" was chosen. */
export function Movement() {
  const { t, session, moves, platform } = useInterface();
  if (platform.useLess().motion && !moves) return <Words quiet small>{t('workspace.motion.system')}</Words>;
  return <Button id="workspace-motion" onPress={() => session.changeSetting('motion', moves ? 'none' : 'system')}>{t(moves ? 'workspace.motion.stop' : 'workspace.motion.start')}</Button>;
}

/** Where a task is, when it is the one that is open: of another one it is not known here. */
export function TaskPlace({ taskId }) {
  const { t, state: { task } } = useInterface();
  if (task?.state !== 'read' || task.id !== taskId) return null;
  return <CycleLine steps={stripOf(task.step).map(({ id, state }) => ({ id, state, name: t(`task.station.${id}`), say: t(`task.place.${state}`) }))} label={t('task.strip')} />;
}

/**
 * `rooms` are `{ id, desks }`; `titleOf(id)` and `tallyOf(desks)` are words. `word` says that a figure is an agent, and is
 * under every one. `onOpen(desk)` opens a worker; without it a desk is not pressed. A stop is the choice "Movement" of the
 * settings, or that of the computer: both make every figure stand still.
 */
export function House({ rooms, say, word, titleOf, tallyOf, empty, onOpen }) {
  const { colour } = useInterface();
  const order = rooms.flatMap(({ desks }) => desks.map(({ id }) => id));
  return (
    <Ground style={roomStyles({ colour }).house}>
      {rooms.map((room) => <Room key={room.id} room={room} title={titleOf(room.id)} tally={tallyOf(room.desks)} empty={empty} say={say} word={word} turnOf={({ id }) => order.indexOf(id)} onOpen={onOpen} />)}
    </Ground>
  );
}
