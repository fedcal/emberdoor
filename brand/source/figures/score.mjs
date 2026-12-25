/**
 * From a score to keyframes. A score is a line of steps, `/seconds mark mark`, and a mark says where a piece of the figure
 * is when the step ends: `b-4,1` leans the body 4 degrees to the left and 1 px down. A piece that a step does not name
 * stays where it was. What makes it look alive is added here, once for every gesture: a small move the other way before a
 * large one, a little too far and back after it, and the eyes a moment before the hand, the head a moment after.
 *
 *   /.4!  the step gets faster (a fall, a tap)      ~1:1  goes there from its last mark, with no stop in between
 *   @x,y  the tip of the tool, on the drawing       w12   the tool turns in the hand
 */
const SOFT = 'cubic-bezier(.45,.05,.3,1)';
const FALL = 'cubic-bezier(.5,0,.9,.6)';
/** Seconds that a piece is late, and how much of a move it goes too far. */
const FEEL = { e: [-0.09, 0], n: [0.06, 0.13], b: [-0.03, 0.09], r: [0.08, 0.16], l: [0.08, 0.16], v: [0.09, 0.2], w: [0.05, 0.14], c: [0.04, 0] };
const NEUTRAL = [0, 0, 0, 1, 1];
const short = (x) => Number(x.toFixed(2));
const mix = (a, b, share) => a.map((x, i) => x + (b[i] - x) * share);
const far = (a, b) => Math.max(...a.map((x, i) => Math.abs(x - b[i]) * (i > 2 ? 0 : 1)));

const poseOf = (said, still) => still.map((usual, i) => (said[i] ? Number(said[i]) : usual));

/** The marks of a score, by piece: `{ at, pose, ease }`. `home` is the still pose of the pieces that have one. */
export function read(score, home = {}) {
  const pieces = {};
  const homeOf = (id) => home[id] ?? NEUTRAL;
  let now = 0;
  let before = 0;
  /** The hand has one line for its place and for how the tool is turned; what it holds goes with it. */
  const poseIn = (id, rest) => {
    const hand = pieces['@']?.at(-1).pose ?? home['@'];
    const said = rest.split(',');
    if (rest === '=') return [hand[2], hand[1] - home['@'][1], hand[0] - home['@'][0], 1, 1];
    if (id === 'w') return [hand[0], hand[1], Number(rest)];
    return id === '@' ? [...poseOf(said, homeOf(id).slice(0, 2)), hand[2]] : poseOf(said, homeOf(id));
  };
  for (const step of score.split('/').slice(1)) {
    const [time, ...marks] = step.trim().split(/\s+/);
    before = now;
    now += Number.parseFloat(time);
    for (const mark of marks) {
      const [, through, id, rest] = /^(~?)(\d(?=[:=])|\D):?(.*)$/.exec(mark);
      const line = (pieces[id === 'w' ? '@' : id] ??= [{ at: 0, pose: homeOf(id === 'w' ? '@' : id) }]);
      const last = line.at(-1);
      const pose = poseIn(id, rest);
      if (last.at === now) { last.pose = pose; continue; }
      if (!through && last.at < before) line.push({ at: before, pose: last.pose });
      if (time.endsWith('!')) line.at(-1).ease = FALL;
      line.push({ at: now, pose });
    }
  }
  return { pieces, seconds: now };
}

/** The same marks with weight in them. */
function alive(line, id, seconds) {
  const [late, over] = FEEL[id] ?? [0, 0];
  const all = [];
  line.forEach((mark, i) => {
    const from = line[i - 1];
    const next = line[i + 1];
    const long = from && mark.at - from.at;
    const moves = from ? far(from.pose, mark.pose) : 0;
    if (over && moves > 2.5 && long > 0.34 && !from.ease) all.push({ at: from.at + long * 0.22, pose: mix(from.pose, mark.pose, -0.1) });
    const rests = over && moves > 2.5 && next && next.at - mark.at > 0.3 && far(mark.pose, next.pose) < 0.5;
    all.push(rests ? { ...mark, pose: mix(from.pose, mark.pose, 1 + over) } : mark);
    if (rests) all.push({ at: mark.at + 0.24, pose: mark.pose });
  });
  const inside = (at) => Math.min(seconds - 0.02, Math.max(0.02, at + late));
  return all.map((mark, i) => (i === 0 || i === all.length - 1 ? mark : { ...mark, at: inside(mark.at) }));
}

/** `translate rotate scale` of a pose `[turn, down, right, size, seen]`. A body that is pressed grows wider. */
const whole = (soft) => ([turn, down, right, size]) => `transform:translate(${short(right)}px,${short(down)}px) rotate(${short(turn)}deg)${size === 1 ? '' : ` scale(${short(soft ? 2 - size : size)},${short(size)})`}`;
const eyes = ([x, y]) => `transform:translate(${short(x)}px,${short(y)}px)`;
const KINDS = { o: ([seen]) => `opacity:${seen}`, x: ([size]) => `transform:scaleX(${short(size)})`, y: ([size]) => `transform:scaleY(${short(size)})`, s: ([size]) => `transform:scale(${short(size)})` };
const writerOf = (id, kind) => KINDS[kind] ?? (id === 'e' ? eyes : whole(id === 'b' || id === 'g'));

/** One `@keyframes` for a piece. */
export function frames(name, line, { id = '', kind, seconds }) {
  const write = writerOf(id, kind);
  const fades = !kind && line.some(({ pose }) => pose.length === 5 && pose[4] !== 1);
  const steps = alive(line, id, seconds).map(({ at, pose, ease }) => `${short((at / seconds) * 100)}%{${write(pose)}${fades ? `;opacity:${pose[4]}` : ''}${ease ? `;animation-timing-function:${ease}` : ''}}`);
  return `@keyframes ${name}{${steps.join('')}}`;
}

/** The movement as a value of `animation`: over and over, or once. */
export const turns = (name, seconds, once) => `${name} ${short(seconds)}s ${SOFT} ${once ? '1 backwards' : 'infinite both'}`;
