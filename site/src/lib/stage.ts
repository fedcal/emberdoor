import { onMotion, still } from './look';

// Moves the work through the picture of the home page (components/Stage.astro). It runs only while the
// picture is on screen and the tab is open, stops with its own button, and does not start by itself when
// less motion was asked. The picture is complete without it.
const STEP = 3400;
const IN = 0.36; // the work reaches the threshold
const OUT = 0.56; // it leaves again, checked

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const share = (t: number, a: number, b: number) => ease(Math.min(1, Math.max(0, (t - a) / (b - a))));

export function stage(root: HTMLElement) {
  const work = root.querySelector<SVGCircleElement>('.work');
  const ways = [...root.querySelectorAll<SVGGElement>('.way')];
  const steps = [...root.querySelectorAll<HTMLElement>('.stage__sill li')];
  const bar = root.querySelector<HTMLElement>('.stage__do');
  const play = bar?.querySelector<HTMLButtonElement>('[data-do=play]');
  if (!work || !bar || !play || ways.length === 0) return;

  const ends = steps.map((li) => [...li.querySelectorAll('b')].map((b) => root.querySelector(`[data-department="${b.textContent}"]`)));
  let now = 0;
  let spent = 0;
  let last = 0;
  let frame = 0;
  let wanted = !still();
  let seen = false;

  const draw = (t: number) => {
    const [inward, outward] = ways[now].querySelectorAll('path');
    const a = share(t, 0, IN);
    const b = share(t, OUT, 0.92);
    const path = t < OUT ? inward : outward;
    const p = path.getPointAtLength(path.getTotalLength() * (t < OUT ? a : b));
    work.setAttribute('cx', String(p.x));
    work.setAttribute('cy', String(p.y));
    inward.style.strokeDashoffset = String(1 - a);
    outward.style.strokeDashoffset = String(1 - b);
    root.dataset.phase = t < IN ? 'in' : t < OUT ? 'check' : 'out';
    ends[now][0]?.classList.toggle('is-at', t < OUT);
    ends[now][1]?.classList.toggle('is-at', t > 0.86);
  };

  const show = (i: number) => {
    ends[now].forEach((e) => e?.classList.remove('is-at'));
    now = i % steps.length;
    spent = 0;
    steps.forEach((li, n) => li.classList.toggle('is-now', n === now));
    ways.forEach((w, n) => w.classList.toggle('is-now', n === now));
    draw(wanted ? 0 : 1);
  };

  const tick = (time: number) => {
    spent += Math.min(64, time - last);
    last = time;
    if (spent >= STEP) show(now + 1);
    else draw(spent / STEP);
    frame = requestAnimationFrame(tick);
  };

  const sync = () => {
    const run = wanted && seen && !document.hidden;
    root.toggleAttribute('data-running', wanted);
    play.textContent = (wanted ? play.dataset.pause : play.dataset.play) ?? '';
    if (run && !frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    } else if (!run && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  };

  play.addEventListener('click', () => {
    wanted = !wanted;
    if (wanted && spent === 0) show(now);
    sync();
  });
  bar.querySelector('[data-do=next]')?.addEventListener('click', () => show(now + 1));
  document.addEventListener('visibilitychange', sync);
  onMotion((moves) => {
    wanted = moves;
    sync();
  });
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    sync();
  }, { threshold: 0.2 }).observe(root);

  bar.hidden = false;
  root.dataset.live = '';
  show(0);
  sync();
}
