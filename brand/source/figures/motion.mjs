/**
 * Looks after the movements of the figures inside `root`, so that only news starts one. The browser starts an animation
 * again whenever a page is drawn again. Here each one is taken to the moment that belongs to its news: what is done once
 * goes on, or is over; what goes round goes on for as long as the state lasts, also after a stop is released, and ends
 * with its turn a minute after the last news. It waits while nobody sees it, and the sheet goes from one desk to the
 * other. No timer and no frame loop: the end of a movement is told to the browser.
 *
 * The one thing it writes on a figure is `will-change`, only while something on it runs: a layer of its own spares the
 * graphics process much work, and a still figure or one out of sight keeps none. Call `scan` after each drawing and `stop` when the page goes away.
 */
import { playStyle } from './work.mjs';

/** A worker is heard for this long after its last news. */
const HEARD_MS = 60_000;
/** The time of an event has only seconds, and a page takes a moment to draw it: news so young begins from the start. */
const JUST_NOW_MS = 3000;
/** Less than this is the time between two looks at the clock, and no reason to touch a movement. */
const NEAR_MS = 100;
/** What goes round begins when what is done once is over. `sit` counts for whoever arrives. */
const LEAD_MS = Object.freeze({ sit: 1950, working: 900, asking: 1100, waiting: 1400, delivered: 3300, resting: 4700, stopped: 2000 });
/** Those who were at work already do not move as one: each of the ten turns is so much further. */
const APART_MS = 1370;
/** The sheet leaves when the hand has put it down, and each further one, up to nine, a little later. */
const FLIGHT = Object.freeze({ delay: 1500, duration: 1500, apart: 250, most: 9 });
const SHEET = Object.freeze({ width: 38, height: 46 });
const OVER = -Infinity;

/** What was seen in each page, by the key of the desk. It outlives a view that is closed and opened again. */
const seenIn = new WeakMap();
const memoryOf = (page) => seenIn.get(page) ?? seenIn.set(page, { desks: new Map(), plays: new Set() }).get(page);

/** `gesture` and `loop` are when the movements done once and those that go round began; `heard` is the last news. */
function remembered(known, { pose, move, fresh, since, turn }, now) {
  const isNew = !known || pose !== known.pose || (move && move !== known.move);
  if (!isNew && since <= known.heard) return { ...known, move };
  const begun = now - since < JUST_NOW_MS ? now : since;
  const again = isNew || fresh || Boolean(move);
  const loop = move || fresh ? begun + (LEAD_MS[move || pose] ?? 0) : begun - turn * APART_MS;
  return { pose, move, heard: since, gesture: again ? begun : known.gesture, loop: isNew || fresh ? loop : known.loop };
}

/** The turns of a movement that goes round, the last of them the one that runs a minute after the last news. */
export function turnsUntil({ heard, loop }, { duration, delay = 0 }) {
  return Math.max(0, Math.ceil((heard + HEARD_MS - loop - delay) / duration));
}

/** The movements that go round: after the first look their end is no longer endless. */
const rounds = new WeakSet();

/** Takes one movement to the moment that belongs to its news. */
function place(animation, entry, now) {
  if (!entry) { animation.cancel(); return; }
  const timing = animation.effect.getTiming();
  if (timing.iterations === Infinity) rounds.add(animation);
  const round = rounds.has(animation);
  if (round) animation.effect.updateTiming({ iterations: turnsUntil(entry, timing) });
  const at = now - (round ? entry.loop : entry.gesture);
  if (at >= animation.effect.getComputedTiming().endTime) {
    if (animation.playState !== 'finished') animation.finish();
    return;
  }
  if (animation.playState !== 'running' || Math.abs(Number(animation.currentTime) - at) > NEAR_MS) animation.currentTime = at;
  if (animation.playState === 'paused') animation.play();
}

