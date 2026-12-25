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
    opening.on.push({ k: 'on', f });
    run.off.push({ k: 'off', f });
    opening.rest -= used;
    run.rest -= used;
    for (const other of Object.values(piles)) while (other.length > 0 && other.at(-1).place > opening.place) other.pop();
    if (opening.rest === 0) pile.pop();
  }
}

export function pair(tokens) {
  const piles = { '*': [], _: [], '~': [] };
  const runs = tokens.map((token, place) => {
    if (token.k !== 'delimiter') return null;
    const run = { mark: token.mark, place, rest: token.length, on: [], off: [] };
    if (token.mark === '~' && token.length > 2) return run;
    const { opens, closes } = sides(token);
    if (closes) take(piles, run);
    if (opens && run.rest > 0) piles[run.mark].push(run);
    return run;
  });
  return tokens.flatMap((token, place) => {
    const run = runs[place];
    if (!run) return [token];
    const left = run.rest > 0 ? [{ k: 'text', v: run.mark.repeat(run.rest) }] : [];
    return [...run.off, ...left, ...run.on];
  });
}
