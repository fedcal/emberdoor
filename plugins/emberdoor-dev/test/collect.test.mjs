// What the page check concludes from a layout, on declared pages and without a browser. Apache-2.0.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

import { collect } from '../skills/check-rendered-page/scripts/collect.mjs';
import { sentToPage } from '../skills/check-rendered-page/scripts/page.mjs';
import { judgeWidth, verdict } from '../skills/check-rendered-page/scripts/judge.mjs';
import { collectFrom, el, image } from './fake-page.mjs';

// The window is 400 x 800 unless a test says otherwise. Boxes are [x, y, width, height] on the page.
const LINE = [20, 100, 200, 20];
const page = (content, options) => collectFrom(collect, content, options);
const factsOf = async (content, options) => (await page(content, options)).facts;
const p = (options = {}, ...content) => el('p', { box: LINE, ...options }, ...(content.length ? content : ['Some words']));
const only = (list) => { assert.equal(list.length, 1, JSON.stringify(list)); return list[0]; };
const judged = (facts) => judgeWidth(facts).findings.map((f) => f.kind);

describe('a page with nothing wrong', () => {
  test('gives its measures and no suspect, and is judged clean', async () => {
    const { facts, page: { root } } = await page([p({}, 'Some words'), el('h2', { box: [20, 1000, 200, 30] }, 'More')], { tall: 1200 });
    assert.deepEqual([facts.texts, facts.images, facts.wide], [[], [], []]);
    assert.deepEqual([facts.viewportWidth, facts.scrollWidth, facts.scrollHeight, facts.hasViewportMeta], [400, 400, 1200, true]);
    assert.equal(facts.visibleChars, 'Some words'.length + 'More'.length, 'the text below the first window was reached');
    assert.equal(verdict([{ label: 'phone', result: judgeWidth(facts) }]).code, 0);
    assert.equal(root.querySelectorAll('style').length, 0, 'the style it added is taken away');
  });
  test('the collector uses nothing outside itself: its text alone, as the browser gets it, gives the same facts', async () => {
    const content = () => [p({ id: 'gone', style: { opacity: '0' } }), p({ box: [300, 200, 200, 20] }), image({ box: [0, 300, 50, 50], attrs: { src: 'x.png' } })];
    const alone = (options, globals) => vm.runInNewContext(sentToPage(collect, options), { ...globals });
    const { facts } = await collectFrom(alone, content(), { wide: 500 });
    assert.deepEqual(JSON.parse(JSON.stringify(facts)), JSON.parse(JSON.stringify(await factsOf(content(), { wide: 500 }))));
    assert.deepEqual(judged(facts).sort(), ['broken-image', 'hidden-text', 'sideways-scroll']);
  });
  test('a missing viewport tag is a fact, and a document with no body is blank and not clean', async () => {
    assert.equal((await factsOf([p()], { viewport: false })).hasViewportMeta, false);
    const facts = await factsOf(null);
    assert.deepEqual([facts.texts, facts.visibleChars, facts.visibleMedia], [[], 0, 0]);
    assert.equal(verdict([{ label: 'phone', result: judgeWidth(facts) }]).code, 2);
  });
  test('scripts, styles and options are not text of the page', async () => {
    const quiet = ['script', 'style', 'noscript', 'template', 'option'].map((n) => el(n, { box: LINE, style: { opacity: '0' } }, 'code'));
    const facts = await factsOf([...quiet, p({ style: { opacity: '0' } }, '   ')]);
    assert.deepEqual([facts.texts, facts.visibleChars], [[], 0]);
  });
});

