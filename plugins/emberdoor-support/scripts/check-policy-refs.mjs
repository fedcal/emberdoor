#!/usr/bin/env node
// Does every help article and macro that states a price or a refund period cite the policy it came from?
//
//   node check-policy-refs.mjs --path <file or folder> [--root <project>] [--json]
//
// The reference is written `policy: <file>@<version>`, the file relative to the project. A policy file
// that says `version: <v>` on a line of its own must say the version cited. Exit 0, 1 or 2.
import fs from 'node:fs';
import path from 'node:path';
import { isText, program, readText } from '../lib/report.mjs';

const BOUNDARY = 'Boundary: this reads prices with a currency and periods beside a word such as refund or return, in English and Italian. A promise written another way is not seen, and the text of the policy is not compared with the article.';
const PRICE = /(?:[€$£]\s?\d|\d(?:[.,]\d+)?\s?(?:€|EUR\b|USD\b|GBP\b|euros?\b|dollars?\b))/iu;
const PERIOD = /\b(\d+|one|two|three|seven|fourteen|thirty|sixty|ninety|un[oa]?|due|tre|sette|quattordici|trenta)[\s-]+(?:(?:working|business|calendar)[\s-]+)?(days?|weeks?|months?|giorn[oi]|settiman[ae]|mes[ei])\b/iu;
const TERM = /\b(refunds?|refunded|returns?|returned|money[\s-]back|cancel\w*|warranty|rimbors\w*|res[oi]\b|recesso|restituzion\w*|garanzia|disdett\w*)/iu;
const REF = /\bpolicy:\s*([^\s@`"'<>)]+)@([\w.-]*\w)/gu;

function files(target) {
  const stat = fs.statSync(target);
  if (stat.isFile()) return [target];
  return fs.readdirSync(target, { withFileTypes: true }).filter((e) => !e.name.startsWith('.'))
    .flatMap((e) => (e.isDirectory() || /\.(md|mdx|txt|html?|json|ya?ml)$/i.test(e.name) ? files(path.join(target, e.name)) : []));
}

program(import.meta.url, ['path'], BOUNDARY, (args, out) => {
  if (!isText(args.path)) { out.unmeasured.push('no --path <file or folder> was given'); return; }
  let found;
  try { found = files(path.resolve(args.root, args.path)); } catch (e) { out.unmeasured.push(`${args.path} cannot be read (${e.code})`); return; }
  if (!found.length) out.unmeasured.push(`${args.path} holds no article or macro`);
  for (const file of found) {
    const name = path.relative(args.root, file);
    const got = readText(file);
    if (got.error) { out.unmeasured.push(`${name} ${got.error}`); continue; }
    const paragraphs = got.value.split(/\n\s*\n/);
    const states = paragraphs.some((p) => PRICE.test(p)) ? 'a price' : paragraphs.some((p) => PERIOD.test(p) && TERM.test(p)) ? 'a refund or return period' : null;
    const refs = [...got.value.matchAll(REF)];
    if (states && !refs.length) out.findings.push(`${name}: states ${states} and cites no policy: <file>@<version>`);
    for (const [, cited, version] of refs) {
      const policy = readText(path.resolve(args.root, cited));
      if (policy.error) { out.findings.push(`${name}: cites ${cited}, which ${policy.error}`); continue; }
      const declared = /^\s*version:\s*["']?([\w.-]*\w)/mu.exec(policy.value)?.[1];
      if (declared === undefined) out.unmeasured.push(`${cited} has no "version:" line, so ${name} cannot be checked against it`);
      else if (declared !== version) out.findings.push(`${name}: cites ${cited}@${version}, the file is at version ${declared}`);
    }
  }
  out.lines.push(`${found.length} file(s) read`);
});
