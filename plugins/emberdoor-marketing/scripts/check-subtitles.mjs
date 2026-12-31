#!/usr/bin/env node
// SRT or VTT on its own: order, overlaps, reading speed, line length, and the words against an
// approved script. A different number is a defect; other differences are listed.
//
//   node check-subtitles.mjs <file.srt|.vtt> [--script <file>] [--duration <seconds>]
//        [--language <code>] [--root <project>] [--json]
import fs from 'node:fs';
import { createReport, defect, note, parseArgs, print, program, readConfig, unmeasured } from '../lib/report.mjs';
import { measureCues, parseSubtitles, wordDifferences } from '../lib/subtitles.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { startingValue } from '../lib/starting-values.mjs';

export const NOT_COVERED = 'whether a cue matches the instant of the voice, whether the words are right where no script was given, and flashing.';

/** Starting values from an English guide (data/starting-values.json). Not Italian figures. */
const DEFAULTS = Object.fromEntries(['maxLineChars', 'maxLines', 'maxCps'].map((key) => [key, startingValue(key)]));

export function checkSubtitleFile(report, file, { config = {}, duration, script, language, label = file }) {
  let source;
  try { source = fs.readFileSync(file, 'utf8'); } catch (e) { unmeasured(report, label, `cannot be read (${e.code ?? e.message})`); return; }
  const parsed = parseSubtitles(source);
  if (parsed.error) { unmeasured(report, label, parsed.error); return; }
  // The starting values are English figures: another language, or none stated, has no default.
  const english = /^en\b/i.test(language ?? '');
  const pick = (key) => config[key] ?? (english ? DEFAULTS[key] : undefined);
  const limits = { duration, maxChars: pick('maxLineChars'), maxLines: pick('maxLines'), maxCps: pick('maxCps') };
  const unset = Object.keys(DEFAULTS).filter((key) => pick(key) === undefined);
  if (unset.length) {
    unmeasured(report, label, `no limit for ${language ? `"${language}"` : 'an unstated language'}: set ${unset.map((k) => `marketing.${k}`).join(', ')} (order, overlaps and the end of the video are still checked)`);
  } else {
    note(report, `${label}: ${parsed.cues.length} cues against ${limits.maxChars} characters a line, ${limits.maxLines} lines, ${limits.maxCps} characters a second`);
  }
  for (const f of measureCues(parsed.cues, limits)) defect(report, `${label} ${f.cue}`, f.message);
  if (script === undefined) return;
  const diff = wordDifferences(script, parsed.cues.flatMap((c) => c.lines).join(' '));
  if (diff.tooLong) { unmeasured(report, label, 'too long to compare with the script'); return; }
  const isNumber = (w) => /\d/.test(w);
  const numbers = [...diff.missing.filter(isNumber).map((w) => `${w} (in the script only)`), ...diff.added.filter(isNumber).map((w) => `${w} (in the subtitles only)`)];
  if (numbers.length) defect(report, label, `numbers differ from the approved script: ${numbers.join(', ')}`);
  const other = (list) => list.filter((w) => !isNumber(w));
  if (other(diff.missing).length) note(report, `${label}: in the script and not in the subtitles: ${other(diff.missing).join(' ')}`);
  if (other(diff.added).length) note(report, `${label}: in the subtitles and not in the script: ${other(diff.added).join(' ')}`);
}

if (startedDirectly(import.meta.url)) {
  program(() => {
    const args = parseArgs(process.argv.slice(2), ['json'], ['root', 'script', 'duration', 'language']);
    const file = args._[0];
    if (!file) {
      process.stderr.write('usage: check-subtitles.mjs <file.srt|.vtt> [--script <file>] [--duration <seconds>] [--language <code>] [--root <project>] [--json]\n');
      return 2;
    }
    const report = createReport();
    const config = readConfig(report, args.root ?? process.cwd());
    let script;
    if (args.script) {
      try { script = fs.readFileSync(args.script, 'utf8'); } catch { unmeasured(report, args.script, 'the script cannot be read'); }
    }
    checkSubtitleFile(report, file, { config, script, language: args.language, duration: args.duration === undefined ? undefined : Number(args.duration) });
    return print(report, { title: `subtitles ${file}`, notCovered: NOT_COVERED, json: args.json });
  });
}
