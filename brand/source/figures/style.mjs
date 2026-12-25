/**
 * The style of the figures. The rules without a movement are the still poses, and say everything by themselves; the
 * movements lie on top, one group for each name of MOVEMENTS. Every turn ends in the still pose, and none goes on for
 * more than 60 seconds without news. Only `transform` and `opacity` move.
 */
import { PALETTE } from '../palette.mjs';
import { MOVEMENTS } from './events.mjs';
import { KEYS } from './keyframes.mjs';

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
.f-head,.f-breath{transform-origin:100px 86px}.f-eyes{transform-origin:100px 64.500px}.f-wave{transform-origin:142px 66px}.f-tilt{transform-origin:157px 111px}.f-put{transform-origin:156px 105px}
.f-reach,.f-cup,[data-gone] .f-go{opacity:0}
[data-w=working] .f-head{transform:rotate(-3deg)}[data-w=working] .f-look{transform:translate(-1.300px,.9px)}
[data-w=waiting] .f-head{transform:rotate(4deg)}[data-w=waiting] .f-look{transform:translate(1.400px,.9px)}
[data-w=stopped] .f-head{transform:translateY(1.500px) rotate(2deg)}[data-w=stopped] .f-look{transform:translateY(.9px)}
.fg-desk{display:inline-block}.fg-desk .fg-word{display:block;text-align:center}
.fg-face{display:inline-flex;flex-direction:column;flex:none;align-items:center;width:100px;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--off)}.fg-face${LIT}{background:var(--on)}.fg-face .fg-svg{width:100%;height:auto;margin:0}.fg-face .fg-word{position:relative;width:100%;padding:2px 0 3px;background:var(--card);text-align:center}.fg-face .cone{display:none}
.fg-portrait{display:block;border-radius:18px;padding:14px 14px 0;background:linear-gradient(transparent calc(100% - 26px),var(--floor) 0),var(--off)}.fg-portrait${LIT}{background:linear-gradient(transparent calc(100% - 26px),var(--floor) 0),var(--on)}.fg-portrait .fg-svg{width:min(330px,100%);margin:0 auto}.fg-portrait .fg-word{display:block;margin:0 -14px;padding:6px 0;background:var(--card);text-align:center}
.fg-sheet{position:absolute;left:0;top:0;z-index:3;width:38px;height:46px;opacity:0;pointer-events:none}
`;

/** Ten starting points, half a second from each other, so the desks of a room do not move as one. */
const TURNS = Array.from({ length: 10 }, (_, turn) => `.o${turn}{--o:${turn / 2}}`).join('');
const ROUND = 'ease-in-out calc(var(--o)*-1s)';
const BUSY = '[data-live][data-w=working]';
/** The names of the keyframes that a tool can ask for with a class; part.mjs writes the class. */
const TOOLS = [...KEYS.matchAll(/@keyframes (w-[a-z0-9]+)/g)].map(([, name]) => name);

/** A worker breathes while it is heard, and the light follows its pose: with the news that gave it that pose. */
const breath = (state) => `[data-live][data-w=${state}] .f-breath{animation:f-breath 5s ${ROUND} 12 both}[data-live][data-w=${state}] .f-eyes{animation:f-blink 6s ${ROUND} 10 both}`;
const light = (state) => `[data-w=${state}] :is(.cone,.bulb,.screen,.codeline){transition:opacity .6s}`;
const alive = (...states) => states.map((state) => breath(state) + light(state)).join('');

/** The rules of each movement, by its name in MOVEMENTS. A hand that goes down has none; the sheet between two desks is moved by motion.mjs. */
const RULES = {
  'seat-taken': '[data-move=sit] .f-go{animation:f-sit 1.700s ease-in-out 1 both}[data-move=sit] .f-roll{animation-name:f-rollin}',
  'worker-busy': `${alive('working')}${BUSY} .f-w{animation:none 6s ${ROUND} 10 both}${BUSY} .f-w.s5{animation-duration:5s;animation-iteration-count:12}${TOOLS.map((name) => `${BUSY} .f-w.a-${name}{animation-name:${name}}`).join('')}
${BUSY} .f-head{animation:f-nod 6s ${ROUND} 10 both}${BUSY} .f-look{animation:f-read 6s ${ROUND} 10 both}`,
  'worker-started': `[data-w=working][data-move=sit] :is(.cone,.bulb){animation:f-lamp 1.700s ease-out 1 both}
${BUSY}[data-move=sit] :is(.f-w,.f-head,.f-look){animation-delay:1.700s;animation-iteration-count:9}${BUSY}[data-move=sit] .f-w.s5{animation-iteration-count:11}`,
  question: `${alive('asking')}[data-live][data-w=asking] .f-up{animation:f-sway 6s ease-in-out .9s 9 both}[data-live][data-w=asking] .f-wave{animation:f-wave 6s ease-in-out .9s 9 both}
[data-new][data-w=asking] .f-up{animation:f-raise .9s ease-out 1 both}[data-new][data-live][data-w=asking] .f-up{animation:f-raise .9s ease-out 1 backwards,f-sway 6s ease-in-out .9s 9 forwards}`,
  'question-closed': '',
  handoff: `${alive('delivered')}[data-new][data-w=delivered] .f-put{animation:f-put 1.600s ease-in-out 1 both}[data-new][data-w=delivered] .f-reach{animation:f-reach 1.600s ease-in-out 1 both}[data-new][data-w=delivered] .f-ar{animation:f-away 1.600s linear 1 both}[data-new][data-w=delivered] .f-tick{animation:f-tick 1.600s ease-out 1 both}`,
  'waiting-for-service': `${alive('waiting')}[data-new][data-w=waiting] .f-head{animation:f-glance 2.800s ease-in-out 1 both}[data-new][data-w=waiting] .f-look{animation:f-seek 2.800s ease-in-out 1 both}`,
  'worker-ended': `${alive('resting', 'stopped')}[data-new][data-w=resting] .f-cup{animation:f-sip 4.200s ease-in-out 1 both}[data-new][data-w=resting] .f-tilt{animation:f-tilt 4.200s ease-in-out 1 both}[data-new][data-w=resting] :is(.f-ar,.f-mug){animation:f-gone 4.200s linear 1 both}[data-new][data-w=resting] .f-head{animation:f-drink 4.200s ease-in-out 1 both}
[data-new][data-w=stopped] .f-head{animation:f-stop 1.400s ease-in-out 1 both}[data-new][data-w=stopped] .f-breath{animation:f-sink 1.400s ease-in-out 1 both}`,
  quiet: light('unknown'),
  'seat-freed': `${light('empty')}[data-move=leave] .f-go{animation:f-leave 1.700s ease-in-out 1 both}[data-move=leave] .f-roll{animation-name:f-rollout}`,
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
  return `.fg{${colours('light')}}\n${themed}${POSES}${TURNS}\n${KEYS}\n${moves}
${still} .fg *,.fg${still} *,${still} .fg-sheet{${none}}
@media (prefers-reduced-motion:reduce){.fg:not(${moving},${moving} *) *,.fg-sheet:not(${moving} *){${none}}}
`;
}
