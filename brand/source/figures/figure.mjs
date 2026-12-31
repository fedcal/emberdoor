/**
 * A figure with its frame, as text. The word that says "agent" comes from who draws, in the language of the page, and
 * there is no figure without it: nobody may take one for a person. The picture is hidden from a screen reader, so the
 * page says name and state in words.
 */
import { STATES } from './events.mjs';
import { drawDesk } from './desk.mjs';
import { tradeOf } from './trades.mjs';

const MOVES = ['sit', 'leave'];
/** The poses that a new one can come out of with a gesture of its own: a hand that goes down, a head that comes up. */
const FROM = ['asking', 'stopped'];
/** A small figure is head and tool. The raised hand is further to the right, and an empty chair is seen closer. */
const CLOSE = Object.freeze({ asking: '52 34 108 88', empty: '50 66 100 81', usual: '24 34 108 88' });
const escaped = (text) => String(text).replace(/[&<>"]/g, (sign) => `&#${sign.codePointAt(0)};`);

/** The time of the news behind a movement, in milliseconds. */
function timeOf(since) {
  const time = Date.parse(since ?? '');
  if (Number.isNaN(time)) throw new Error(`a movement needs the time of its news: ${since}`);
  return time;
}
/** Where one of many begins, 0 to 9, so that they do not move as one. */
function turnOf(turn) {
  if (!Number.isInteger(turn) || turn < 0) throw new Error(`turn is a whole number from 0: ${turn}`);
  return turn % 10;
}

/**
 * What the frame says to style.mjs and motion.mjs. `live`: news less than 60 seconds ago. `fresh`: the pose has just begun.
 * `move`: it sits down or gets up now. `gone`: it has got up. Each is true only when news says so.
 * `since` is the time of that news, the `at` of its event: motion.mjs needs it to tell news from a page drawn again.
 * `fresh` and `move` belong to the news that brought them, so a drawing for later news leaves them out.
 * Who comes to its desk and does not work yet is `resting` with `move` and without `fresh`: a sip is for who has ended.
 */
export function marksOf({ state, live = false, fresh = false, move = null, from = null, gone = false, since = null }) {
  if (!Object.hasOwn(STATES, state)) throw new Error(`no such state of a figure: ${state}`);
  if (move !== null && !MOVES.includes(move)) throw new Error(`no such movement of a figure: ${move}`);
  const heard = live && state !== 'unknown' && state !== 'empty';
  const time = heard || fresh || move ? timeOf(since) : null;
  return [`data-w="${state}"`, heard && 'data-live=""', fresh && 'data-new=""', fresh && FROM.includes(from) && `data-from="${from}"`, move && `data-move="${move}"`, time && `data-since="${time}"`, gone && 'data-gone=""'].filter(Boolean).join(' ');
}

function framed(kind, { agent, word, turn = 0, key = '', ...at }, box) {
  const trade = tradeOf(agent);
  if (!trade) return null;
  if (!String(word ?? '').trim()) throw new Error('a figure needs the word that says it is an agent');
  const moves = at.live || at.fresh || at.move;
  if (moves && !key) throw new Error('a figure that moves needs its key, or a page drawn again would move it again');
  const drawing = drawDesk({ trade, state: at.state, turn: turnOf(turn), key: escaped(key), box });
  return `<span class="fg ${kind}" ${marksOf(at)}>${drawing}${at.state === 'empty' ? '' : `<span class="fg-word">${escaped(word)}</span>`}</span>`;
}

/**
 * Head and tool, 100 pixels wide. Null when the agent has no figure: the page then says so in words. The tray is out of
 * the picture, so `delivered` and `resting` look the same here: the page writes the state beside it.
 */
export const face = (worker) => framed('fg-face', worker, CLOSE[worker.state] ?? CLOSE.usual);
/** The whole desk with its lamp. Null as above. */
export const desk = (worker) => framed('fg-desk', worker);
/** The same desk in a frame of its own, for the page of one worker. Null as above. */
export const portrait = (worker) => framed('fg-portrait', worker);

/** The sheet that goes from the desk with the key `from` to the one with the key `to`, once for its news; motion.mjs carries it. */
export const sheet = ({ from, to, since, turn = 0 }) => `<svg class="fg-sheet" data-from="${escaped(from)}" data-to="${escaped(to)}" data-since="${timeOf(since)}" data-wait="${turnOf(turn)}" viewBox="0 0 38 46" aria-hidden="true" focusable="false"><path d="M2 2h24l10 10v32H2z" fill="#fffaf0" stroke="#7c5234" stroke-width="2.500"/><path d="M26 2v10h10M9 19h20M9 26h20M9 33h13" fill="none" stroke="#7c5234" stroke-width="2"/></svg>`;
