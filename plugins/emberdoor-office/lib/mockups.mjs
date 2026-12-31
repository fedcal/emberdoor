/**
 * The visual companion of a design decision: the approaches of a `design.v1` record side by side, each with its
 * mockup, and the choice of the person written back into the record. It changes that one file and no other.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
  return design;
}

/** The record with the choice in it. A choice made again takes the place of the one before. */
export function withChoice(design, index) {
  const { name } = design.approaches[index];
  const said = (n) => `Approach "${n}" was chosen from its mockup`;
  const mine = design.approaches.map((a) => said(a.name));
  const others = (design.decisions ?? []).filter((d) => !mine.includes(d.decision));
  return { ...design, approaches: design.approaches.map((a, i) => ({ ...a, chosen: i === index })), decisions: [...others, { decision: said(name), decidedBy: 'human' }] };
}

function save(file, design) {
  const next = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(next, `${JSON.stringify(design, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
  try { fs.chmodSync(next, fs.statSync(file).mode & 0o777); fs.renameSync(next, file); } catch (e) { fs.rmSync(next, { force: true }); throw e; }
}

const about = (design, mockups) => ({
  intent: typeof design.intent === 'string' ? design.intent : '', approved: isObject(design.approval),
  approaches: design.approaches.map(({ name, tradeoffs, chosen }, i) => ({ index: i, name, tradeoffs, chosen: chosen === true, file: fileNameOf(name), drawn: plainText(path.join(mockups, fileNameOf(name))) !== null })),
});

export function companionRoute({ file, mockups }) {
  const choose = async (request, send) => {
    // A form of another page can send a POST without asking first; it cannot send this type or hide its origin.
    if (!request.headers.origin || request.headers['content-type'] !== 'application/json') return send(403, 'text/plain; charset=utf-8', 'Refused.\n');
    let index;
    try { ({ index } = JSON.parse(await bodyOf(request))); } catch { index = null; }
    const design = readDesign(file);
    if (!Number.isInteger(index) || !design.approaches[index]) return send(400, 'text/plain; charset=utf-8', 'There is no such approach.\n');
    if (isObject(design.approval)) return send(409, 'text/plain; charset=utf-8', 'This design was already approved. Changing it here would undo the approval.\n');
    const chosen = withChoice(design, index);
    save(file, chosen);
    return send(200, JSON_TYPE, JSON.stringify(about(chosen, mockups)));
  };
  return async ({ path: asked, request, send }) => {
    if (request.method === 'POST') return asked === '/choose' ? choose(request, send) : false;
    if (asked === '/design') return send(200, JSON_TYPE, JSON.stringify(about(readDesign(file), mockups)));
    if (asked === '/icon.svg') return send(200, 'image/svg+xml', icon());
    const number = /^\/mockup\/(\d{1,2})$/.exec(asked);
    if (number) {
      const approach = readDesign(file).approaches[Number(number[1])];
      const drawing = approach ? plainText(path.join(mockups, fileNameOf(approach.name))) : null;
      return drawing === null ? false : send(200, HTML, drawing, { 'Content-Security-Policy': DRAWING_ONLY });
    }
    const own = Object.hasOwn(FILES, asked) ? FILES[asked] : null;
    return own ? send(200, own[1], fs.readFileSync(path.join(PAGE, own[0]))) : false;
  };
}
