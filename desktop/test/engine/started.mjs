/** A started stand-in, with every event it told and the room made of them. */
import { emptyRoom, enter, seen } from '../../src/core/engine/room.mjs';
import { createStandIn, ofRuns, ORDER } from './stand-in.mjs';

/** Longer than any run here, and than any limit but the one of a start. */
export const LONG = 10 * 60_000;

export async function started(given = {}, order = ORDER) {
  const it = createStandIn(given);
  const events = [];
  it.engine.subscribe(ofRuns((event) => events.push(event)));
  const answer = await it.engine.start(order);
  const room = () => events.reduce(enter, emptyRoom());
  const now = () => seen(room(), it.clock.now());
  return { ...it, events, answer, room, now, kinds: () => events.map(({ kind }) => kind), person: (id) => now().workers.find((w) => w.id === id) };
}