/** The steps of a sheet from one point to another: [how far, how high, how it is turned, size, moment]. It goes over the heads, and down at the end. */
const AIR = [[0, 0, 0, 0.7, 0], [0.02, 0.1, -9, 1, 0.12], [0.12, 0.55, -14, 1.05, 0.24], [0.36, 0.95, -6, 1.08, 0.4], [0.66, 1.05, 6, 1.08, 0.57], [0.9, 0.88, 12, 1.04, 0.73], [1, 0.12, 2, 1, 0.9], [1, 0, 0, 0.8, 1]];
function arc([ax, ay], [bx, by]) {
  const high = 84 + Math.min(20, Math.abs(bx - ax) / 20);
  const side = Math.sign(bx - ax) || 1;
  return AIR.map(([share, up, turn, size, offset]) => ({ transform: `translate(${(ax + (bx - ax) * share).toFixed(1)}px,${(ay + (by - ay) * share - high * up).toFixed(1)}px) rotate(${turn * side}deg) scale(${size})`, opacity: offset % 1 ? 1 : 0, offset }));
}

/** The way from one desk to the other in the house of the sheet, or null when one of the two is not there. */
function wayOf(sheet, view) {
  const house = sheet.offsetParent ?? sheet.parentElement;
  const box = house.getBoundingClientRect();
  const zoom = box.width / house.offsetWidth || 1;
  const desks = [sheet.dataset.from, sheet.dataset.to].map((key) => house.querySelector(`.fg-svg[data-key="${view.CSS.escape(key)}"]`));
  if (!desks.every(Boolean)) return null;
  return arc(...desks.map((svg) => {
    const { left, top, width, height } = svg.getBoundingClientRect();
    return [(left + width * 0.78 - box.left) / zoom - SHEET.width / 2, (top + height * 0.6 - box.top) / zoom - SHEET.height / 2];
  }));
}

