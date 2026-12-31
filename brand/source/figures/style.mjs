/**
 * The style of the figures. The rules without a movement are the still poses, and say everything by themselves; the
 * movements lie on top, one group for each name of MOVEMENTS. What is done once ends in the still pose; what goes round
 * goes on for as long as the state lasts. Only `transform` and `opacity` move. The work of each trade is in work.mjs.
 */
import { PALETTE } from '../palette.mjs';
import { MOVEMENTS } from './events.mjs';
import { frames, read, turns } from './score.mjs';

/** Colours of the drawing that change with the light: of the room, and of nobody's skin or clothes. */
const DAY = '--off:#cfcac4;--on:#f7dfba;--floor:#9b7350;--dim:.96;--grey:.75;--cone:rgb(255 214 130/.62);--edge:none';
const NIGHT = '--off:#444b5a;--on:#5b412b;--floor:#3d2a1f;--dim:.82;--grey:.7;--cone:rgb(255 190 98/.42);--edge:#fff3e4';
/** The lamp over a raised hand. With more contrast it is off, and the hand says it. */
const CALL = { light: 'rgba(168,72,28,.5)', dark: 'rgba(240,150,90,.65)', hc: 'transparent', 'hc-dark': 'transparent' };
const colours = (theme) => `${theme.endsWith('dark') ? NIGHT : DAY};--call:${CALL[theme]};--ink:${PALETTE[theme]['text-default']};--line:${PALETTE[theme]['border-default']};--card:${PALETTE[theme]['surface-raised']}`;

const LIT = ':is([data-w=working],[data-w=asking])';
const POSES = `
.fg-svg{display:block;width:min(200px,100%);margin-bottom:-6px;overflow:visible}
.fg-svg .cone{fill:var(--cone);opacity:0}.fg-svg .bulb{fill:#ffd98a;opacity:.15}.fg-svg .screen{fill:#ffe3ab;opacity:.12}.fg-svg .codeline{stroke:#7a3f22;stroke-width:2;opacity:0}
.fg-svg .fig{filter:brightness(var(--dim)) saturate(var(--grey))}.fg-svg .sk{stroke:var(--edge);stroke-opacity:.3;stroke-width:1}
.fg-word{font:600 14px/18px var(--font,system-ui,sans-serif);color:var(--ink)}
${LIT} :is(.cone,.bulb,.screen,.codeline){opacity:1}${LIT} .fig,.fg-face .fig{filter:none}
[data-w=asking] .cone{fill:var(--call)}[data-w=asking] .bulb{fill:#f09a5a}[data-w=unknown] .fig{filter:grayscale(1) brightness(var(--dim)) contrast(.65)!important;opacity:.7}
.f-head{transform-origin:100px 86px}.f-breath,.f-go,.f-chair{transform-origin:100px 124px}.f-eyes{transform-origin:100px 64.500px}.f-wave{transform-origin:142px 66px}.f-tilt{transform-origin:157px 111px}.f-put,.f-tick{transform-origin:156px 105px}
.f-reach,.f-cup,[data-gone] .f-go{opacity:0}
[data-w=working] .f-head{transform:rotate(-3deg)}[data-w=working] .f-look{transform:translate(-1.300px,.9px)}
[data-w=waiting] .f-head{transform:rotate(4deg)}[data-w=waiting] .f-look{transform:translate(1.400px,.9px)}
[data-w=stopped] .f-head{transform:translateY(1.500px) rotate(2deg)}[data-w=stopped] .f-look{transform:translateY(.9px)}
.fg-desk{display:inline-block}.fg-desk .fg-word{display:block;text-align:center}
.fg-face{display:inline-flex;flex-direction:column;flex:none;align-items:center;width:100px;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--off)}.fg-face${LIT}{background:var(--on)}.fg-face .fg-svg{width:100%;height:auto;margin:0}.fg-face .fg-word{position:relative;width:100%;padding:2px 0 3px;background:var(--card);text-align:center}.fg-face .cone{display:none}
.fg-portrait{display:block;border-radius:18px;padding:14px 14px 0;background:linear-gradient(transparent calc(100% - 26px),var(--floor) 0),var(--off)}.fg-portrait${LIT}{background:linear-gradient(transparent calc(100% - 26px),var(--floor) 0),var(--on)}.fg-portrait .fg-svg{width:min(330px,100%);margin:0 auto}.fg-portrait .fg-word{display:block;margin:0 -14px;padding:6px 0;background:var(--card);text-align:center}
.fg-sheet{position:absolute;left:0;top:0;z-index:3;width:38px;height:46px;opacity:0;pointer-events:none}
`;

