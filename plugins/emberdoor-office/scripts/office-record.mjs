#!/usr/bin/env node
/**
 * Reads what the recorder wrote. It never writes, and it never repeats a text it did not expect.
 *
 *   node office-record.mjs show   --data <folder> [--all] [--json]   who is in the office
 *   node office-record.mjs check  --data <folder>                    is anything in the record that must not be
 *   node office-record.mjs export <session> --data <folder>          one session, as JSON, fields of the list only
 *
 * Exit 0: shown, or clean. 1: `check` found a line that must not be there. 2: could not look, and why.
 */
import { startedDirectly } from '../lib/entry.mjs';
import { FIELDS, readEvent, VERSION } from '../lib/office-event.mjs';
import { apply, emptyOffice, view } from '../lib/office.mjs';
import { readEvents, readFiles } from '../lib/record.mjs';
import { ASKED_NOTE, lastHeard, sessionLines } from '../lib/text-view.mjs';

const RECENT = 5;
const NAMED = 20;
const USE = 'Use: office-record.mjs show|check|export <session> --data <folder> [--all] [--json]';
/** Something this program could not do: a sentence for the person, and exit 2. */
class CannotLook extends Error {}

function readArguments(argv) {
  const options = { words: [], data: process.env.CLAUDE_PLUGIN_DATA || null, now: Date.now(), all: false, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--all') options.all = true;
    else if (argv[i] === '--json') options.json = true;
    else if (argv[i] === '--data' && argv[i + 1]) options.data = argv[i += 1];
    else if (argv[i] === '--now' && !Number.isNaN(Date.parse(argv[i + 1]))) options.now = Date.parse(argv[i += 1]);
    else if (argv[i].startsWith('-')) throw new CannotLook(`An option is unknown or has no value.\n${USE}`);
    else options.words.push(argv[i]);
  }
  if (!options.data) throw new CannotLook(`No data folder was given.\n${USE}`);
  return options;
}

const EMPTY = 'Nothing is recorded there. The recorder writes only while the plugin emberdoor-office is enabled, from the next session on.';

/** What is wrong with a line, or null. A line holds what the reader understands and nothing more. */
function faultOf(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { return 'is not JSON'; }
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return 'is not an event';
  if (Object.keys(raw).some((key) => !FIELDS.includes(key))) return 'has a field that is not in the list';
  const known = readEvent(raw);
  if (!known) return 'is not an event of this version of the format';
  if (Object.keys(raw).some((key) => raw[key] !== known[key])) return 'has a value that is not a name, a time or a result';
  // A field given twice is read once: what the first one held would go unseen.
  return JSON.stringify(raw) === text.trim() ? null : 'is not written as the recorder writes it';
}

function check({ data }) {
  const lines = readFiles(data).flatMap(({ name, text }) => text.split('\n').map((line, i) => ({ at: `${name}:${i + 1}`, line })).filter(({ line }) => line.trim() !== ''));
  if (lines.length === 0) throw new CannotLook(EMPTY);
  const faults = lines.map(({ at, line }) => ({ at, fault: faultOf(line) })).filter(({ fault }) => fault);
  if (faults.length === 0) return { code: 0, out: [`Clean: ${lines.length} lines, each with fields of the list only.`] };
  const more = faults.length > NAMED ? [`and ${faults.length - NAMED} more`] : [];
  return { code: 1, out: [`${faults.length} of ${lines.length} lines should not be there:`, ...faults.slice(0, NAMED).map(({ at, fault }) => `  ${at} ${fault}`), ...more] };
}

function events(data) {
  const read = readEvents(data);
  if (read.events.length === 0) throw new CannotLook(read.unread > 0 ? `None of the ${read.unread} lines of the record could be understood. Run "check".` : EMPTY);
  return read;
}

function show({ data, now, all, json }) {
  const read = events(data);
  const sessions = view(read.events.reduce(apply, emptyOffice()), now).sessions.toSorted((a, b) => lastHeard(b) - lastHeard(a));
  if (json) return { code: 0, out: [JSON.stringify({ v: VERSION, unread: read.unread, sessions }, null, 2)] };
  const shown = all ? sessions : sessions.slice(0, RECENT);
  const notes = [
    ...(sessions.length > shown.length ? [`${sessions.length - shown.length} older sessions are not shown (--all).`] : []),
    ...(read.unread > 0 ? [`${read.unread} ${read.unread === 1 ? 'line was' : 'lines were'} not understood and left out (run "check").`] : []),
    ...(shown.some((s) => s.agents.some((a) => a.before === 'asked')) ? [ASKED_NOTE] : []),
    'This shows what was reported. It proves nothing about the work.',
  ];
  return { code: 0, out: [...shown.flatMap((s) => [...sessionLines(s, now), '']), ...notes] };
}

function exportSession({ data, words }) {
  if (!words[1]) throw new CannotLook(`Which session? "show" lists them.\n${USE}`);
  const chosen = events(data).events.filter((e) => e.session_id === words[1]);
  if (chosen.length === 0) throw new CannotLook('That session is not in the record.');
  return { code: 0, out: [JSON.stringify({ v: VERSION, session_id: words[1], events: chosen }, null, 2)] };
}

const COMMANDS = { show, check, export: exportSession };

function main(argv) {
  try {
    const options = readArguments(argv);
    const command = Object.hasOwn(COMMANDS, options.words[0] ?? '') ? COMMANDS[options.words[0]] : null;
    if (!command) throw new CannotLook(USE);
    const { code, out } = command(options);
    console.log(out.join('\n'));
    process.exitCode = code;
  } catch (e) {
    console.error(e instanceof CannotLook ? e.message : `Could not read the record (${e.code ?? e.name}).`);
    process.exitCode = 2;
  }
}
if (startedDirectly(import.meta.url)) main(process.argv.slice(2));
