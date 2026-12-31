// Emberdoor: finds what a page offers as proof, in English and Italian. Apache-2.0. Pure functions.
//
// What the words of a page claim is decided in lib/claim-rule.mjs; this file reads the page round them:
// boxes, logos, structured data and the place of a name.

import { walk, textOf, blocksOf, decode } from './read-page.mjs';
import { isSignature } from './signature.mjs';
import { NUM, OFFER, proofIn, SIGNED } from '../../../lib/claim-rule.mjs';

export const LANGUAGES = ['en', 'it'];

const words = (s) => s.split(/\s+/).filter((w) => /\p{L}/u.test(w)).length;
const label = (e) => `${e.attrs.class ?? ''} ${e.attrs.id ?? ''}`;
const QUOTE_BOX = /(?:^|[-_ ])(?:testimonials?|testimonianz[ae]|recension[ei]|customer[-_]?quotes?|reviews|review[-_]?(?:card|quote|item|text))(?:$|[-_ ])/i;
const LOGO_BOX = /logo[-_]?(?:wall|strip|grid|cloud|list|bar|row|s\b)|(?:^|[-_ ])(?:clients?|customers?|partners?|trusted(?:[-_]by)?|as[-_]seen(?:[-_](?:in|on))?|clienti|partners)(?:$|[-_ ])|(?:client|customer|partner|brand)[-_]?logos?/i;
const LOGO_HEADING = /trusted by|our (?:clients|customers|partners)|as seen (?:in|on)|featured in|used by|i nostri (?:clienti|partner)|hanno scelto|dicono di noi|si fidano di noi|scelto da|chi ci ha scelto/i;
const SIGNATURE = /\s*(?:—|–|--)\s*\p{Lu}[\p{L}\p{N}.,&' -]{1,60}$/u;
// Words in quotation marks, then at most a name: no word of it starts with a small letter.
const MARKED = /^[“"«]([^“”"«»]{1,2000})[”"»]\s*(?!.*(?:^|\s)\p{Ll}).{0,60}$/u;
const SIGNER = new Set(['cite', 'footer', 'figcaption']);
// A few words that end like a sentence are a review ("Best plumbers ever!"); a name or a role is not.
const isSentence = (text) => /[.!?…][”"»]?$/.test(text) && /(?:^|\s)\p{Ll}/u.test(text);

function elements(root) {
  const out = [];
  walk(root, (n) => { if (n.tag) out.push(n); });
  return out;
}

const under = (e, outer) => { for (let p = e; p; p = p.parent) if (outer.has(p)) return true; return false; };
/** The outermost `cite`, `footer` or `figcaption` inside a box that holds an element; null when there is none. */
const signerOf = (e, box) => { let found = null; for (let p = e; p && p !== box; p = p.parent) if (SIGNER.has(p.tag)) found = p; return found; };
// One to four capitalised words, then nothing, or a comma, a dash or a bracket and a role.
const NAME = /^(?:—|–|-)?\s*\p{Lu}[\p{L}.'’-]{0,40}(?:\s+(?:(?:de|di|da|van|von|of)\s+)?\p{Lu}[\p{L}.'’-]{0,40}){0,3}(?:\s*(?:$|[,(—–])|\s+-)/u;
/** Whether the text in the place of a name is a review: a sentence, or five words that do not start like a name. */
const speaks = (text, parts = text) => (isSentence(text) || (words(text) >= 5 && !NAME.test(text))) && !isSignature(parts);
/**
 * The text of a block with a comma where the markup divides it: at a line break, and between two elements with nothing
 * but space between them. One word in bold inside a sentence divides nothing.
 */
const inParts = (b) => b.element.children.filter((c) => c.tag || c.text.trim())
  .map((c, i, all) => (c.tag === 'br' || (c.tag && all[i - 1]?.tag) ? ' , ' : ' ') + (c.tag ? textOf(c) : decode(c.text))).join('');

/**
 * Each paragraph of a quotation box is judged by itself, so that the source of one review never stands for the one
 * beside it. Headings are left out, and so is the place of the name, unless a review stands there; a box with nothing
 * longer is judged whole.
 */
function quotesIn(box) {
  const claim = (match, at, element) => ({ kind: 'quotation', what: 'a quotation', match, at, element });
  const signers = elements(box).filter((e) => e !== box && signerOf(e, box) === e).flatMap((e) => blocksOf(e));
  const signed = signers.filter((b) => speaks(b.text, inParts(b))).map((b) => claim(b.text, b.at, b.element));
  const whole = () => {
    const own = claim(textOf(box, SIGNER), box.at, box);
    if (words(own.match) >= 5) return [own, ...signed];
    return signed.length ? signed : signers.filter((b) => words(b.text) >= 5).map((b) => claim(b.text, b.at, b.element));
  };
  if (['q', 'span'].includes(box.tag)) return whole();
  const parts = blocksOf(box).filter((b) => !signerOf(b.element, box)).map((b) => {
    const signer = b.element.children.filter((c) => SIGNER.has(c.tag)).map((c) => textOf(c)).find((s) => s && b.text.endsWith(s));
    const text = (signer ? b.text.slice(0, -signer.length) : b.text).replace(SIGNATURE, (s) => (speaks(s.replace(/^[\s—–-]+/, '')) ? s : '')).trim();
    const [q, more] = b.element.children.filter((c) => c.tag === 'q').map((c) => textOf(c));
    const marked = q && !more ? text.replace(q, () => `“${q}”`) : text;
    return { ...b, text: MARKED.exec(marked)?.[1].trim() ?? text };
  });
  const said = parts.filter((b) => words(b.text) >= 5 || isSentence(b.text));
  const plain = said.filter((b) => !/^h[1-6]$/.test(b.element.tag));
  const chosen = plain.length ? plain : said;
  return chosen.length ? [...chosen.map((b) => claim(b.text, b.at, b.element)), ...signed] : whole();
}

function quotations(boxes) {
  const all = new Set(boxes);
  return boxes.filter((e) => !under(e.parent, all)).flatMap(quotesIn);
}

const imageName = (e) => {
  const alt = (e.attrs.alt ?? e.attrs['aria-label'] ?? e.attrs.title ?? '').trim();
  const file = (e.attrs.src ?? '').split(/[?#]/)[0].split('/').pop() ?? '';
  return alt || file || `an unnamed ${e.tag}`;
};

/** Pictures in a box, or a section, that presents them as customers or partners. */
function logos(all) {
  const zones = all.filter((e) => LOGO_BOX.test(label(e)) && !['body', 'html'].includes(e.tag));
  for (const heading of all.filter((e) => /^h[1-6]$/.test(e.tag) || /(?:^|[-_ ])(?:title|heading|eyebrow)(?:$|[-_ ])/i.test(label(e)))) {
    if (LOGO_HEADING.test(textOf(heading)) && heading.parent) zones.push(heading.parent);
  }
  const found = new Map();
  for (const zone of zones) {
    walk(zone, (n) => {
      if (n.tag === 'img' || n.tag === 'svg' || n.tag === 'image') found.set(n, { kind: 'logo', what: 'a logo shown as a customer or partner', match: imageName(n), at: n.at, element: n });
    });
  }
  return [...found.values()];
}

/** Ratings and reviews declared for search engines in JSON-LD. */
function structured(all) {
  const out = [];
  for (const script of all.filter((e) => e.tag === 'script' && /ld\+json/i.test(e.attrs.type ?? ''))) {
    let data;
    try { data = JSON.parse(script.raw); } catch { continue; }
    const queue = [data];
    while (queue.length) {
      const value = queue.pop();
      if (!value || typeof value !== 'object') continue;
      if (value.ratingValue !== undefined) out.push({ kind: 'rating', what: 'a rating in structured data', match: String(value.ratingValue), at: script.at, element: script });
      if (typeof value.reviewBody === 'string') out.push({ kind: 'quotation', what: 'a review in structured data', match: value.reviewBody, at: script.at, element: script });
      queue.push(...Object.values(value));
    }
  }
  return out;
}

const BARE_FIGURE = new RegExp(`^(?:${NUM})\\s?(?:k|K|M)?\\s?(\\+|%|x|×)?$`);

/** A figure that stands alone in its own box is read together with the label beside it. */
function joinFigures(blocks) {
  return blocks.map((block, i) => {
    const bare = BARE_FIGURE.exec(block.text);
    const next = blocks[i + 1];
    const beside = next && (next.element.parent === block.element.parent || next.element.parent === block.element);
    if (!bare || !beside || words(next.text) > 6) return block;
    return { ...block, text: `${block.text} ${next.text}`, joined: Boolean(bare[1]), taken: next };
  });
}

function textClaims(root, all) {
  const out = [];
  const blocks = joinFigures(blocksOf(root).filter((b) => b.element.tag !== 'title' || b.text));
  for (const block of blocks) {
    const found = proofIn(block.text);
    for (const f of found) out.push({ ...f, block: block.text, at: block.at, element: block.element });
    if (found.length === 0 && block.joined && !OFFER.test(block.text) && words(block.text) >= 1) {
      out.push({ kind: 'number', what: 'a large figure with a label', match: block.text, block: block.text, at: block.at, element: block.element });
    }
    for (const signed of block.text.matchAll(SIGNED)) out.push({ kind: 'quotation', what: 'a signed quotation', match: signed[1].trim(), block: block.text, at: block.at, element: block.element });
  }
  for (const e of all) {
    const texts = [e.tag === 'meta' ? e.attrs.content : null, e.attrs.alt, e.attrs['aria-label']].filter(Boolean).map(decode);
    for (const text of texts) for (const f of proofIn(text)) out.push({ ...f, block: text, at: e.at, element: e });
  }
  return out;
}

/** Every claim in a parsed page, in page order. */
export function claimsOf(root) {
  const all = elements(root);
  const boxes = all.filter((e) => ['blockquote', 'q'].includes(e.tag) || QUOTE_BOX.test(label(e)));
  const inBox = new Set(boxes);
  const fromText = textClaims(root, all).filter((f) => f.kind !== 'quotation' || !under(f.element, inBox));
  return [...quotations(boxes), ...logos(all), ...structured(all), ...fromText].sort((a, b) => a.at - b.at);
}

const SLOT_TEXT = /\[\s*(?:empty|proof needed|vuoto|prova da fornire)\s*(?::\s*([^\]]*))?\]/gi;

/** Slots marked as empty: listed for the owner. A marked slot that shows nothing is a finding. */
export function slotsOf(root) {
  const all = elements(root);
  const open = [];
  const unseen = [];
  for (const e of all.filter((x) => x.attrs['data-proof-slot'] !== undefined)) {
    let hidden = false;
    for (let p = e; p; p = p.parent) if (p.attrs.hidden !== undefined || /display\s*:\s*none|visibility\s*:\s*hidden/i.test(p.attrs.style ?? '')) hidden = true;
    const text = textOf(e);
    (hidden || !text ? unseen : open).push({ text: text || e.attrs['data-proof-slot'] || e.tag, at: e.at, element: e });
  }
  for (const block of blocksOf(root)) {
    for (const m of block.text.matchAll(SLOT_TEXT)) {
      if (!open.some((s) => s.text.includes(m[0]))) open.push({ text: m[0], at: block.at, element: block.element });
    }
  }
  return { open, unseen };
}
