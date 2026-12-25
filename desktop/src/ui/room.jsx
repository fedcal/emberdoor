/**
 * The house where the agents work: a room for each department, a desk for each agent. It draws what it is given and knows
 * no event. What a figure shows is written under it, so nobody has to see the picture, and nothing is said by it alone.
 */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Figure, FIGURES } from './figures.jsx';
import { useInterface } from './platform.mjs';
import { Heading, Mark, Words } from './text.jsx';
import { roomStyles, widthOf } from './theme/room.mjs';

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

/**
 * `rooms` are `{ id, desks }`; `titleOf(id)` and `tallyOf(desks)` are words. `word` says that a figure is an agent, and is
 * under every one. `onOpen(desk)` opens a worker; without it a desk is not pressed. A stop is the choice "Movement" of the
 * settings, or that of the computer: both make every figure stand still.
 */
export function House({ rooms, say, word, titleOf, tallyOf, empty, onOpen }) {
  const { platform, colour, moves, theme } = useInterface();
  const root = platform.useDrawings(FIGURES);
  const order = rooms.flatMap(({ desks }) => desks.map(({ id }) => id));
  return (
    <View ref={root} {...platform.semantics({ data: { look: theme, motion: moves ? undefined : 'none' } })} style={roomStyles({ colour }).house}>
      {rooms.map((room) => <Room key={room.id} room={room} title={titleOf(room.id)} tally={tallyOf(room.desks)} empty={empty} say={say} word={word} turnOf={({ id }) => order.indexOf(id)} onOpen={onOpen} />)}
    </View>
  );
}
