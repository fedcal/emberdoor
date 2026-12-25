/**
 * Looks after the movements of the figures inside `root`, so that only news starts one. The browser starts an animation
 * again whenever a page is drawn again or a stop is released. Here each one is taken to the moment that belongs to its
 * news: it goes on, or it is over. It also waits while nobody sees it, and the sheet goes from one desk to the other.
 *
 * It writes nothing on the figures. Call `scan` after each drawing, `news` when an event of a worker arrives and nothing
 * is drawn again, and `stop` when the page goes away.
 */
const HEARD_MS = 60_000;
/** The time of an event has only seconds, and a page takes a moment to draw it: news so young begins from the start. */
const JUST_NOW_MS = 3000;
/** Less than this is the time between two looks at the clock, and no reason to touch a movement. */
const NEAR_MS = 100;
/** The sheet leaves when the hand has put it down, and each further one, up to nine, a little later. */
const FLIGHT = Object.freeze({ delay: 900, duration: 1500, apart: 250, most: 9 });
const SHEET = Object.freeze({ width: 38, height: 46 });
const OVER = -Infinity;

/** What was seen in each page, by the key of the desk. It outlives a view that is closed and opened again. */
const seenIn = new WeakMap();
const memoryOf = (page) => seenIn.get(page) ?? seenIn.set(page, new Map()).get(page);

/** `gesture` and `loop` are when the movements done once and those that go round began; `heard` is the last news. */
function remembered(known, { pose, move, fresh, since }, now) {
  const begun = now - since < JUST_NOW_MS ? now : since;
  if (!known || pose !== known.pose || (move && move !== known.move)) return { pose, move, heard: since, gesture: begun, loop: begun };
  if (since <= known.heard) return { ...known, move };
  const again = fresh || Boolean(move);
  const silent = known.loop === OVER || since - known.heard > HEARD_MS;
  return { pose, move, heard: since, gesture: again ? begun : known.gesture, loop: again || silent ? begun : known.loop };
}

/** The end of a movement that goes round is 60 seconds after the last news, at the end of a turn. */
function prolong(animation, { heard, loop }) {
  if (heard <= loop || loop === OVER) return;
  const { duration, delay } = animation.effect.getTiming();
  animation.effect.updateTiming({ iterations: Math.ceil((heard - loop - delay) / Number(duration)) + Math.ceil(HEARD_MS / Number(duration)) });
}

/** Takes one movement to the moment that belongs to its news. One with no news is over. */
function place(animation, entry, now) {
  const round = animation.effect.getTiming().iterations > 1;
  if (entry && round) prolong(animation, entry);
  const at = entry ? now - (round ? entry.loop : entry.gesture) : Infinity;
  if (at >= animation.effect.getComputedTiming().endTime) {
    if (animation.playState !== 'finished') animation.finish();
    return;
  }
  if (animation.playState !== 'running' || Math.abs(Number(animation.currentTime) - at) > NEAR_MS) animation.currentTime = at;
  if (animation.playState === 'paused') animation.play();
}

/** The steps of a sheet from one point to another, in an arc. */
function arc([ax, ay], [bx, by]) {
  const lift = Math.min(60, 24 + Math.abs(bx - ax) / 8);
  const at = (x, y, more = '') => `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) ${more}`;
  return [
    { transform: at(ax, ay, 'scale(.6)'), opacity: 0 },
    { transform: at(ax, ay - 14, 'scale(1)'), opacity: 1, offset: 0.14 },
    { transform: at((ax + bx) / 2, (ay + by) / 2 - lift, 'rotate(-5deg)'), opacity: 1, offset: 0.52 },
    { transform: at(bx, by - 8, 'scale(1)'), opacity: 1, offset: 0.88 },
    { transform: at(bx, by, 'scale(.9)'), opacity: 0 },
  ];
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
    return [(left + width / 2 - box.left) / zoom - SHEET.width / 2, (top + height * 0.6 - box.top) / zoom - SHEET.height / 2];
  }));
}