export function figureMotion(root, { still = '[data-motion=none]', moving = '[data-motion=on]' } = {}) {
  const page = root.ownerDocument;
  const view = page.defaultView;
  const { desks: memory, plays } = memoryOf(page);
  const lessMotion = view.matchMedia('(prefers-reduced-motion:reduce)');
  const figures = new Map();
  const flying = new Map();
  const carried = new WeakSet();
  /** What a person chose for this page counts more than the setting of the computer, and a stop more than all. */
  const isStill = (element) => Boolean(element.closest(still)) || (lessMotion.matches && !element.closest(moving));
  /** Only the movements of style.mjs and work.mjs: a light that fades is not one of them. */
  const movesOf = (svg) => svg.getAnimations({ subtree: true }).filter((animation) => animation instanceof view.CSSAnimation);

  /** The work of a trade is written when somebody of that trade is first seen at it. */
  const learn = (svgs) => {
    const names = [...new Set(svgs.map((svg) => svg.classList[2]))].filter((name) => name && !plays.has(name));
    if (names.length === 0) return;
    for (const name of names) plays.add(name);
    const sheet = new view.CSSStyleSheet();
    sheet.replaceSync(names.map(playStyle).join('\n'));
    page.adoptedStyleSheets = [...page.adoptedStyleSheets, sheet];
  };

  const recall = (key, news) => {
    if (!key || !(news.since > 0)) return null;
    const entry = remembered(memory.get(key), news, Date.now());
    memory.set(key, entry);
    return entry;
  };
  const recallDesk = (svg) => {
    const { w, move = '', new: fresh, since } = svg.closest('.fg').dataset;
    return recall(svg.dataset.key, { pose: w, move, fresh: fresh !== undefined, since: Number(since), turn: Number(svg.classList[1].slice(1)) });
  };
  /** What was done once is over, until there is other news. */
  const hush = (key) => { if (memory.has(key)) memory.set(key, { ...memory.get(key), gesture: OVER }); };

  /** A layer of its own for a drawing on which something runs, and none otherwise. */
  const lift = (svg) => {
    const layer = movesOf(svg).some((animation) => animation.playState === 'running') ? 'transform' : '';
    if ((svg.style.willChange ?? '') !== layer) svg.style.willChange = layer;
  };

  const settle = (svg) => {
    const entry = recallDesk(svg);
    if (figures.get(svg).seen && !page.hidden) for (const animation of movesOf(svg)) place(animation, entry, Date.now());
    else for (const animation of movesOf(svg)) if (animation.playState === 'running') animation.pause();
    lift(svg);
  };
  const settleAll = () => { for (const svg of figures.keys()) settle(svg); };
  const eye = new view.IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!figures.has(target)) continue;
      figures.set(target, { ...figures.get(target), seen: isIntersecting });
      settle(target);
    }
  }, { rootMargin: '40px' });

  const keyOf = (sheet) => `${sheet.dataset.from}\n${sheet.dataset.to}`;
  const carry = (sheet) => {
    if (carried.has(sheet)) return;
    carried.add(sheet);
    const entry = recall(keyOf(sheet), { pose: 'sheet', move: '', fresh: true, since: Number(sheet.dataset.since), turn: 0 });
    if (isStill(sheet)) { hush(keyOf(sheet)); return; }
    const delay = FLIGHT.delay + Math.min(FLIGHT.most, Math.max(0, Number(sheet.dataset.wait) || 0)) * FLIGHT.apart;
    const at = entry ? Date.now() - entry.gesture : Infinity;
    const way = at < delay + FLIGHT.duration ? wayOf(sheet, view) : null;
    if (!way) return;
    const flight = sheet.animate(way, { duration: FLIGHT.duration, delay, fill: 'backwards' });
    flight.currentTime = at;
    flight.onfinish = () => flying.delete(sheet);
    flying.set(sheet, flight);
  };
  const land = (sheet) => { flying.get(sheet).cancel(); flying.delete(sheet); hush(keyOf(sheet)); };

  const scan = () => {
    for (const svg of [...figures.keys()]) if (!svg.isConnected) { eye.unobserve(svg); figures.delete(svg); }
    for (const sheet of [...flying.keys()]) if (!sheet.isConnected) flying.delete(sheet);
    const all = [...root.querySelectorAll('.fg-svg')];
    learn(all);
    for (const svg of all) if (!figures.has(svg)) { figures.set(svg, { seen: true, still: isStill(svg) }); eye.observe(svg); }
    settleAll();
    for (const sheet of root.querySelectorAll('.fg-sheet')) carry(sheet);
  };
  /** A stop ends what was done once, and its release does not begin it again: neither of the two is news. */
  const stopOrGo = () => {
    for (const sheet of [...flying.keys()]) if (isStill(sheet)) land(sheet);
    for (const [svg, was] of figures) {
      const now = isStill(svg);
      if (now === was.still) continue;
      figures.set(svg, { ...was, still: now });
      recallDesk(svg);
      hush(svg.dataset.key);
      settle(svg);
    }
  };
  /** A page that was drawn again and did not say so. */
  const born = ({ target }) => {
    const svg = target.closest?.('.fg-svg');
    if (svg && figures.has(svg)) settle(svg);
    else if (svg) scan();
  };

  /** One movement is over or taken away: it may have been the last on its figure. */
  const over = ({ target }) => {
    const svg = target.closest?.('.fg-svg');
    if (svg && figures.has(svg)) lift(svg);
  };
  const ENDS = ['animationend', 'animationcancel'];

  const marks = new view.MutationObserver(stopOrGo);
  marks.observe(root, { attributes: true, subtree: true });
  for (let above = root.parentElement; above; above = above.parentElement) marks.observe(above, { attributes: true });
  lessMotion.addEventListener('change', stopOrGo);
  page.addEventListener('visibilitychange', settleAll);
  root.addEventListener('animationstart', born);
  for (const name of ENDS) root.addEventListener(name, over);

  return Object.freeze({
    scan,
    count: () => figures.size,
    stop() {
      eye.disconnect();
      marks.disconnect();
      lessMotion.removeEventListener('change', stopOrGo);
      page.removeEventListener('visibilitychange', settleAll);
      root.removeEventListener('animationstart', born);
      for (const name of ENDS) root.removeEventListener(name, over);
      for (const svg of figures.keys()) svg.style.willChange = '';
      for (const flight of flying.values()) flight.cancel();
      flying.clear();
      figures.clear();
    },
  });
}
