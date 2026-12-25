// The pictures with words on them. Each card returns what is under the words and the words apart, with their
// boxes, so the generator can measure the contrast of every line and refuse a line that leaves the margin.
import { BRAND, COPPER as C, LINKS, SLATE as S, WORDS } from '../../../brand/source/brand.mjs';
import { appTile, glass, place, room, scene, THEME } from './art.mjs';
import { block } from './text.mjs';

const T = THEME.dark;
const HEAD = 650;
const BODY = 450;
const card = (w, h, margin, under, blocks) => ({ w, h, margin, under, words: blocks.map((b) => b.svg).join(''), boxes: blocks.map((b) => b.box) });
/** The mark and the name, as a small signature. */
const signature = (f, x, y, size) => { const s = size * 0.62; const cap = f.capHeight(s, HEAD);
  return { tile: place(appTile(`sg${Math.round(size)}`, 'dark'), x, y, size), name: block(f, { text: BRAND.name, x: x + size * 1.32, y: y + (size - cap) / 2, size: s, weight: HEAD, fill: T.text }) }; };

/** Headline, one line of explanation, the mark in its light. Portrait and square formats. */
function portrait(f, words, w, h, { head, sub, size, margin, floor, foot, id, echoes = 3 }) {
  const max = w - margin * 2; const sig = signature(f, margin, margin, 76 * (w / 1080));
  const title = block(f, { text: words.promise, x: margin, y: margin + 150 * (w / 1080), size: head, weight: HEAD, max, leading: 1.1, balance: true, fill: T.text });
  const what = block(f, { text: words.what, x: margin, y: title.bottom + head * 0.62, size: sub, weight: BODY, max, leading: 1.34, fill: T.muted });
  const last = foot ? [block(f, { text: foot, x: margin, y: h - margin - f.capHeight(sub, BODY), size: sub, weight: BODY, fill: C[300] })] : [];
  const under = room(`${id}r`, w, h, { x: w / 2, y: floor - size * 0.25 }) + scene(`${id}s`, { cx: w / 2, floor, size, echoes, step: 1.2 }) + sig.tile;
  return card(w, h, margin, under, [sig.name, title, what, ...last]);
}
/** Words at the left, the mark at the right. Wide formats. */
function wide(f, words, w, h, { id, margin, head, sub, size, foot = LINKS.code, text = words.promise, what = words.what, gap = 0.55 }) {
  const max = w * 0.56 - margin; const sig = signature(f, margin, margin, head * 0.74);
  const title = block(f, { text, x: margin, y: margin + head * 1.75, size: head, weight: HEAD, max, leading: 1.1, balance: true, fill: T.text });
  const more = block(f, { text: what, x: margin, y: title.bottom + head * gap, size: sub, weight: BODY, max, leading: 1.36, fill: T.muted });
  const last = block(f, { text: foot, x: margin, y: h - margin - f.capHeight(sub, BODY), size: sub, weight: BODY, fill: C[300] });
  const cx = w * 0.785; const floor = h * 0.5 + size * 0.36;
  return card(w, h, margin, room(`${id}r`, w, h, { x: cx, y: h * 0.5 }) + scene(`${id}s`, { cx, floor, size, echoes: 3, step: 1.23 }) + sig.tile, [sig.name, title, more, last]);
}

export const opening = (f, lang) => portrait(f, WORDS[lang], 1080, 1350, { id: 'op', head: 100, sub: 42, size: 560, margin: 80, floor: 1190 });
export const square = (f, lang) => portrait(f, WORDS[lang], 1080, 1080, { id: 'sq', head: 92, sub: 38, size: 400, margin: 76, floor: 980 });
export const tall = (f, lang) => portrait(f, WORDS[lang], 1080, 1920, { id: 'ta', head: 95, sub: 46, size: 680, margin: 110, floor: 1580, foot: LINKS.code });
export const linkPreview = (f, lang) => wide(f, WORDS[lang], 1200, 630, { id: 'li', margin: 64, head: 62, sub: 27, size: 330 });
/** What appears when a page of the site is shared. */
export const site = (f) => wide(f, WORDS.en, 1200, 630, { id: 'si', margin: 64, head: 50, sub: 27, size: 330, gap: 0.85, text: WORDS.en.departments, what: WORDS.en.departmentsSub, foot: LINKS.site });
export const github = (f) => wide(f, WORDS.en, 1280, 640, { id: 'gh', margin: 64, head: 64, sub: 28, size: 340 });
export const thumbnail = (f, lang) => wide(f, WORDS[lang], 1920, 1080, { id: 'yt', margin: 100, head: 104, sub: 46, size: 600, foot: LINKS.code });
/** YouTube shows a different part of the banner on each device: words and mark stay in the middle. */
export function banner(f) {
  const w = 2560; const h = 1440; const x = w / 2 - 500; const sig = signature(f, x, h / 2 - 116, 58);
  const title = block(f, { text: WORDS.en.promise, x, y: h / 2 - 10, size: 48, weight: HEAD, max: 440, leading: 1.12, fill: T.text });
  const under = room('bar', w, h, { x: w / 2 + 340, y: h / 2 }) + scene('bas', { cx: w / 2 + 380, floor: h / 2 + 118, size: 300, echoes: 4, step: 1.3 }) + sig.tile;
  return card(w, h, 60, under, [sig.name, title]);
}