export function figureMotion(root, { still = '[data-motion=none]', moving = '[data-motion=on]' } = {}) {
  const page = root.ownerDocument;
  const view = page.defaultView;
  const memory = memoryOf(page);
  const lessMotion = view.matchMedia('(prefers-reduced-motion:reduce)');
  const figures = new Map();
  const flying = new Map();
  const carried = new WeakSet();
  /** What a person chose for this page counts more than the setting of the computer, and a stop more than all. */
  const isStill = (element) => Boolean(element.closest(still)) || (lessMotion.matches && !element.closest(moving));
  /** Only the movements of style.mjs: a light that fades is not one of them. */
  const movesOf = (svg) => svg.getAnimations({ subtree: true }).filter((animation) => animation instanceof view.CSSAnimation);

  const recall = (key, news) => {
    if (!key || !(news.since > 0)) return null;
    const entry = remembered(memory.get(key), news, Date.now());
    memory.set(key, entry);
    return entry;
  };
  const recallDesk = (svg) => {
    const { w, move = '', new: fresh, since } = svg.closest('.fg').dataset;
    return recall(svg.dataset.key, { pose: w, move, fresh: fresh !== undefined, since: Number(since) });
  };
  /** Whatever was going on is over, until there is other news. */
  const hush = (key) => { if (memory.has(key)) memory.set(key, { ...memory.get(key), gesture: OVER, loop: OVER }); };

  const settle = (svg) => {
    const entry = recallDesk(svg);
    if (figures.get(svg).seen && !page.hidden) for (const animation of movesOf(svg)) place(animation, entry, Date.now());
    else for (const animation of movesOf(svg)) if (animation.playState === 'running') animation.pause();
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
    const entry = recall(keyOf(sheet), { pose: 'sheet', move: '', fresh: true, since: Number(sheet.dataset.since) });
    if (isStill(sheet)) { hush(keyOf(sheet)); return; }
    const delay = FLIGHT.delay + Math.min(FLIGHT.most, Math.max(0, Number(sheet.dataset.wait) || 0)) * FLIGHT.apart;
    const at = entry ? Date.now() - entry.gesture : Infinity;
    const way = at < delay + FLIGHT.duration ? wayOf(sheet, view) : null;
    if (!way) return;
    const flight = sheet.animate(way, { duration: FLIGHT.duration, delay, easing: 'ease-in-out', fill: 'backwards' });
    flight.currentTime = at;
    flight.onfinish = () => flying.delete(sheet);
    flying.set(sheet, flight);
  };
  const land = (sheet) => { flying.get(sheet).cancel(); flying.delete(sheet); hush(keyOf(sheet)); };

  const scan = () => {
    for (const svg of [...figures.keys()]) if (!svg.isConnected) { eye.unobserve(svg); figures.delete(svg); }
    for (const sheet of [...flying.keys()]) if (!sheet.isConnected) flying.delete(sheet);
    for (const svg of root.querySelectorAll('.fg-svg')) if (!figures.has(svg)) { figures.set(svg, { seen: true, still: isStill(svg) }); eye.observe(svg); }
    settleAll();
    for (const sheet of root.querySelectorAll('.fg-sheet')) carry(sheet);
  };
  /** A stop, and its release, end what was going on: neither of the two is news. */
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

  const marks = new view.MutationObserver(stopOrGo);
  marks.observe(root, { attributes: true, subtree: true });
  for (let above = root.parentElement; above; above = above.parentElement) marks.observe(above, { attributes: true });
  lessMotion.addEventListener('change', stopOrGo);
  page.addEventListener('visibilitychange', settleAll);
  root.addEventListener('animationstart', born);

  return Object.freeze({
    scan,
    /** An event of the worker drawn in `figure` arrived now, and its pose is the same. */
    news(figure) {
      for (const svg of figure.querySelectorAll('.fg-svg')) {
        const known = memory.get(svg.dataset.key);
        if (!known || !figures.has(svg) || isStill(svg)) continue;
        const now = Date.now();
        const silent = known.loop === OVER || now - known.heard > HEARD_MS;
        memory.set(svg.dataset.key, { ...known, heard: now, loop: silent ? now : known.loop });
        settle(svg);
      }
    },
    count: () => figures.size,
    stop() {
      eye.disconnect();
      marks.disconnect();
      lessMotion.removeEventListener('change', stopOrGo);
      page.removeEventListener('visibilitychange', settleAll);
      root.removeEventListener('animationstart', born);
      for (const flight of flying.values()) flight.cancel();
      flying.clear();
      figures.clear();
    },
  });
}