/** The pieces that a state moves, by their letter in a score. */
const PIECES = { b: 'breath', n: 'head', e: 'look', r: 'ar', l: 'al', u: 'up', v: 'wave', h: 'hands', g: 'go', c: 'chair', s: 'put', a: 'reach', d: 'ar', k: 'tick', j: 'tray', m: 'mug', p: 'cup', t: 'tilt' };
const GONE = '0,0,0,1,0';
/** The still pose of head and eyes where it is not straight, as in POSES. */
const HOMES = {
  working: { n: [-3, 0, 0, 1, 1], e: [-1.3, 0.9] }, waiting: { n: [4, 0, 0, 1, 1], e: [1.4, 0.9] }, stopped: { n: [2, 1.5, 0, 1, 1], e: [0, 0.9] },
};
const homeOf = (state) => ({ e: [0, 0], ...HOMES[state] });

/**
 * In a large window, marked `data-large`, the two walks of the portrait are slower, and on foot the body stays at one low
 * height and goes half the way: at twice the size the walk flashes over too much of a field of view (WCAG 2.3.1,
 * scripts/check-flashes.mjs).
 * A desk is small enough at every zoom, and walks as it does.
 */
const SLOWER = 1.25;
const ON_FOOT = /g(-?[\d.]+),-(?:1[2-9]|20)(?![\d.])/g;
const level = (score) => (score.search(ON_FOOT) < 0 ? score : score.replace(ON_FOOT, 'g$1,-8').replace(/g(-?[\d.]+),(-?[\d.]+),(\d+)/g, (_, turn, down, right) => `g${turn},${down},${right / 2}`));

/**
 * The rules of one score. Three movements may lie on a piece: what goes round (--l), the breath (--a) and what is done
 * once (--s), which is on top and gives way when it ends. `walks` also writes the rules of a large window.
 */
function scene(name, where, score, { state, once = false, ends = {}, walks = false } = {}) {
  const home = homeOf(state);
  const marks = [...new Set([...score.matchAll(/ ~?([a-z])/g)].map(([, id]) => id))];
  const whole = `${score}/${once ? '.01' : '.8'}${marks.map((id) => ` ${id}${ends[id] ?? ''}`).join('')}`;
  const { pieces, seconds } = read(whole, home);
  const selector = (id) => `${where}${where.endsWith('.f-roll') ? '' : ' '}.f-${PIECES[id]}`;
  const usual = Object.entries(pieces).map(([id, line]) => `${frames(`${name}-${id}`, line, { id, seconds })}
${selector(id)}{--${once ? 's' : 'l'}:${turns(`${name}-${id}`, seconds, once)}}`);
  if (!walks) return usual.join('\n');
  const levelled = level(whole) === whole ? null : read(level(whole), home).pieces.g;
  const large = Object.keys(pieces).map((id) => `[data-large] .fg-portrait${selector(id)}{--s:${turns(id === 'g' && levelled ? `${name}-level` : `${name}-${id}`, seconds * SLOWER, once)}}`);
  return [...usual, ...(levelled ? [frames(`${name}-level`, levelled, { id: 'g', seconds })] : []), ...large].join('\n');
}

const live = (state) => `[data-live][data-w=${state}]`;
/** Who has just come sits down first: that is another movement. */
const fresh = (state) => `[data-new][data-w=${state}]:not([data-move])`;
/** Who is heard breathes, and blinks; the light follows the pose. */
const breath = (state, seconds = 4.7) => `${live(state)} .f-breath{--a:f-air ${seconds}s ease-in-out infinite both}${live(state)} .f-eyes{--l:f-blink 5.3s linear infinite both}`;
const light = (state) => `[data-w=${state}] :is(.cone,.bulb,.screen,.codeline){transition:opacity .6s}`;
const AIR = '@keyframes f-air{0%,100%{transform:none}42%,52%{transform:translateY(-.7px) scale(.994,1.024)}}@keyframes f-blink{0%,54%,57.5%,61%,100%{transform:none}55.5%,56.200%,59.200%{transform:scaleY(.08)}}@keyframes f-lamp{0%,70%{opacity:0}100%{opacity:1}}';

