/** What a program can find against WCAG 2.2 AA on the page that is shown. A person finds more. */
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const AXE = await readFile(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

export const loadAxe = (s) => s.script(`${AXE}; true`);
/** `{ checked, wrong }`: how many rules passed, and each one that did not with its elements. */
export const runAxe = (s) => s.script(`axe.run(document, { runOnly: ${JSON.stringify(TAGS)} }).then((r) => ({ checked: r.passes.length, wrong: r.violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.target).join(' ')) }))`);
