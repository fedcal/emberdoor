/**
 * The work of one agent as a sheet of keyframes, made when its figure is first seen: a room has a few of them and not all.
 * The arm turns on its shoulder, and the hand is where the score says. Everything goes on for as long as the agent works.
 */
import { LOOKS, WIDTH } from './people.mjs';
import { TOOLS } from './plays.mjs';
import { frames, read, turns } from './score.mjs';
import { AT_WORK } from './tools.mjs';

/** The still pose of a figure at work; the same is written in style.mjs. */
const HOME = { n: [-3, 0, 0, 1, 1], e: [-1.3, 0.9] };
/** How far an arm goes back, and comes out of its sleeve. */
const REACH = [-10, 24];
const WHERE = { b: '.f-breath', n: '.f-head', e: '.f-look', r: '.f-ar' };
const PIVOT = [9, 1];
/** Work is calm: every step takes a little longer than it is written, and what falls or taps longer still. */
const CALM = { step: 1.08, fall: 1.75 };

export const nameOfPlay = ({ look, tool, play }) => `p-${look}-${tool}-${play}`;
/** Where an arm turns: that of the tool, and the second one. desk.mjs writes the same points on the pieces. */
export const shoulders = (half) => [[110 - half + PIVOT[0], 101 + PIVOT[1]], [92 + half, 102]];

/** The eyes and the head go with the hand, where a step does not say otherwise. */
function follows(step) {
  const [, seconds, x, y] = /^([\d.]+)!?.*@([\d.]+),([\d.]+)/.exec(step) ?? [];
  if (!x || Number(seconds) < 0.2) return step;
  const eyes = / e/.test(step) ? '' : ` e${(-1.9 + (x - 34) * 0.03).toFixed(1)},${((y - 84) * 0.035).toFixed(1)}`;
  const head = / n/.test(step) ? '' : ` n${(-5 - (y - 88) * 0.12 + (x - 50) * 0.18).toFixed(1)}`;
  return step + eyes + head;
}

/** The phrases of a play as one score, from the still pose and back. What appears is taken away first. */
function scoreOf({ parts, ...tool }, play) {
  const middle = [...play].map((phrase) => tool[phrase]).join('');
  const news = parts.map(({ kind }, i) => ('oxy'.includes(kind) && new RegExp(`${i + 1}:([\\d.]+)`).exec(middle)?.[1] === '1' ? ` ${i + 1}:0` : '')).join('');
  const all = `/.3 b1,-.8${news}${middle}`.split('/').map(follows).join('/').replace(/\/([\d.]+)(!?)/g, (step, time, fall) => `/${(time * (fall ? CALM.fall : CALM.step)).toFixed(3)}${fall}`);
  const used = new Set([...all.matchAll(/[ ~](\d(?=[:=])|[@a-z])/g)].map(([, id]) => id));
  return `${all}/.6${[...used].map((id) => ` ${id}${/\d/.test(id) ? ':' : ''}`).join('')}`;
}

/** The arm for a hand that must be at a point: how it turns, and how far it comes out of the sleeve, which stays behind. */
function armTo([sx, sy], [hx, hy], [x, y]) {
  const [ax, ay, bx, by] = [hx - sx, hy - sy, x - sx, y - sy];
  const [rest, long] = [Math.hypot(ax, ay), Math.hypot(bx, by) || 1];
  const out = Math.min(REACH[1], Math.max(REACH[0], long - rest));
  const turn = ((Math.atan2(by, bx) - Math.atan2(ay, ax)) * 180) / Math.PI;
  const back = Math.max(0, out) / 2 / rest;
  return { arm: [((turn + 540) % 360) - 180, (by * out) / long, (bx * out) / long, 1, 1], sleeve: [0, -ay * back, -ax * back, 1, 1] };
}
const posed = (line, make) => line.map((mark) => ({ ...mark, pose: make(mark.pose) }));

/** The sheet of one play, by the name that desk.mjs writes on the drawing. */
export function playStyle(name) {
  const [, look, tool, play] = name.split('-');
  const { tip: [tx, ty], parts: list, ...phrases } = TOOLS[tool];
  const parts = list.split(' ').filter(Boolean).map((part) => { const [piece, kind] = part.split(':'); return { piece, kind }; });
  const { hand, both } = AT_WORK[tool];
  const [first, second] = shoulders(WIDTH[LOOKS[look].build]);
  const stills = Object.fromEntries(parts.map(({ kind }, i) => [i + 1, 'oxys'.includes(kind) ? [1] : [0, 0, 0, 1, 1]]));
  const { pieces, seconds } = read(scoreOf({ parts, ...phrases }, play), { ...HOME, ...stills, '@': [tx, ty, 0], q: both });

  const lines = [];
  const add = (where, id, line, kind) => { if (line?.length > 1) lines.push({ where, id, line, kind }); };
  for (const [id, where] of Object.entries(WHERE)) add(where, id, pieces[id]);
  parts.forEach(({ piece, kind }, i) => add(`.w-${piece}`, '', pieces[i + 1], 'oxys'.includes(kind) ? kind : undefined));
  if (pieces['@']) {
    const [dx, dy] = [tx - hand[0], ty - hand[1]];
    const arm = posed(pieces['@'], ([x, y, w]) => {
      const [cos, sin] = [Math.cos((w * Math.PI) / 180), Math.sin((w * Math.PI) / 180)];
      return { ...armTo(first, hand, [x - dx * cos + dy * sin, y - dx * sin - dy * cos]), w };
    });
    add('.f-arm', '', posed(arm, (pose) => pose.arm));
    add('.f-sleeve', '', posed(arm, (pose) => pose.sleeve));
    add('.f-grip', 'w', posed(arm, (pose) => [pose.w - pose.arm[0], 0, 0, 1, 1]));
  }
  if (pieces.q) add('.f-arm2', '', posed(pieces.q, (at) => armTo(second, both, at).arm));

  const at = `[data-live][data-w=working] .${name} `;
  return lines.map(({ where, id, line, kind }, i) => `${frames(`${name}${i}`, line, { id, kind, seconds })}${at}${where}{--l:${turns(`${name}${i}`, seconds)}}`).join('\n');
}
