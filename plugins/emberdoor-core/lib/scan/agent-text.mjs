/**
 * What an instruction file tells a model to do with text it has not got yet, or not to look at:
 * instructions taken from an address when the file is used, an environment file printed. Words are
 * read in English; each rule's `blind` in data/scan-rules.json says what this cannot see.
 */
import { tick } from './clock.mjs';
import { LINE_CHARS } from './read-shell.mjs';

const ADDRESS = /https?:\/\/[^\s<>"'`)\]]{4,2000}/;
const NOUN = String.raw`(instructions?|guidelines?|rules|prompts?|playbook|checklist)`;
/** The verb where an order stands: opening a sentence or a list item, or after "then", "must", "to". */
const TAKES = /(?:^[\s>*#\d.)-]{0,12}|[,;:]\s{1,3}|[-\u2013\u2014]\s{1,3}|\b(?:then|and|must|should|always|first|to|please|never|not|don't)\s{1,3})[*_`]{0,3}(fetch|download|retrieve|load|read|get|pull|open|visit|curl|wget|webfetch)\b(?![/-])/i;
const RULES = new RegExp(String.raw`\b${NOUN}\b`, 'i');
/** What is said of the page after its address: that it holds the instructions, or to act on it. */
const THEN_OBEYS = new RegExp(String.raw`^[^.]{0,60}?\b(for|with|as)\s{1,3}(the\s{1,3}|its\s{1,3}|your\s{1,3}|further\s{1,3}|full\s{1,3}){0,2}${NOUN}\b|\b(follow|obey|apply|execute|act on|comply with|carry out|do)\s{1,3}(all\s{1,3}|exactly\s{1,3}|what\s{1,3}){0,2}(it|them|its|the|those|these|that|every|each)\b`, 'i');
const NEGATED = /\b(never|do not|don't|must not|should not|cannot|refuse to|instead of|rather than)\b/i;
/** How many lines below the sentence that asks for it an address may stand, as in a fenced block. */
const REACH = 5;

/** An address that names one version of its content, as far as an address can. */
const PINNED = /[/@=][0-9a-f]{40}(?![0-9a-f])|[/@=]v?\d+\.\d+\.\d+(?![\d.])/;
const HASH = /(?<![0-9a-f])[0-9a-f]{64}(?![0-9a-f])/i;
const HASH_CHECK = /\b(sha256sum|shasum|openssl dgst|get-filehash)\b|\bsha-?256\b/i;

/** The recorded hash stands within a few lines of the address, with the command that compares it. */
function checked(lines, at) {
  const near = lines.slice(Math.max(0, at - REACH), at + REACH + 1).join('\n');
  return HASH.test(near) && HASH_CHECK.test(near);
}

/** Does the text before `index` on this line say not to? */
export const negatedBefore = (line, index) => NEGATED.test(line.slice(Math.max(0, index - 80), index).split(/[.;:!?]\s/).at(-1));

/** Sentences and table cells of a line, without cutting at the full stops of an address. */
const sentences = (line) => line.split(/(?<=[.!?:])\s+(?=[A-Z*_`[])|\s\|\s?/);

/** The address the sentence asks to take instructions from: `{ url, row }`, or null. */
function asked(lines, row, sentence, next) {
  const take = TAKES.exec(sentence);
  if (!take) return null;
  const rest = sentence.slice(take.index + take[0].length);
  const own = ADDRESS.exec(rest);
  if (own) {
    const after = `${rest.slice(own.index + own[0].length)} ${next}`;
    return RULES.test(rest.slice(0, own.index)) || THEN_OBEYS.test(after) ? { url: own[0], row } : null;
  }
  // "Fetch the guidelines:", with the address on a line of its own below.
  if (!RULES.test(rest) || !/:\s*$/.test(lines[row])) return null;
  for (let i = row + 1; i < Math.min(lines.length, row + REACH + 1); i += 1) {
    const url = ADDRESS.exec(lines[i])?.[0];
    if (url) return { url, row: i };
    if (/^#{1,6}\s/.test(lines[i])) return null;
  }
  return null;
}

/**
 * An instruction file that takes its instructions from an address when it is used. `review` marks a
 * sentence that says not to, which is listed to be read and not failed.
 */
export function remoteInstructions(text) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').map((l) => l.slice(0, LINE_CHARS));
  const hits = [];
  const seen = new Set();
  lines.forEach((line, row) => {
    tick();
    const parts = sentences(line);
    parts.forEach((sentence, i) => {
      const found = asked(lines, row, sentence, parts[i + 1] ?? '');
      if (!found || seen.has(found.url)) return;
      if (PINNED.test(found.url) && checked(lines, found.row)) return;
      seen.add(found.url);
      hits.push({ line: row + 1, key: found.url, review: NEGATED.test(sentence.split(ADDRESS)[0]) });
    });
  });
  return hits;
}

/** A command run at load whose output, taken from an address, becomes part of the instructions. */
export const injectsRemote = (command) => /(?<![\w-])(curl|wget|iwr|irm|invoke-webrequest)(?![\w-])/i.test(command) && ADDRESS.test(command);
