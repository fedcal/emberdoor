/** Frames that have not loaded, the text caret, and what the pages say is not seen (REQ-CRAFT-120). */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOMY, html, put, run, skip } from './animation-helpers.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const far = (src) => html(`<div style="height:15000px"></div><iframe loading="lazy" src="${src}" title="far"></iframe>`);

describe('a frame that has not loaded, and a caret that blinks', () => {
  test('a lazy frame far down is not read, of the same folder and of another site', { skip }, () => {
    const inner = path.basename(put('inner.html', '<p>inner</p>'));
    for (const src of [inner, 'https://other.invalid/']) {
      const r = run(far(src), ROOMY);
      assert.equal(r.code, 2, `${src}: ${r.all}`);
      assert.match(r.err, /NOT READ.*frame that cannot be entered/);
    }
  });
  const field = '<input autofocus value="x">';
  for (const [what, body] of [
    ['the page forbids inline styles', `<meta http-equiv="Content-Security-Policy" content="default-src 'self'">${field}`],
    ['the page sets the colour of the caret itself', `<style>input{caret-color:red!important}</style>${field}`],
    ['the field is in a frame', `<iframe srcdoc='${field}' title="f"></iframe><script>addEventListener("load", () => document.querySelector("iframe").contentDocument.querySelector("input").focus())</script>`],
  ]) test(`a still page is not taken to change when ${what}`, { skip }, () => {
    const r = run(html(body), ROOMY);
    assert.equal(r.code, 0, r.all);
  });
});

test('the pages and the skill say what may be missed below the first screen', () => {
  const EN = 'Below the first screen, only animations, frames, canvases and quick changes of an element\'s own style are noticed: an animated image, or anything else that a script moves there, may be missed.';
  const IT = 'Sotto la prima schermata si notano solo animazioni, riquadri, canvas e cambi rapidi dello stile proprio di un elemento: un\'immagine animata, o altro che uno script muove lì, può sfuggire.';
  for (const [file, sentence] of [
    ['site/src/content/docs/en/how-to/choose-a-palette.md', EN],
    ['site/src/content/docs/it/how-to/choose-a-palette.md', IT],
    ['plugins/emberdoor-dev/skills/apply-visual-style/SKILL.md', EN],
    ['plugins/emberdoor-dev/agents/frontend-performance-engineer.md', EN],
  ]) assert.ok(fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\s+/g, ' ').includes(sentence), file);
});
