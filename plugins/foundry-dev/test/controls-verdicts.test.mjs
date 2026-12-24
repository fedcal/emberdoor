/**
 * design-controls without a browser: what may be concluded from the source alone. A certain defect is a finding
 * (exit 1), what is certainly fine is silent (0), and what depends on layout or on meaning is "not checked" with its
 * reason (2), never 0. Each defect stands here beside the ordinary pages that look like it.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'design-controls', 'scripts', 'check-controls.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-verdicts-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const SIZED = 'button,input,select,textarea,a{display:inline-block;min-height:44px;min-width:44px}button:disabled{opacity:.5}[aria-busy=true]{opacity:.5}';
let n = 0;
function run(body, { css = '', lang = 'en', args = [] } = {}) {
  const file = path.join(tmp, `p${n += 1}.html`);
  fs.writeFileSync(file, `<!doctype html><html lang="${lang}"><head><title>t</title><style>${SIZED}${css}</style></head><body>${body}</body></html>`);
  const r = spawnSync(process.execPath, [SCRIPT, '--no-browser', file, ...args], { encoding: 'utf8', timeout: 60_000 });
  return { code: r.status, out: r.stdout + r.stderr };
}
const LINE = { 1: 'FINDING', 2: 'NOT CHECKED' };
/** Each case: what it is, the page, the exit code, the kind of its line, and the style. */
const verdicts = (cases) => { for (const [what, body, code, kind, css] of cases) test(`${what}: exit ${code}`, () => {
  const r = run(body, { css });
  assert.equal(r.code, code, r.out);
  if (code) assert.match(r.out, new RegExp(`^${LINE[code]} {2}${kind} `, 'm'));
  else assert.doesNotMatch(r.out, /^(FINDING|NOT CHECKED)/m);
}); };

describe('main actions written as inputs', () => {
  const send = (value, c = 'btn btn-primary') => `<input type="submit" class="${c}" value="${value}">`;
  verdicts([
    ['two of them in one form', `<form>${send('Save the draft')}${send('Delete the account')}</form>`, 1, 'main-actions'],
    ['an input and a button', `<form>${send('Save the draft')}<button class="btn-primary">Send the invoice</button></form>`, 1, 'main-actions'],
    ['one, with a quiet one', `<form>${send('Send the invoice')}${send('Save the draft', 'btn')}</form>`, 0],
    ['none marked in a form', `<form>${send('Send the invoice', 'a')}${send('Save the draft', 'b')}</form>`, 2, 'main-actions'],
    ['a picture is not a second one by its colour', `<form>${send('Send the invoice')}<input type="image" alt="Print" src="p.png" color="primary"></form>`, 0],
  ]);
});

describe('main actions in blocks', () => {
  const go = (text) => `<button class="btn btn-primary">${text}</button>`;
  const card = (name, action, c = 'card') => `<div class="${c}"><h3>${name}</h3><p>Ten seats</p>${go(action)}</div>`;
  const two = (tag, a = '', b = a) => `<${tag}${a}><h2>Draft</h2><p>Kept for a month.</p>${go('Save the draft')}</${tag}><${tag}${b}><h2>Account</h2><p>Everything goes.</p>${go('Close the account')}</${tag}>`;
  verdicts([
    ['two sections', two('section'), 2, 'main-actions'],
    ['two sections of one class', two('section', ' class="panel"'), 2, 'main-actions'],
    ['two sections, the same verb, each naming its thing', ['draft', 'report'].map((t) => `<section class="panel"><h2>The ${t}</h2>${go(`Save the ${t}`)}</section>`).join(''), 2, 'main-actions'],
    ['the same choice in items of one form', `<form><ul>${['Basic', 'Pro'].map((t) => `<li><h3>${t}</h3>${go(`Choose ${t}`)}</li>`).join('')}</ul></form>`, 2, 'main-actions'],
    ['two items of one list',`<ul>${two('li')}</ul>`, 2, 'main-actions'],
    ['two parts of one form', `<form>${two('div')}</form>`, 1, 'main-actions'],
    ['two sections of one form', `<form>${two('section', ' class="panel"')}</form>`, 1, 'main-actions'],
    ['two buttons of one row', `<div>${go('Save the draft')}${go('Close the account')}</div>`, 1, 'main-actions'],
    ['the words of an action in the text of its block', '<ul>'.concat(['Save the draft', 'Close the account'].map((t) => `<li><p>${t} from here.</p>${go(t)}</li>`).join(''), '</ul>'), 2, 'main-actions'],
    ['the same verb, on things the blocks do not name', `<div class="card"><p>One</p>${go('Send the invoice')}</div><div class="card"><p>Two</p>${go('Send the report')}</div>`, 2, 'main-actions'],
    ['cards with the same action on their own thing', card('Small plan', 'Buy the small plan') + card('Large plan', 'Buy the large plan'), 0],
    ['cards, one of them marked as the best', card('Basic', 'Choose Basic') + card('Pro', 'Choose Pro', 'card card--best'), 0],
    ['cards with one text', card('Basic', 'Choose') + card('Pro', 'Choose'), 0],
    ['cards with different actions', card('Basic', 'Start the trial') + card('Company', 'Call the office'), 2, 'main-actions'],
  ]);
  test('in German the verb may come last', () => {
    const li = (name) => `<li><h3>${name}</h3>${go(`${name} wählen`)}</li>`;
    assert.equal(run(`<ul>${li('Basis')}${li('Profi')}</ul>`, { lang: 'de' }).code, 0);
  });
});