/** The first seconds of the film with no word in it: words can be laid over it, in any language. */
export const bareOpening = () => card(1080, 1350, 80, room('br', 1080, 1350, { x: 540, y: 760 }) + scene('bs', { cx: 540, floor: 960, size: 760, echoes: 4, step: 1.2 }), []);

export function problem(f, lang) {
  const x = 80; const words = WORDS[lang]; const y = 392;
  const file = block(f, { text: 'CLAUDE.md', x: x + 116, y: y + 46, size: 34, weight: 500, fill: T.muted });
  const rule = block(f, { text: words.problem, x: x + 52, y: y + 168, size: 96, weight: HEAD, max: 816, leading: 1.12, fill: T.text });
  const high = rule.bottom - y + 84;
  const why = block(f, { text: words.problemWhy, x, y: y + high + 88, size: 50, weight: BODY, max: 920, leading: 1.36, fill: T.text });
  const lamps = [0, 1, 2].map((i) => `<circle cx="${x + 40 + i * 24}" cy="${y + 58}" r="7" fill="${S[600]}"/>`).join('');
  const bar = `<path d="M${x + 1} ${y + 104}h918" stroke="${S[0]}" stroke-opacity=".14" stroke-width="1.500"/>`;
  return card(1080, 1350, 80, room('pr', 1080, 1350, { x: 1010, y: 1330, power: 0.8 }) + glass('pg', x, y, 920, high) + lamps + bar, [file, rule, why]);
}
export function limits(f, lang) {
  const x = 80; const words = WORDS[lang]; const inner = 760;
  const title = block(f, { text: words.limits, x, y: 150, size: 88, weight: HEAD, max: 920, leading: 1.1, balance: true, fill: T.text });
  const rows = words.limitsList.reduce((all, text) => { const y = all.length ? all.at(-1).y + all.at(-1).h + 30 : title.bottom + 96;
    const t = block(f, { text, x: x + 112, y: y + 52, size: 46, weight: 500, max: inner, leading: 1.34, fill: T.text }); const h = t.bottom - y + 56;
    return [...all, { y, h, t }]; }, []);
  // A hollow ring: not done yet. The filled ball is the person who decides, and is not used here.
  const under = rows.map(({ y, h }, i) => `${glass(`lg${i}`, x, y, 920, h, 28)}<circle cx="${x + 60}" cy="${y + 70}" r="15" fill="none" stroke="${C[300]}" stroke-width="5"/>`).join('');
  return card(1080, 1350, 80, room('lr', 1080, 1350, { x: 540, y: 1460, power: 0.9 }) + under, [title, ...rows.map((r) => r.t)]);
}
export function closing(f, lang, { words = WORDS[lang], address = LINKS.code, size = 92 } = {}) {
  const x = 80;
  const title = block(f, { text: words.ask, x, y: 520, size, weight: HEAD, max: 920, leading: 1.1, balance: true, fill: T.text });
  const py = title.bottom + 72; const link = block(f, { text: address, x: x + 48, y: py + 46, size: 50, weight: HEAD, max: 824, fill: C[300] });
  const plan = block(f, { text: words.preview, x: x + 48, y: link.bottom + 40, size: 40, weight: 500, max: 824, fill: T.text }); const high = plan.bottom - py + 50;
  const fine = block(f, { text: words.fine, x, y: py + high + 64, size: 40, weight: BODY, max: 920, leading: 1.36, fill: T.muted });
  const under = room('cr', 1080, 1350, { x: 540, y: 300 }) + scene('cs', { cx: 540, floor: 416, size: 320, echoes: 4, step: 1.3 }) + glass('cg', x, py, 920, high, 28);
  return card(1080, 1350, 72, under, [title, link, plan, fine]);
}
/** Transparent: only the plate and the words. The picture behind is the film, so the plate is nearly solid. */
export function lowerThird(f, lang, words = WORDS[lang]) {
  const w = 1080; const h = 140; const name = block(f, { text: BRAND.name, x: 190, y: 31, size: 38, weight: HEAD, fill: T.text });
  const sub = block(f, { text: words.lowerThirdSub, x: 190, y: 82, size: 30, weight: 500, fill: C[300] }); const wide_ = Math.max(name.box.x + name.box.w, sub.box.x + sub.box.w) + 44 - 60;
  const under = `<rect x="60" y="8" width="${wide_}" height="116" rx="26" fill="${S[900]}" fill-opacity=".96"/><rect x="61" y="9" width="${wide_ - 2}" height="114" rx="25" fill="none" stroke="${S[400]}" stroke-opacity=".6" stroke-width="2"/>${place(appTile('lt', 'dark'), 82, 26, 80)}`;
  return { ...card(w, h, 60, under, [name, sub]), clear: true, marginY: 0 };
}
