/**
 * The figures of the office, made by rule from the name of the agent: the same name always gives the same
 * figure. There is no picture file, and nothing here was taken from another project.
 *
 * A figure is a grid of colours, one text of 12 letters a row. The page, the pane in the terminal and the
 * drawing in Desktop paint the same grid.
 */
const SKIN = ['#f2d3b3', '#e0ac7e', '#b97a4f', '#8a5434', '#5f3a24'];
const HAIR = ['#2b2230', '#5a3825', '#a5692f', '#d9b45b', '#8c8f9c', '#7a2f3b'];
const SHIRT = ['#3f6fb5', '#2f8f7f', '#a8583c', '#7a5bb0', '#4f7f3a', '#b04a72', '#5b6b7f', '#a07a1f'];
const DARK = '#1d1a26';
const DESK_TOP = '#8d6a48';
const DESK_LEG = '#5e452e';
const SCREEN = '#22303f';
const GLOW = '#8fd0c4';

/** FNV-1a: small, the same everywhere, and not a secret of any kind. */
export function seedOf(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return hash;
}
const pick = (list, seed, shift) => list[(seed >>> shift) % list.length];

export function lookOf(name) {
  const seed = seedOf(name);
  return { skin: pick(SKIN, seed, 3), hair: pick(HAIR, seed, 9), shirt: pick(SHIRT, seed, 15), style: (seed >>> 21) % 4 };
}

const HEADS = [
  ['....HHHH....', '...HHHHHH...', '...HSSSSH...', '...SESSES...', '....SSSS....'],
  ['...HHHHH....', '..HHHHHHH...', '..HHSSSSH...', '..HSESSES...', '..H.SSSS....'],
  ['....H..H....', '...HHHHHH...', '...SSSSSS...', '...SESSES...', '....SSSS....'],
  ['............', '....HHHH....', '...HSSSSH...', '...SESSES...', '....HHHH....'],
];
/** Arms and body, by pose; two drawings where the figure moves. */
const TYPING = [['...TTTTTT...', '..STTTTTTS..', '...STTTTS...'], ['...TTTTTT...', '..TTTTTTTT..', '..S.TTTT.S..']];
const BODIES = {
  working: TYPING,
  waiting: [['.S.TTTTTT...', '.TTTTTTTTS..', '...TTTTTT...']],
  blocked: [['...TTTTTT...', '..TTSTTSTT..', '...TTTTTT...']],
  done: [['...TTTTTT...', '..TTTTTTTT..', '..S.TTTT.S..']],
  idle: [['...TTTTTT...', '..TTTTTTTT..', '..STTTTTTS..']],
  unknown: [['...TTTTTT...', '..TTTTTTTT..', '...TTTTTT...']],
};
const DESK_ROWS = ['DDDDDDDDDDDD', 'DDDDDDDDDDDD', '.L........L.', '.L........L.'];
export const FRAMES = 2;
export const WIDTH = 12;

/** Rows of colours, null where nothing is drawn. An agent that is unknown is drawn in outline colours only. */
export function spriteOf(name, pose, frame = 0) {
  const look = lookOf(name);
  const known = pose !== 'unknown';
  const colours = {
    H: known ? look.hair : '#6b6878', S: known ? look.skin : '#a09dac', T: known ? look.shirt : '#83808f',
    E: DARK, D: DESK_TOP, L: DESK_LEG, C: SCREEN, G: pose === 'working' ? GLOW : SCREEN,
  };
  const bodies = BODIES[pose] ?? BODIES.unknown;
  const rows = [...HEADS[look.style], ...bodies[frame % bodies.length], ...DESK_ROWS];
  return rows.map((row) => [...row].map((letter) => colours[letter] ?? null));
}

/** A sign beside the head: a shape and a word, so that colour is never the only thing that tells. */
export const SIGNS = Object.freeze({
  working: { mark: '>', word: 'working', colour: '#2f8f7f' }, waiting: { mark: '?', word: 'waiting', colour: '#d9a21b' },
  blocked: { mark: '!', word: 'blocked', colour: '#c8443a' }, done: { mark: '=', word: 'done', colour: '#5b6b7f' },
  idle: { mark: '-', word: 'idle', colour: '#8c8f9c' }, unknown: { mark: '~', word: 'unknown', colour: '#6b6878' },
});
