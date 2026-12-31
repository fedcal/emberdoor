#!/usr/bin/env node
// Emberdoor: finds sentences that say what a colour means in a place or a culture and name no source.
// Apache-2.0. Node >= 22, standard library only.
//
// Usage: node check-colour-claims.mjs <text.md> [more files ...]
//
// Such a sentence needs, in its own paragraph or table row, an address and the day it was read (YYYY-MM-DD). So
// does one that gives a colour luck, mourning or trust with no place named. The script knows words of English, Italian, German, French and Spanish. It does not open the address: whoever wrote it says that it was opened.
//
// Exit codes: 0 none without a source, 1 findings, 2 could not read.

import { readFileSync } from 'node:fs';
import process from 'node:process';
import { isMain } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { flat } from '../../../lib/printable.mjs';

const any = (words) => `(?<![\\p{L}-])(?:${words.trim().split(/\s+/).join('|')})(?![\\p{L}-])`;
const COLOUR = new RegExp(any('red blue green yellow orange purple violet pink brown black white gr[ae]y gold golden teal rosso rossa blu azzurro verde giallo arancione viola rosa marrone nero nera bianco bianca grigio oro dorato rot blau gr[üu]n gelb wei(?:ß|ss) schwarz lila gold rouge bleue? verte? jaune noire? blanc(?:he)? rojo rojas? roja azul verde amarillo negr[oa] blanc[oa] morado'), 'iu');
const MEANS = new RegExp(any('means? meant meaning symboli[sz]es? symboli[sz]ing symbols? signif(?:y|ies) represents? stands? evokes? conveys? sacred associated associate associates? connot(?:es|ed|ation|ations) seen considered significa significano simboleggia simboleggiano rappresenta rappresentano evoca evocano associato associata sacro sacra considerato considerata porta portano indica indicano read reads viewed regarded perceived believed brings? bedeutet bedeuten steht stehen symbolisiert symbolisieren gilt gelten signifie symbolise repr[ée]sente porte simboliza significa representa'), 'iu');
const PLACE = new RegExp(any(`cultures? cultural(?:ly)? cultura cultural[ei] countr(?:y|ies) paes[ei] asian? asiatic[oahei]* western(?:ers)? eastern(?:ers)? occidental[ei] oriental[ei] arab arabic arab[oaie] islam islamic islamic[oahei]*
  african? african[oaie] europe europa european[oaie]? america americans? american[oaie] chin(?:a|ese) cina cinese cinesi japan(?:ese)? giappone giappones[ei] indian? india indian[oaie] korean? corea corean[oaie] thailand thai
  mexic(?:o|an) messico messican[oaie] brazil(?:ian)? brasile brasilian[oaie] egypt(?:ian)? egitto egizian[oaie] iran(?:ian)? turk(?:ey|ish) turchia ireland irish irlanda france french francia germany german germania ital(?:y|ian) italia italian[oaie] spain spanish spagna russian? russia russ[oaie] nigerian? ghana ukraine ukrainian ucraina israel(?:i)? asien europa afrika indien brasilien t[üu]rkei ungarn hungary hungarian ungheria chine japon jap[oó]n inde india m[eé]xico br[eé]sil brasil alemania allemagne francia espa[nñ]a south\\s+africa sudafrica`), 'iu');
/** Luck, mourning and feelings are such a meaning even when no place is named. */
const FEELING = new RegExp(any(`auspicious inauspicious (?:good|bad)\\s+luck mourning royalty porte\\s+bonheur deuil luto buena\\s+suerte royaut[ée] realeza regalità (?:porta(?:no)?|portare)\\s+(?:s)?fortuna lutto beneaugurante trauer gl[üu]cksfarbe
  (?:builds?|inspires?|conveys?|evokes?|signals?|creates?)\\s+(?:trust|confidence|calm|energy|passion|optimism|luxury) (?:ispira|trasmette|comunica|evoca|infonde)\\s+(?:fiducia|sicurezza|calma|energia|passione|ottimismo|lusso)`), 'iu');
/** What was measured on one's own product is not a claim about people. */
const OWN = /\b(our|nostr[oaie]|notre|nuestr[oa]|unser\w*)\b[^.]{0,40}\b(tests?|study|data|prova|dati|studio|daten)\b/i;
/** A rule about such sentences is not such a sentence. */
const RULE = /\b(without a source|do not (say|write|state)|never (say|write|state)|write nothing|senza (una )?fonte)\b/i;

/** Sentences and table rows with their line, their text and their paragraph. */
function pieces(text) {
  const out = [];
  let line = 1;
  for (const block of text.replace(/\r\n/g, '\n').split(/(\n[ \t]*\n)/)) {
    const rows = /^\s*\|/m.test(block) ? block.split(/(\n)/) : block.split(/((?<=[.!?])\s+)/);
    let at = line;
    for (const row of rows) {
      if (row.trim()) out.push({ line: at + (/^\s*/.exec(row)[0].match(/\n/g)?.length ?? 0), text: row.replace(/\s+/g, ' ').trim(), around: /^\s*\|/.test(row) ? row : block });
      at += row.match(/\n/g)?.length ?? 0;
    }
    line += block.match(/\n/g)?.length ?? 0;
  }
  return out;
}

/** `[{ line, text, sourced }]`: every sentence that says what a colour means somewhere. */
export function colourClaims(text) {
  return pieces(text).filter(({ text: t }) => COLOUR.test(t) && (FEELING.test(t) || (PLACE.test(t) && (MEANS.test(t) || /^\s*\|/.test(t)))) && !RULE.test(t) && !(OWN.test(t) && !PLACE.test(t)))
    .map(({ line, text: t, around }) => ({ line, text: t, sourced: /https?:\/\/[^\s)>\]]+\.[^\s)>\]]+/i.test(around) && /\b20\d\d-[01]\d-[0-3]\d\b/.test(around) }));
}

function main(argv) {
  const files = argv.slice(2);
  if (!files.length) { console.error('usage: check-colour-claims.mjs <text.md> [more files ...]'); return 2; }
  let found = 0;
  try {
    for (const file of files) for (const c of colourClaims(readFileSync(file, 'utf8'))) {
      if (c.sourced) { console.log(flat(`with a source  ${file}:${c.line}  ${JSON.stringify(c.text.slice(0, 120))}`)); continue; }
      found += 1;
      console.error(flat(`FINDING  ${file}:${c.line}  ${JSON.stringify(c.text.slice(0, 120))} says what a colour means in a place or a culture and names no source with the day it was read. Open one, or leave the sentence out`));
    }
  } catch (e) { console.error(flat(`could not read: ${e.message}`)); return 2; }
  if (!found) console.log(flat(`${files.length} file(s): no such sentence without a source. English, Italian, German, French and Spanish words are known; another language is not checked, and a new way to say it may be missed.`));
  return found ? 1 : 0;
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv);
