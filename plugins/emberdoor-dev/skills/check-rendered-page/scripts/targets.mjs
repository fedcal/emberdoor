// Emberdoor: the size of everything a person presses, and the exceptions of WCAG 2.2 SC 2.5.8. Apache-2.0.
//
// `readTargets` is sent to the page as its own source text, with `nameOf` beside it:
// it may use nothing else outside itself. The judging below it is pure, so that it is tested with no browser.

import { nameOf } from './collect.mjs';

export const MIN_TARGET = 24; // SC 2.5.8, level AA
export const GOOD_TARGET = 44; // SC 2.5.5, level AAA: advice

export const TARGETS = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="link"], [role="menuitem"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"], [role="combobox"], [role="option"]';

/** One row for each target of the page, in the order of `querySelectorAll(selector)`; null for one that is not shown. */
export function readTargets({ selector, min, allow = [] }) {
  // A browser lays out in fractions: 23.98 is a 24 px target. One decimal is what the report prints, so it is what is judged.
  const near = (n) => Math.round(n * 10) / 10;
  const place = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + window.scrollX, y: r.top + window.scrollY, w: near(r.width), h: near(r.height) }; };
  const all = [...document.querySelectorAll(selector)].map((el) => ({ el, ...place(el) }));
  const shown = all.filter((t) => t.w > 0 && t.h > 0 && getComputedStyle(t.el).visibility === 'visible');
  const small = (t) => t.w < min || t.h < min;
  // Spacing: a circle on the middle of a small target meets no other target and no other such circle.
  const gap = (t, o) => {
    const [cx, cy] = [t.x + t.w / 2, t.y + t.h / 2];
    if (small(o) && Math.hypot(cx - (o.x + o.w / 2), cy - (o.y + o.h / 2)) < min) return false;
    return Math.hypot(Math.max(o.x - cx, 0, cx - o.x - o.w), Math.max(o.y - cy, 0, cy - o.y - o.h)) >= min / 2;
  };
  const spaced = (t) => shown.every((o) => o === t || o.el.contains(t.el) || t.el.contains(o.el) || gap(t, o));
  /**
   * Laid out as text (`display: inline`, so the line gives its height) in a block with letters that belong to no target.
   * An icon button or a checkbox beside words has a size of its own, and is not excused by the words.
   */
  const inSentence = ({ el }) => {
    if (getComputedStyle(el).display !== 'inline' || /^(input|select|textarea|button)$/.test(el.localName)) return false;
    let block = el.parentElement;
    while (block && getComputedStyle(block).display === 'inline') block = block.parentElement;
    if (!block) return false;
    const walk = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) if (/\p{L}{2}/u.test(n.textContent) && !n.parentElement.closest(selector) && (n.parentElement === block || getComputedStyle(n.parentElement).display === 'inline')) return true;
    return false;
  };
  /** A box the browser draws, at the size the browser gives it when the page says nothing. */
  const untouched = ({ el, w, h }) => {
    if (el.localName !== 'input' || !/^(checkbox|radio|range|color)$/.test(el.type) || getComputedStyle(el).appearance === 'none') return false;
    const plain = document.createElement('input');
    plain.type = el.type;
    plain.style.cssText = 'all: revert !important; position: absolute !important; left: -9999px !important';
    document.body.append(plain);
    const p = place(plain);
    plain.remove();
    return p.w === w && p.h === h;
  };
  const label = ({ el }) => Math.max(0, ...[...(el.labels ?? [])].map((l) => { const p = place(l); return Math.min(p.w, p.h); }));
  const claimed = (el) => allow.find((a) => { try { return el.closest(a.selector); } catch { return false; } });
  return all.map((t) => {
    if (!shown.includes(t)) return null;
    const row = { w: t.w, h: t.h, tag: t.el.localName, disabled: t.el.matches(':disabled') };
    if (t.w >= 44 && t.h >= 44) return row;
    const a = claimed(t.el);
    return {
      ...row, el: nameOf(t.el), text: (t.el.innerText || t.el.getAttribute('aria-label') || t.el.getAttribute('placeholder') || '').slice(0, 80), allowed: a ? `--allow '${a.selector}=${a.reason}'` : null,
      ...(small(t) ? { spaced: spaced(t), inline: inSentence(t), untouched: untouched(t), label: label(t) } : {}),
    };
  });
}

/** Why a small target is not a finding, in the words of the criterion; null when it is one. */
export function exceptionOf(t) {
  if (t.allowed) return `claimed: ${t.allowed}`;
  if (t.inline) return 'inline: it is in a sentence';
  if (t.spaced) return 'spacing: a circle of 24 px on it meets no other target';
  if (t.label >= MIN_TARGET) return 'equivalent: its label is a target that is large enough';
  if (t.untouched) return 'user agent control: the browser gives this size and the page does not change it';
  return null;
}

/** `{ measured, findings, excused, advice }` for the targets of one width. */
export function judgeTargets(rows, clean) {
  const live = rows.filter((t) => t && !t.disabled);
  const size = (t) => `${t.w} x ${t.h} CSS px`;
  const about = (t) => ({ kind: 'target-size', element: clean(t.el, 160) });
  const small = live.filter((t) => t.w < MIN_TARGET || t.h < MIN_TARGET);
  const good = live.filter((t) => (t.w < GOOD_TARGET || t.h < GOOD_TARGET) && !small.includes(t));
  const lowest = good.toSorted((a, b) => Math.min(a.w, a.h) - Math.min(b.w, b.h))[0];
  return {
    measured: live.length,
    findings: small.filter((t) => !exceptionOf(t)).map((t) => ({ ...about(t), detail: `${JSON.stringify(clean(t.text, 60))} is ${size(t)}, under ${MIN_TARGET} x ${MIN_TARGET} with another target too close [WCAG 2.2 SC 2.5.8 (AA)]` })),
    excused: small.filter(exceptionOf).map((t) => ({ ...about(t), excuse: `${size(t)}; ${exceptionOf(t)}` })),
    advice: lowest ? [`advice: ${good.length} target(s) of 24 px or more are under ${GOOD_TARGET} x ${GOOD_TARGET}, the size of SC 2.5.5 (AAA); the smallest is ${clean(lowest.el, 160)}, ${size(lowest)}`] : [],
  };
}
