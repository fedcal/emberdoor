/**
 * brand/source/figures/motion.mjs with a clock that the test holds and a page made of the few things it asks for: how
 * long what goes round lasts, and that nothing runs when nobody is heard, sees it or wants it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { figureMotion, turnsUntil } from '../../../brand/source/figures/motion.mjs';

const START = 1_800_000_000_000;

test('what goes round ends with the turn that runs a minute after the last news', () => {
  const of = (heard, loop, duration = 7000) => turnsUntil({ heard, loop }, { duration });
  assert.equal(of(0, 0), 9);
  assert.ok(9 * 7000 >= 60_000 && 8 * 7000 < 60_000);
  assert.equal(of(30_000, 0), 13);
  // Begun a while before its news, as those who were at work already: so much more has gone by.
  assert.equal(of(0, -13_700), 11);
  assert.equal(of(0, 90_000), 0);
  assert.equal(turnsUntil({ heard: 0, loop: 0 }, { duration: 5000, delay: -2000 }), 13);
});

/** A movement as the browser keeps it, as far as motion.mjs reads it. */
function animationOf(iterations, duration = 6000) {
  const timing = { iterations, duration, delay: 0 };
  return {
    currentTime: 0, playState: 'running',
    effect: { getTiming: () => ({ ...timing }), getComputedTiming: () => ({ endTime: timing.iterations * timing.duration }), updateTiming: (more) => Object.assign(timing, more) },
    play() { this.playState = 'running'; },
    pause() { this.playState = 'paused'; },
    finish() { this.playState = 'finished'; },
    cancel() { this.playState = 'idle'; },
  };
}

function pageWith(figure) {
  const listeners = {};
  const animations = [animationOf(Infinity), animationOf(1, 2000)];
  const svg = {
    classList: ['fg-svg', 'o0'], dataset: { key: 'a' }, isConnected: true, style: {},
    closest: (selector) => (selector === '.fg' ? { dataset: figure } : null),
    getAnimations: () => animations,
  };
  let sees;
  const page = {
    hidden: false, adoptedStyleSheets: [],
    addEventListener: (name, act) => { listeners[name] = act; }, removeEventListener: (name) => { delete listeners[name]; },
    defaultView: {
      CSSAnimation: Object, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
      IntersectionObserver: class { constructor(act) { sees = act; } observe() {} unobserve() {} disconnect() {} },
      MutationObserver: class { observe() {} disconnect() {} },
    },
  };
  const root = { ownerDocument: page, parentElement: null, querySelectorAll: (selector) => (selector === '.fg-svg' ? [svg] : []), addEventListener() {}, removeEventListener() {} };
  return {
    motion: figureMotion(root), animations, listeners,
    running: () => animations.filter(({ playState }) => playState === 'running').length,
    hide: (hidden) => { page.hidden = hidden; listeners.visibilitychange(); },
    see: (isIntersecting) => sees([{ target: svg, isIntersecting }]),
  };
}

test('news moves, more news lasts longer, and a minute without any leaves nothing running', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: START });
  const figure = { w: 'working', since: String(START) };
  const { motion, animations: [round], running } = pageWith(figure);
  motion.scan();
  assert.equal(running(), 2);
  assert.equal(round.effect.getTiming().iterations, 10);
  t.mock.timers.setTime(START + 20_000);
  figure.since = String(START + 20_000);
  motion.scan();
  assert.equal(round.effect.getTiming().iterations, 14);
  assert.equal(round.currentTime, 20_000);
  t.mock.timers.setTime(START + 90_000);
  motion.scan();
  assert.equal(running(), 0);
});

test('a hidden window and a figure out of sight run nothing, and go on from where the clock is', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: START });
  const { motion, animations: [round], running, hide, see, listeners } = pageWith({ w: 'working', since: String(START) });
  motion.scan();
  hide(true);
  assert.equal(running(), 0);
  t.mock.timers.setTime(START + 10_000);
  hide(false);
  assert.equal(round.currentTime, 10_000);
  see(false);
  assert.equal(running(), 0);
  see(true);
  assert.equal(running(), 1, 'what goes round runs again, and what was done once is over');
  motion.stop();
  assert.deepEqual(listeners, {});
});