describe('the header and the footer of a card, of a dialog and of the site', () => {
  const go = (text, c = 'btn-primary') => `<button class="${c}">${text}</button>`;
  verdicts([
    ['the footer of a card is part of it', `<main><div class="card"><p>Ten seats</p>${go('Save the draft')}<footer>${go('Close the account')}</footer></div></main>`, 1, 'main-actions'],
    ['the footer of a card, on a page with no main', `<div class="card"><p>Ten seats</p>${go('Save the draft')}<footer>${go('Close the account')}</footer></div>`, 2, 'main-actions'],
    ['the header of the site inside the wrapper of a framework', `<div id="root"><header>Acme ${go('Sign up')}</header><main><p>Hello</p>${go('Send the invoice')}</main></div>`, 0],
    ['a header in a wrapper, on a page with no main', `<div id="root"><header>${go('Sign up')}</header><div><p>Hello</p>${go('Send the invoice')}</div></div>`, 2, 'main-actions'],
    ['a button named after the footer it stands in', `<dialog>${go('Send the invoice', 'modal-footer__btn--primary')}${go('Keep the draft', 'modal-footer__btn')}</dialog>`, 0],
  ]);
});

describe('a field named by the button beside it', () => {
  const icon = (name) => `<button aria-label="${name}"><svg></svg></button>`;
  verdicts([
    ['a search form with an icon', `<form action="/search"><input name="q" aria-label="Search">${icon('Search')}</form>`, 0],
    ['a search form with an input that sends', '<form action="/search"><input name="q" aria-label="Search"><input type="submit" value="Search"></form>', 0],
    ['no form, and a magnifier', `<div><input name="q" aria-label="Search">${icon('Search')}</div>`, 0],
    ['a magnifier beside a field in its own wrapper', `<div><div class="box"><input aria-label="Search the shop"></div>${icon('Search')}</div>`, 0],
    ['a search with a placeholder', `<form role="search"><input type="search" placeholder="Search the docs" aria-label="Search the docs">${icon('Search')}</form>`, 0],
    ['a magnifier named by its title', '<form action="/search"><input name="q" aria-label="Search"><button title="Search"><svg></svg></button></form>', 0],
    ['an English search on a page in another language', `<div lang="nb"><form action="/search"><input name="q" aria-label="Search">${icon('Search')}</form></div>`, 0],
    ['a search in a language with no list', `<form action="/search" lang="nb"><input name="q" aria-label="Søk">${icon('Søk')}</form>`, 2, 'no-visible-label'],
    ['a search known only by where its form goes', '<form action="/shop/search?in=all"><input name="term" aria-label="Postcode"><button>Go</button></form>', 2, 'no-visible-label'],
    ['a search whose button says "Go"','<form role="search"><input type="search" aria-label="Search"><button>Go</button></form>', 2, 'no-visible-label'],
    ['a search for something the page does not say', '<form role="search"><input type="search" aria-label="Postcode"><button>Search</button></form>', 2, 'no-visible-label'],
    ['a comment and the button that posts it', '<form><textarea aria-label="Comment"></textarea><button>Post the comment</button></form>', 2, 'no-visible-label'],
    ['a password beside "Save your changes"', '<form><input type="password" aria-label="Your password"><button>Save your changes</button></form>', 1, 'no-visible-label'],
    ['an account number beside "Close account"', '<form><input aria-label="Account number"><button>Close account</button></form>', 1, 'no-visible-label'],
    ['a password beside the eye that shows it', `<div><input type="password" aria-label="Password">${icon('Show password').replace('<button', '<button type="button"')}</div>`, 1, 'no-visible-label'],
    ['an email beside a magnifier', `<div><input type="email" aria-label="Email">${icon('Search')}</div>`, 1, 'no-visible-label'],
    ['a search with no button', '<form role="search"><input type="search" aria-label="Search"></form>', 1, 'no-visible-label'],
  ]);
  test('in Italian too', () => assert.equal(run(`<form action="/cerca"><input name="q" aria-label="Cerca nel sito">${icon('Cerca')}</form>`, { lang: 'it' }).code, 0));
  test('one "not checked" that a person has looked at can be excused with a reason, which is printed', () => {
    const body = '<form><textarea id="c" aria-label="Comment"></textarea><button>Post the comment</button></form>';
    assert.match(run(body).out, /--allow/);
    const r = run(body, { args: ['--allow', '#c=the button says it, and it is the only field'] });
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^excused {2}no-visible-label.*the only field/m);
  });
  test('a size that was not measured cannot be excused as if it had been', () => {
    assert.equal(run('<button class="s">Print the page</button>', { css: 'button.s{min-height:0;min-width:0}', args: ['--allow', '.s=looks fine'] }).code, 2);
  });
});

