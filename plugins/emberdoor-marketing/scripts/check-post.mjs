#!/usr/bin/env node
// Is this post package ready for a person to publish? It publishes nothing and reaches no network.
//
//   node check-post.mjs <folder> [--root <project>] [--on YYYY-MM-DD] [--json] [--fingerprint]
//
// Exit 0 ready as far as the checks go, 1 defects, 2 something could not be measured
// (with both, 1 wins and both lists are printed).
// On 0 it writes <folder>/publish/<channel>.txt, ready to paste.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { checkMedia, exceeds, limit } from '../lib/channels.mjs';
import { checkClaimRows, checkClaims } from '../lib/claims.mjs';
import { checkMadeWith, checkPaid, NOTICE } from '../lib/disclosure.mjs';
import { isVideo, readMedia } from '../lib/media.mjs';
import { context } from '../lib/publication.mjs';
import { createReport, defect, exitCode, inside, note, parseArgs, print, program, readJson, today, unmeasured } from '../lib/report.mjs';
import { checkRights, loadRights } from '../lib/rights.mjs';
import { COUNTERS, normalise } from '../lib/text.mjs';
import { startedDirectly } from '../lib/entry.mjs';

export const NOT_COVERED = 'whether the text is true or good, what the pictures show, subtitle timing, the rules of a group or community, '
  + `and whether a legal duty applies. Declarations in the files are not verified. ${NOTICE}`;

const PLACEHOLDER = /\[[^\]\n]{0,80}\](?!\()|\{\{[^}\n]*\}\}|\bTODO\b|\bTBD\b/gu;

/** Stable text of a value: object keys sorted, so that only content changes the fingerprint. */
const canonical = (v) => {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
  return JSON.stringify(v ?? null);
};

const sha = (data) => createHash('sha256').update(data).digest('hex');

function readText(report, where, dir, post) {
  if (typeof post.text === 'string') return normalise(post.text);
  const at = inside(dir, post.textFile);
  if (at.error) { defect(report, where, `text: ${at.error}`); return null; }
  return normalise(fs.readFileSync(at.file, 'utf8'));
}

function checkLength(ctx, channel, text, where) {
  const row = limit(ctx, channel, 'text.max');
  if (!row) return;
  const count = COUNTERS[row.unit];
  if (!count) { unmeasured(ctx.report, where, `unknown unit "${row.unit}" in the channel row`); return; }
  const length = count(text);
  if (length > row.value) {
    defect(ctx.report, where, `${channel} text is ${length} (${row.unit}), over the limit of ${row.value} by ${length - row.value}; read ${row.readOn}, ${row.url}`);
  } else if (row.unit === 'characters' && text.length > row.value) {
    unmeasured(ctx.report, where, `${channel} text is ${length} code points and ${text.length} UTF-16 units; the page does not say which it counts`);
  }
}

function checkAlt(ctx, channel, item, where) {
  const alt = typeof item.alt === 'string' ? item.alt.trim() : '';
  if (!alt) return defect(ctx.report, where, 'an image without alternative text');
  const name = path.basename(item.file);
  if ([name, name.replace(/\.[^.]+$/, '')].some((n) => n.toLowerCase() === alt.toLowerCase())) return defect(ctx.report, where, 'the alternative text is the file name');
  const row = limit(ctx, channel, 'alt.max', { required: false });
  if (row && [...alt].length > row.value) exceeds(ctx, row, where, `alternative text is ${[...alt].length}, over ${row.value}; read ${row.readOn}, ${row.url}`);
  return undefined;
}

function checkCaptions(report, dir, item, media, where) {
  const files = Array.isArray(item.subtitles) ? item.subtitles : [];
  for (const f of files) {
    const at = inside(dir, f);
    if (at.error) defect(report, where, `subtitles: ${at.error}`);
  }
  if (media.audio && !files.length) defect(report, where, 'the video has sound and no subtitle file (burned-in captions need a text file too)');
  if (item.burnedInSubtitles === true && files.length) note(report, `${item.file} has captions burned into the picture: do not also upload the subtitle file, or they show twice`);
}

