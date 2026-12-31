#!/usr/bin/env node
// Is a finished video ready to deliver, whatever tool made it? It reads the file's index, the
// subtitles and what travels with it. It renders nothing and publishes nothing.
//
//   node check-video.mjs <folder> [--root <project>] [--on YYYY-MM-DD] [--json] [--ffmpeg <path>]
//
// Exit 0 passed, 1 defects, 2 something could not be measured
// (2 wins over 1; the defects found are still printed).
import fs from 'node:fs';
import path from 'node:path';
import { checkMedia } from '../lib/channels.mjs';
import { checkClaimRows, checkClaims } from '../lib/claims.mjs';
import { checkMadeWith, checkPaid, DEFAULT_AI_WORDING, modelMade, NOTICE, saysModelMade } from '../lib/disclosure.mjs';
import { measureLoudness } from '../lib/loudness.mjs';
import { isVideo, readMedia } from '../lib/media.mjs';
import { context } from '../lib/publication.mjs';
import { createReport, defect, inside, note, parseArgs, print, program, readJson, unmeasured } from '../lib/report.mjs';
import { checkRights, loadRights } from '../lib/rights.mjs';
import { checkSubtitleFile } from './check-subtitles.mjs';
import { startedDirectly } from '../lib/entry.mjs';

export const NOT_COVERED = 'what the pictures show, whether subtitles match the instant of the voice, flashing, the quality of the edit, '
  + `and whether a consent reference or a declaration is real. A person watches the whole video, with sound and without. ${NOTICE}`;

/** Loudness may differ from the target by this much. A proposed default. */
const TOLERANCE = 1;

const readInside = (report, dir, name, where) => {
  const at = inside(dir, name);
  if (at.error) { defect(report, where, at.error); return undefined; }
  return fs.readFileSync(at.file, 'utf8');
};

function checkStoryboard(ctx, video) {
  const { report } = ctx;
  const scenes = Array.isArray(video.storyboard) ? video.storyboard : [];
  if (!scenes.length) return unmeasured(report, 'storyboard', 'no scenes: rights and consent of what is shown are not checked');
  const consents = new Map((Array.isArray(video.people) ? video.people : []).map((p) => [p.who, p.consent]));
  scenes.forEach((scene, i) => {
    const where = `storyboard[${i}]`;
    for (const ref of scene.assets ?? []) {
      checkRights(report, where, { rights: ctx.rights, ref, use: 'video', commercial: video.commercial, on: ctx.on });
    }
    for (const who of scene.people ?? []) {
      if (!consents.get(who)) defect(report, where, `"${who}" is recognisable and has no consent reference in people`);
    }
  });
  if (consents.size) note(report, 'consent references are recorded, not verified');
  return undefined;
}

function checkLoudness(ctx, video, file, audio) {
  const { report, config } = ctx;
  const target = config.loudnessTarget;
  if (target === undefined) return note(report, 'loudness not measured: no marketing.loudnessTarget (there is no default)');
  if (!audio) return note(report, 'no sound track, so no loudness');
  const measured = measureLoudness(file, ctx.ffmpeg);
  if (measured.error) return unmeasured(report, 'loudness', measured.error);
  const tolerance = config.loudnessTolerance ?? TOLERANCE;
  if (Math.abs(measured.integrated - target) > tolerance) defect(report, 'loudness', `${measured.integrated} LUFS, target ${target} within ${tolerance}`);
  const peak = config.truePeakMax;
  if (peak !== undefined && measured.truePeak > peak) defect(report, 'loudness', `true peak ${measured.truePeak} dBFS, over ${peak}`);
  return note(report, `loudness ${measured.integrated} LUFS, true peak ${measured.truePeak} dBFS`);
}

