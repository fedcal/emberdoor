/**
 * One answer of the network for everybody, that no page waits for.
 *
 *   page(folder)     at once: the last answer, or READING. When it is older than ten seconds another one is asked for, once for
 *                    all, and `onNews(folder)` is called, once, when that one says something else than what the page was given
 *   whole(folder)    the same answer, waited for: for work in the background, which has nobody in front of it
 *   fresh(folder)    asked now, whatever is kept or on its way
 *
 * `onAnswer(folder)` is called whenever an answer says something else than the one before it, also when no page is there: for who
 * read the older one and would not ask again.
 *
 * A failure is kept like any other answer: a list of forty tasks without a network must not ask forty times.
 */
/** Counted from when the answer came, so that a slow network does not make it old at once. */
export const KEPT_MS = 10_000;
/** While it is asked again the last answer is shown for so long, and then no more: it could say something that is long over. */
export const SHOWN_MS = 60_000;
export const READING = Object.freeze({ state: 'not-read', reason: 'reading' });
const FAILED = Object.freeze({ state: 'not-read', reason: 'failed' });

/** What is known of each project: the last answer, the question that is on its way, and the words that a page was given. */
function createPlaces(now) {
  const places = new Map();
  const placeOf = (folder) => places.get(folder) ?? { last: null, pending: null, shown: null };
  return {
    placeOf,
    put(folder, change) { places.set(folder, { ...placeOf(folder), ...change }); },
    /** An answer from later than now was kept before somebody set the clock back: nobody knows how old it is. */
    ageOf({ last }) {
      const age = last ? now().getTime() - last.at : Infinity;
      return age < 0 ? Infinity : age;
    },
  };
}

/** `ask(folder)` reads. `wordsOf(answer)` is what of it a page can tell from another, as a text. */
export function readAhead({ ask, now, wordsOf = JSON.stringify, onNews = () => {}, onAnswer = () => {} }) {
  const { placeOf, put, ageOf } = createPlaces(now);
  let count = 0;

  function arrived(folder, number, answer) {
    const { last, shown } = placeOf(folder);
    // An older question whose answer is late says less than what is there.
    if (last && last.number > number) return;
    const words = wordsOf(answer);
    const isAnother = !last || wordsOf(last.answer) !== words;
    put(folder, { last: { number, answer, at: now().getTime() }, shown: shown === null ? null : words });
    if (shown !== null && shown !== words) onNews(folder);
    if (isAnother) onAnswer(folder);
  }
  /** What it gives fails when the reading does; what is kept says then that nobody could read. */
  async function fresh(folder) {
    count += 1;
    const number = count;
    try {
      const answer = await ask(folder);
      arrived(folder, number, answer);
      return answer;
    } catch (error) { arrived(folder, number, FAILED); throw error; }
  }
  function begin(folder) {
    const { pending } = placeOf(folder);
    if (pending) return pending;
    const one = fresh(folder).catch(() => FAILED).finally(() => put(folder, { pending: null }));
    put(folder, { pending: one });
    return one;
  }
  const isKept = (folder) => ageOf(placeOf(folder)) <= KEPT_MS;

  return Object.freeze({
    fresh,
    whole: async (folder) => (isKept(folder) ? placeOf(folder).last.answer : begin(folder)),
    page(folder) {
      if (!isKept(folder)) begin(folder);
      const place = placeOf(folder);
      const answer = ageOf(place) <= SHOWN_MS ? place.last.answer : READING;
      put(folder, { shown: wordsOf(answer) });
      return answer;
    },
  });
}