/** The media of the whole package, read once. */
function readAllMedia(ctx, dir, list) {
  return new Map(list.map((item, i) => {
    const where = `media[${i}] ${item?.id ?? ''}`.trim();
    const at = inside(dir, item?.file);
    if (at.error) { defect(ctx.report, where, at.error); return [item?.id, { item, where }]; }
    return [item.id, { item, where, file: at.file, media: readMedia(at.file) }];
  }));
}

function checkOnePost(ctx, { dir, pack, post, media, channelsUsed }) {
  const { report } = ctx;
  const { channel } = post;
  const where = `posts ${channel}`;
  const text = readText(report, where, dir, post);
  if (text === null) return null;
  if (!text) defect(report, where, 'the text is empty');
  checkLength(ctx, channel, text, where);
  for (const m of text.matchAll(PLACEHOLDER)) defect(report, where, `unfilled placeholder ${m[0]}`);
  checkClaims(report, where, text, pack.claims);
  checkPaid(report, where, { paid: pack.paid, text, wording: ctx.wording });
  const used = (post.media ?? []).map((id) => media.get(id) ?? defect(report, where, `media "${id}" is not listed in media`)).filter(Boolean);
  const images = used.filter((e) => e.media?.type && !isVideo(e.media.type)).length;
  for (const entry of used) {
    if (!entry.media) continue;
    channelsUsed.get(entry.item.id)?.push({ channel, aiLabel: post.aiLabel });
    const m = entry.media;
    if (!m.error) note(report, `${entry.item.file}: ${m.type}, ${m.width}x${m.height}, ${m.bytes} bytes${m.seconds === undefined ? '' : `, ${m.seconds.toFixed(1)} s, ${m.audio ? 'with' : 'no'} sound`}`);
    checkMedia(ctx, channel, m, entry.item.file, entry.where, { photos: images });
    if (entry.media.type && !isVideo(entry.media.type)) checkAlt(ctx, channel, entry.item, entry.where);
  }
  const most = limit(ctx, channel, 'image.maxCount', { required: false });
  if (most && images > most.value) defect(report, where, `${images} images, over ${most.value}; read ${most.readOn}, ${most.url}`);
  for (const step of post.platformSettings ?? []) note(report, `to set by hand on ${channel}: ${step}`);
  return text;
}

/** The fingerprint covers what goes out and what it was checked against, not the approval. */
function fingerprint(dir, pack, texts, media, rights) {
  const { approval, ...content } = pack;
  const named = [...media.values()].flatMap((e) => [e.item?.file, ...(Array.isArray(e.item?.subtitles) ? e.item.subtitles : [])]);
  const sources = (Array.isArray(pack.claims) ? pack.claims : []).map((c) => c?.source?.path);
  const files = [...named, ...sources].filter(Boolean).map((name) => {
    const at = inside(dir, name);
    return [name, at.error ? null : sha(fs.readFileSync(at.file))];
  });
  const used = [...media.values()].map((e) => rights.rows.find((r) => r.id === e.item?.rights) ?? null);
  return sha(canonical({ content, texts, files, used }));
}

function checkApproval(ctx, approval, print_) {
  const { report, config } = ctx;
  const now = today(); // an approval is judged on the real day, whatever --on says
  const how = `read the package, then write "approval": { "by": "<your name>", "on": "${now}", "fingerprint": "${print_}" }`;
  if (!approval?.by || !approval.fingerprint) return defect(report, 'approval', `nobody has approved this package: ${how}`);
  if (approval.fingerprint !== print_) return defect(report, 'approval', `the package changed after it was approved: ${how}`);
  if (Array.isArray(config.approvers) && config.approvers.length && !config.approvers.includes(approval.by)) {
    defect(report, 'approval', `"${approval.by}" is not in marketing.approvers`);
  }
  if (!approval.on || approval.on > now) defect(report, 'approval', 'approval.on is missing or in the future');
  return note(report, 'a name in a file does not prove who approved');
}

