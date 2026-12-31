#!/usr/bin/env node
// Does every help article and macro that states a price or a refund period cite the policy it came from?
//
//   node check-policy-refs.mjs --path <file or folder> [--root <project>] [--json]
//
// The reference is written `policy: <file>@<version>`, the file relative to the project. A policy file
// that says `version: <v>` on a line of its own must say the version cited. A reference covers the
// paragraph it stands in, or, alone in a paragraph, the one before it; in the front matter, the whole
// article; in a .csv file, its row. A file
// of another kind is named as not read. Exit 0, 1 or 2.
import fs from 'node:fs';
import path from 'node:path';
import { isText, program, readText } from '../lib/report.mjs';
import { PERIOD, PRICE, RETURNS_NOUN, STRONG_TERM, WEAK_TERM, declaredVersion, sentences, withoutCode } from '../lib/statements.mjs';

const BOUNDARY = 'Boundary: this reads prices with a currency and periods beside a word such as refund or return, in English and Italian. A promise written another way is not seen, and the text of the policy is not compared with the article.';
const REF = /\bpolicy:\s*([^\s@`"'<>),;]+)@([\w.-]*\w)/gu;
const READ = /\.(md|mdx|txt|html?|json|ya?ml|csv)$/i;
const PICTURE = /\.(png|jpe?g|gif|svg|webp|avif|ico)$/i;

function files(target) {
  if (fs.statSync(target).isFile()) return [target];
  return fs.readdirSync(target, { withFileTypes: true }).filter((e) => !e.name.startsWith('.'))
    .flatMap((e) => (e.isDirectory() ? files(path.join(target, e.name)) : [path.join(target, e.name)]));
}

/** The paragraphs of a text, or the rows of a table, each with the heading it stands under. */
function blocks(text, table) {
  let heading = '';
  return text.split(table ? /\r?\n/ : /\n\s*\n|\n(?=#{1,6}\s)/).filter((b) => b.trim()).map((block) => {
    if (/^\s*#{1,6}\s/.test(block)) heading = block.trim().split('\n')[0];
    return { block, heading };
  });
}

/** What a paragraph states that must cite a policy, or null. */
function states({ block, heading }) {
  const plain = withoutCode(block);
  if (PRICE.test(plain)) return 'a price';
  const said = sentences(plain);
  const term = (i) => [said[i - 1], said[i], said[i + 1], heading].some((s) => STRONG_TERM.test(s ?? '') || RETURNS_NOUN.test(s ?? '')) || [said[i], heading].some((s) => WEAK_TERM.test(s ?? ''));
  return said.some((s, i) => PERIOD.test(s) && term(i)) ? 'a refund or return period' : null;
}

const onlyReferences = (block) => block !== undefined && !/[\p{L}\p{N}]/u.test(block.replace(REF, ' '));

program(import.meta.url, ['path'], BOUNDARY, (args, out) => {
  if (!isText(args.path)) { out.unmeasured.push('no --path <file or folder> was given'); return; }
  let found;
  try { found = files(path.resolve(args.root, args.path)); } catch (e) { out.unmeasured.push(`${args.path} cannot be read (${e.code})`); return; }
  if (!found.length) out.unmeasured.push(`${args.path} holds no article or macro`);
  let read = 0;
  for (const file of found) {
    const name = path.relative(args.root, file);
    if (PICTURE.test(file)) { out.lines.push(`${name}: a picture, its text is not read`); continue; }
    if (!READ.test(file)) { out.unmeasured.push(`${name}: a file of this kind is not read`); continue; }
    read += 1;
    const got = readText(file);
    if (got.error) { out.unmeasured.push(`${name} ${got.error}`); continue; }
    // A reference in the front matter covers the whole article.
    const whole = (/^---\r?\n([\s\S]*?)\r?\n---/.exec(got.value)?.[1] ?? '').match(REF);
    const paragraphs = blocks(got.value, /\.csv$/i.test(file));
    paragraphs.forEach((p, i) => {
      const what = states(p);
      const cited = whole || p.block.match(REF) || (!/\.csv$/i.test(file) && onlyReferences(paragraphs[i + 1]?.block));
      if (what && !cited) out.findings.push(`${name}: states ${what} and cites no policy: <file>@<version> ("${p.block.trim().slice(0, 40)}")`);
    });
    const refs = [...got.value.matchAll(REF)];
    for (const [, cited, version] of refs) {
      const policy = readText(path.resolve(args.root, cited));
      if (policy.error) { out.findings.push(`${name}: cites ${cited}, which ${policy.error}`); continue; }
      const declared = declaredVersion(policy.value);
      if (declared === undefined) out.unmeasured.push(`${cited} has no "version:" line, so ${name} cannot be checked against it`);
      else if (declared !== version) out.findings.push(`${name}: cites ${cited}@${version}, the file is at version ${declared}`);
    }
  }
  out.lines.push(`${read} file(s) read`);
});