describe('hidden text', () => {
  for (const [how, style] of [
    ['opacity 0', { opacity: '0' }],
    ['visibility: hidden', { visibility: 'hidden' }],
    ['transparent text colour', { color: 'transparent' }],
    ['transparent text colour', { color: 'rgba(10, 20, 30, 0)' }],
    ['transparent text colour', { color: 'rgb(10 20 30 / 0%)' }],
    ['transparent text colour', { color: 'oklch(0.5 0.1 20 / 0.01)' }],
    ['transparent text colour', { webkitTextFillColor: 'rgba(0, 0, 0, 0)' }],
  ]) {
    test(`${how}, from ${JSON.stringify(style)}`, async () => {
      const facts = await factsOf([p({ id: 'x', style })]);
      const fact = only(facts.texts);
      assert.deepEqual([fact.el, fact.text, fact.seen, fact.shown, fact.how], ['p#x', 'Some words', true, false, how]);
      assert.equal(facts.visibleChars, 0);
      assert.deepEqual(judged(facts), ['hidden-text']);
    });
  }
  test('the opacity of its ancestors counts, multiplied', async () => {
    const nested = (a, b) => [el('div', { box: LINE, style: { opacity: a } }, p({ style: { opacity: b } }))];
    assert.equal(only((await factsOf(nested('0.2', '0.2'))).texts).how, 'opacity 0');
    assert.deepEqual((await factsOf(nested('0.5', '0.5'))).texts, []);
  });
  test('a transparent colour that still paints is not hidden: a clipped background, a stroke, a shadow, or half of it', async () => {
    const clear = { color: 'transparent' };
    for (const style of [{ ...clear, backgroundClip: 'text' }, { ...clear, webkitTextStrokeWidth: '1px' }, { ...clear, textShadow: 'red 0px 0px 2px' }, { color: 'rgba(0, 0, 0, 0.5)' }, { color: 'rgb(0 0 0 / 50%)' }]) {
      assert.deepEqual((await factsOf([p({ style })])).texts, [], JSON.stringify(style));
    }
  });
  test('a slow transition is waited for, one that never ends its wait in sight is reported', async () => {
    const slow = await page([p({ style: { opacity: (now) => (now < 600 ? '0' : '1') } })]);
    assert.deepEqual(slow.facts.texts, []);
    assert.ok(slow.page.waits.includes(900));
    assert.equal(only((await factsOf([p({ style: { opacity: (now) => (now < 60_000 ? '0' : '1') } })])).texts).how, 'opacity 0');
  });
  test('text outside the window sideways was never seen, so nothing is said about it', async () => {
    assert.deepEqual((await factsOf([p({ box: [-500, 100, 200, 20], style: { opacity: '0' } })])).texts, []);
  });
  test('text that its scrolling or clipping box lets nothing through of was never seen', async () => {
    const strip = el('div', { box: [0, 100, 100, 20], style: { overflow: 'auto' } }, p({ box: [150, 100, 100, 20], style: { opacity: '0' } }));
    assert.deepEqual((await factsOf([strip])).texts, []);
  });
});

