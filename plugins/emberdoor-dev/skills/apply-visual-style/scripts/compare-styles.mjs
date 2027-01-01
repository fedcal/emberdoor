#!/usr/bin/env node
// Emberdoor: puts the style asked for beside the plain version, with what each costs in legibility, speed and upkeep.
// Apache-2.0. Node >= 22, standard library only. It reads the recipes of this skill, so it cannot promise more than they say.
//
// Usage: node compare-styles.mjs <style> [<style> ...]      node compare-styles.mjs --list
//
// Exit codes: 0 compared, 1 a style was refused (the reason is printed), 2 no recipe has that name.

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { isMain } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { flat } from '../../../lib/printable.mjs';

const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'references');
const COLUMNS = ['legibility', 'speed', 'upkeep'];
const key = (s) => s.toLowerCase().replace(/[^a-z]+/g, ' ').trim();
const rows = (text) => text.split(/\r?\n/).filter((l) => /^\|/.test(l) && !/^\|[\s|:-]+$/.test(l)).slice(1).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));

/** `{ plain, style }` for each recipe, from the table of its section "Beside the plain version". */
export function readRecipes(folder = PAGES) {
  return new Map(readdirSync(folder).filter((f) => /^recipe-.*\.md$/.test(f)).sort().map((file) => {
    const text = readFileSync(path.join(folder, file), 'utf8');
    const name = /^# Recipe: (.+)$/m.exec(text)?.[1]?.trim();
    const table = rows(/^## Beside the plain version$([\s\S]*?)(?=^## )/m.exec(text)?.[1] ?? '');
    const [plain, style] = [table.find((r) => /^plain/i.test(r[0])), table.find((r) => !/^plain/i.test(r[0]))];
    if (!name || !plain || !style || [plain, style].some((r) => r.length !== 4 || r.some((c) => !c))) throw new Error(`${file} does not compare itself with the plain version: a table with ${COLUMNS.join(', ')}`);
    return [key(name), { name, file, plain, style }];
  }));
}

/** Styles that were considered and refused, with the reason. */
export const readRefused = (folder = PAGES) => new Map(rows(readFileSync(path.join(folder, 'refused-styles.md'), 'utf8')).flatMap(([names, reason, instead]) => names.split(',').map((n) => [key(n), { name: n.trim(), reason, instead }])));

const show = ([what, ...cells]) => [what, ...cells.map((c, i) => `  ${COLUMNS[i].padEnd(11)}${c}`)].join('\n');

export function main(args) {
  try {
    const [recipes, refused] = [readRecipes(), readRefused()];
    if (!args.length) throw new Error('usage: compare-styles.mjs <style> [<style> ...] | --list');
    if (args[0] === '--list') {
      console.log(flat(`Recipes: ${[...recipes.values()].map((r) => r.name).join(', ')}`));
      console.log(flat(`Refused: ${[...refused.values()].map((r) => r.name).join(', ')}`));
      return 0;
    }
    let code = 0;
    const plain = new Set();
    for (const asked of args) {
      const recipe = recipes.get(key(asked));
      const no = refused.get(key(asked));
      if (recipe) {
        if (!plain.has(show(recipe.plain))) console.log(show(recipe.plain));
        plain.add(show(recipe.plain));
        console.log(show(recipe.style));
        console.log(flat(`  recipe     references/${recipe.file}`));
      } else if (no) { console.error(flat(`REFUSED  ${no.name}: ${no.reason} Instead: ${no.instead}`)); code = 1; } else { console.error(flat(`NO RECIPE  "${asked}": nothing here was measured for it. --list gives the names.`)); code ||= 2; }
    }
    return code;
  } catch (e) {
    console.error(flat(`could not compare: ${e.message}`));
    return 2;
  }
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv.slice(2));
