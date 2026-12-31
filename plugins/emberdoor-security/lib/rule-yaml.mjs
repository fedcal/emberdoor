/**
 * Read the YAML of a detection rule with the kernel's small YAML reader.
 *
 *   readRules(text, parseYaml)   [{ rule } | { error }], one for each document of the file
 *
 * What the reader refuses is reported as not read, never as clean.
 */
import { plainForms } from './yaml-forms.mjs';

const speaks = (document) => document.split(/\r?\n/).some((l) => l.trim() && !l.trim().startsWith('#'));

export function readRules(text, parseYaml) {
  return text.replace(/^\uFEFF/, '').split(/^---[ \t]*(?:#.*)?$/m).filter(speaks).map((d) => {
    const got = parseYaml(plainForms(d));
    if (!got.ok) return { error: `${got.reason}${got.detail ? `: ${got.detail}` : ''}` };
    return got.value !== null && typeof got.value === 'object' && !Array.isArray(got.value) ? { rule: got.value } : { error: 'it is not a map of names and values' };
  });
}