describe('text that is out of sight on purpose', () => {
  const off = { opacity: '0' };
  for (const [reason, content] of [
    ['marked aria-hidden or inert', () => el('div', { box: LINE, attrs: { 'aria-hidden': 'true' } }, p({ style: off }))],
    ['marked aria-hidden or inert', () => el('div', { box: LINE, attrs: { inert: '' } }, p({ style: off }))],
    ['a closed dialog, popover or details', () => el('dialog', { box: LINE }, p({ style: off }))],
    ['a closed dialog, popover or details', () => el('details', { box: LINE }, p({ style: off }))],
    ['a closed dialog, popover or details', () => el('div', { box: LINE, attrs: { popover: 'auto' } }, p({ style: off }))],
    ['a dialog, menu, tooltip or list at rest', () => el('div', { box: LINE, attrs: { role: 'menu' } }, p({ style: off }))],
    ['for screen readers only (1 px box)', () => el('span', { box: [20, 100, 2, 2], lines: [LINE], style: { ...off, overflow: 'hidden' } }, 'Skip')],
    ['for screen readers only (clipped away)', () => p({ style: { ...off, clipPath: 'inset(50%)' } })],
    ['for screen readers only (clipped away)', () => p({ style: { ...off, clip: 'rect(0px, 0px, 0px, 0px)' } })],
    ['for screen readers only (clipped away)', () => p({ style: { ...off, clip: 'rect(1px, 1px, 1px, 1px)' } })],
  ]) {
    test(`${reason}: ${content().localName} ${JSON.stringify({ ...content().attrs, ...content().css })}`, async () => {
      const facts = await factsOf([content()]);
      assert.equal(only(facts.texts).excused, reason);
      assert.deepEqual(judged(facts), []);
    });
  }
  test('an open dialog, open details and a summary excuse nothing', async () => {
    for (const content of [
      el('dialog', { box: LINE, attrs: { open: '' } }, p({ style: off })),
      el('details', { box: LINE, attrs: { open: '' } }, p({ style: off })),
      el('details', { box: LINE }, el('summary', { box: LINE, style: off }, 'More')),
    ]) assert.equal(only((await factsOf([content])).texts).excused, null);
  });
  test('a hidden element that is positioned over the page is told apart', async () => {
    assert.equal(only((await factsOf([el('div', { box: LINE, style: { position: 'absolute' } }, p({ style: off }))])).texts).outOfFlow, true);
    assert.equal(only((await factsOf([p({ style: { ...off, position: 'relative' } })])).texts).outOfFlow, false);
  });
  test('--allow gives its reason, and a selector that is not valid allows nothing and stops nothing', async () => {
    const allow = [{ selector: 'p[', reason: 'broken' }, { selector: '.promo', reason: 'shown by hand' }];
    const facts = await factsOf([el('div', { box: LINE, class: 'promo' }, p({ style: off })), p({ box: [20, 200, 200, 20], style: off })], { allow });
    assert.deepEqual(facts.texts.map((t) => t.allowed), ["--allow '.promo=shown by hand'", null]);
    assert.deepEqual(judged(facts), ['hidden-text']);
  });
});

describe('covered text', () => {
  const over = (options = {}) => el('div', { class: 'veil', box: [0, 0, 400, 800], ...options, style: { position: 'fixed', backgroundColor: 'rgb(255, 255, 255)', ...options.style } });
  test('text under an opaque layer is covered, and the layer is named', async () => {
    const facts = await factsOf([p(), over()]);
    const fact = only(facts.texts);
    assert.deepEqual([fact.shown, fact.covered, fact.coveredBy], [true, true, 'div.veil']);
    assert.deepEqual(judged(facts), ['covered-text']);
  });
  test('a layer that lets the mouse through still covers', async () => {
    assert.equal(only((await factsOf([p(), over({ style: { pointerEvents: 'none' } })])).texts).covered, true);
  });
  test('a picture, a background picture and another text cover too', async () => {
    const none = 'rgba(0, 0, 0, 0)';
    for (const top of [
      image({ class: 'veil', box: LINE, naturalWidth: 10 }),
      over({ style: { backgroundColor: none, backgroundImage: 'url("a.png")' } }),
      el('div', { class: 'veil', box: LINE }, 'Other words'),
    ]) assert.ok((await factsOf([p({ id: 'under' }), top])).texts.some((t) => t.el === 'p#under' && t.coveredBy === `${top.localName}.veil`), top.localName);
  });
  test('what paints nothing, is nearly clear, or contains the text does not cover it', async () => {
    for (const style of [{ backgroundColor: 'rgba(0, 0, 0, 0)' }, { backgroundColor: 'rgba(0, 0, 0, 0.2)' }, { opacity: '0.3' }]) assert.deepEqual((await factsOf([p(), over({ style })])).texts, [], JSON.stringify(style));
    assert.deepEqual((await factsOf([el('div', { box: [0, 0, 400, 800], style: { backgroundColor: 'rgb(0, 0, 0)' } }, p({}, 'Some ', el('b', { box: [60, 100, 40, 20] }, 'bold')))])).texts, []);
  });
  test('a bar over the text in one position only does not cover it: it can be scrolled clear', async () => {
    const bar = over({ box: [0, 0, 400, 120] });
    const { facts, page: seen } = await page([p({ box: [20, 500, 200, 20] }), bar], { tall: 3000 });
    assert.deepEqual(facts.texts, []);
    assert.ok(seen.scrolls.some((y) => 500 - y >= 0 && 500 - y < 120), 'it was under the bar at some point of the walk');
  });
  test('one covered line of several is enough', async () => {
    const facts = await factsOf([p({ box: [20, 100, 200, 40], lines: [[20, 100, 200, 20], [20, 120, 200, 20]] }), over({ box: [0, 120, 400, 20] })]);
    assert.equal(only(facts.texts).covered, true);
  });
});

