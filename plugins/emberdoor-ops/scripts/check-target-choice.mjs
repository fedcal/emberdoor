#!/usr/bin/env node
/**
 * Does a choice of where a system runs keep the rules of `cloud-architect`? It reads the form, never whether the choice is good.
 *
 *   node check-target-choice.mjs <adr.v1 file> [--on YYYY-MM-DD]
 *
 * Exit 0: at least three targets, each with what drives its cost, the cost of leaving, and a person who decides. 1: one of
 * them is missing, or an amount of money stands without the page it comes from and the day it was read. 2: could not measure.
 * An amount is a number beside a currency sign, a code (EUR, USD, GBP, CHF) or the word euro, dollar, pound or franc. Two
 * amounts in one sentence share its source: whether the page gives both is not measured.
 */
import { ADDRESS, readProblem, runForm, text } from '../lib/check-frame.mjs';

const MARK = String.raw`(?:[$\u20ac\u00a3]|(?<![a-z])(?:EUR|USD|GBP|CHF|euros?|dollars?|pounds?|francs?)(?![a-z]))`;
/** 40 EUR, EUR500, 40k€, 1.2 million dollars. */
const MONEY = new RegExp(String.raw`${MARK}\s*\d|\d\s*(?:k|m|mln|bn|thousand|million|billion)?\s*${MARK}`, 'i');
const LEAVING = /\d[^.;]{0,30}\bengineer[- ]weeks?\b|\bengineer[- ]weeks?\b[^.;\d]{0,30}\d|\brewrite\b|\bwrite it again\b/i;

/** Each sentence with an amount carries its own page and day: the source of one amount does not vouch for the next. */
const unsourced = (cost, on) => cost.split(/;\s|\.\s+|\n/).some((s) => MONEY.test(s.replace(ADDRESS, ' ')) && readProblem(s, on));

function problems({ options, consequences, deciders }, on) {
  const list = Array.isArray(options) ? options : [];
  const against = [consequences?.negative ?? []].flat().map(String);
  return [
    ...(list.length < 3 ? [`it compares ${list.length} target${list.length === 1 ? '' : 's'}: three are needed, one of them simpler than the favourite`] : []),
    ...list.flatMap((o, i) => {
      if (!text(o?.cost)) return [`option ${i + 1} says nothing of its cost: name what drives it`];
      return unsourced(o.cost, on) ? [`option ${i + 1} gives an amount without the page it comes from and the day it was read, in the same sentence`] : [];
    }),
    ...(against.some((s) => LEAVING.test(s)) ? [] : ['it does not say what leaving would cost, in engineer-weeks, among the negative consequences']),
    ...([deciders ?? []].flat().some(text) ? [] : ['it names nobody who decides']),
  ];
}

runForm({ name: 'check-target-choice.mjs', schema: 'adr.v1', problems, clean: 'whether the choice is good is not measured' });
