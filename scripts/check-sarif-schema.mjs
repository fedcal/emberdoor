#!/usr/bin/env node
/**
 * Validates SARIF files against the official SARIF 2.1.0 schema (ROADMAP M96).
 *
 *   node scripts/check-sarif-schema.mjs <file.sarif>...
 *
 * The schema is not in the repository: AUTHORING.md, rule 2, allows no third-party file. It is read from
 * the address of the OASIS standard with its first errata, and used only when its SHA-256 is the one below.
 * Address and hash read on 2026-12-31.
 *
 * The site is asked three times, with short waits. Exit 0 every file is valid, 1 one is not, 2 not measured
 * (no answer, another file at the address, no output, output that is not JSON). CI fails on 2 as on 1: what was
 * not measured is never a pass. When only the site was at fault, running the job again is enough.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { problems } from './lib/draft04.mjs';
import { readPage } from './lib/read-page.mjs';
import { startedDirectly } from './lib/entry.mjs';
import { visibleLine } from '../plugins/emberdoor-core/lib/printable.mjs';

export const SCHEMA_URL = 'https://docs.oasis-open.org/sarif/sarif/v2.1.0/errata01/os/schemas/sarif-schema-2.1.0.json';
export const SCHEMA_SHA256 = 'c3b4bb2d6093897483348925aaa73af03b3e3f4bd4ca38cef26dcb4212a2682e';
const SHOWN = 20;
/** Before the second try and before the third. */
export const WAITS_MS = Object.freeze([5_000, 15_000]);
const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });

async function readSchema(read, wait) {
  for (let i = 0; ; i += 1) {
    try { return await read(SCHEMA_URL); } catch (err) {
      if (i === WAITS_MS.length) throw new Error(`${SCHEMA_URL} did not answer in ${i + 1} tries (${err.message}). This says nothing about the output of the scan: run the job again`);
      await wait(WAITS_MS[i]);
    }
  }
}

/** `{ code, lines }` for `files`, each `{ name, text }`. */
export async function checkOutput({ files, read = readPage, wait = pause, sha256 = SCHEMA_SHA256 }) {
  try {
    if (!files.length) throw new Error('no SARIF file was given');
    const text = await readSchema(read, wait);
    const got = createHash('sha256').update(text).digest('hex');
    if (got !== sha256) throw new Error(`the file at ${SCHEMA_URL} has the SHA-256 ${got}, not ${sha256}`);
    const schema = JSON.parse(text);
    const lines = files.flatMap(({ name, text: body }) => problems(schema, JSON.parse(body)).map((p) => `${name}: ${p}`));
    const more = lines.length > SHOWN ? [`and ${lines.length - SHOWN} more`] : [];
    return lines.length ? { code: 1, lines: [...lines.slice(0, SHOWN), ...more] } : { code: 0, lines: [`${files.length} SARIF file(s) valid against the 2.1.0 schema`] };
  } catch (err) {
    return { code: 2, lines: [`not measured: ${err.message}`] };
  }
}

async function main(args) {
  let files;
  try {
    files = args.map((f) => ({ name: path.basename(f), text: fs.readFileSync(f, 'utf8') }));
  } catch (err) {
    console.error(`not measured: ${visibleLine(err.message)}`);
    return 2;
  }
  const { code, lines } = await checkOutput({ files });
  for (const l of lines) (code ? console.error : console.log)(visibleLine(l));
  if (code && process.env.GITHUB_ACTIONS) console.log(`::error title=SARIF schema check::${code === 2 ? visibleLine(lines[0]) : 'the output of the scan does not satisfy the SARIF 2.1.0 schema'}`);
  return code;
}

if (startedDirectly(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
