// Emberdoor: what a page declares that moves, part of the paint budget of measure-blur.mjs.
// Apache-2.0. Node >= 22, standard library only.
//
// Nothing here is a frame rate. It reads what is declared and computed as the page opens, and keyframes and rules
// from the stylesheets, so the same page gives the same answer. The page is opened twice, once with reduced motion.
//
// transform and opacity are what web.dev says to animate (https://web.dev/articles/animations-guide); translate,
// rotate and scale are the same transforms written one by one. Everything else needs layout or paint. No source gives
// a number of animations, an area or an endless one: every limit is the project's.

import { visit } from '../../check-rendered-page/scripts/page.mjs';
import { flat } from '../../../lib/printable.mjs';

export const MOTION_KEYS = ['layoutOrPaint', 'running', 'animatedShare', 'endless', 'notStoppedByReducedMotion'];
/** Lines of each kind that are printed; the report of --json holds all of them. */
const PRINTED = 50;
/** Waits between the pictures of the window, in milliseconds: none is a usual period of a timer, nor a part of one. */
const PICTURES_MS = [113, 173, 293, 367, 531];
/** Changes of the page that are waited for, each with one more picture, and for how long each is waited for. */
const CHANGES = 6;
const CHANGE_MS = 1300;
/** How long the page is left alone before it is read, so that a script that moves things by timer shows itself. */
const WATCHED_MS = 1500;
const DRIVEN = 'data-emberdoor-animated';

/**
 * Runs in the page before its own scripts. Marks what `element.animate` moves, and notices a script that moves things
 * itself: the style of one element rewritten 3 times, or a frame asked for 10 times. Both numbers are Emberdoor's own.
 */
function watchScripts(attribute) {
  const seen = { frames: 0, writes: new Map() };
  const frame = window.requestAnimationFrame;
  window.requestAnimationFrame = function requestAnimationFrame(callback) { seen.frames += 1; return frame.call(window, callback); };
  const animate = Element.prototype.animate;
  Element.prototype.animate = function patched(keyframes, options) {
    const animation = animate.call(this, keyframes, options);
    try {
      const timing = animation.effect.getTiming();
      const properties = [...new Set(animation.effect.getKeyframes().flatMap((k) => Object.keys(k)))].filter((k) => !['offset', 'computedOffset', 'easing', 'composite'].includes(k));
      const list = JSON.parse(this.getAttribute(attribute) || '[]');
      if (timing.duration > 1) this.setAttribute(attribute, JSON.stringify([...list, { properties, endless: timing.iterations === Infinity }]));
    } catch { /* an animation that cannot be described is left to the browser */ }
    return animation;
  };
  new MutationObserver((records) => {
    for (const r of records) seen.writes.set(r.target, (seen.writes.get(r.target) ?? 0) + 1);
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ['style', 'transform', 'd', 'x', 'y', 'cx', 'cy', 'r', 'width', 'height'] });
  Object.defineProperty(window, '__emberdoorScripts', { value: () => ({ frames: seen.frames, rewritten: Math.max(0, ...seen.writes.values()) }) });
}

