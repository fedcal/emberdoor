#!/usr/bin/env node
/**
 * The checks of the go pack that read files; tools.mjs has those that start a tool. Node standard library only, no network.
 *
 *   node check.mjs toolchain | vuln      in the directory of the module
 *
 * toolchain: the `toolchain` line of go.mod against the newest patch of its line (references/go-toolchains.json).
 * vuln: the report `govulncheck -format json ./...` wrote to govulncheck.json, and its exit code in
 * govulncheck.exit. With that format govulncheck exits 0 whatever it finds, so the report is read; it has
 * no end marker, and a run that failed half way leaves whole messages, so only exit code 0 says it ended.
 *
 * EXIT CODES  0 nothing found, 1 a finding, 2 something could not be told.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { readText } from '../node-typescript/project.mjs';
import { found, merge, nothing, nothingSeen, run, unknown } from '../shared/answer.mjs';

const TABLE = fileURLToPath(new URL('../../references/go-toolchains.json', import.meta.url));
const REPORT = 'govulncheck.json';
const EXIT = 'govulncheck.exit';
const PRODUCE = `govulncheck -format json ./... > ${REPORT}; echo $? > ${EXIT}`;
const MAX_REPORT = 64 * 1024 * 1024;

/* ----------------------------------------------------------- toolchain */

const today = () => process.env.EMBERDOOR_TODAY || new Date().toISOString().slice(0, 10);

function toolchain(dir) {
  const { text, missing, problem } = readText(path.join(dir, 'go.mod'));
  if (missing || problem) return unknown(problem ?? 'go.mod is not there');
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\/\/.*$/, '').trim());
  const at = lines.findIndex((l) => /^toolchain\s/.test(l));
  if (at === -1) return lines.some((l) => /^go\s/.test(l)) ? nothingSeen : unknown('go.mod has no go line and no toolchain line');
  const name = lines[at].split(/\s+/)[1];
  if (name === 'default') return nothingSeen;
  const m = /^go(\d+\.\d+)\.(\d+)$/.exec(name);
  if (!m) return unknown(`the toolchain ${name} is not a released go1.N.P version`);
  const table = JSON.parse(fs.readFileSync(TABLE, 'utf8'));
  const latest = table.latest[m[1]];
  if (!latest) return unknown(`the patch table of ${table.checkedOn} holds no release of Go ${m[1]}`);
  if (Number(m[2]) < Number(latest.split('.')[2])) {
    return found({ file: 'go.mod', line: at + 1, text: `toolchain ${name} is behind go${latest}, the newest patch of Go ${m[1]} on ${table.checkedOn}` });
  }
  return today() > table.expires ? unknown(`the patch table expired on ${table.expires}: a newer patch of Go ${m[1]} may exist, see ${table.source}`) : nothing;
}

/* ------------------------------------------------------- vulnerability */

/** The objects of a stream of JSON objects, or null when the text is not one, or stops inside an object. */
function jsonStream(text) {
  const out = [];
  let depth = 0;
  let quoted = false;
  let start = -1;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '\\') i += 1;
      else if (c === '"') quoted = false;
    } else if (depth === 0 && c !== '{') {
      if (!/\s/.test(c)) return null;
    } else if (c === '"') quoted = true;
    else if (c === '{') {
      if (depth === 0) start = i;
      depth += 1;
    } else if (c === '}') {
      depth -= 1;
      if (depth === 0) {
        try { out.push(JSON.parse(text.slice(start, i + 1))); } catch { return null; }
      }
    }
  }
  return depth === 0 && !quoted ? out : null;
}

function readReport(dir) {
  const file = path.join(dir, REPORT);
  try {
    if (fs.statSync(file).size > MAX_REPORT) return { why: `${REPORT} is larger than 64 MB` };
    return { text: fs.readFileSync(file, 'utf8') };
  } catch (e) {
    return { why: e.code === 'ENOENT' ? `${REPORT} is not there: run ${PRODUCE}` : `${REPORT} cannot be read (${e.code})` };
  }
}

/** Why the report holds no data to judge, or null. */
function noData(messages) {
  if (!messages?.length) return `${REPORT} holds no govulncheck output`;
  const config = messages.find((m) => m.config)?.config;
  if (!config?.protocol_version) return `${REPORT} has no config message: it is not a govulncheck report`;
  if (!config.db_last_modified) return 'the report names no vulnerability database date, so no data was loaded';
  if (!messages.some((m) => m.SBOM?.modules?.length)) return 'the report lists no module that was scanned';
  if (config.scan_level !== 'symbol') return `the scan level is ${config.scan_level ?? 'not said'}: whether a vulnerable function is reached needs a symbol scan`;
  return null;
}

/** Why the run that wrote the report cannot be taken as finished, or null. */
function unfinished(dir) {
  const { text, missing, problem } = readText(path.join(dir, EXIT));
  if (missing) return `${EXIT} is not there, so it is not known whether govulncheck finished: run ${PRODUCE}`;
  if (problem) return problem;
  return text.trim() === '0' ? null : `govulncheck did not finish: ${EXIT} holds "${text.trim().slice(0, 20)}", not 0`;
}

const reached = (finding) => typeof finding?.trace?.[0]?.function === 'string';

function hitOf({ osv, fixed_version: fixed, trace }) {
  const [sink] = trace;
  const position = trace[trace.length - 1]?.position;
  const where = position?.filename && position.line > 0 ? { file: position.filename, line: position.line } : { file: REPORT };
  return { ...where, text: `${osv}: ${sink.module} ${sink.version ?? ''} is reached through ${sink.function}${fixed ? `; fixed in ${fixed}` : '; no fixed version'}` };
}

function vuln(dir) {
  const { text, why } = readReport(dir);
  if (why) return unknown(why);
  const messages = jsonStream(text);
  const gap = noData(messages);
  if (gap) return unknown(gap);
  const hits = messages.map((m) => m.finding).filter(reached);
  const first = hits.filter((f, i) => hits.findIndex((g) => g.osv === f.osv) === i);
  const answer = first.length ? found(...first.map(hitOf)) : nothingSeen;
  const cut = unfinished(dir);
  return cut ? merge([answer, unknown(cut)]) : answer;
}

run({ toolchain, vuln });
