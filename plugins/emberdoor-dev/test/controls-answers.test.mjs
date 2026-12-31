/**
 * design-controls: `--allow 'rule::file::selector=reason'`. A person answers one "not checked" line: this rule, this
 * element, this file. A finding is never excused, and an answer that fits nothing is itself "not checked" (exit 2).
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'design-controls', 'scripts', 'check-controls.mjs');
const { settle } = await import('../skills/design-controls/scripts/answers.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-answers-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const SIZED = 'button,input,select,textarea,a{display:inline-block;min-height:44px;min-width:44px}button:disabled{opacity:.5}';
const page = (name, body, css = '') => {
  const file = path.join(tmp, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `<!doctype html><html lang="en"><head><title>t</title><style>${SIZED}${css}</style></head><body>${body}</body></html>`);
  return file;
};
function run(input, ...answers) {
  const r = spawnSync(process.execPath, [SCRIPT, '--no-browser', input, ...answers.flatMap((a) => ['--allow', a])], { encoding: 'utf8', timeout: 60_000 });
  return { code: r.status, out: r.stdout + r.stderr };
}
const UNFIT = /^NOT CHECKED {2}--allow /m;
const DOUBT = '<form><textarea id="c" class="x" aria-label="Comment"></textarea><button>Post the comment</button></form>';

describe('a finding is never excused', () => {
  const go = (text, id) => `<button id="${id}" class="btn-primary">${text}</button>`;
  for (const [what, rule, body] of [
    ['a field with no label', 'no-visible-label', '<input id="a">'],
    ['a placeholder as the label', 'placeholder-as-label', '<input id="a" placeholder="Name">'],
    ['a button that says "Submit"', 'vague-text', '<button id="a">Submit</button>'],
    ['two main actions in one form', 'main-actions', `<form>${go('Save the draft', 'b')}${go('Delete the account', 'a')}</form>`],
  ]) test(what, () => {
    const file = page(`${rule}.html`, body);
    const r = run(file, `${rule}::${file}::#a=I like it`);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, new RegExp(`^FINDING {2}${rule} `, 'm'));
    assert.match(r.out, /^NOT CHECKED {2}--allow .*a finding/m);
    assert.doesNotMatch(r.out, /^excused/m);
  });
  test('an answer to a doubt leaves the other finding on the same element', () => {
    const file = page('small.html', DOUBT, '#c{min-width:0;min-height:0;width:10px;height:10px;padding:0;border:0}');
    const r = run(file, `no-visible-label::${file}::#c=the button says it`);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^FINDING {2}target-size .*10 x 10/m);
    assert.match(r.out, /^excused {2}no-visible-label .*the button says it/m);
  });
});

describe('an answer closes one line', () => {
  test('the rule, the element and the file: excused, and the reason is printed', () => {
    const file = page('one.html', DOUBT);
    assert.match(run(file).out, /--allow 'rule::file::selector=reason'/);
    const r = run(file, `no-visible-label::${file}::#c=the button says it`);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^excused {2}no-visible-label .*the button says it/m);
  });
  test('it fits no line: another rule, element or file, advice, a size that was not read, a page put right', () => {
    const file = page('one.html', DOUBT);
    const size = page('size.html', '<button id="c">Print the page</button>', 'button#c{min-height:0;min-width:0}');
    const right = page('right.html', '<label for="c">Comment</label><textarea id="c"></textarea><p>See <a id="more" href="/x">read more</a></p>');
    for (const [input, answer] of [
      [file, `main-actions::${file}::#c=x`], [file, `no-visible-label::${file}::#d=x`], [file, `no-visible-label::${right}::#c=x`],
      [size, `target-size::${size}::#c=x`], [right, `no-visible-label::${right}::#c=x`], [right, `vague-link::${right}::#more=x`],
    ]) {
      const r = run(input, answer);
      assert.equal(r.code, 2, `${answer}\n${r.out}`);
      assert.match(r.out, UNFIT, answer);
      assert.doesNotMatch(r.out, /^excused/m);
    }
  });
  test('in a folder, only in its file; the same doubt in another file stays', () => {
    const [a] = ['a', 'b'].map((f) => page(`folder/${f}.html`, DOUBT));
    const r = run(path.dirname(a), `no-visible-label::${a}::#c=the button says it`);
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /^excused {2}no-visible-label .*a\.html/m);
    assert.match(r.out, /^NOT CHECKED {2}no-visible-label .*b\.html/m);
    assert.doesNotMatch(r.out, UNFIT);
  });
  test('it fits two lines: none is excused', () => {
    const file = page('two.html', DOUBT + DOUBT.replace('id="c"', 'id="d"'));
    const r = run(file, `no-visible-label::${file}::.x=the button says it`);
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /^NOT CHECKED {2}--allow .*2 lines/m);
    assert.doesNotMatch(r.out, /^excused/m);
    assert.equal(run(file, `no-visible-label::${file}::#c=yes`, `no-visible-label::${file}::#d=yes`).code, 0);
  });
  test('without a rule, a file or a reason it is not taken', () => {
    const file = page('one.html', DOUBT);
    for (const a of ['#c=the button says it', 'no-visible-label::#c=the button says it', `no-visible-label::${file}::#c`, `no-visible-label::${file}::#c= `]) {
      const r = run(file, a);
      assert.equal(r.code, 2, a);
      assert.match(r.out, /needs 'rule::file::selector=reason'/, a);
    }
  });
});

test('a page seen at two widths: one doubt is one line, and a finding at either width refuses the answer', () => {
  const node = { tag: 'input', attrs: new Map([['id', 'c']]), parent: null, parts: [] };
  const line = (level) => ({ level, kind: 'no-visible-label', node, detail: 'd', ...(level === 'unchecked' ? { person: true } : {}) });
  const views = (...levels) => levels.map((level) => ({ source: 'p.html', results: [line(level)] }));
  const answers = [{ kind: 'no-visible-label', file: 'p.html', selectors: [{ compounds: [{ parts: [{ id: 'c' }], combinator: null }] }], reason: 'r', text: 't' }];
  const both = settle(views('unchecked', 'unchecked'), answers);
  assert.deepEqual([both.pages.map((p) => p.results[0].level), both.unfit.length], [['excused', 'excused'], 0]);
  const mixed = settle(views('unchecked', 'finding'), answers);
  assert.deepEqual([mixed.pages.map((p) => p.results[0].level), mixed.unfit.length], [['unchecked', 'finding'], 1]);
});