const RULES = {
  /* comes in three steps, goes up on its chair, and the chair takes the weight; who uses a wheelchair rolls in and brakes */
  'seat-taken': `${scene('sit', '[data-move=sit]', '/0 g-3,-12,56,1,0 n6 e-1.6,.4 r-16 l14/.22 g-6,-18,44 r18 l-16/.2 g-3,-12,33 n2/.22 g-6,-19,20 r-16 l16/.2 g-2,-13,9/.26 g1,-20,0,1.03 r14 l-14 n-3/.24! g0,1.5,0,.93 n7,2/.2 c0,1.2/.02 g0,-1,0,1.02 n-2/.3 g c', { once: true, walks: true })}
${scene('in', '[data-move=sit] .f-roll', '/0 g0,0,58,1,0/.25 g-2,0,46/1 g2.5/.3 g-1.2/.3 g', { once: true, walks: true })}`,
  'worker-busy': `${breath('working')}${light('working')}`,
  /* takes a breath, comes to the tool with both hands, and only then begins */
  'worker-started': `${scene('start', fresh('working'), '/0 h0,6,14 b1,1.5 n4,1 e.6,.5/.28 h0,8,16 b3,-3 n1,-1/.42 h0,-5,2 b-5,1 n-8,1 e/.25 h b n', { state: 'working', once: true })}
${scene('again', `[data-from=stopped]${fresh('working')}`, '/0 b0,3 n6,3 e0,.9/.3 b0,3.5 n8,3/.5 b4,-4 n0,-2 e0,-.6/.35 b-4,1 n-7,1 e/.25 b n', { state: 'working', once: true })}
[data-w=working][data-move=sit] :is(.cone,.bulb){--s:f-lamp 2.200s ease-out 1 backwards}`,
  /* the hand goes back, then up in an arc, a little too far, and stays; every few seconds the fingers call again */
  question: `${breath('asking')}${light('asking')}
${scene('call', live('asking'), '/1 b0,-1/.3 u8 v18 n4 b1.5,-2/.3 u-5 v-18/.3 u7 v16/.3 u-4 v-14 n3/.45 u v b0,-1/1.7 n b/.5 n7 e1.4,.2/.8/.5 n-3 e-1,.2/.6/.4 n e/1', { state: 'asking' })}
${scene('raise', fresh('asking'), '/0 u72 v30 n-4 e-1.3,.9 b-2/.18 u80 v36 b-3,2 n-6/.44 u-12 v-26 b2,-4 n5 e0,-.4/.2 u5 v12 b0,-1/.2 u-2 v n e/.18 u b', { state: 'asking', once: true })}`,
  /* the hand comes down, and the work goes on */
  'question-closed': scene('down', `[data-from=asking]${fresh('working')}`, '/0 r-128 n3 b1,-2/.5! r14 b-2,1.5 n-7/.22 r-6/.2 r b n', { state: 'working', once: true }),
  /* takes the sheet over in an arc, lays it down, ticks it, and nods */
  handoff: `${breath('delivered')}${light('delivered')}
${scene('look', live('delivered'), '/4.5/.8 n7 e1.5,.9 b2/1/.9 n-4 e-1,0 b/1.2/.7 n e/3', { state: 'delivered' })}
${scene('give', fresh('delivered'), '/0 s-14,12,-15,1,0 a52,0,0,1,0 d0,0,0,1,1 k0,0,0,.2,0 b-2 n-4 e-1.3,.9/.14 s-14,11,-15,1,1 a52,0,0,1,1 d0,0,0,1,0/.52 s-9,-16,-4 a-34 b5,-2 n9,-1 e1.6,.3/.12/.26! s3,1.5 a5 b6,1 n10,1 e1.6,.9 j0,1/.14 s-1,-.5 a0 j/.12 s0/.12 k0,0,0,.2,0/.2 k-6,-1,0,1.35,1/.16 k0/.1 d0,0,0,1,0 a0/.4 a48,0,-8,1,0 d0,0,0,1,1 b1 n-2 e0,0/.18 n7,2/.2 n-1/.25 n b', { state: 'delivered', once: true, ends: { a: GONE } })}`,
  /* turns to the empty tray, looks, looks up, and the fingers drum */
  'waiting-for-service': `${breath('waiting')}${light('waiting')}
${scene('wait', live('waiting'), '/.9/.6 n9,1 e1.7,1 b4/.9/.55 n-3 e-.8,-.7 b-1,-1/.9/.5 n6 e1.6,.7 b2/.2 r-13/.1! r3/.14 r-13/.1! r3/.14 r-13/.1! r3/.9 b3,1.5 n8,2/.4/.5 b n e r/1.6', { state: 'waiting' })}
${scene('turn', fresh('waiting'), '/0 n-5 e-1.3,.9 b-3/.16 n-8 b-4/.5 n11,1 e1.8,1 b6/.5/.3 n b e', { state: 'waiting', once: true })}`,
  /* a sip when all went well; the shoulders go down when not */
  'worker-ended': `${breath('resting', 5.4)}${breath('stopped', 6.2)}${light('resting')}${light('stopped')}
${scene('rest', live('resting'), '/3.4/.9 n7 e1.4,-.2 b2/1.5/1 n-6 e-1.3,0 b-1.5/1.4/.8 n b e/3', { state: 'resting' })}
${scene('sip', fresh('resting'), '/0 p0,0,0,1,0 t0 d0,0,0,1,1 m0,0,0,1,1/.3 p0,0,0,1,0 n5 e1.5,.9 b2/.02 p0,0,0,1,1 d0,0,0,1,0 m0,0,0,1,0/.16 p2/.75 p-112,1,-9 t106 n1 e0,.6 b0,-1/.3 p-118,0,-11 t92 n-7,-1 e0,-.3 b-3,-1/.35 p-115,1,-10 t100/.35 p-118,0,-11 t90/.25/.85 p3 t-4 n5,1 e1.4,.9 b1,1/.14 p0 t0/.12/.02 p0,0,0,1,0 d0,0,0,1,1 m0,0,0,1,1/.35 b0,-3 n-1,-1 e0,-.4/.6 b0,1.5 n2,1/.35 b n e', { state: 'resting', once: true, ends: { p: GONE } })}
${scene('halt', fresh('stopped'), '/0 b-2 n-4,0 e-1.3,.9 l-14 r12/.3 b1,-3 n-1,-1.5 e0,-.4 l4 r-4/.75 b0,3 n6,4 e0,.9 l0 r0/.5 b0,3/.5 b n', { state: 'stopped', once: true })}`,
  quiet: light('unknown'),
  /* leans forward, gets up, pushes the chair back and goes */
  'seat-freed': `${light('empty')}
${scene('leave', '[data-move=leave]', '/0/.28 g-2,0,0,.94 n6 b0/.32 g2,-17,0,1.03 n-2 c0,0,-4/.2 g0,-14 c2,0,-3/.22 g5,-19,14 n5 r-16 l14 c/.2 g3,-13,26 r16 l-14/.22 g5,-19,40/.22 g3,-13,56,1,0', { once: true, walks: true, ends: { g: '3,-13,56,1,0' } })}
${scene('out', '[data-move=leave] .f-roll', '/0/.3 g2.5,0,-3/1.1 g-2,0,46/.25 g0,0,58,1,0', { once: true, walks: true, ends: { g: '0,0,58,1,0' } })}`,
};
/**
 * The whole sheet. `themes` says how a page shows each theme (light is the one without a mark), and `still` what an
 * ancestor carries when a person has stopped the movements. The computer's own setting for less motion does the same,
 * unless an ancestor carries `moving`: a person turned them on for this page. With no choice and no setting, they move.
 */
export function figureStyle({ themes = { dark: '[data-look=dark]' }, still = '[data-motion=none]', moving = '[data-motion=on]' } = {}) {
  const themed = Object.entries(themes).map(([theme, mark]) => `:is(${mark} .fg,${mark}.fg){${colours(theme)}}`).join('\n');
  const moves = Object.keys(RULES).filter((name) => Object.hasOwn(MOVEMENTS, name)).map((name) => `/* ${name} */${RULES[name]}`).join('\n');
  const none = 'animation:none!important;transition:none!important';
  return `.fg{${colours('light')}}\n${themed}${POSES}
.fg :is([data-part],.cone,.bulb){--l:none;--a:none;--s:none;animation:var(--l),var(--a),var(--s);animation-composition:replace,add,replace}
${AIR}\n${moves}
${still} .fg *,.fg${still} *,${still} .fg-sheet{${none}}
@media (prefers-reduced-motion:reduce){.fg:not(${moving},${moving} *) *,.fg-sheet:not(${moving} *){${none}}}
`;
}
