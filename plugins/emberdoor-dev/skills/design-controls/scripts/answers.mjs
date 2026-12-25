// Emberdoor: what a person answers to the lines that are "not checked" because layout or meaning decides them.
// Apache-2.0. Node >= 22, no install.
//
// An answer names one rule, one element and one file, and closes that line only. Everything else was decided before
// and stays as it is: a finding is never excused. An answer that fits nothing, or too much, is reported.

import path from 'node:path';
import { matches } from './css.mjs';
import { pointTo } from './facts.mjs';
import { clean, selectorList } from './judge.mjs';

/** `rule::file::selector=reason`. The first two parts end at `::`, the reason starts at the last `=`. */
export function readAnswer(text) {
  const [, kind, file, selector, reason] = /^([a-z0-9-]+)::(.+?)::(.+)=(.*)$/s.exec(text) ?? [];
  if (!selector?.trim() || !reason.trim()) throw new Error("--allow needs 'rule::file::selector=reason', as in the line it answers: an exception with no reason is not taken");
  return { kind, file, selectors: selectorList(selector), reason: reason.trim(), text };
}

const sameFile = (a, b) => a === b || (![a, b].some((f) => /^https?:/i.test(f)) && path.resolve(a) === path.resolve(b));

/**
 * @param {{source: string, results: object[]}[]} pages One entry for each page, or for each width of one page.
 * @returns {{pages: object[], unfit: {text: string, why: string}[]}}
 */
export function settle(pages, answers) {
  const excused = new Map();
  const unfit = [];
  for (const answer of answers) {
    const about = (r) => r.node && r.kind === answer.kind && answer.selectors.some((s) => matches(r.node, s) === true);
    const views = pages.filter((p) => sameFile(answer.file, p.source)).map((p) => p.results.filter(about));
    const doubts = views.map((v) => v.filter((r) => r.person));
    // One page at two widths gives the same line twice.
    const lines = Math.max(0, ...doubts.map((v) => v.length), new Set(doubts.flat().map((r) => `${pointTo(r.node)} ${r.detail}`)).size);
    const why = views.length === 0 ? 'that file was not read'
      : views.flat().some((r) => r.level === 'finding') ? 'it is about a finding, and a finding is put right, not excused'
        : lines === 0 ? 'no line of this rule, on this element, waits for an answer'
          : lines > 1 ? `it fits ${lines} lines: name one element` : '';
    if (why) unfit.push({ text: answer.text, why });
    else doubts.flat().forEach((r) => excused.set(r, answer.reason));
  }
  const close = (r) => (excused.has(r) ? { ...r, level: 'excused', detail: `${r.detail}. Reason: ${clean(excused.get(r), 160)}` } : r);
  return { pages: pages.map((p) => ({ ...p, results: p.results.map(close) })), unfit };
}