function checkTracks(ctx, dir, video, media) {
  const { report } = ctx;
  const subtitles = Array.isArray(video.subtitles) ? video.subtitles : [];
  if (media?.audio && !subtitles.length) {
    defect(report, 'subtitles', video.burnedIn === true ? 'burned in, and no text file: a script cannot read the picture' : 'the video has sound and no subtitle file');
  }
  const script = video.script ? readInside(report, dir, video.script, 'script') : undefined;
  if (!video.script && subtitles.length) note(report, 'no approved script given, so the words were not compared');
  for (const s of subtitles) {
    const at = inside(dir, s.file);
    if (at.error) defect(report, 'subtitles', at.error);
    else checkSubtitleFile(report, at.file, { config: ctx.config, duration: media?.seconds, script, language: s.language, label: s.file });
  }
  for (const language of ctx.config.languages ?? []) {
    if (!subtitles.some((s) => s.language === language)) defect(report, 'subtitles', `no subtitle file in "${language}" (marketing.languages)`);
  }
}

function checkDisclosure(ctx, dir, video) {
  const { report, on } = ctx;
  const description = video.description ? readInside(report, dir, video.description, 'description') ?? '' : '';
  if (description) checkClaims(report, video.description, description, video.claims);
  checkClaimRows(report, video.claims, { dir, root: ctx.root, on });
  checkPaid(report, 'description', { paid: video.paid, text: description.trim(), wording: ctx.wording });
  if (video.paid === 'yes') {
    const first = String(video.storyboard?.[0]?.words ?? '');
    if (!ctx.wording.some((w) => first.toLowerCase().includes(w.toLowerCase()))) {
      defect(report, 'storyboard[0]', `paid: the words of the first scene carry no accepted wording (${ctx.wording.join(', ')})`);
    }
  }
  checkMadeWith(report, 'video', video, [{ channel: video.channel, aiLabel: video.aiLabel }]);
  checkSaysModelMade(report, video, description);
}

/** A model's work says so where the viewer meets it first, as paid work does. */
function checkSaysModelMade(report, video, description) {
  if (!modelMade(video)) return;
  if (!DEFAULT_AI_WORDING.length) { unmeasured(report, 'video', 'no words for "made by a model" could be read from data/disclosure.json'); return; }
  const places = [['description', description], ['storyboard[0]', String(video.storyboard?.[0]?.words ?? '')]];
  for (const [where, text] of places) {
    if (!saysModelMade(text)) defect(report, where, `made by a model, and these words do not say so (${DEFAULT_AI_WORDING.join(', ')})`);
  }
}

export function checkVideo(dir, args = {}) {
  const report = createReport();
  const read = readJson(path.join(dir, 'video.json'));
  const base = context(report, args);
  if (read.error) { unmeasured(report, 'video.json', read.error); return report; }
  const video = read.value;
  if (video.format !== 'video.1') unmeasured(report, 'video.json', 'format must be "video.1"');
  const ctx = { ...base, ffmpeg: args.ffmpeg, rights: loadRights(report, { dir, root: base.root, named: video.register }) };
  const at = inside(dir, video.file);
  let media;
  if (at.error) defect(report, 'video', at.error);
  else {
    media = readMedia(at.file);
    if (media.error) unmeasured(report, 'video', `${video.file}: ${media.error}`);
    else if (!isVideo(media.type)) defect(report, 'video', `${video.file} is not a video`);
    else {
      note(report, `${video.file}: ${media.seconds.toFixed(1)} s, ${media.width}x${media.height}, ${media.audio ? 'with' : 'no'} sound`);
      checkMedia(ctx, video.channel, media, video.file, 'video');
    }
    checkRights(report, 'video', { rights: ctx.rights, ref: video.rights, file: video.file, use: 'video', commercial: video.commercial, on: ctx.on });
    checkLoudness(ctx, video, at.file, media.audio);
  }
  checkTracks(ctx, dir, video, media?.error ? undefined : media);
  checkStoryboard(ctx, video);
  checkDisclosure(ctx, dir, video);
  return report;
}

if (startedDirectly(import.meta.url)) {
  program(() => {
    const args = parseArgs(process.argv.slice(2), ['json'], ['root', 'on', 'channels', 'ffmpeg']);
    const dir = args._[0];
    if (!dir) {
      process.stderr.write('usage: check-video.mjs <folder with video.json> [--root <project>] [--on YYYY-MM-DD] [--json] [--ffmpeg <path>]\n');
      return 2;
    }
    return print(checkVideo(dir, args), { title: `video ${dir}`, notCovered: NOT_COVERED, json: args.json });
  });
}
