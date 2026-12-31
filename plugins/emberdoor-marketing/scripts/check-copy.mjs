#!/usr/bin/env node
// The batch form of the copy gate: every copy file, read by the same rule, and the links it cites.
//
//   node check-copy.mjs [--draft <file>] [--links] [--root <project>] [--on YYYY-MM-DD] [--json]
//
// Without --draft it reads every file under marketing.paths.copy. --links lists the addresses cited by the copy and
// the claim file, to be read one by one (emberdoor-research's evidence-verifier takes one claim at a time).
import fs from 'node:fs';
import path from 'node:path';
import { copyFindings, isCopy, records } from '../lib/copy-rule.mjs';
import { check } from '../lib/inputs.mjs';

const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : e.isFile() ? [path.join(dir, e.name)] : []));

check(import.meta.url, {
  title: 'outbound copy',
  values: ['draft'],
  flags: ['links'],
  notCovered: 'whether a claim is true, and whether a source says what is claimed.',
}, ({ args, root, config, on, found, missing, note }) => {
  const paths = Array.isArray(config.paths?.copy) ? config.paths.copy : [];
  let files = [];
  if (args.draft) files = [path.resolve(root, args.draft)];
  else {
    for (const p of paths) {
      try {
        const full = path.resolve(root, p);
        files.push(...(fs.statSync(full).isDirectory() ? walk(full) : [full]));
      } catch { missing(p, 'cannot be read'); }
    }
    files = files.filter((f) => isCopy(path.relative(root, f).replace(/\\/g, '/'), paths));
  }
  if (!files.length) { missing('copy', args.draft ? 'no draft' : 'no copy file: declare marketing.paths.copy, or pass --draft'); return; }
  const known = records(root, config.paths, on);
  const links = new Set(known.rows.map((r) => r.source.url).filter(Boolean));
  for (const file of files) {
    const rel = path.relative(root, file).replace(/\\/g, '/');
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch { missing(rel, 'cannot be read'); continue; }
    for (const f of copyFindings(text, known)) (f.kind.endsWith('unread') || f.kind === 'too-long' ? missing : found)(`${rel}:${f.line}`, `${f.kind}: ${f.detail}`);
    for (const m of text.matchAll(/https?:\/\/[^\s)>\]"']+/g)) links.add(m[0].replace(/[.,;:]$/, ''));
  }
  note(`${files.length} file(s) read`);
  if (args.links) for (const link of [...links].sort()) note(`cited: ${link}`);
});
