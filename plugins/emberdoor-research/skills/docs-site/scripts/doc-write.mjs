#!/usr/bin/env node
/**
 * doc-write: put a new document in place in the format its part of the project uses (ROADMAP M138, REQ-ADOPT-024).
 *
 *   node doc-write.mjs <draft.md> --to <path> [--root <dir>]     the draft is Markdown; `-` reads it from standard input
 *
 * The format is the target that `doc-normalise.mjs plan` prints for that scope: a setting, a declaration, the majority,
 * or Markdown. The ending of `--to` follows it. A Markdown target takes the draft as it is. A reStructuredText target
 * takes it converted, and only after the converted text was read back and held every word, link and code block.
 * A path that the gate of Emberdoor protects is refused: a person decides about it.
 * Needs the inventory: run `emberdoor inventory build` first. It writes one new file, never over another, and no commit.
 *
 * EXIT CODES  0 written · 1 the draft holds something that format cannot take without loss, named with its line, or
 * there is no writer for the format · 2 could not measure or refused: no inventory, no draft or one that is not UTF-8,
 * a path that is taken, protected, ignored, outside the project or behind a link. Node >= 22, standard library only; nothing of the draft is run.
 */
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { startedDirectly } from '../../../lib/entry.mjs';
import { gateRules } from '../../../lib/gate-rules.mjs';
import { blocked, linkedParent, targetFor, utf8 } from './doc-normalise.mjs';
import { CONVERTERS, attempt, lossOf } from './lib/doc-convert.mjs';
import { CouldNotMeasure } from './lib/doc-detect.mjs';
import { joined, toRst } from './lib/doc-to-rst.mjs';

const USAGE = 'usage: node doc-write.mjs <draft.md>|- --to <path> [--root <dir>]';
const ENDINGS = { markdown: '.md', restructuredtext: '.rst' };
const show = (s) => String(s).replace(/[\x00-\x1f\x7f-\x9f]/g, '?');

/** The text of a draft in one format: `{ text }`, or `{ no }` with the reason. */
export function written(draft, format) {
  if (format === 'markdown') return { text: draft };
  if (format !== 'restructuredtext') return { no: `there is no writer for ${format}; write this document by hand in that format` };
  const { text: source, lineOf } = joined(draft);
  const lineIn = (line) => (lineOf[line - 1] ?? lineOf.at(-1)) + 1;
  const made = attempt(() => toRst(source));
  if (made.outside) return { no: `the draft holds ${made.outside.construct} at line ${lineIn(made.outside.line)}; say it in another way` };
  const read = attempt(() => CONVERTERS.restructuredtext(made.text));
  if (read.outside) return { no: `the converted text does not read back: ${read.outside.construct} at line ${read.outside.line} of it` };
  const wrong = lossOf(made.text, read, 'restructuredtext');
  if (wrong) return { no: `the converted text would lose content at line ${wrong.line} of it: ${wrong.what}` };
  const loss = lossOf(source, { text: read.text, consumed: [] }, 'markdown');
  return loss ? { no: `content would be lost at line ${lineIn(loss.line)}: ${loss.what}` } : { text: made.text };
}

function draftOf(from) {
  let bytes;
  try { bytes = fs.readFileSync(from === '-' ? 0 : from); } catch { throw new CouldNotMeasure('the draft cannot be read'); }
  return utf8(bytes) ?? (() => { throw new CouldNotMeasure('the draft is not UTF-8 text; save it as UTF-8'); })();
}

/** Why the gate would ask a person before this file is written, or null. The rule is the gate's own, not a copy. */
async function protectedBy(root, to) {
  const rules = await gateRules();
  if (rules.error) throw new CouldNotMeasure(`the protected paths are not known: ${rules.error}`);
  const policy = rules.gatePolicy(root);
  if (!policy) return null;
  const hit = rules.protectedGlob(policy.cfg.protectedPaths, rules.writeNames({ policy, stateRoot: root, cwd: root, file: to }).names);
  if (!hit || (!rules.isAlwaysAsked(hit) && rules.policyOverride(policy, 'protected-path'))) return null;
  return `${to} is on a protected path (${hit}), so a person has to agree to it; nothing was written`;
}

export async function main(argv, { out = console.log, errOut = console.error } = {}) {
  let args;
  try { args = parseArgs({ args: argv, allowPositionals: true, options: { to: { type: 'string' }, root: { type: 'string' } } }); } catch { errOut(USAGE); return 2; }
  if (args.positionals.length !== 1 || !args.values.to) { errOut(USAGE); return 2; }
  const root = path.resolve(args.values.root ?? '.');
  try {
    const asked = args.values.to.split(path.sep).join('/').replace(/^\.\//, '');
    if (path.isAbsolute(args.values.to) || asked.startsWith('/') || asked.split('/').some((p) => !p || p === '..' || p === '.')) throw new CouldNotMeasure('--to must be a path inside the project');
    const target = targetFor(root, asked);
    if (!target.format) throw new CouldNotMeasure(`the declarations of its scope disagree: ${target.evidence}`);
    const ending = ENDINGS[target.format] ?? '';
    const keep = target.format === 'markdown' && /\.mdx?$/i.test(asked);
    const to = keep ? asked : asked.replace(/\.(mdx?|rst|markdown)$/i, '') + ending;
    const result = written(draftOf(args.positionals[0]), target.format);
    if (result.no) { errOut(`not written: ${show(result.no)}`); return 1; }
    const why = linkedParent(root, to) ? `a folder on the way to ${to} is a link` : blocked(root, to) ?? await protectedBy(root, to);
    if (why) throw new CouldNotMeasure(why);
    fs.mkdirSync(path.dirname(path.join(root, to)), { recursive: true });
    fs.writeFileSync(path.join(root, to), result.text, { flag: 'wx' });
    out(`written ${show(to)} (${target.format}; step: ${target.step}; ${show(target.evidence)})`);
    return 0;
  } catch (e) {
    errOut(`could-not-measure: ${e instanceof CouldNotMeasure ? show(e.message) : `stopped (${/^[A-Z_0-9]{1,40}$/.test(e?.code ?? '') ? e.code : 'internal error'})`}`);
    return 2;
  }
}

if (startedDirectly(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