/** Runs in the page, and ends its animations: the area is that of each box at rest, whatever moment it was read at. */
export function readMotion({ attribute }) {
  const STILL = /^(color|background(-color)?|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?-color|border-color|border(-(top|right|bottom|left))?(-(width|style))?|border-image[\w-]*|outline(-(color|style|width|offset))?|(backdrop-)?filter|backdropFilter|outline-color|fill|stroke|opacity|box-shadow|boxShadow|backgroundColor|borderColor|outlineColor|visibility|none|text-decoration-color)$/;
  const COMPOSITED = /^(transform|translate|rotate|scale|opacity)$/;
  const kebab = (p) => p.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  const costly = (properties) => properties.map(kebab).filter((p) => !COMPOSITED.test(p));
  const moves = (properties) => properties.map(kebab).some((p) => !STILL.test(p));
  const name = (el, pseudo = '') => `${el.localName}${el.id ? `#${el.id}` : ''}${[...el.classList].slice(0, 3).map((c) => `.${c}`).join('')}${pseudo}`;
  const list = (value) => value.split(/,(?![^(]*\))/).map((v) => v.trim());
  const seconds = (value) => (value.endsWith('ms') ? parseFloat(value) / 1000 : parseFloat(value));
  const out = { costly: new Map(), running: 0, endless: 0, area: 0, window: innerWidth * innerHeight, moving: [], unread: new Set(), states: new Set() };
  const cost = (key, properties, where) => { const bad = costly(properties); if (bad.length && !out.costly.has(key)) out.costly.set(key, `${key}: ${bad.slice(0, 4).join(', ')}${bad.length > 4 ? ` and ${bad.length - 4} more` : ''} (${where})`); };
  const areaOf = (el) => { const r = el.getBoundingClientRect(); return Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)); };

  // The document, its open shadow roots and the frames of the same origin.
  const roots = [];
  const elements = [];
  const walk = (root) => {
    roots.push(root);
    for (const el of root.querySelectorAll('*')) {
      elements.push(el);
      if (el.shadowRoot) walk(el.shadowRoot);
      if (el.localName === 'iframe' || el.localName === 'frame') {
        let inner = null;
        try { inner = el.contentDocument; } catch { /* another origin */ }
        const src = el.getAttribute('src');
        if (inner && !(inner.location.href === 'about:blank' && src && src !== 'about:blank')) walk(inner);
        else out.unread.add(`a frame that cannot be entered (another origin, or a sandbox): ${(el.getAttribute('src') || 'no address').slice(0, 80)}`);
      } else if (el.localName === 'object' || el.localName === 'embed') out.unread.add(`what an ${el.localName} element shows`);
      else if (el.localName === 'canvas') out.unread.add(`canvas ${name(el)}: what is drawn on it`);
      else if (['animate', 'animatetransform', 'animatemotion', 'set'].includes(el.localName.toLowerCase()) && el.namespaceURI === 'http://www.w3.org/2000/svg') out.unread.add(`SVG animation <${el.localName}>`);
      else if (el.localName === 'marquee') out.unread.add('a marquee element');
      else if (el.localName === 'video' && el.autoplay) out.unread.add(`a video that plays by itself: ${name(el)}`);
      else if (el.localName === 'img' && /\.(gif|apng)([?#]|$)|^data:image\/(gif|apng)/i.test(el.currentSrc)) out.unread.add(`an image that may be animated: ${el.currentSrc.slice(0, 80)}`);
    }
  };
  walk(document);

  // A pseudo-element has no box to ask for: its computed width and height, or the box of its element at most.
  const areaOfPart = (el, s, pseudo) => {
    const [w, h] = [parseFloat(s.width), parseFloat(s.height)];
    return pseudo && s.width.endsWith('px') && s.height.endsWith('px') ? Math.min(w, innerWidth) * Math.min(h, innerHeight) : areaOf(el);
  };

  // `background: #fff` is read as every part of the shorthand, those it does not say with their initial value. A
  // keyframe that has all of them was written as the shorthand; one part written alone is taken as said.
  const UNSAID = { 'background-image': 'none', 'background-position-x': '0%', 'background-position-y': '0%', 'background-size': 'auto', 'background-repeat': 'repeat', 'background-attachment': 'scroll', 'background-origin': 'padding-box', 'background-clip': 'border-box' };
  const said = (style) => {
    const whole = Object.keys(UNSAID).every((p) => [...style].includes(p));
    return [...style].filter((p) => !(whole && style.getPropertyValue(p) === UNSAID[p]));
  };

  // Keyframes and rules of the stylesheets.
  const keyframes = new Map();
  const rules = [];
  const readRules = (list_, root) => {
    for (const rule of list_) {
      if (rule.constructor.name === 'CSSKeyframesRule') keyframes.set(rule.name, [...new Set([...rule.cssRules].flatMap((k) => said(k.style)))].filter((p) => !/^animation-/.test(p)));
      else if (rule.constructor.name === 'CSSImportRule') readSheet(rule.styleSheet, root);
      else {
        if (rule.media && !matchMedia(rule.media.mediaText).matches) continue;
        if (rule.selectorText && rule.style) rules.push({ rule, root });
        if (rule.cssRules) readRules(rule.cssRules, root);
      }
    }
  };
  const readSheet = (sheet, root) => {
    let inner;
    try { inner = sheet.cssRules; } catch { out.unread.add(`a stylesheet of another origin: ${String(sheet.href).slice(0, 80)}`); return; }
    if (!sheet.disabled && matchMedia(sheet.media.mediaText || 'all').matches) readRules(inner, root);
  };
  for (const root of roots) for (const sheet of [...root.styleSheets, ...(root.adoptedStyleSheets ?? [])]) readSheet(sheet, root);

  const animation = (names, endless, where) => {
    if (!keyframes.has(names)) { out.unread.add(`the keyframes of "${names}" (${where})`); return false; }
    const properties = keyframes.get(names);
    cost(`animation "${names}"`, properties, where);
    if (endless) out.endless += 1;
    return moves(properties);
  };

  // Every box is measured at rest: one that is turning or growing would give another area at every reading.
  for (const root of roots) {
    for (const a of root.getAnimations?.() ?? []) {
      // `element.animate` leaves a note on its element. One with no note was made another way, or the note was removed.
      const target = a.effect?.target;
      if (a.constructor.name === 'Animation' && !target?.hasAttribute(attribute)) out.unread.add(`an animation that a script made, on ${target ? name(target) : 'no element'}`);
      a.cancel();
    }
  }

  // What is applied to the elements now, with their ::before and ::after.
  for (const el of elements) {
    for (const pseudo of ['', '::before', '::after']) {
      const s = getComputedStyle(el, pseudo || null);
      if (pseudo && (s.content === 'none' || s.content === 'normal')) continue;
      // What is hidden can be shown: what it moves is judged, and nothing of it runs now.
      const hidden = s.display === 'none' || !el.checkVisibility();
      const where = `${name(el, pseudo)}${hidden ? ', hidden' : ''}`;
      const durations = list(s.animationDuration);
      const counts = list(s.animationIterationCount);
      const states = list(s.animationPlayState);
      list(s.animationName).forEach((n, i) => {
        const timelines = list(s.animationTimeline || 'auto');
        const scrolls = timelines[i % timelines.length] !== 'auto';
        if (n === 'none' || (!scrolls && !(seconds(durations[i % durations.length]) > 0.001)) || parseFloat(counts[i % counts.length]) === 0 || states[i % states.length] === 'paused') return;
        const runs = !hidden && !scrolls;
        if (scrolls) out.unread.add(`how much moves as "${n}" follows the scroll (${where})`);
        if (runs) { out.running += 1; out.area += areaOfPart(el, s, pseudo); }
        if (animation(n, runs && counts[i % counts.length] === 'infinite', where)) out.moving.push(`${where}: animation "${n}"`);
      });
      const times = list(s.transitionDuration);
      const properties = list(s.transitionProperty).filter((p, i) => p !== 'none' && seconds(times[i % times.length]) > 0.001);
      if (properties.length) {
        cost(`transition of ${properties.join(', ')}`, properties, where);
        if (moves(properties)) out.moving.push(`${where}: transition of ${properties.join(', ')}`);
      }
    }
    if (el.hasAttribute(attribute)) {
      let driven = [];
      try { driven = JSON.parse(el.getAttribute(attribute)); } catch { out.unread.add(`the script animation of ${name(el)}`); }
      for (const d of driven) {
        out.running += 1;
        out.area += areaOf(el);
        if (d.endless) out.endless += 1;
        cost(`script animation of ${d.properties.join(', ')}`, d.properties, name(el));
        // Under reduced motion a script is expected not to start it: whatever it starts then is not stopped.
        if (moves(d.properties)) out.moving.push(`${name(el)}: script animation of ${d.properties.join(', ')}`);
      }
    }
  }

  // Rules for a state that no element is in: their properties are judged, their count and area cannot be.
  for (const { rule, root } of rules) {
    const s = rule.style;
    let inUse = true;
    // querySelector finds no pseudo-element, so ::before and ::after are asked for by their element.
    try { inUse = root.querySelector(rule.selectorText.replace(/::(before|after)/g, '').replace(/(^|[\s,>+~])(?=\s*(,|$))/g, '$1*')) !== null; } catch { /* a selector this cannot ask about */ }
    if (inUse) continue;
    const where = `${rule.selectorText}, not on the page now`;
    const names = list(s.animationName || '').filter((n) => n && n !== 'none' && n !== 'initial');
    for (const n of names) {
      if (!keyframes.has(n)) { out.unread.add(`the keyframes of "${n}" (${where})`); continue; }
      cost(`animation "${n}"`, keyframes.get(n), where);
      if (moves(keyframes.get(n))) out.states.add(rule.selectorText);
    }
    const times = list(s.transitionDuration || '');
    const properties = list(s.transitionProperty || '').filter((p, i) => p && p !== 'none' && p !== 'initial' && seconds(times[i % times.length]) > 0.001);
    if (properties.length) {
      cost(`transition of ${properties.join(', ')}`, properties, where);
      if (moves(properties)) out.states.add(rule.selectorText);
    }
    if (/(^|;)\s*(-webkit-)?(animation|transition)[\w-]*\s*:[^;]*var\(/.test(s.cssText)) out.unread.add(`a movement written with a variable (${where})`);
  }

  // A rule for everything that ends all movement also ends that of the states.
  const stopsAll = rules.some(({ rule }) => /(^|,)\s*\*\s*(,|$)/.test(rule.selectorText) && ['animation-name', 'animation-duration'].some((p) => rule.style.getPropertyPriority(p) === 'important') && rule.style.getPropertyPriority('transition-duration') + rule.style.getPropertyPriority('transition-property') !== '');

  return { layoutOrPaint: [...out.costly.values()], running: out.running, endless: out.endless, animatedShare: out.area / out.window, moving: out.moving, states: stopsAll ? [] : [...out.states], unread: [...out.unread] };
}

/** Runs in the main world: what the watchers of the page and of its frames of the same origin have seen. */
function askScripts(top) {
  const ask = (w) => {
    let seen = null;
    let inner = [];
    try { seen = w.__emberdoorScripts?.(); inner = Array.from(w.frames, ask); } catch { return { frames: 0, rewritten: 0 }; } // another origin is named as a frame
    return seen && [seen, ...inner].reduce((a, b) => b && { frames: Math.max(a.frames, b.frames), rewritten: Math.max(a.rewritten, b.rewritten) }, seen);
  };
  return ask(top);
}

/** Runs in the page: a sheet made by script is not stopped by the page's own policy, and the selector outranks its rules. */
function hideCaret(w) {
  try {
    const sheet = new w.CSSStyleSheet();
    sheet.replaceSync(':is(*, #a#a#a){caret-color:transparent!important;transition:none!important}');
    w.document.adoptedStyleSheets = [...w.document.adoptedStyleSheets, sheet];
  } catch { return; }
  for (let i = 0; i < w.length; i += 1) hideCaret(w[i]);
}

/**
 * Runs in the page: waits for the next change of an element that is in the window, or that has no box now, in the
 * document, its open shadow roots and its frames of the same origin, and then for that change to be drawn.
 */
function nextChange({ ms }) {
  return new Promise((done) => {
    const observers = [];
    const end = (changed) => { for (const o of observers.splice(0)) o.disconnect(); done({ changed }); };
    const near = (node) => {
      const el = node.nodeType === 1 ? node : node.parentElement;
      if (!el) return true;
      const r = el.getBoundingClientRect();
      return !(r.width || r.height) || (r.bottom > 0 && r.right > 0 && r.top < el.ownerDocument.defaultView.innerHeight && r.left < el.ownerDocument.defaultView.innerWidth);
    };
    const watch = (root) => {
      const observer = new MutationObserver((records) => {
        if (!records.some((r) => near(r.target))) return;
        for (const o of observers.splice(0)) o.disconnect();
        requestAnimationFrame(() => requestAnimationFrame(() => done({ changed: true })));
      });
      observer.observe(root, { subtree: true, attributes: true, childList: true, characterData: true });
      observers.push(observer);
      for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) watch(el.shadowRoot);
        let inner = null;
        try { inner = el.contentDocument; } catch { /* another origin */ }
        if (inner) watch(inner);
      }
    };
    watch(document);
    setTimeout(() => { if (observers.length) end(false); }, ms);
  });
}

/**
 * True when a picture of the window differs from the first. The clock alone can meet a thing that blinks always in
 * the same state, so pictures are also taken right after the page changes. A change that shows nothing accuses
 * nobody: only the pictures decide. The text caret is hidden first: it blinks by itself.
 */
async function stillChanges(send, evaluate) {
  await send('Runtime.evaluate', { expression: `(${hideCaret.toString()})(window)` });
  const shot = async () => (await send('Page.captureScreenshot', { format: 'png' }, 30_000)).data;
  const first = await shot();
  for (const ms of PICTURES_MS) {
    await new Promise((r) => { setTimeout(r, ms); });
    if (await shot() !== first) return true;
  }
  for (let i = 0; i < CHANGES; i += 1) {
    const { changed } = await evaluate(nextChange, { ms: CHANGE_MS });
    if (await shot() !== first) return true;
    if (!changed) break;
  }
  return false;
}

async function readOnce(client, spec, size, reduced) {
  const media = [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }];
  const init = `(${watchScripts.toString()})(${JSON.stringify(DRIVEN)});`;
  return visit(client, spec, size, { media, init }, async ({ send, evaluate }) => {
    await new Promise((r) => { setTimeout(r, WATCHED_MS); });
    const scripts = (await send('Runtime.evaluate', { expression: `(${askScripts.toString()})(window)`, returnByValue: true })).result?.value;
    const read = await evaluate(readMotion, { attribute: DRIVEN });
    // Everything that was read has been ended. A window that still changes moves by something that was not.
    const changes = !reduced && await stillChanges(send, evaluate);
    // A closed shadow root cannot be entered from the page; the protocol says that it is there.
    const { root } = await send('DOM.getDocument', { depth: -1, pierce: true });
    const closed = (node) => (node.shadowRoots ?? []).some((r) => r.shadowRootType === 'closed') || [...(node.children ?? []), ...(node.shadowRoots ?? []), ...(node.contentDocument ? [node.contentDocument] : [])].some(closed);
    const unread = [
      ...read.unread,
      !scripts && 'whether a script moves things: the page replaced what watches it',
      scripts && (scripts.rewritten >= 3 || scripts.frames >= 10) && 'movement that a script makes itself, frame by frame or by timer',
      closed(root) && 'a closed shadow root',
      changes && 'something on the page still changes after its animations were ended',
    ].filter(Boolean);
    return { ...read, unread };
  });
}

