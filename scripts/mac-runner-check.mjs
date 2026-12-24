#!/usr/bin/env node
/**
 * May the maintainer's Mac serve this workflow run now? Read-only.
 *
 *   node scripts/mac-runner-check.mjs --repo OWNER/REPO --run ID --label LABEL [--clone DIR]
 *
 * Exit 0 allow (prints what will be served), 1 refuse, 2 could not check.
 * Procedure and limits: docs/maintainers/mac-runner.md.
 */
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { preflight, Refused, REPO_RE, LABEL_RE, Unchecked } from './lib/mac-runner-check.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const string = { type: 'string' };

try {
  const { values } = parseArgs({ options: {
    repo: string, run: string, label: string, clone: string, gh: string, 'allow-runner': string,
  } });
  if (!REPO_RE.test(values.repo ?? '') || !/^\d+$/.test(values.run ?? '') || !LABEL_RE.test(values.label ?? '')) {
    throw new Unchecked('usage: --repo OWNER/REPO --run ID --label LABEL');
  }
  const answer = preflight({
    repo: values.repo, runId: Number(values.run), label: values.label,
    clone: values.clone ?? root, gh: values.gh, allowRunner: values['allow-runner'],
  });
  process.stdout.write(`${JSON.stringify(answer)}\n`);
} catch (e) {
  const refused = e instanceof Refused;
  process.stderr.write(`${refused ? 'refused' : 'could not check'}: ${e.message}\n`);
  process.exit(refused ? 1 : 2);
}
