/**
 * Looks after the movements of the figures inside `root`: they wait while nobody sees them, the sheet goes from one
 * desk to the other, and news makes a worker go on for another 60 seconds. It writes nothing on the figures, so a page
 * that is drawn again loses nothing. Call `scan` after each drawing, `news` when an event of that worker arrives, and
 * `stop` when the page goes away.
 */
const HEARD_MS = 60_000;
/** The sheet leaves when the hand has put it down, and each further one a little later. */
const FLIGHT = Object.freeze({ delay: 900, duration: 1500, apart: 250 });
const SHEET = Object.freeze({ width: 38, height: 46 });

const animationsOf = (element) => element.getAnimations({ subtree: true });

/** On the way back the time that passed counts, so whoever is past its 60 seconds stays still. */
function goOn(svg, passed) {
  for (const animation of animationsOf(svg)) {
    if (animation.playState !== 'paused') continue;
    const at = Number(animation.currentTime ?? 0) + passed;
    if (at >= animation.effect.getComputedTiming().endTime) animation.finish();
    else { animation.currentTime = at; animation.play(); }
  }
}

function wait(svg) {
  for (const animation of animationsOf(svg)) if (animation.playState === 'running') animation.pause();
}

/** Another 60 seconds from now, without a jump in the gesture. */
function prolong(animation) {
  const { iterations, duration, delay } = animation.effect.getTiming();
  if (!(iterations > 1)) return;
  const laps = Math.ceil(HEARD_MS / Number(duration));
  if (animation.playState === 'finished') {
    animation.effect.updateTiming({ iterations: laps, delay: Math.max(0, delay) });
    animation.currentTime = Math.max(0, delay);
    animation.play();
  } else animation.effect.updateTiming({ iterations: Math.ceil((Number(animation.currentTime) - delay) / Number(duration)) + laps });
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

export function figureMotion(root, { still = '[data-motion=none]' } = {}) {
  const page = root.ownerDocument;
  const view = page.defaultView;
  const figures = new Map();
  const flown = new WeakSet();
  const isStill = (element) => view.matchMedia('(prefers-reduced-motion:reduce)').matches || Boolean(element.closest(still));

  const settle = (svg) => {
    const { seen, since } = figures.get(svg);
    const shown = seen && !page.hidden;
    if (shown && since !== null) { figures.set(svg, { seen, since: null }); goOn(svg, view.performance.now() - since); }
    if (!shown && since === null) { figures.set(svg, { seen, since: view.performance.now() }); wait(svg); }
  };
  const eye = new view.IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!figures.has(target)) continue;
      figures.set(target, { ...figures.get(target), seen: isIntersecting });
      settle(target);
    }
  }, { rootMargin: '40px' });
  const settleAll = () => { for (const svg of figures.keys()) settle(svg); };
  /** A movement that begins while its figure is not seen waits from the start. */
  const born = ({ target }) => {
    const svg = target.closest?.('.fg-svg');
    if (figures.has(svg) && figures.get(svg).since !== null) wait(svg);
  };
  page.addEventListener('visibilitychange', settleAll);
  root.addEventListener('animationstart', born);

  const carry = (sheet) => {
    if (flown.has(sheet)) return;
    flown.add(sheet);
    if (isStill(sheet)) return;
    const house = sheet.offsetParent ?? sheet.parentElement;
    const box = house.getBoundingClientRect();
    const zoom = box.width / house.offsetWidth || 1;
    const [from, to] = [sheet.dataset.from, sheet.dataset.to].map((key) => house.querySelector(`.fg-svg[data-key="${view.CSS.escape(key)}"]`));
    if (!from || !to) return;
    const middle = (svg) => {
      const place = svg.getBoundingClientRect();
      return [(place.left + place.width / 2 - box.left) / zoom - SHEET.width / 2, (place.top + place.height * 0.6 - box.top) / zoom - SHEET.height / 2];
    };
    sheet.animate(arc(middle(from), middle(to)), { duration: FLIGHT.duration, delay: FLIGHT.delay + Number(sheet.dataset.wait || 0) * FLIGHT.apart, easing: 'ease-in-out', fill: 'backwards' });
  };

  return Object.freeze({
    scan() {
      for (const svg of [...figures.keys()]) if (!svg.isConnected) { eye.unobserve(svg); figures.delete(svg); }
      for (const svg of root.querySelectorAll('.fg-svg')) if (!figures.has(svg)) { figures.set(svg, { seen: true, since: null }); eye.observe(svg); }
      for (const sheet of root.querySelectorAll('.fg-sheet')) carry(sheet);
    },
    news(figure) { for (const animation of animationsOf(figure)) prolong(animation); },
    count: () => figures.size,
    stop() {
      eye.disconnect();
      page.removeEventListener('visibilitychange', settleAll);
      root.removeEventListener('animationstart', born);
      figures.clear();
    },
  });
}
