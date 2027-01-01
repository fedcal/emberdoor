#!/usr/bin/env node
/**
 * Key material in a repository (ROADMAP M70). `node check-connector-credentials.mjs [path]`
 * Exit 0 none found, 1 found, 2 could not measure. Prints paths, never a value.
 */
import path from 'node:path';
import { findKeyMaterial } from '../lib/connector-credentials.mjs';
import { visibleLine } from '../lib/printable.mjs';

const target = path.resolve(process.argv[2] ?? '.');
const { findings, unread } = findKeyMaterial(target);
for (const f of findings) console.log(visibleLine(`FOUND ${f.file}: ${f.what}`));
for (const u of unread) console.log(visibleLine(`could-not-measure ${u}`));
if (findings.length) console.log(`${findings.length} file(s) hold key material. Move each outside the repository and rotate the key.`);
else if (!unread.length) console.log('No .p8 file and no JSON private_key field found (.git and node_modules are not read).');
process.exitCode = findings.length ? 1 : unread.length ? 2 : 0;