/** What moves on the page, with and without reduced motion. */
export async function measureMotion(client, spec, size) {
  const plain = await readOnce(client, spec, size, false);
  const reduced = await readOnce(client, spec, size, true);
  const { moving, states, unread, ...facts } = plain;
  return {
    ...facts,
    notStopped: reduced.moving,
    unreadStates: reduced.states,
    unread: [...new Set([...unread, ...reduced.unread])],
  };
}

/** Lines that name what is over the budget. A limit the project did not set judges nothing. */
export function judgeMotion(motion, budget) {
  const over = (key, value) => budget[key] !== undefined && value > budget[key];
  const share = (v) => `${Math.round(v * 100)}%`;
  return [
    over('layoutOrPaint', motion.layoutOrPaint.length) && `${motion.layoutOrPaint.length} animation(s) or transition(s) need layout or paint, the budget is ${budget.layoutOrPaint}`,
    over('running', motion.running) && `${motion.running} animation(s) run at once, the budget is ${budget.running}`,
    over('animatedShare', motion.animatedShare) && `${share(motion.animatedShare)} of the window is animated, the budget is ${share(budget.animatedShare)}`,
    over('endless', motion.endless) && `${motion.endless} endless animation(s), the budget is ${budget.endless}`,
    over('notStoppedByReducedMotion', motion.notStopped.length) && `${motion.notStopped.length} movement(s) not stopped under reduced motion, the budget is ${budget.notStoppedByReducedMotion}`,
  ].filter(Boolean);
}

/** Prints what was read, and gives the lines of what could not be. */
export function reportMotion(motion, budget, { log = console.log, error = console.error } = {}) {
  log(flat(`${motion.running} animation(s) declared to run as the page opens, ${motion.endless} endless, over ${Math.round(motion.animatedShare * 100)}% of the window (each counted); ${motion.notStopped.length} movement(s) remain under reduced motion`));
  const capped = (print, prefix, lines) => {
    for (const line of lines.slice(0, PRINTED)) print(flat(`${prefix}  ${line}`).slice(0, 240));
    if (lines.length > PRINTED) print(`${prefix}  ${lines.length - PRINTED} more line(s) left out; --json holds them all`);
  };
  capped(log, 'needs layout or paint', motion.layoutOrPaint);
  capped(log, 'moves under reduced motion', motion.notStopped);
  const states = budget?.notStoppedByReducedMotion === undefined ? [] : motion.unreadStates.map((s) => `whether reduced motion stops what ${s} declares: no element is in that state`);
  const unread = [...motion.unread, ...states];
  capped(error, 'NOT READ', unread);
  return unread;
}
