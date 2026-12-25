/**
 * Pairs `*`, `_` and `~`. Each mark has its own pile of openings; an opening inside a pair that closes is dropped,
 * so every one is put on a pile and taken off it once.
 */
const SPACE = /\s/;
const SIGN = /[\p{P}\p{S}]/u;
const FLAG_OF = { '*': ['emphasis', 'strong'], _: ['emphasis', 'strong'], '~': ['struck', 'struck'] };

/** The rules of CommonMark for a run that may open, and one that may close. */
function sides({ mark, before, after }) {
  const left = !SPACE.test(after) && (!SIGN.test(after) || SPACE.test(before) || SIGN.test(before));
  const right = !SPACE.test(before) && (!SIGN.test(before) || SPACE.test(after) || SIGN.test(after));
  if (mark !== '_') return { opens: left, closes: right };
  return { opens: left && (!right || SIGN.test(before)), closes: right && (!left || SIGN.test(after)) };
}

function take(piles, run) {
  const pile = piles[run.mark];
  while (run.rest > 0 && pile.length > 0) {
    const opening = pile.at(-1);
    if (run.mark === '~' && opening.rest !== run.rest) break;
    const used = run.mark === '~' ? run.rest : Math.min(opening.rest, run.rest) > 1 ? 2 : 1;
    const f = FLAG_OF[run.mark][used - 1];
    opening.on.push({ k: 'on', f, used });
    run.off.push({ k: 'off', f, used });
    opening.rest -= used;
    run.rest -= used;
    for (const other of Object.values(piles)) while (other.length > 0 && other.at(-1).place > opening.place) other.pop();
    if (opening.rest === 0) pile.pop();
  }
}

/** The signs of a run, from the left: those that close, those that stay in sight, those that open. */
function marksOf(token, run) {
  let at = token.i;
  const placed = (sign) => { const i = at; at += sign.used; return { k: sign.k, f: sign.f, i, j: at }; };
  const off = run.off.map(placed);
  const i = at;
  at += run.rest;
  const left = run.rest > 0 ? [{ k: 'text', as: 'same', v: run.mark.repeat(run.rest), i, j: at }] : [];
  return [...off, ...left, ...run.on.map(placed)];
}

const noPiles = () => ({ '*': [], _: [], '~': [] });

export function pair(tokens) {
  // The words of a link or of a picture are a place of their own: a mark inside never pairs with one outside.
  const around = [];
  let piles = noPiles();
  const runs = tokens.map((token, place) => {
    if (token.k === 'open' || token.as === 'picture') { around.push(piles); piles = noPiles(); }
    if (token.k === 'close' || token.as === 'shut') piles = around.pop();
    if (token.k !== 'delimiter') return null;
    const run = { mark: token.mark, place, rest: token.length, on: [], off: [] };
    if (token.mark === '~' && token.length > 2) return run;
    const { opens, closes } = sides(token);
    if (closes) take(piles, run);
    if (opens && run.rest > 0) piles[run.mark].push(run);
    return run;
  });
  return tokens.flatMap((token, place) => (runs[place] ? marksOf(token, runs[place]) : [token]));
}