/** Removes what an earlier clean run wrote, and writes again only when this run is clean. */
export function writeTexts(report, dir, texts, clean) {
  const out = path.join(dir, 'publish');
  const stat = fs.lstatSync(out, { throwIfNoEntry: false });
  if (stat && !stat.isDirectory()) return unmeasured(report, 'publish', 'publish is not a plain folder; nothing was written there');
  for (const { channel } of texts) {
    const file = path.join(out, `${channel}.txt`);
    if (stat) fs.rmSync(file, { force: true });
  }
  if (!clean) return undefined;
  fs.mkdirSync(out, { recursive: true });
  for (const { channel, text } of texts) fs.writeFileSync(path.join(out, `${channel}.txt`), `${text}\n`, { flag: 'wx' });
  return note(report, `written for pasting: ${texts.map((t) => `publish/${t.channel}.txt`).join(', ')}`);
}

export function checkPost(dir, args = {}) {
  const report = createReport();
  const ctx = context(report, args);
  const read = readJson(path.join(dir, 'post.json'));
  if (read.error) { unmeasured(report, 'post.json', read.error); return { report }; }
  const pack = read.value;
  if (pack.format !== 'post.1') unmeasured(report, 'post.json', 'format must be "post.1"');
  const posts = (Array.isArray(pack.posts) ? pack.posts : []).filter((p) => /^[a-z]+$/.test(p?.channel ?? ''));
  if (!posts.length || posts.length !== pack.posts.length) defect(report, 'post.json', 'posts needs at least one entry, each with a channel in lower-case letters');
  if (new Set(posts.map((p) => p.channel)).size !== posts.length) defect(report, 'post.json', 'two posts name the same channel');

  const media = readAllMedia(ctx, dir, Array.isArray(pack.media) ? pack.media : []);
  const channelsUsed = new Map([...media.keys()].map((id) => [id, []]));
  checkClaimRows(report, pack.claims, { dir, root: ctx.root, on: ctx.on });
  const texts = posts.map((post) => ({ channel: post.channel, text: checkOnePost(ctx, { dir, pack, post, media, channelsUsed }) }))
    .filter((t) => t.text !== null);

  const rights = loadRights(report, { dir, root: ctx.root, named: pack.register });
  for (const [id, entry] of media) {
    if (!channelsUsed.get(id)?.length && entry.file) defect(report, entry.where, 'listed and used by no post');
    checkRights(report, entry.where, { rights, ref: entry.item?.rights, file: entry.item?.file, use: 'social', commercial: pack.commercial, on: ctx.on });
    checkMadeWith(report, entry.where, entry.item ?? {}, channelsUsed.get(id) ?? []);
    if (entry.media && isVideo(entry.media.type)) checkCaptions(report, dir, entry.item, entry.media, entry.where);
    if (pack.paid === 'yes' && entry.media && isVideo(entry.media.type) && entry.item.onScreenWording !== true) {
      defect(report, entry.where, 'paid video: AGCOM asks for the wording on screen in the first scenes as well as in the text ("onScreenWording": true once it is there)');
    }
  }
  const print_ = fingerprint(dir, pack, texts, media, rights);
  checkApproval(ctx, pack.approval, print_);
  writeTexts(report, dir, texts, exitCode(report) === 0);
  return { report, fingerprint: print_ };
}

if (startedDirectly(import.meta.url)) {
  program(() => {
    const args = parseArgs(process.argv.slice(2), ['json', 'fingerprint'], ['root', 'on', 'channels']);
    const dir = args._[0];
    if (!dir) {
      process.stderr.write('usage: check-post.mjs <folder with post.json> [--root <project>] [--on YYYY-MM-DD] [--json] [--fingerprint]\n');
      return 2;
    }
    const { report, fingerprint: print_ } = checkPost(dir, args);
    if (args.fingerprint && print_) note(report, `fingerprint ${print_}`);
    return print(report, { title: `post package ${dir}`, notCovered: NOT_COVERED, json: args.json });
  });
}
