// The dated limits of data/channels.json. No limit is written anywhere else.
import { fileURLToPath } from 'node:url';
import { defect, isDay, note, readJson, unmeasured } from './report.mjs';
import { extensionFits, isVideo } from './media.mjs';
import { startingValue } from './starting-values.mjs';

export const CHANNELS_FILE = fileURLToPath(new URL('../data/channels.json', import.meta.url));
/** A proposed starting value, not a platform's rule. `marketing.limitMaxAgeDays` changes it. */
export const DEFAULT_MAX_AGE_DAYS = startingValue('limitMaxAgeDays');

export function loadChannels(report, file = CHANNELS_FILE) {
  const r = readJson(file);
  if (r.error || !Array.isArray(r.value.rows)) {
    unmeasured(report, 'channels', r.error ?? 'no rows');
    return [];
  }
  return r.value.rows;
}

const age = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

/** True for the address of a page anybody can open. A limit seen while posting has none. */
export const published = (url) => {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' && hostname.includes('.');
  } catch { return false; }
};

/**
 * The row for one limit of one channel, or null with the reason recorded once.
 * `required: false` returns null in silence when no row exists.
 */
export function limit(ctx, channel, key, { required = true } = {}) {
  const { report, rows, on, maxAgeDays } = ctx;
  const row = rows.find((r) => r.channel === channel && r.limit === key);
  const say = (message) => {
    if (!report.unmeasured.some((u) => u.where === `${channel} ${key}`)) unmeasured(report, `${channel} ${key}`, message);
    return null;
  };
  if (!row) {
    if (!required) return null;
    const pages = [...new Set(rows.filter((r) => r.channel === channel).map((r) => r.url))];
    return say(`no dated row for this limit. Read the channel's own page and add one${pages.length ? `: ${pages.join(' , ')}` : ''}`);
  }
  if (!published(row.url)) return say('the row has no address of a published page (https). A limit seen on the platform but published nowhere is not used: find the page that states it');
  if (!isDay(row.readOn) || row.readOn > on) return say(`the row has no usable date read. Read again: ${row.url}`);
  if (age(row.readOn, on) > maxAgeDays) {
    return say(`read on ${row.readOn}, more than ${maxAgeDays} days before ${on}. Read again: ${row.url}`);
  }
  return row;
}

/**
 * A row read on an API page does not bind a post made by hand: over it is "not measured", with the
 * page named, not a defect.
 */
export function exceeds(ctx, row, where, message) {
  if (row.route === 'by hand') defect(ctx.report, where, message);
  else unmeasured(ctx.report, where, `${message} (a figure of the ${row.route}; the page does not say it applies to a post made by hand)`);
}

const stated = (row) => `limit ${row.value} ${row.unit}, read ${row.readOn}, ${row.url}`;

/** Type, weight, size, ratio and duration of one file against the rows of one channel. */
export function checkMedia(ctx, channel, media, name, where, { photos = 1 } = {}) {
  const { report } = ctx;
  if (media.type && !extensionFits(media.type, name)) defect(report, where, `${name} is a ${media.type} file under another extension`);
  if (media.error) return unmeasured(report, where, `${name}: ${media.error}`);
  const kind = isVideo(media.type) ? 'video' : 'image';
  const types = limit(ctx, channel, `${kind}.types`);
  if (types && !types.value.includes(media.type)) exceeds(ctx, types, where, `${name}: ${channel} does not take ${media.type} (${types.value.join(', ')}; read ${types.readOn}, ${types.url})`);
  const ratio = media.width / media.height;
  const tests = kind === 'video'
    ? [['video.minSeconds', media.seconds, 'min', 'seconds', false], ['video.maxSeconds', media.seconds, 'max', 'seconds', false],
      ['video.minBytes', media.bytes, 'min', 'bytes', false], ['video.maxBytes', media.bytes, 'max', 'bytes', true],
      ['video.minRatio', ratio, 'min', 'width/height', false], ['video.maxRatio', ratio, 'max', 'width/height', false]]
    : [['image.maxBytes', media.bytes, 'max', 'bytes', false], ['image.maxPixels', media.width * media.height, 'max', 'pixels', false],
      ['image.minRatio', ratio, 'min', 'width/height', false], ['image.maxRatio', ratio, 'max', 'width/height', false],
      ['image.minWidth', media.width, 'min', 'pixels wide', false], ['image.minHeight', media.height, 'min', 'pixels high', false]];
  if (kind === 'image' && !ctx.rows.some((r) => r.channel === channel && (r.limit === 'image.minRatio' || r.limit === 'image.maxRatio'))) {
    note(report, `${channel}: no dated limit on the shape of a picture, so the shape of ${name} was not checked`);
  }
  for (const [key, actual, side, unit, required] of tests) {
    const row = limit(ctx, channel, key, { required });
    if (!row) continue;
    if (row.singlePhoto && photos > 1) {
      const said = `${channel}: its figures for one photo were not applied to a post with ${photos} (${row.url})`;
      if (!report.notes.includes(said)) note(report, said);
      continue;
    }
    const bad = side === 'max' ? actual > row.value : actual < row.value;
    if (bad) exceeds(ctx, row, where, `${name} (${media.width}x${media.height}) is ${Number(actual.toFixed(3))} ${unit}; ${stated(row)}`);
  }
  return undefined;
}