describe('cut text', () => {
  const box = (style, options = {}) => el('div', { class: 'card', box: [20, 100, 100, 40], ...options, style });
  const cutIn = async (content, options) => only((await factsOf(content, options)).texts).cut;
  const wideLine = (options = {}) => p({ box: [20, 100, 160, 20], ...options });
  const inCard = (style, child, options) => { const card = box(style, options); card.append(child); return card; };

  test('sideways by its box, with how much is outside', async () => {
    const facts = await factsOf([inCard({ overflow: 'hidden' }, wideLine())]);
    assert.deepEqual(only(facts.texts).cut, { px: 60, axis: 'sideways', by: 'div.card', excused: null });
    assert.deepEqual(judged(facts), ['cut-text']);
  });
  test('below its box, but not for a sliver of the line', async () => {
    const low = (y) => inCard({ overflow: 'clip' }, p({ box: [20, y, 80, 20] }));
    assert.deepEqual(await cutIn([low(130)]), { px: 10, axis: 'below its box', by: 'div.card', excused: null });
    assert.deepEqual((await factsOf([low(124)])).texts, []);
  });
  test('above the top of the window, where no scroll can reach it', async () => {
    assert.deepEqual(await cutIn([p({ box: [20, -9, 200, 20] })]), { px: 9, axis: 'above', by: 'the top of the window', excused: null });
  });
  test('by the edge of a page that cannot be scrolled sideways, and not by one that can', async () => {
    const long = () => p({ box: [280, 100, 200, 20] });
    assert.deepEqual(await cutIn([long()], { body: { style: { overflowX: 'hidden' } } }), { px: 80, axis: 'sideways', by: 'the edge of the page', excused: null });
    assert.deepEqual((await factsOf([long()])).texts, []);
  });
  test('a box that scrolls cuts nothing', async () => {
    assert.deepEqual((await factsOf([inCard({ overflow: 'auto' }, wideLine())])).texts, []);
    assert.deepEqual((await factsOf([inCard({ overflow: 'hidden' }, inCard({ overflow: 'auto' }, wideLine()))])).texts, [], 'also inside one that clips');
  });
  test('text wholly outside its box is not cut in two', async () => {
    const card = inCard({ overflow: 'hidden' }, p({ box: [20, 100, 80, 90], lines: [[20, 100, 80, 20], [20, 170, 80, 20]] }), { box: [20, 100, 100, 60] });
    assert.equal((await cutIn([card])).axis, 'below its box', 'a paragraph that starts inside and ends outside is');
    assert.deepEqual((await factsOf([inCard({ overflow: 'hidden' }, p({ box: [20, 300, 80, 20] }))])).texts, []);
  });
  test('shortened on purpose, a carousel, an endless animation and hidden markup are excused, each with its name', async () => {
    const hidden = { overflow: 'hidden' };
    for (const [excused, content] of [
      ['shortened on purpose (ellipsis or line clamp)', inCard({ ...hidden, textOverflow: 'ellipsis' }, wideLine())],
      ['shortened on purpose (ellipsis or line clamp)', inCard(hidden, wideLine({ style: { webkitLineClamp: '2' } }))],
      ['inside a moved track (a carousel)', inCard(hidden, wideLine({ style: { transform: 'matrix(1, 0, 0, 1, -20, 0)' } }))],
      ['in an endless animation', inCard(hidden, wideLine({ animations: [{ iterations: Infinity }] }))],
      ['marked aria-hidden or inert', inCard(hidden, wideLine({ attrs: { 'aria-hidden': 'true' } }))],
    ]) {
      const facts = await factsOf([content]);
      assert.equal(only(facts.texts).cut.excused, excused);
      assert.deepEqual(judged(facts), []);
    }
  });
  test('an animation that ends, or is paused, excuses nothing', async () => {
    for (const a of [{ iterations: 1 }, { iterations: Infinity, playState: 'paused' }]) assert.equal((await cutIn([inCard({ overflow: 'hidden' }, wideLine({ animations: [a] }))])).excused, null);
  });
  test('a moved track that leaves the page edge is a carousel', async () => {
    const track = p({ box: [280, 100, 200, 20], style: { transform: 'matrix(1, 0, 0, 1, 9, 0)' } });
    assert.equal((await cutIn([track], { body: { style: { overflowX: 'clip' } } })).excused, 'inside a moved track (a carousel)');
  });
});

