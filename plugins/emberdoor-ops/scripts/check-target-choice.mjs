#!/usr/bin/env node
/**
 * Does a choice of where a system runs keep the rules of `cloud-architect`? It reads the form, never whether the choice is good.
 *
 *   node check-target-choice.mjs <adr.v1 file> [--on YYYY-MM-DD]
 *
 * Exit 0: at least three targets, each with what drives its cost, the cost of leaving, and a person who decides. 1: one of
 * them is missing, or an amount of money stands without the page it comes from and the day it was read. 2: could not measure.
 * An amount is a number beside a currency sign, a code (EUR, USD, GBP, CHF) or the word euro, dollar, pound or franc.
 */
import { day, isObject, json, runCheck, text, unread } from '../lib/check-frame.mjs';

const ADDRESS = /https?:\/\/[^\s,;)]+/g;
const MARK = '(?:[$\u20ac\u00a3]|\\b(?:EUR|USD|GBP|CHF)\\b|\\b(?:euro|dollar|pound|franc)s?\\b)';
const MONEY = new RegExp(`${MARK}\\s*\\d|\\d\\s*${MARK}`, 'i');
const LEAVING = /\d[^.;]{0,30}\bengineer[- ]weeks?\b|\brewrite\b|\bwrite it again\b/i;

function dated(cost, on) {
  const days = [...cost.replace(ADDRESS, ' ').matchAll(/\b\d{4}-\d{2}-\d{2}\b/g)].map(([d]) => day(d));
  return Boolean(cost.match(ADDRESS)) && days.some((d) => d <= on);
}

function problems({ options, consequences, deciders }, on) {
  const list = Array.isArray(options) ? options : [];
  const against = [consequences?.negative ?? []].flat().map(String);
  return [
    ...(list.length < 3 ? [`it compares ${list.length} target${list.length === 1 ? '' : 's'}: three are needed, one of them simpler than the favourite`] : []),
    ...list.flatMap((o, i) => {
      if (!text(o?.cost)) return [`option ${i + 1} says nothing of its cost: name what drives it`];
      return MONEY.test(o.cost.replace(ADDRESS, ' ')) && !dated(o.cost, on) ? [`option ${i + 1} gives an amount without the page it comes from and the day it was read`] : [];
    }),
    ...(against.some((s) => LEAVING.test(s)) ? [] : ['it does not say what leaving would cost, in engineer-weeks, among the negative consequences']),
    ...([deciders ?? []].flat().some(text) ? [] : ['it names nobody who decides']),
  ];
}

runCheck(([file, flag, value, ...more]) => {
  const on = day(value ?? new Date().toISOString().slice(0, 10));
  if (!file || file.startsWith('--') || (flag !== undefined && (flag !== '--on' || value === undefined)) || more.length || Number.isNaN(on)) return unread('usage: check-target-choice.mjs <adr.v1 file> [--on YYYY-MM-DD]');
  const doc = json(file);
  if (!isObject(doc) || doc.schema !== 'adr.v1') return unread('the file is not an adr.v1');
  const found = problems(doc, on);
  found.forEach((p) => console.log(p));
  console.log(found.length ? `${found.length} to correct` : 'the form is kept; whether the choice is good is not measured');
  return found.length ? 1 : 0;
});
