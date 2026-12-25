// What a post package and a video delivery share: the settings both read.
import { DEFAULT_MAX_AGE_DAYS, loadChannels } from './channels.mjs';
import { DEFAULT_WORDING } from './disclosure.mjs';
import { note, readConfig, today } from './report.mjs';

export function context(report, args) {
  const root = args.root ?? process.cwd();
  const config = readConfig(report, root);
  const maxAgeDays = Number.isFinite(config.limitMaxAgeDays) ? config.limitMaxAgeDays : DEFAULT_MAX_AGE_DAYS;
  if (!Number.isFinite(config.limitMaxAgeDays)) note(report, `limits older than ${maxAgeDays} days must be read again (a proposed default; set marketing.limitMaxAgeDays)`);
  const on = args.on ?? today();
  if (on !== today()) note(report, `this answer is about ${on}, not about today`);
  return {
    report,
    root,
    config,
    maxAgeDays,
    on,
    rows: loadChannels(report, args.channels),
    wording: Array.isArray(config.disclosureWording) && config.disclosureWording.length ? config.disclosureWording : DEFAULT_WORDING,
  };
}
