/**
 * The visual companion of a design decision: the approaches of a `design.v1` record side by side, each with its
 * mockup, and which one was chosen written back into the record. It changes that one file and no other.
 *
 * It writes what was chosen and never who chose: whoever holds the address can press the button, so a decision
 * `decidedBy: "human"` is written only from what the person says in the chat.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { faultOf } from './drawing.mjs';
import { icon } from './live.mjs';
import { bodyOf } from './server.mjs';

const PAGE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'page');
const JS = 'text/javascript; charset=utf-8';
const JSON_TYPE = 'application/json; charset=utf-8';
const HTML = 'text/html; charset=utf-8';
const FILES = { '/': ['companion.html', HTML], '/page.css': ['page.css', 'text/css; charset=utf-8'], '/companion.css': ['companion.css', 'text/css; charset=utf-8'], '/companion.mjs': ['companion.mjs', JS] };
/** A mockup is a drawing: it runs nothing, asks nobody for anything and cannot reach the page around it. */
export const DRAWING_ONLY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'; frame-ancestors 'self'; sandbox";
const MOST_BYTES = 1_000_000;

/** A reason to stop, in words for the person. */
export class CannotShow extends Error {}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
export const fileNameOf = (approach) => `${approach.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.html`;

function plainText(file) {
  let stat;
  try { stat = fs.lstatSync(file); } catch { return null; }
  if (!stat.isFile() || stat.size > MOST_BYTES) return null;
  return fs.readFileSync(file, 'utf8');
}

/** The record as it is on the disk now. */
export function readDesign(file) {
  const text = plainText(file);
  if (text === null) throw new CannotShow('The design record is not there, is a link, or is too large.');
  let design;
  try { design = JSON.parse(text); } catch { throw new CannotShow('The design record is not JSON.'); }
  const named = isObject(design) && design.schema === 'design.v1' && Array.isArray(design.approaches) && design.approaches.length >= 2 && design.approaches.every((a) => isObject(a) && typeof a.name === 'string' && typeof a.tradeoffs === 'string');
  if (!named) throw new CannotShow('That file is not a design.v1 record with at least two approaches.');
  const files = design.approaches.map((a) => fileNameOf(a.name));
  const [none, twice] = [files.indexOf('.html'), files.find((f, i) => files.indexOf(f) !== i)];
  if (none >= 0) throw new CannotShow(`The name of approach ${none + 1} has no Latin letter and no digit, so no file can be named after it. Add one to the name.`);
  if (twice) throw new CannotShow(`Two approaches would show the same drawing, ${twice}. Give them names that differ in their letters or digits.`);
  return design;
}

/** The record with the choice in it. A choice made again takes the place of the one before. */
export const withChoice = (design, index) => ({ ...design, approaches: design.approaches.map((a, i) => ({ ...a, chosen: i === index })) });

function save(file, design) {
  const next = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(next, `${JSON.stringify(design, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
  try { fs.chmodSync(next, fs.statSync(file).mode & 0o777); fs.renameSync(next, file); } catch (e) { fs.rmSync(next, { force: true }); throw e; }
}

/** The drawing of an approach: `{ html }`, `{ fault }` when it holds something that is not on the list, or `{}`. */
export function drawingOf(mockups, name) {
  const html = plainText(path.join(mockups, fileNameOf(name)));
  if (html === null) return {};
  const fault = faultOf(html);
  return fault ? { fault } : { html };
}

const about = (design, mockups) => ({
  intent: typeof design.intent === 'string' ? design.intent : '', approved: isObject(design.approval),
  approaches: design.approaches.map(({ name, tradeoffs, chosen }, i) => {
    const { html, fault = null } = drawingOf(mockups, name);
    return { index: i, name, tradeoffs, chosen: chosen === true, file: fileNameOf(name), drawn: html !== undefined, fault };
  }),
});

export function companionRoute({ file, mockups }) {
  const choose = async (request, send) => {
    // A form of another page can send a POST without asking first; it cannot send this type or hide its origin.
    if (!request.headers.origin || request.headers['content-type'] !== 'application/json') return send(403, 'text/plain; charset=utf-8', 'Refused.\n');
    let asked = {};
    try { asked = JSON.parse(await bodyOf(request)) ?? {}; } catch { /* no approach is named, and that is refused below */ }
    const { index, name } = asked;
    const design = readDesign(file);
    if (!Number.isInteger(index) || !design.approaches[index]) return send(400, 'text/plain; charset=utf-8', 'There is no such approach.\n');
    if (isObject(design.approval)) return send(409, 'text/plain; charset=utf-8', 'This design was already approved. Changing it here would undo the approval.\n');
    if (design.approaches[index].name !== name) return send(409, 'text/plain; charset=utf-8', 'The record was changed after this page was opened. Nothing was chosen.\n');
    const chosen = withChoice(design, index);
    save(file, chosen);
    return send(200, JSON_TYPE, JSON.stringify(about(chosen, mockups)));
  };
  const answer = async ({ path: asked, request, send }) => {
    if (request.method === 'POST') return asked === '/choose' ? choose(request, send) : false;
    if (asked === '/design') return send(200, JSON_TYPE, JSON.stringify(about(readDesign(file), mockups)));
    if (asked === '/icon.svg') return send(200, 'image/svg+xml', icon());
    if (asked.startsWith('/mockup/')) {
      // By name and not by place, so that a record written in another order cannot put a drawing under another name.
      const approach = readDesign(file).approaches.find((a) => asked === `/mockup/${fileNameOf(a.name)}`);
      const { html } = approach ? drawingOf(mockups, approach.name) : {};
      return html === undefined ? false : send(200, HTML, html, { 'Content-Security-Policy': DRAWING_ONLY });
    }
    const own = Object.hasOwn(FILES, asked) ? FILES[asked] : null;
    return own ? send(200, own[1], fs.readFileSync(path.join(PAGE, own[0]))) : false;
  };
  return async (question) => {
    try { return await answer(question); } catch (e) {
      if (!(e instanceof CannotShow)) throw e;
      return question.send(409, 'text/plain; charset=utf-8', `${e.message}\n`);
    }
  };
}
