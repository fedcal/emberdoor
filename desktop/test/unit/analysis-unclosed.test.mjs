/** What is opened in an analysis and never closed: a platform would hide all that follows, and a person would approve it unseen. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readAnalysis } from '../../src/core/tasks/analysis.mjs';
import { whole } from '../tasks/analysis-text.mjs';

const read = (goal, language = 'en') => readAnalysis(whole({ goal }, language), { language });
/** The goal begins on line 5 of the document. */
const LINE = 5;
const isRefused = (goal, sign, line = LINE) => {
  const { approvable, warning, missing } = read(goal);
  assert.deepEqual({ approvable, warning, missing }, { approvable: false, warning: 'left-open', missing: [`left-open:${line}:${sign}`] }, JSON.stringify(goal));
};
const isTaken = (goal) => {
  const { approvable, warning, missing } = read(goal);
  assert.deepEqual({ approvable, warning, missing }, { approvable: true, warning: null, missing: [] }, JSON.stringify(goal));
};
const NAMES = ['pre', 'script', 'details'];

describe('what is opened and never closed', () => {
  test('a comment that goes on to the end stops the approval, and the line is said', () => {
    for (const goal of ['<!-- a note', 'Why. <!--', 'Why. <!-- a note', '> <!-- a note', '- <!-- a note', '<!-- a note -- >', '<!-- a note ->', '<!-- a note --!>']) isRefused(goal, '<!--');
    isRefused('Why.\n\nMore.\n<!-- a note', '<!--', LINE + 3);
    assert.deepEqual(read('<!-- nota', 'it').missing, ['left-open:5:<!--']);
  });

  test('so does each element, in any letters, with attributes, and where the tag itself is not whole', () => {
    for (const name of NAMES) {
      for (const tag of [`<${name}>`, `<${name.toUpperCase()}>`, `<${name} class="a">`, `<${name}/>`, `<${name}\n>`, `<${name}`]) isRefused(`Why.\n\n${tag}`, `<${name}>`, LINE + 2);
      isRefused(`In the middle of <${name}> a line.`, `<${name}>`);
      isRefused(`> <${name}>`, `<${name}>`);
      isRefused(`| a |\n|---|\n| <${name}> |`, `<${name}>`, LINE + 2);
    }
  });

  test('the line is the one of the document also with the other line ends', () => {
    const text = whole({ goal: 'Why.\n\n<pre>' }).replaceAll('\n', '\r\n');
    assert.deepEqual(readAnalysis(text, { language: 'en' }).missing, ['left-open:7:<pre>']);
  });

  test('each is said once, the first one, so a long document has a short list', () => {
    const { missing } = read('<details>\n\n'.repeat(500) + '<!-- a note');
    assert.deepEqual(missing, ['left-open:5:<details>', 'left-open:1005:<!--']);
  });

  test('one that closes is taken, also in capital letters and with spaces where they are allowed', () => {
    for (const goal of ['<!-- a note -->\n\nWhy.', 'Why. <!-- a\nnote -->', '<!--\n\na note\n\n-->\n\nWhy.']) isTaken(goal);
    for (const name of NAMES) for (const close of [`</${name}>`, `</${name.toUpperCase()}>`]) isTaken(`<${name}>\n\nWhy.\n\n${close}`);
    isTaken('<details>\n\nWhy.\n\n</details  >');
    isTaken('Why <pre> it </pre > is.');
    isTaken('<details><summary>More</summary>\n\n<details>\n\nWhy.\n\n</details>\n\n</details>');
  });

  test('one of two that closes does not close the other', () => {
    isRefused('<details>\n\n<details>\n\nWhy.\n\n</details>', '<details>');
  });

  test('a form that only looks like the end does not close', () => {
    for (const name of NAMES) for (const close of [`</ ${name}>`, `< /${name}>`, `</${name}s>`, `</${name}`, `\\</${name}>`, `&lt;/${name}>`]) isRefused(`<${name}>\n\nWhy.\n\n${close}`, `<${name}>`);
    // At the beginning of a line GitHub takes only the plain form as the end of these two, and what follows would be read as HTML.
    for (const name of ['pre', 'script']) isRefused(`<${name}>\n\nWhy.\n\n</${name} >`, `<${name}>`);
  });
});

describe('where it is only text', () => {
  test('in a block of code, between backticks, after a backslash or as a reference it does no harm', () => {
    for (const sign of ['<!--', '<pre>', '<script>', '<details>', '</details>', '<!-- x -->']) {
      isTaken(`Why.\n\n\`\`\`\n${sign}\n\`\`\``);
      isTaken(`Why.\n\n~~~html\n${sign}\n~~~`);
      isTaken(`Why.\n\n    ${sign}`);
      isTaken(`The tag \`${sign}\` is text.`);
      isTaken(`Why.\n\n${sign.replace('<', '\\<')}`);
      isTaken(`Why.\n\n${sign.replace('<', '&lt;')}`);
    }
    for (const goal of ['<previous> is no tag of ours', 'a < pre and b > c', '<https://example.com/pre>', '<b>Bold</b>']) isTaken(goal);
  });

  test('the end of it there does not close what is open', () => {
    for (const name of NAMES) {
      const close = `</${name}>`;
      for (const code of [`\`\`\`\n${close}\n\`\`\``, `\`${close}\``, `    ${close}`, `<!-- ${close} -->`, `[a](https://example.com "${close}")`, `<b title="${close}">x</b>`, `| a |\n|---|\n| ${close} |`]) isRefused(`<${name}>\n\nWhy.\n\n${code}`, `<${name}>`);
    }
  });

  test('the end of another one, in a script, is a word of the script', () => {
    isRefused('<details>\n\n<script>\n</details>\n</script>', '<details>');
  });

  test('what looks like code is none on a platform when it is inside HTML', () => {
    isRefused('<details>\n```\n<!--\n```\n</details>', '<!--', LINE + 2);
    isRefused('<div>\n`<pre>`\n</div>', '<pre>', LINE + 1);
    isRefused('<!-- a --> `<pre>`', '<pre>');
    isTaken('<details>\n\n```\n<!--\n```\n\n</details>');
    isTaken('<!-- a note -->\n```\n<pre>\n```');
  });

  test('a comment that ends sooner in a browser, or not at all there, is not trusted', () => {
    isRefused('Why. <!--> <pre> -->', '<pre>');
    isRefused('Why. <!-- a --!> <pre> -->', '<pre>');
    isRefused('<div>\n<!--\n\n-->', '<!--', LINE + 1);
  });
});

test('the mark of the byte order at the beginning of a file does not move the line that is said', () => {
  assert.deepEqual(readAnalysis(`\ufeff${whole({ goal: '<details>' })}`, { language: 'en' }).missing, [`left-open:${LINE}:<details>`]);
});

test('a link that may lead elsewhere is in the same list: who approves looks only there', () => {
  const { approvable, missing } = read('[a][b]\n\n[b]: https://a.example\n[b]: https://b.example');
  assert.deepEqual({ approvable, missing }, { approvable: false, missing: ['shown-otherwise:'] });
});

test('a long hostile text is read in little time', () => {
  for (const one of ['<a "', '<pre>', '</pre>', '<!-- ', '<details>\n', '`<pre>` ', '<?', '<b>\n<!--\n\n-->\n']) {
    const began = performance.now();
    readAnalysis(one.repeat(Math.floor(200_000 / one.length)), { language: 'en' });
    assert.ok(performance.now() - began < 5000, `${JSON.stringify(one)}: ${Math.round(performance.now() - began)} ms`);
  }
});
