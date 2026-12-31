/**
 * A platform and two computers that know of it what they saw last, in memory, and random things that happen to them. Who may push can delete a
 * branch, bring an old one back, write it again in another order, and merge it: all of that happens here.
 *
 *   createStory(seed)   `{ steps, platform, computers, step() }`. `step()` does one thing and gives `{ state, wrote }`; it throws when a yes
 *                       counts that was taken back, or when the button made one count
 */
import assert from 'node:assert/strict';
import { comparedWith } from '../../src/core/tasks/lost-answers.mjs';
import { answerOn } from '../../src/core/tasks/step-of.mjs';
import { answerText } from './answers.mjs';

const [DOCUMENT, TASK] = [`sha256:${'a'.repeat(64)}`, `sha256:${'b'.repeat(64)}`];
const PEOPLE = ['9919', '583231'];

/** The same numbers for the same seed (mulberry32). */
export function chanceOf(seed) {
  let a = seed;
  return (most) => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % most;
  };
}

const placeOf = (texts, first = 1) => texts.map((text, i) => ({ number: first + i, name: `${first + i}.json`, id: text, text }));
export const EMPTY_MAIN = Object.freeze({ files: [], document: '' });
const answersIn = (at) => at.files.filter(({ number }) => number !== null).map(({ text }) => ({ text, ...JSON.parse(text) }));
const nextIn = (...all) => Math.max(0, ...all.filter(Boolean).flatMap(({ files }) => files.map(({ number }) => number ?? 0))) + 1;
/** What the app reads: the branch, or the main one when it has the analysis. */
export const readOf = ({ tip, main }) => tip ?? (main.document === '' ? EMPTY_MAIN : main);

/** The yes that counts, or null: what the app itself says of these answers. */
export function countingIn(notes) {
  const at = readOf(notes);
  if (at.document === '') return null;
  const approvals = answersIn(at).map(({ text: _, ...approval }) => ({ approval, valid: true }));
  const { last, lapsed } = answerOn({ task: { key: '70' }, analysis: { version: 1, document: DOCUMENT }, approvals, taskNow: TASK });
  return last?.answer === 'yes' && !lapsed ? last : null;
}

/** Whether `end` was given to take this very yes back. */
const tookBack = (end, yes) => end.answer === 'withdrawn' && end.by.accountId === yes.by.accountId && end.at > yes.at;

/** What the platform has now, what it had before, and what chance picks. */
function createWorld(seed) {
  const chance = chanceOf(seed);
  const pick = (list) => list[chance(list.length)];
  const mixed = (list) => { const left = [...list]; const out = []; while (left.length > 0) out.push(left.splice(chance(left.length), 1)[0]); return out; };
  let n = 0;
  const world = {
    chance, pick, mixed, past: [], platform: { tip: { files: [], document: 'text' }, main: EMPTY_MAIN },
    say(answer, by) { n += 1; return answerText(answer, { by, n }); },
    setTip(tip) { if (world.platform.tip) world.past.push(world.platform.tip); world.platform = { ...world.platform, tip }; },
  };
  world.computers = ['one', 'two'].map((name) => ({ name, notes: world.platform, ends: new Set() }));
  return world;
}

/** Whether something that takes away came after this yes in what the computer had. */
const wasEnded = (yes) => (at) => {
  const all = answersIn(at);
  const first = all.findIndex(({ text }) => text === yes);
  return first >= 0 && all.findLastIndex(({ answer }) => answer !== 'yes') > first;
};

/** Asks the platform, as before a phase and before each press, and checks what counts then. */
function ask(world, computer) {
  const had = [computer.notes.tip, computer.notes.main].filter(Boolean);
  const found = comparedWith({ here: computer.notes, there: world.platform });
  if (found.state !== 'ok') return found;
  computer.notes = world.platform;
  for (const at of [...had, computer.notes.tip, computer.notes.main].filter(Boolean)) for (const one of answersIn(at)) if (one.answer !== 'yes') computer.ends.add(one.text);
  const yes = countingIn(computer.notes);
  if (yes) {
    assert.ok(![...computer.ends].some((end) => tookBack(JSON.parse(end), yes)), `${computer.name}: a yes that was taken back, and known here, counts again`);
    assert.ok(!had.some(wasEnded(`${JSON.stringify(yes)}\n`)), `${computer.name}: a yes that something ended here counts again`);
  }
  return found;
}