describe('labels hidden, or not, by the styles', () => {
  const label = '<label for="a" class="q">Name</label><input id="a">';
  const cases = (code, list) => list.map(([css, body = label]) => [css, body, code, 'no-visible-label', css]);
  verdicts(cases(1, [
    ['.q{margin-left:-9999px}'], ['.q{color:transparent}'], ['.q{color:rgba(0,0,0,0)}'], ['.q{color:rgb(0 0 0 / 0%)}'], ['.q{color:#0000}'],
    ['.q{display:block;transform:scale(0)}'], ['.q{display:block;scale:0}'], ['.q{display:block;height:0;overflow:hidden}'], ['.q{display:inline-block;max-height:0;overflow:hidden}'],
    ['.q{position:fixed;inset:-9999px auto auto -9999px}'], ['.q{display:block;translate:-9999px}'], ['.q{font:0/0 a}'], ['.q{filter:opacity(0)}'], ['.q{opacity:.01}'],
    ['.r{display:flex}.q{transform:scale(0)}', `<div class="r">${label}</div>`],
    ['.q{font-size:0}', '<label for="a" class="q"><span>Name</span></label><input id="a">'],
  ]));
  verdicts(cases(0, [
    ['.q{position:absolute;top:50%;transform:translateY(-130%)}'], ['.q{position:absolute;transform:translateY(-100%) scale(.75)}'], ['.q{position:relative;top:-120%}'],
    ['.q{font-size:0}.q span{font-size:16px}', '<label for="a" class="q"><span>Name</span></label><input id="a">'],
    ['.q{color:transparent}.q span{color:#111}', '<label for="a" class="q"><span>Name</span></label><input id="a">'],
    ['.q{color:transparent;background:linear-gradient(red,blue);background-clip:text}'],
    ['@keyframes in{from{opacity:0}to{opacity:1}}.q{opacity:0;animation:in .3s forwards}'],
    ['.q{margin-left:-4px}'], ['.q{color:rgb(0,0,0)}'], ['.q{color:rgb(255 255 0)}'], ['.q{display:block;height:20px;overflow:hidden}'], ['.q{height:0}'], ['.q{transform:none;opacity:1}'], ['@media print{.q{display:none}}'],
  ]));
  verdicts(cases(2, [
    ['.q{height:0;overflow:hidden}'], ['.q{transform:scale(0)}'], ['.q{text-indent:-9999px}'], // no effect on an inline element: is it one?
    ['.q{opacity:0;animation:in .3s}'], ['.q{opacity:0;animation:unknown .3s forwards}'], ['input:focus ~ .q,.q:focus-within{opacity:1}.q{opacity:0}'], ['.q{opacity:0}.q:has(+ input:not(:placeholder-shown)){opacity:1}'],
    ['@media (max-width:600px){.q{display:none}}'], ['.q{display:none}@media (min-width:600px){.q{display:block}}'],
    ['.q{position:absolute;left:-100%}'], ['.q{display:block;transform:translateX(-100%)}'],
    ['.q{display:block;width:0;flex:1;overflow:hidden}'], ['.q{display:block;height:0;min-height:20px;overflow:hidden}'], // it may grow
    ['.q{display:block;height:0;padding:20px;overflow:hidden}'],
  ]));
  test('the reason names what to look at, and how to answer', () => assert.match(run(label, { css: '.q{position:absolute;left:-100%}' }).out, /NOT CHECKED {2}no-visible-label.*left.*--allow/));
});

test('"OK" alone in a dialog that asks something is not checked', () => {
  const r = run('<dialog><p>Delete everything?</p><button>OK</button></dialog>');
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /^NOT CHECKED {2}vague-text/m);
  assert.equal(run('<dialog><p>The import has ended.</p><button>OK</button></dialog>').code, 0);
});