describe('the name of an element', () => {
  const nameOf = async (content) => only((await factsOf(content)).texts).el;
  const off = { opacity: '0' };
  test('stops at the nearest id, keeps two classes and counts its twins', async () => {
    const list = el('ul', { id: 'menu', box: LINE }, el('li', { box: LINE }, 'One'), el('li', { box: LINE, class: 'a b c', style: off }, 'Two'));
    assert.equal(await nameOf([el('main', { box: LINE }, list)]), 'ul#menu > li.a.b:nth-of-type(2)');
  });
  test('has four parts at most', async () => {
    const deep = ['b', 'i', 'u', 's', 'q'].reduceRight((inner, n) => el(n, { box: LINE }, inner), p({ style: off }));
    assert.equal(await nameOf([deep]), 'u > s > q > p');
  });
  test('of an element with no id, class or twin is its tag', async () => {
    assert.equal(await nameOf([p({ style: off })]), 'p');
  });
});

describe('the walk down the page', () => {
  test('text added while scrolling is looked at in a second walk', async () => {
    let added = false;
    const onScroll = (at) => {
      if (added || at.scrollY < 400) return;
      added = true;
      at.body.append(p({ id: 'late', box: [20, 50, 200, 20], style: { opacity: '0' } }));
    };
    const { facts, page: seen } = await page([p()], { tall: 2000, onScroll });
    assert.equal(only(facts.texts).el, 'p#late');
    const bottom = Math.max(...seen.scrolls);
    assert.equal(seen.scrolls.filter((y, i) => y === bottom && seen.scrolls[i - 1] !== bottom).length, 2, 'the bottom was reached twice');
    assert.equal(seen.scrollY, 0, 'and the page is back at the top');
  });
  test('a page longer than the walk says so, and is not clean', async () => {
    const facts = await factsOf([p()], { tall: 10_000, maxSteps: 3 });
    assert.equal(facts.notMeasured['page taller than the walk (the lower part was not looked at)'], 1);
    assert.equal(verdict([{ label: 'phone', result: judgeWidth(facts) }]).code, 2);
  });
  test('texts beyond the limit are counted, not dropped', async () => {
    const facts = await factsOf([1, 2, 3, 4, 5].map((n) => p({ box: [20, n * 40, 200, 20] }, 'word')), { maxElements: 2 });
    assert.equal(facts.notMeasured['text elements beyond the first 4000'], 3);
    assert.equal(facts.visibleChars, 8);
  });
});

