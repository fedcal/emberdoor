#!/usr/bin/env node
/**
 * Does each evidence index, and each page or trace report made from one, carry the fixed statement of its limits?
 *
 *   node industry-claims.mjs <file>...        an evidence-index.v1, or a text made from one
 *
 * The statement is in data/claim-rules.json and is compared letter for letter: a page that breaks its line is another
 * text. Exit 0: every file has it. 1: one does not, and it is named. 2: could not measure. It looks for this statement
 * and for nothing else: the phrases a text must never claim are for claims-lint.mjs.
 */
import { STATEMENT } from '../lib/evidence-index.mjs';
import { readText, why } from '../lib/read-whole.mjs';
import { brief } from '../lib/register-values.mjs';

const USAGE = 'usage: industry-claims.mjs <evidence index or page made from one>...';

/** true or false; throws, with the reason, when the file is not one this can judge. */
function carries(file) {
  const text = readText(file);
  if (!text.trim()) throw new Error('is empty');
  if (!file.toLowerCase().endsWith('.json')) return text.includes(STATEMENT);
  const doc = JSON.parse(text.replace(/^\uFEFF/, ''));
  if (doc?.schema !== 'evidence-index.v1') throw new Error('is not an evidence-index.v1');
  return doc.statement === STATEMENT;
}

function main(files) {
  if (!files.length || files.some((f) => f.startsWith('--'))) { console.error(USAGE); return 2; }
  let missing = 0;
  let unread = 0;
  for (const file of files) {
    try {
      if (carries(file)) continue;
      console.log(`${brief(file)}: the fixed statement of its limits is not there, or is not the same letter for letter`);
      missing += 1;
    } catch (e) {
      console.error(`could not measure: ${brief(file)} ${e instanceof SyntaxError ? 'is not JSON' : e.code ? `cannot be read (${why(e)})` : e.message}`);
      unread += 1;
    }
  }
  if (!missing && !unread) console.log(`${files.length} file${files.length === 1 ? ' carries' : 's carry'} the statement. What they say beside it was not looked at.`);
  return missing ? 1 : unread ? 2 : 0;
}

process.exitCode = main(process.argv.slice(2));
