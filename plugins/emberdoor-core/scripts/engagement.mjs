#!/usr/bin/env node
/**
 * The engagement command as a script: see lib/engagement-cli.mjs for what each verb does and answers.
 * What it prints names the command as it was called, so that a person can copy the line.
 */
import { fileURLToPath } from 'node:url';

import { projectRoot } from '../lib/emberdoor.mjs';
import { engagementCommand } from '../lib/engagement-cli.mjs';

const called = `node "${fileURLToPath(import.meta.url)}"`;
const as = (print) => (text) => print(String(text).replaceAll('emberdoor engagement', called));
process.exitCode = await engagementCommand(process.argv.slice(2), { root: projectRoot(), out: as(console.log), errOut: as(console.error) });