describe('images', () => {
  const at = { box: [0, 100, 50, 50] };
  test('one that did not load is broken, with its source; one that decodes is not', async () => {
    const facts = await factsOf([p(), image({ ...at, id: 'bad', attrs: { src: 'gone.png' } }), image({ ...at, decodes: true, attrs: { src: 'v.svg' } }), image({ ...at, naturalWidth: 50 })]);
    assert.deepEqual(facts.images, [{ el: 'img#bad', src: 'gone.png', allowed: null }]);
  });
  test('one that never answers is broken after a wait, and one with no source has an empty one', async () => {
    assert.deepEqual((await factsOf([image({ ...at, id: 'hung', decodes: 'never' })])).images, [{ el: 'img#hung', src: '', allowed: null }]);
  });
  test('one still loading is waited for; if it stays so, it is not called broken', async () => {
    assert.equal(only((await factsOf([image({ ...at, id: 'late', loads: 'late' })])).images).el, 'img#late');
    const never = await page([image({ ...at, loads: 'never' })]);
    assert.deepEqual(never.facts.images, []);
    assert.ok(never.page.now >= 3000);
  });
  test('one that takes no place is not judged, and --allow is kept with the fact', async () => {
    assert.deepEqual((await factsOf([image({})])).images, []);
    assert.equal(only((await factsOf([image({ ...at, class: 'x' })], { allow: [{ selector: '.x', reason: 'a test' }] })).images).allowed, "--allow '.x=a test'");
  });
});

describe('sideways scroll', () => {
  test('names the outermost element that is too wide, and how far it reaches', async () => {
    const facts = await factsOf([el('section', { class: 'w', box: [0, 100, 700, 50] }, p({ box: [0, 100, 650, 20] }))], { wide: 700 });
    assert.equal(facts.scrollWidth, 700);
    assert.deepEqual(facts.wide, [{ el: 'section.w', right: 700, allowed: null }]);
  });
  test('a long word reaches further than its box', async () => {
    assert.deepEqual((await factsOf([p({ lines: [[20, 100, 600, 20]] })], { wide: 620 })).wide, [{ el: 'p', right: 620, allowed: null }]);
  });
  test('what a scrolling box holds, and what is fixed, does not widen the page', async () => {
    const held = el('div', { box: [0, 100, 400, 50], style: { overflow: 'auto' } }, el('table', { box: [0, 100, 900, 50] }));
    const facts = await factsOf([held, el('aside', { box: [0, 0, 600, 40], style: { position: 'fixed' } })], { wide: 700 });
    assert.deepEqual(facts.wide, []);
    assert.deepEqual(judged(facts), ['sideways-scroll'], 'it is still reported, on the page');
  });
  test('one pixel is rounding, and ten elements are enough', async () => {
    const row = () => Array.from({ length: 12 }, (_, i) => el('div', { box: [0, i * 30, 500, 20] }));
    assert.deepEqual((await factsOf(row(), { wide: 401 })).wide, []);
    assert.equal((await factsOf(row(), { wide: 500 })).wide.length, 10);
  });
});

describe('pictures, frames and web components', () => {
  test('visible media are counted; hidden, tiny and broken ones are not', async () => {
    const at = { box: [0, 100, 50, 50] };
    const facts = await factsOf([
      image({ ...at, naturalWidth: 50 }), el('canvas', at), el('video', at),
      image({ ...at, attrs: { src: 'gone.png' } }), el('svg', { box: [0, 100, 5, 5] }), el('canvas', { ...at, style: { opacity: '0' } }), el('canvas', { ...at, style: { visibility: 'hidden' } }),
    ]);
    assert.equal(facts.visibleMedia, 3);
  });
  test('one that fills the window is not measured, a small one is not read, an allowed one is neither', async () => {
    const big = [0, 0, 400, 700];
    const small = [0, 0, 100, 100];
    const facts = await factsOf([
      el('iframe', { box: big }), el('iframe', { box: small }), el('iframe', { box: small }), el('iframe', { box: big, class: 'ad' }),
      el('x-app', { box: big, shadow: true }), el('x-badge', { box: small, shadow: true }), el('x-ad', { box: big, class: 'ad', shadow: true }),
    ], { allow: [{ selector: '.ad', reason: 'an advert' }] });
    assert.equal(facts.notMeasured['embedded frames that fill most of the window (their content is not read)'], 1);
    assert.equal(facts.notMeasured['web components that fill most of the window (their content is not read)'], 1);
    assert.deepEqual(facts.notRead, { 'embedded frames': 2, 'web components': 1 });
  });
});
