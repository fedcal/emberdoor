/** What the animation budget could not read is not a pass (REQ-CRAFT-120). */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { reportMotion } from '../skills/apply-visual-style/scripts/animation-budget.mjs';
import { ROOMY, fixture, html, put, run, skip } from './animation-helpers.mjs';

describe('what cannot be read, on a rendered page', () => {
  test('what cannot be read is named and is not a pass', { skip }, () => {
    const r = run(fixture('unread.html'), ROOMY);
    assert.equal(r.code, 2, r.all);
    for (const what of [/NOT READ.*canvas/, /NOT READ.*frame.*other\.invalid/, /NOT READ.*script/]) assert.match(r.err, what);
  });
  test('a finding wins over what cannot be read', { skip }, () => {
    const r = run(put('both.html', `${fs.readFileSync(fixture('unread.html'), 'utf8')}<style>p{transition:width 1s}</style><p>x</p>`), ROOMY);
    assert.equal(r.code, 1, r.all);
    assert.match(r.err, /NOT READ/);
  });
  test('a movement declared for a state that is not on the page is not read under reduced motion', { skip }, () => {
    const r = run(put('state.html', '<!doctype html><title>s</title><style>.a:hover{transition:transform 1s}</style><div class="a">a</div>'), ROOMY);
    assert.equal(r.code, 2, r.all);
    assert.match(r.err, /NOT READ.*\.a:hover/);
  });
  test('an animation, a frame and an object that cannot be read are each named', { skip }, () => {
    const r = run(html('<div id="a" style="width:9px">a</div><iframe sandbox srcdoc="<p>x</p>"></iframe><object data="absent.html"></object><script>new Animation(new KeyframeEffect(document.getElementById("a"), [{ width: "1px" }, { width: "9px" }], { duration: 900, iterations: Infinity })).play();</script>'), ROOMY);
    assert.equal(r.code, 2, r.all);
    for (const what of [/NOT READ.*an animation that a script made.*div#a/, /NOT READ.*frame that cannot be entered/, /NOT READ.*object/]) assert.match(r.err, what);
  });
  test('a script animation whose note the page removed is still named', { skip }, () => {
    const r = run(html('<div id="a">a</div><script>const a = document.getElementById("a"); a.animate([{ width: "1px" }, { width: "9px" }], { duration: 900, iterations: Infinity }); a.removeAttribute("data-emberdoor-animated");</script>'), ROOMY);
    assert.equal(r.code, 2, r.all);
    assert.match(r.err, /NOT READ.*an animation that a script made/);
  });
  test('what still changes after the animations are ended is not read: a class that a timer turns', { skip }, () => {
    const r = run(html('<style>.b{margin-left:90px}</style><div id="a">moving</div><script>setInterval(() => document.getElementById("a").classList.toggle("b"), 400);</script>'), ROOMY);
    assert.equal(r.code, 2, r.all);
    assert.match(r.err, /NOT READ.*still changes/);
    // A flash between long rests: pictures taken by the clock alone rarely meet it.
    const flash = run(html('<style>.b{margin-left:90px}</style><div id="a">moving</div><script>setInterval(() => { a.classList.add("b"); setTimeout(() => a.classList.remove("b"), 150); }, 1100);</script>'), ROOMY);
    assert.equal(flash.code, 2, flash.all);
  });
  test('a still page with a focused field is not taken to change', { skip }, () => {
    const r = run(html('<input autofocus value="x"><p>still</p>'), ROOMY);
    assert.equal(r.code, 0, r.all);
  });
  test('a change of background, border, outline or filter is not movement; a sliding background is', { skip }, () => {
    const page = (frames) => html(`<style>.a{animation:c 1s;transition:background 1s, border 1s, outline 1s, filter 1s}@keyframes c{${frames}}</style><div class="a">a</div>`);
    const only = { notStoppedByReducedMotion: 0 };
    const still = run(page('to{background:#fff;border:2px solid red;outline:1px solid red;filter:blur(1px)}'), only);
    assert.equal(still.code, 0, still.all);
    assert.equal(still.json.motion.notStopped.length, 0, still.all);
    assert.equal(run(page('to{background-position:0 0}'), only).code, 1, 'a part written alone is taken as said');
  });
  test('without a budget too, what was not read is exit 2', { skip }, () => {
    const r = run(html('<style>.g{position:sticky;top:0;height:60px;backdrop-filter:blur(4px)}main{height:3000px}</style><div class="g">g</div><canvas></canvas><main></main>'), null);
    assert.equal(r.code, 2, r.all);
    assert.match(r.err, /NOT READ.*canvas/);
  });
});

describe('the budget file and the printed lines', () => {
  test('a key that is misspelt and a limit that is no number are named, and nothing is judged', () => {
    for (const [budget, named] of [[{ layoutorpaint: 0, running: 5 }, /"layoutorpaint"/], [{ layoutOrPaint: 'none', running: 5 }, /"layoutOrPaint"/], [{ running: -1 }, /"running"/]]) {
      const r = run(fixture('over.html'), budget, { EMBERDOOR_BROWSER: '/nonexistent' });
      assert.equal(r.code, 2, r.all);
      assert.match(r.err, named);
      assert.doesNotMatch(r.err, /NOT MEASURED/);
    }
  });
  test('the printed lines are capped, and the ones left out are counted', () => {
    const many = Array.from({ length: 200 }, (_, i) => `line ${i}`);
    const lines = [];
    const out = { log: (l) => lines.push(l), error: (l) => lines.push(l) };
    const unread = reportMotion({ running: 0, endless: 0, animatedShare: 0, layoutOrPaint: many, notStopped: many, unread: many, unreadStates: [] }, null, out);
    assert.equal(unread.length, 200);
    assert.ok(lines.length < 160, String(lines.length));
    assert.equal(lines.filter((l) => /150 more line\(s\) left out/.test(l)).length, 3);
  });
});
