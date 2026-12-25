/**
 * The drawn people. How one looks (skin, hair, age, build) is in a list of its own and says nothing of the trade:
 * a trade is told by clothes and tool. No figure is taken from a real person, and none is a photograph.
 */
export const SKIN = ['#f3cfb0', '#e3ad84', '#c98d60', '#a3683f', '#7a482b', '#583420'];
export const HAIR = { black: '#231d1c', brown: '#5a3826', red: '#9a4a24', fair: '#c79a55', grey: '#9c9a96', white: '#d9d6cf' };
/** `skin` 0 to 5, `cut` and `hair`, `build`, `old` for signs of age, and what one wears or uses. */
export const LOOKS = [
  { skin: 3, cut: 'short', hair: 'grey', build: 'soft', old: 1, beard: 1, glasses: 1 },
  { skin: 1, cut: 'long', hair: 'red', build: 'broad' },
  { skin: 5, cut: 'shaved', hair: 'black', build: 'slim', aid: 1 },
  { skin: 2, cut: 'bald', hair: 'brown', build: 'broad', beard: 1 },
  { skin: 0, cut: 'bob', hair: 'white', build: 'slim', old: 1, glasses: 1 },
  { skin: 4, cut: 'locs', hair: 'black', build: 'medium' },
  { skin: 4, cut: 'curls', hair: 'black', build: 'soft' },
  { skin: 2, cut: 'veil', hair: 'black', build: 'medium', cloth: '#d9c3a0' },
  { skin: 1, cut: 'short', hair: 'black', build: 'medium', wheels: 1 },
  { skin: 3, cut: 'bun', hair: 'grey', build: 'soft', old: 1 },
  { skin: 0, cut: 'waves', hair: 'fair', build: 'broad', beard: 1 },
  { skin: 5, cut: 'braids', hair: 'black', build: 'medium' },
  { skin: 2, cut: 'waves', hair: 'black', build: 'slim', glasses: 1 },
  { skin: 0, cut: 'curls', hair: 'red', build: 'medium' },
  { skin: 4, cut: 'bald', hair: 'grey', build: 'slim', old: 1, glasses: 1 },
  { skin: 1, cut: 'bob', hair: 'black', build: 'soft', aid: 1 },
  { skin: 3, cut: 'long', hair: 'black', build: 'slim' },
  { skin: 0, cut: 'short', hair: 'grey', build: 'broad', old: 1, wheels: 1 },
  { skin: 5, cut: 'curls', hair: 'white', build: 'slim', old: 1 },
];
/** Half the width of the shoulders. */
export const WIDTH = { slim: 24, medium: 28, broad: 33, soft: 35 };
/** The hair: [behind the head, in front of it]. */
export const CUTS = {
  short: (c) => ['', `<path d="M85 63c-3-17 5-24 16-24 10 0 17 7 14 24-1-6-3-9-5-11-7 2-15 2-20-1-3 3-4 7-5 12z" fill="${c}"/>`],
  waves: (c) => ['', `<path d="M84 65c-5-16 3-28 17-28 13 0 20 11 15 28-1-7-4-11-8-14-2 3-9 5-17 4-4 2-6 5-7 10z" fill="${c}"/>`],
  long: (c) => [`<path d="M82 100c-5-20-5-36-1-47 4-10 11-15 19-15s15 5 19 15c4 11 4 27-1 47z" fill="${c}"/>`, `<path d="M85 64c-1-16 6-24 15-24s16 8 15 24c-3-8-8-12-14-14-4 6-10 9-16 14z" fill="${c}"/>`],
  bob: (c) => [`<path d="M80 80c-3-10-3-20 0-28 4-10 11-14 20-14s16 4 20 14c3 8 3 18 0 28-3 3-7 2-9-1H89c-2 3-6 4-9 1z" fill="${c}"/>`, `<path d="M85 62c0-14 6-21 15-21s15 7 15 21c-9-7-21-7-30 0z" fill="${c}"/>`],
  bun: (c) => [`<circle cx="100" cy="37" r="8.500" fill="${c}"/>`, `<path d="M85 63c-2-15 5-22 15-22s17 7 15 22c-2-8-7-13-15-13s-13 5-15 13z" fill="${c}"/>`],
  curls: (c) => [`<path d="M78 72c-6-5-6-13-2-17-2-9 5-16 12-16 5-7 19-7 24 0 7 0 14 7 12 16 4 4 4 12-2 17-2 6-8 8-12 6H90c-4 2-10 0-12-6z" fill="${c}"/>`, `<path d="M85 60c1-6 4-9 7-9 4-3 12-3 16 0 3 0 6 3 7 9-2-14-8-18-15-18s-13 4-15 18z" fill="${c}"/>`],
  locs: (c) => [`<path d="M84 52l-4 36M89 48l-3 44M116 52l4 36M111 48l3 44" stroke="${c}" stroke-width="5.500" stroke-linecap="round"/>`, `<path d="M84 63c-2-16 6-24 16-24s18 8 16 24c-3-7-6-10-9-11l-4 3-4-4-4 4-4-3c-3 2-5 5-7 11z" fill="${c}"/>`],
  braids: (c) => [`<g fill="${c}"><circle cx="82" cy="78" r="4"/><circle cx="81" cy="86" r="4"/><circle cx="82" cy="94" r="3.500"/><circle cx="118" cy="78" r="4"/><circle cx="119" cy="86" r="4"/><circle cx="118" cy="94" r="3.500"/></g><path d="M83 74c-3-10-2-18 2-24h30c4 6 5 14 2 24z" fill="${c}"/>`, `<path d="M85 62c-1-15 6-22 15-22s16 7 15 22c-2-7-7-11-14-13l-1-8-1 8c-7 2-12 6-14 13z" fill="${c}"/>`],
  shaved: (c) => ['', `<path d="M85.500 60c0-13 6-20 14.500-20s14.500 7 14.500 20c-2-6-4-8-6-9-5-2-12-2-17 0-2 1-4 3-6 9z" fill="${c}" fill-opacity=".72"/>`],
  bald: (c) => ['', `<path d="M85 69c-3-5-3-11 0-15 1 4 1 8 2 12zM115 69c3-5 3-11 0-15-1 4-1 8-2 12z" fill="${c}"/><path d="M93 48c3-2 6-3 9-2" stroke="#fff" stroke-opacity=".35" stroke-width="2.500" stroke-linecap="round" fill="none"/>`],
  veil: (_, l) => [`<path d="M80 96c-4-14-4-32 0-42 4-11 11-16 20-16s16 5 20 16c4 10 4 28 0 42z" fill="${l.cloth}"/>`, `<path d="M100 38c13 0 20 10 19 27-1 13-6 22-19 27-13-5-18-14-19-27-1-17 6-27 19-27zm0 11c-9 0-13 7-13 16 0 10 5 17 13 17s13-7 13-17c0-9-4-16-13-16z" fill="${l.cloth}" fill-rule="evenodd"/><path d="M83 82c8 9 24 11 35 2l1 9c-12 7-26 6-37-1z" fill="${l.cloth}"/><path d="M84 84c9 7 22 8 33 1" fill="none" stroke="#000" stroke-opacity=".2" stroke-width="1.500"/>`],
};
