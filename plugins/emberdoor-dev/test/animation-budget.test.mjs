/** The paint budget covers animation as well as blur (REQ-CRAFT-120). */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { judgeMotion } from '../skills/apply-visual-style/scripts/animation-budget.mjs';
import { NONE, ROOMY, dir, fixture, html, run, skip, variant } from './animation-helpers.mjs';

describe('the budget of animation, on a rendered page', () => {
  test('a page over the budget is a finding, and the same page gives the same answer', { skip }, () => {
    const a = run(fixture('over.html'), ROOMY);
    assert.equal(a.code, 1, a.all);
    assert.match(a.err, /FINDING {2}over the budget: 3 animation\(s\) or transition\(s\) need layout or paint, the budget is 0/);
    for (const what of [/grow.*width/, /transition.*height/, /lift.*margin-top.*\.card:hover/]) assert.match(a.all, what);
    assert.match(a.err, /1 endless animation\(s\), the budget is 0/);
    assert.match(a.err, /not stopped under reduced motion, the budget is 0/);
    const b = run(fixture('over.html'), ROOMY);
    assert.deepEqual(b.json.motion, a.json.motion);
  });
  test('a page within the budget exits 0: transform and opacity, stopped under reduced motion', { skip }, () => {
    const r = run(fixture('within.html'), ROOMY);
    assert.equal(r.code, 0, r.all);
    assert.equal(r.json.motion.running, 1);
    assert.equal(r.json.motion.layoutOrPaint.length, 0);
    assert.equal(r.json.motion.notStopped.length, 0);
    assert.doesNotMatch(r.err, /FINDING|NOT/);
  });
  test('count, area and endless are measured, with pseudo-elements and animations of a script', { skip }, () => {
    const r = run(fixture('spinner.html'), NONE);
    assert.equal(r.code, 1, r.all);
    assert.equal(r.json.motion.running, 3, r.all);
    assert.equal(r.json.motion.endless, 2);
    assert.ok(r.json.motion.animatedShare > 0.24 && r.json.motion.animatedShare < 0.27, String(r.json.motion.animatedShare));
    assert.match(r.err, /3 animation\(s\) run at once, the budget is 0/);
    assert.match(r.err, /% of the window is animated, the budget is 0%/);
  });
  test('reduced motion is respected when the page stops the animation, and is a finding when it does not', { skip }, () => {
    const only = { notStoppedByReducedMotion: 0 };
    assert.equal(run(fixture('spinner.html'), only).code, 1);
    const stopped = variant('spinner.html', '/* STOP */', '@media (prefers-reduced-motion: reduce) { .spin, .spin::after { animation: none; } }');
    const r = run(stopped, only);
    assert.equal(r.code, 1, 'the animation of the script still runs');
    assert.equal(r.json.motion.notStopped.length, 1, r.all);
    const quiet = variant('spinner.html', /\/\* STOP \*\/[\s\S]*<\/html>/, '@media (prefers-reduced-motion: reduce) { .spin, .spin::after { animation: none; } }</style><div class="spin"></div></html>');
    const q = run(quiet, only);
    assert.equal(q.code, 0, q.all);
  });
  test('what is hidden is judged for what it moves, and is not counted as running', { skip }, () => {
    const r = run(html('<style>.s{animation:w 1s infinite}@keyframes w{to{width:9px}}</style><div hidden><i class="s">s</i></div>'), ROOMY);
    assert.equal(r.code, 1, r.all);
    assert.deepEqual([r.json.motion.running, r.json.motion.layoutOrPaint.length, r.json.motion.notStopped.length], [0, 1, 1], r.all);
  });
  test('an animation that follows the scroll is judged, and its run is not read', { skip }, () => {
    const page = (property) => html(`<style>.p{height:9px;animation:g linear;animation-timeline:scroll()}@keyframes g{to{${property}}}@media (prefers-reduced-motion:reduce){.p{animation:none}}</style><div class="p"></div>`);
    assert.equal(run(page('width:9px'), ROOMY).code, 1);
    const r = run(page('transform:scale(2)'), ROOMY);
    assert.equal(r.code, 2, r.all);
    assert.match(r.err, /NOT READ.*follows the scroll/);
  });
  test('a script that moves things inside a frame is noticed', { skip }, () => {
    const r = run(fixture('frame.html'), ROOMY);
    assert.equal(r.code, 2, r.all);
    assert.match(r.err, /NOT READ.*script/);
  });

  test('the page that is not opened is not measured', { skip }, () => {
    assert.equal(run(path.join(dir, 'absent.html'), ROOMY).code, 2);
  });
  test('no browser is not measured', () => {
    const r = run(fixture('over.html'), ROOMY, { EMBERDOOR_BROWSER: '/nonexistent' });
    assert.equal(r.code, 2, r.all);
    assert.match(r.err, /NOT MEASURED {2}the animation/);
  });
  test('each limit has its own line, and a limit that is not set judges nothing', () => {
    const motion = { layoutOrPaint: ['a', 'b'], running: 4, animatedShare: 0.5, endless: 2, notStopped: ['c'] };
    assert.equal(judgeMotion(motion, NONE).length, 5);
    assert.deepEqual(judgeMotion(motion, {}), []);
    assert.deepEqual(judgeMotion(motion, { layoutOrPaint: 2, running: 4, animatedShare: 0.5, endless: 2, notStoppedByReducedMotion: 1 }), []);
  });
});
