#!/usr/bin/env node
// A person approves one drafted message for one channel class. It runs at a terminal only: a command an agent
// runs has none, so an agent does not approve its own message by running it.
//
//   node approve-message.mjs <draft file> --channel <class> [--to <recipient,...>] --by <who> --prepared-by <who> [--root <project>]
//
// Exit 0 recorded, 2 not recorded.
import path from 'node:path';
import { approve } from '../lib/approvals.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { parseArgs, readJson } from '../lib/report.mjs';
import { stateFiles } from '../lib/state-folders.mjs';

if (startedDirectly(import.meta.url)) {
  try {
    const [draft, ...rest] = process.argv.slice(2);
    const args = parseArgs(rest, [], ['channel', 'to', 'by', 'prepared-by', 'root']);
    if (!draft || draft.startsWith('--')) throw new Error('name the draft file first');
    if (!process.stdin.isTTY) throw new Error('run this yourself at a terminal: there is none here');
    const root = path.resolve(args.root ?? '.');
    const two = stateFiles(root, 'config.json').some((file) => {
      const read = readJson(file); // one that cannot be read is taken as the stricter scale
      return !read.value || read.value.scale === 'enterprise';
    });
    const row = approve(root, { draft, channel: args.channel, to: args.to, by: args.by, preparedBy: args['prepared-by'], two });
    process.stdout.write(`approved ${row.draft} for ${row.channel} to ${row.to || '(no recipient)'}: sha256 ${row.sha256.slice(0, 12)}, one delivery\n`);
  } catch (error) {
    process.stderr.write(`not recorded: ${error.message}\n`);
    process.exitCode = 2;
  }
}
