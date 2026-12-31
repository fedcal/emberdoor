/**
 * The figures of the agents (brand/source/figures) as pieces of a screen. This is the only file that reads them. They come
 * as text of our own: `nodesOf` turns it into nodes, because the window parses no HTML, and refuses what no figure has.
 */
import { desk as drawDesk, figureMotion, figureStyle, portrait, tradeOf } from '../../../brand/source/figures/index.mjs';
import { poseOf } from '../core/engine/places.mjs';
import { useInterface } from './platform.mjs';

const TAGS = Object.freeze(['span', 'svg', 'g', 'path', 'rect', 'circle', 'ellipse']);
const ATTRIBUTES = /^(?:class|data-[a-z-]+|aria-hidden|focusable|viewBox|d|fill|fill-[a-z]+|stroke|stroke-[a-z]+|opacity|transform|transform-origin|x|y|x1|x2|y1|y2|cx|cy|r|rx|ry|width|height)$/;
const PIECE = /<(\/?)([a-zA-Z]+)((?:\s+[\w-]+="[^"]*")*)\s*(\/?)>|([^<]+)|(<)/g;
const read = (text) => text.replace(/&#(\d+);/g, (all, code) => String.fromCodePoint(Number(code)));

function attributesOf(text) {
  const all = [...text.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, name, value]) => [name, read(value)]);
  const strange = all.find(([name]) => !ATTRIBUTES.test(name));
  if (strange) throw new Error(`a figure has no attribute ${strange[0]}`);
  return Object.fromEntries(all);
}

/** The nodes of a figure, `{ tag, attributes, children }` or a text. */
export function nodesOf(markup) {
  const open = [{ tag: null, children: [] }];
  for (const [, closes, tag, attributes, alone, text, stray] of markup.matchAll(PIECE)) {
    if (stray || (tag && !TAGS.includes(tag))) throw new Error(`a figure has no such piece: ${tag ?? stray}`);
    if (text?.trim()) open.at(-1).children.push(read(text));
    if (closes && open.pop().tag !== tag) throw new Error(`a figure closes ${tag} where it is not open`);
    if (!tag || closes) continue;
    const node = { tag, attributes: attributesOf(attributes), children: [] };
    open.at(-1).children.push(node);
    if (!alone) open.push(node);
  }
  if (open.length !== 1) throw new Error('a figure is not closed');
  return open[0].children;
}

/** Only the agents of this product have a figure: one of another plugin with the same name is not that trade. */
const isOurs = (agent) => /^emberdoor-[a-z]+:/.test(agent ?? '');
export const departmentOf = (agent) => (isOurs(agent) ? tradeOf(agent)?.department ?? null : null);

/** The room marks itself with its theme and with a stop, so a figure looks the same whatever the page around it says. */
const mark = (name) => `[data-look=${name}]`;
export const FIGURES = Object.freeze({
  sheet: figureStyle({ themes: { dark: mark('dark'), hc: mark('hc'), 'hc-dark': mark('hc-dark') } }),
  motion: (root) => figureMotion(root),
});

/** What figures.mjs is asked to draw. A movement and its time are said only when the news at this desk has one. */
export const figureOf = ({ agent, key, at, live = false, fresh = false, from = null, walk = null, left = false, ...desk }, { word, turn }) => ({
  agent, word, turn, key, state: poseOf(desk), live, fresh, from: from && poseOf({ state: from }), move: walk, gone: left, since: at,
});

/** The desk of one agent, `alone` on a page of its own. Nothing for who has no figure: the words beside it say who it is. */
export function Figure({ desk, word, turn, alone = false }) {
  const { platform } = useInterface();
  const draw = alone ? portrait : drawDesk;
  const markup = isOurs(desk.agent) ? draw(figureOf(desk, { word, turn })) : null;
  return markup ? <platform.Drawing nodes={nodesOf(markup)} /> : null;
}
