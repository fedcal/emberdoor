/**
 * What a Sigma rule must say, from version 2.1.0 of the Sigma Rules Specification (release date 2025-08-02), read on
 * 2026-12-31 at https://github.com/SigmaHQ/sigma-specification/blob/main/specification/sigma-rules-specification.md
 *
 *   judgeRule(rule, snapshots)   [{ rule, message }], empty when nothing was found
 *   kindOf(rule)                 'detection', 'correlation', 'filter' or 'collection'
 *
 * It reads the form of a rule, not its worth: whether a rule finds what it promises is seen only when it runs on events.
 */
import { judgeTag } from './attack.mjs';

export const SPEC = 'Sigma Rules Specification 2.1.0';
const STATUS = ['stable', 'test', 'experimental', 'deprecated', 'unsupported'];
const LEVEL = ['informational', 'low', 'medium', 'high', 'critical'];
const TAG = /^[a-z0-9_-]+(\.[a-z0-9_-]+)+$/;
const SOURCE_KEYS = ['category', 'product', 'service'];
const WORDS = new Set(['and', 'or', 'not', 'of', 'all', 'them']);
const MAX_TITLE = 256;

const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v) => typeof v === 'string' && v.trim() !== '';
const say = (rule, message) => ({ rule, message });

export const kindOf = (r) => (isMap(r.correlation) ? 'correlation' : isMap(r.filter) ? 'filter' : 'action' in r ? 'collection' : 'detection');

function conditionProblems(detection) {
  const { condition, timeframe: _, ...searches } = detection;
  if (condition === undefined || condition === null) return [say('missing-key', 'detection has no condition')];
  if (!text(condition)) return [say('wrong-shape', 'detection.condition must be one text')];
  const names = Object.keys(searches);
  if (!names.length) return [say('missing-key', 'detection has a condition and nothing it can refer to')];
  const out = [];
  if (condition.includes('|')) out.push(say('old-condition', 'the condition counts events with "|", a form that version 2 replaced with correlation rules'));
  for (const word of new Set(condition.split('|')[0].match(/[^\s()]+/g) ?? [])) {
    if (WORDS.has(word.toLowerCase()) || /^\d+$/.test(word)) continue;
    const pattern = new RegExp(`^${word.replace(/[.+?^${}()[\]\\]/g, '\\$&').replaceAll('*', '.*')}$`);
    if (!names.some((n) => pattern.test(n))) out.push(say('condition-names-nothing', `the condition speaks of ${word}, and detection does not define it`));
  }
  return out;
}

function sourceProblems(source) {
  if (source === undefined || source === null) return [say('missing-key', 'it has no logsource: nobody can tell which events it reads')];
  if (!isMap(source)) return [say('wrong-shape', 'logsource must be a map')];
  return SOURCE_KEYS.some((k) => text(source[k])) ? [] : [say('missing-key', `logsource gives none of ${SOURCE_KEYS.join(', ')}`)];
}

function tagProblems(tags, snapshots) {
  if (tags === undefined || tags === null) return [];
  if (!Array.isArray(tags)) return [say('wrong-shape', 'tags must be a list')];
  return tags.flatMap((tag) => {
    if (typeof tag !== 'string' || !TAG.test(tag)) return [say('wrong-tag', `${JSON.stringify(tag)} is not a namespace, a dot and a name in small letters`)];
    const problem = tag.startsWith('attack.') ? judgeTag(tag, snapshots) : null;
    return problem ? [problem] : [];
  });
}

export function judgeRule(rule, snapshots) {
  const kind = kindOf(rule);
  const out = [];
  if (!text(rule.title)) out.push(say('missing-key', 'it has no title'));
  else if (rule.title.length > MAX_TITLE) out.push(say('wrong-value', `its title is longer than ${MAX_TITLE} characters`));
  if ('status' in rule && !STATUS.includes(rule.status)) out.push(say('wrong-value', `status ${JSON.stringify(rule.status)} is not one of ${STATUS.join(', ')}`));
  if ('level' in rule && !LEVEL.includes(rule.level)) out.push(say('wrong-value', `level ${JSON.stringify(rule.level)} is not one of ${LEVEL.join(', ')}`));
  if (kind === 'detection') {
    out.push(...sourceProblems(rule.logsource));
    if (rule.detection === undefined || rule.detection === null) out.push(say('missing-key', 'it has no detection'));
    else out.push(...(isMap(rule.detection) ? conditionProblems(rule.detection) : [say('wrong-shape', 'detection must be a map')]));
  }
  return [...out, ...tagProblems(rule.tags, snapshots)];
}
