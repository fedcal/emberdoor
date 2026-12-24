// The length of a text, counted the way the channel's row says.
const URL_RE = /\bhttps?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]»”]/giu;
// X also shortens an address written without a scheme.
const BARE_RE = /(?<![@\w.-])(?:[a-z0-9-]+\.)+(?:com|org|net|dev|io|it|app|ai|eu)(?![\w-])(?:\/[^\s<>"']*[^\s<>"'.,;:!?)\]»”])?/giu;
const EMOJI_RE = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u;
/** https://raw.githubusercontent.com/twitter/twitter-text/master/config/v3.json, read 2026-12-24. */
const X_LIGHT = [[0, 4351], [8192, 8205], [8208, 8223], [8242, 8247]];
const X_LINK = 23;

const codePoints = (s) => [...s].length;

function xWeighted(text) {
  let links = 0;
  const rest = text.normalize('NFC').replace(URL_RE, () => { links += 1; return ''; }).replace(BARE_RE, () => { links += 1; return ''; });
  let weight = links * X_LINK;
  for (const { segment } of new Intl.Segmenter('en').segment(rest)) {
    if (EMOJI_RE.test(segment)) { weight += 2; continue; }
    for (const ch of segment) {
      const c = ch.codePointAt(0);
      weight += X_LIGHT.some(([a, b]) => c >= a && c <= b) ? 1 : 2;
    }
  }
  return weight;
}

function mastodon(text) {
  let links = 0;
  const rest = text.replace(URL_RE, () => { links += 1; return ''; }).replace(/(?<![\w/])(@\w+)@[\w.-]+\w/gu, '$1');
  return codePoints(rest) + links * X_LINK;
}

export const COUNTERS = {
  characters: codePoints,
  'x-weighted': xWeighted,
  mastodon,
  utf16: (s) => s.length,
};

export const normalise = (s) => s.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