/** The button of the page. Nobody may have a yes afterwards that did not count for them before. */
function press(world, computer) {
  const found = ask(world, computer);
  if (found.state !== 'gone') return found;
  const at = world.platform.tip ?? world.platform.main;
  assert.ok(found.lost.every(({ kind }) => kind === 'ends'), 'only what takes away');
  world.setTip({ ...at, files: [...at.files, ...placeOf(found.lost.map(({ text }) => text), found.last + 1)] });
  // All computers read the platform when it says 'ok' to them, so this is for each of them, and for a new one.
  assert.equal(countingIn(world.platform), null, 'the button made a yes count');
  assert.equal(ask(world, computer).state, 'ok', 'the button left something behind');
  return { ...found, wrote: true };
}

/** What people do in the app. */
function inTheApp(world) {
  /** One more answer, after what the platform has: on the branch, or on a new one after the main one. */
  function write(text) {
    const at = world.platform.tip ?? world.platform.main;
    world.setTip({ ...at, files: [...at.files, ...placeOf([text], nextIn(at))] });
  }
  const hasAnalysis = ({ notes }) => readOf(notes).document !== '';
  return {
    ask: (computer) => ask(world, computer),
    press: (computer) => press(world, computer),
    yes(computer) {
      const found = ask(world, computer);
      if (found.state !== 'ok' || !hasAnalysis(computer) || countingIn(computer.notes)) return found;
      const text = world.say('yes', world.pick(PEOPLE));
      write(text);
      assert.deepEqual([ask(world, computer).state, countingIn(computer.notes)], ['ok', JSON.parse(text)], 'a new yes counts');
      return found;
    },
    back(computer) {
      const found = ask(world, computer);
      const yes = countingIn(computer.notes);
      if (found.state === 'ok' && yes) write(world.say('withdrawn', yes.by.accountId));
      return found;
    },
    no(computer) {
      const found = ask(world, computer);
      if (found.state === 'ok' && hasAnalysis(computer)) write(world.say('no', world.pick(PEOPLE)));
      return found;
    },
  };
}

/** What somebody does with git, who does not ask the app. */
const byHand = (world) => ({
  lose: () => world.setTip(null),
  former: () => { if (world.past.length > 0) world.setTip(world.pick(world.past)); },
  push: ({ notes: { tip } }) => { if (tip) world.setTip(tip); },
  again: () => { const at = world.platform.tip ?? world.platform.main; world.setTip({ document: 'text', files: placeOf(world.mixed(at.files.map(({ text }) => text)).slice(world.chance(3))) }); },
  aside() {
    const { tip } = world.platform;
    if (!tip || tip.files.length === 0) return;
    const one = world.pick(tip.files);
    world.setTip({ ...tip, files: [{ ...one, number: null, name: 'copy.json' }, ...tip.files.filter((other) => other !== one && other.name !== 'copy.json')] });
  },
  merge() {
    const { tip, main } = world.platform;
    if (!tip) return;
    const texts = [...new Set([...main.files, ...tip.files].map(({ text }) => text))];
    world.platform = { tip, main: { document: 'text', files: placeOf(world.chance(3) === 0 ? world.mixed(texts) : texts) } };
  },
  clean: () => { world.platform = { ...world.platform, main: EMPTY_MAIN }; },
});

/** What people do in the app happens more often than what somebody does by hand. */
const OFTEN = ['ask', 'ask', 'press', 'press', 'press', 'yes', 'yes', 'yes', 'back', 'back', 'back', 'no', 'merge', 'merge', 'lose', 'lose', 'former', 'push', 'again', 'aside', 'clean'];

export function createStory(seed) {
  const world = createWorld(seed);
  const things = { ...inTheApp(world), ...byHand(world) };
  const steps = [];
  return {
    steps, computers: world.computers, get platform() { return world.platform; },
    step() {
      const [what, computer] = [world.pick(OFTEN), world.pick(world.computers)];
      steps.push(`${computer.name}: ${what}`);
      const { state = null, wrote = false } = things[what](computer) ?? {};
      return { state, wrote };
    },
  };
}
