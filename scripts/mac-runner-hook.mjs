#!/usr/bin/env node
/**
 * Runs on the Mac when a job has been assigned, before its first step. It is outside the workflow
 * file, so a proposal that edits the workflow cannot edit this. Exit 1 refuses; the generated shell
 * hook then kills the runner's worker. Arguments: expected job as JSON, marker file.
 */
import fs from 'node:fs';
import { jobMismatch } from './lib/mac-runner.mjs';

const [expectedJson, marker] = process.argv.slice(2);
let reason = 'the hook could not read its input';
try {
  const payload = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  reason = jobMismatch(JSON.parse(expectedJson), process.env, payload);
} catch (e) {
  reason = `the hook could not read its input: ${e.message}`;
}
fs.writeFileSync(marker, reason ? `refused: ${reason}\n` : 'allowed\n');
if (reason) {
  process.stderr.write(`mac-runner refused this job: ${reason}\n`);
  process.exit(1);
}
