#!/usr/bin/env node
/**
 * The mark reaches 3:1 on every background the kit allows (ROADMAP M179).
 *
 *   node scripts/check-mark-contrast.mjs [--root <folder holding brand/>]
 *
 * `brand/backgrounds.json` lists, for each version of the logo, the themes and the roles it may stand on. What is not in it
 * is not allowed. Two things are measured: the flat inks on each of those backgrounds, with the checker of the palettes
 * (M145), and the edges of the coloured mark on its own tile, in the finished picture, because both are gradients.
 * The tile stands between the mark and the page, so the page does not change what is read there. The drawing for 32 px and
 * less is flat, and its inks are measured on its tile. The icons that a system colours by itself are not measured.
 *
 * Exit 0: each reaches 3:1. 1: one does not. 2: none is under, and something could not be measured.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PALETTE } from '../brand/source/palette.mjs';
import { measureAll, showRatio } from '../plugins/emberdoor-dev/skills/design-tokens/scripts/check-token-contrast.mjs';
import { THEME } from '../site/scripts/brand/art.mjs';
import { edges, readPng } from './lib/mark-edges.mjs';

const MIN = 3;
const inkOf = (name) => (/^#[0-9a-f]{6}$/i.test(name) ? name : THEME[name.split('.')[0]]?.[name.split('.')[1]]);

/** One flat pair, in the words of the checker of M145. */
function flat(what, ink, ground) {
  if (!ink || !ground) return { what, unread: !ink ? 'no such ink' : 'no such background in the palette' };
  const [row] = measureAll(new Map([['kit', new Map([['--ink', ink], ['--ground', ground]])]]), { pairs: [{ foreground: '--ink', background: '--ground', kind: 'non-text' }] });
  return row.ratio === undefined ? { what, unread: row.reason } : { what, ratio: row.ratio };
}

export function measure(root) {
  const list = JSON.parse(fs.readFileSync(path.join(root, 'brand', 'backgrounds.json'), 'utf8'));
  const versions = list.versions.flatMap((v) => Object.entries(v.on).flatMap(([theme, roles]) => roles.map((role) => flat(`${v.version}, ${v.parts}, on ${theme} ${role}`, inkOf(v.ink), PALETTE[theme]?.[role]))));
  const small = Object.entries(THEME).flatMap(([theme, t]) => [['arch', t.ink], ['ball', t.node]].map(([part, ink]) => flat(`small ${theme} icon, ${part}, on its tile`, ink, t.tile)));
  const pictures = list.pictures.flatMap(({ version, path: file }) => {
    try {
      return edges(readPng(fs.readFileSync(path.join(root, 'brand', 'kit', file))), MIN).map((e) => ({ what: `${version}, ${e.part}, on its tile`, ratio: e.worst, under: e.under }));
    } catch (error) {
      return [{ what: `${version}: ${file}`, unread: error.code ?? error.message }];
    }
  });
  return [...versions, ...small, ...pictures];
}

/** Each theme of the palette needs a version of the logo that may stand on it, or nobody knows which to use there. */
const uncovered = (root) => {
  const { versions } = JSON.parse(fs.readFileSync(path.join(root, 'brand', 'backgrounds.json'), 'utf8'));
  return Object.keys(PALETTE).filter((theme) => !versions.some((v) => v.on[theme]?.length));
};

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--root');
  const root = i < 0 ? path.join(path.dirname(fileURLToPath(import.meta.url)), '..') : process.argv[i + 1];
  try {
    const rows = [...measure(root), ...uncovered(root).map((theme) => ({ what: `theme ${theme}`, unread: 'no version of the logo may stand on it' }))];
    for (const r of rows) {
      const share = r.under > 0 ? `, under ${MIN}:1 along ${Math.ceil(r.under * 100)}% of it` : '';
      console.log(r.unread ? `not measured  ${r.what}: ${r.unread}` : `${r.ratio < MIN ? 'TOO LOW ' : 'ok      '} ${showRatio(r.ratio)}:1  ${r.what}${share}`);
    }
    const low = rows.filter((r) => r.ratio < MIN).length;
    const unread = rows.filter((r) => r.unread).length;
    console.log(`${rows.length} measured or tried: ${low} under ${MIN}:1, ${unread} not measured.`);
    process.exitCode = low ? 1 : unread ? 2 : 0;
  } catch (error) {
    console.error(`could not measure the mark: ${error.message}`);
    process.exitCode = 2;
  }
}
