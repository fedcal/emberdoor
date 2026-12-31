// Emberdoor: judges what the page check measured. Apache-2.0. Pure functions, no browser, no file access.
//
// The collector returns facts. Every threshold and every excuse is here, so that they are tested on
// every platform, with or without a browser.

import { judgeTargets } from './targets.mjs';

/** Text from a page is data. It is cut short, stripped of control and direction characters, and quoted. */
export function clean(value, max = 60) {
  const flat = String(value ?? '')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]+/g, ' ')
    .replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 3)}...` : flat;
}

const quoted = (value, max) => JSON.stringify(clean(value, max));

/** Why a hidden, covered or cut piece of text is not a finding; null when it is one. */
export function excuseFor(kind, fact) {
  if (fact.allowed) return `allowed by ${clean(fact.allowed, 120)}`;
  if (fact.excused) return fact.excused;
  if (kind === 'hidden' && fact.outOfFlow) return 'positioned over the page (a menu, a dialog or a toast at rest)';
  return null;
}

function textFindings(fact) {
  const found = [];
  const about = fact.text ? `text ${quoted(fact.text)}` : '';
  if (fact.seen && !fact.shown) found.push({ kind: 'hidden-text', excuse: excuseFor('hidden', fact), detail: `${about} takes space and is never visible (${clean(fact.how)})` });
  if (fact.shown && fact.covered) found.push({ kind: 'covered-text', excuse: excuseFor('covered', fact), detail: `${about} is under ${clean(fact.coveredBy, 120)} wherever the page is scrolled` });
  if (fact.shown && fact.cut) found.push({ kind: 'cut-text', excuse: excuseFor('cut', { ...fact, excused: fact.cut.excused }), detail: `${about} is cut by ${clean(fact.cut.by, 120)} (${fact.cut.axis}, ${Math.round(fact.cut.px)} px outside)` });
  return found.map((f) => ({ ...f, element: clean(fact.el, 160) }));
}

function sidewaysFindings(facts) {
  if (!(facts.scrollWidth > facts.viewportWidth + 1)) return [];
  const over = `the page is ${Math.round(facts.scrollWidth)} px wide in a ${facts.viewportWidth} px window`;
  if (facts.wide.length === 0) return [{ kind: 'sideways-scroll', element: 'the page', detail: `${over}; no single element was found to cause it` }];
  return facts.wide.map((w) => ({
    kind: 'sideways-scroll', element: clean(w.el, 160), excuse: w.allowed ? `allowed by ${clean(w.allowed, 120)}` : null,
    detail: `${over}; this element reaches ${Math.round(w.right)} px`,
  }));
}

/** The same inside an area that scrolls by itself: one that fills the window, or a lower one with running text. */
const innerFindings = (facts) => (facts.inner ?? []).flatMap((area) => {
  const over = `the scrolling area ${clean(area.el, 120)} is ${Math.round(area.scrollWidth)} px wide in a ${facts.viewportWidth} px window`;
  const excuse = (by) => (by ? `allowed by ${clean(by, 120)}` : area.slides ? 'parts side by side that each fit the window (a carousel)' : null);
  if (!area.wide.length) return [{ kind: 'sideways-scroll', element: clean(area.el, 160), excuse: excuse(area.allowed), detail: `${over}; no single element was found to cause it` }];
  return area.wide.map((w) => ({ kind: 'sideways-scroll', element: clean(w.el, 160), excuse: excuse(w.allowed ?? area.allowed), detail: `${over}; this element reaches ${Math.round(w.right)} px` }));
});

const eventFinding = {
  script: (e) => ({ kind: 'script-error', element: clean(e.where || 'the page', 160), detail: `uncaught ${quoted(e.message, 160)}` }),
  resource: (e) => ({ kind: 'failed-resource', element: clean(e.url, 160), detail: `${clean(e.type || 'resource').toLowerCase()} did not load: ${clean(e.reason, 80)}` }),
};

const route = (url) => (/^#[/!]/.test(url.hash) ? url.hash.replace(/\/+$/, '') : '');
const place = (url) => `${url.origin}${url.pathname.replace(/\/index\.html?$/, '/').replace(/\/+$/, '')}`;

/** Whether the browser ended on another page than the one asked: another site, path or value that was asked for. */
export function movedAway(asked, final) {
  if (!asked || !final) return false;
  const [a, b] = [new URL(asked), new URL(final)];
  return place(a) !== place(b) || (route(a) !== '' && route(a) !== route(b)) || [...a.searchParams].some(([k, v]) => !b.searchParams.getAll(k).includes(v));
}

const shown = (address) => clean(address.replace(/^https:\/\/page\.invalid/, ''), 300);
const addresses = (open, most) => `${unique(open.map((u) => clean(u, 100))).slice(0, most).join(', ')}${unique(open).length > most ? ` and ${unique(open).length - most} more` : ''}`;

/** What stops one width from being called clean. Every reason goes through here: "clean" is said only of what was measured. */
function unmeasuredIn(facts, events, moved) {
  const blocked = events.filter((e) => e.kind === 'blocked').map((e) => clean(e.url, 100));
  const open = facts.open ?? [];
  return [
    ...(moved ? [`the address changed to ${shown(facts.final)}: the pictures show that page, not the one asked for. If it is the one you mean, run the check on that address`] : []),
    ...(open.length && !facts.stillLoading ? [`the page was still loading: ${open.length} request(s) still open when the wait ended, ${addresses(open, 3)}. If the page never stops asking, say why with --still-loading`] : []),
    ...(blocked.length ? [`refused, because a file opened without --root gets no network: ${unique(blocked).join(', ')}. Read what the page asked for. Use --root only for a build you trust: the page can then read that folder and reach the network`] : []),
    ...counted(facts.notMeasured),
  ];
}

const counted = (counts) => Object.entries(counts ?? {}).filter(([, count]) => count).map(([what, count]) => `${count} ${clean(what, 90)}`);

/** One width: `{ findings, excused, notes, unmeasured, elsewhere, blank }`. */
export function judgeWidth(facts, events = []) {
  const raw = [
    ...(facts.refresh ? [{ kind: 'timed-redirect', element: 'meta[http-equiv="refresh"]', detail: `the page sends the visitor on by itself: ${quoted(facts.refresh, 120)}` }] : []),
    ...facts.texts.flatMap(textFindings),
    ...sidewaysFindings(facts),
    ...innerFindings(facts),
    ...facts.images.map((i) => ({ kind: 'broken-image', element: clean(i.el, 160), excuse: i.allowed ? `allowed by ${clean(i.allowed, 120)}` : null, detail: `source ${quoted(i.src, 120)} did not load as an image` })),
    ...events.filter((e) => eventFinding[e.kind]).map((e) => eventFinding[e.kind](e)),
  ];
  const pressed = facts.targets ? judgeTargets(facts.targets, clean) : null;
  const notes = events.filter((e) => e.kind === 'console').map((e) => `console error ${quoted(e.message, 160)}`);
  if (facts.hasViewportMeta === false && facts.mobile) notes.push('no viewport meta tag: a phone lays the page out 980 px wide and shrinks it');
  // Small frames and web components are never read and the skill says so; one that fills the window is the page.
  notes.push(...counted(facts.notRead).map((what) => `not read: ${what}`));
  if (pressed) notes.push(...(pressed.measured ? pressed.advice : ['no target was shown, so none was measured']));
  const elsewhere = movedAway(facts.asked, facts.final);
  if (!elsewhere && facts.asked && facts.final && new URL(facts.asked).href !== new URL(facts.final).href) notes.push(`the address became ${shown(facts.final)}: if that is another page, such as a login, the one you asked for was not measured`);
  const stillLoading = facts.open?.length && facts.stillLoading ? [{ kind: 'still-loading', element: 'the page', excuse: `--still-loading: ${clean(facts.stillLoading, 120)}. Not waited for: ${addresses(facts.open, 20)}` }] : [];
  return {
    unmeasured: unmeasuredIn(facts, events, elsewhere),
    elsewhere,
    findings: [...raw.filter((f) => !f.excuse), ...(pressed?.findings ?? [])],
    excused: [...raw.filter((f) => f.excuse), ...(pressed?.excused ?? []), ...stillLoading],
    ...(pressed ? { targets: { measured: pressed.measured, findings: pressed.findings.length, exceptions: pressed.excused.length } } : {}),
    reflow: { window: facts.viewportWidth, page: Math.round(Math.max(facts.scrollWidth, ...(facts.inner ?? []).map((a) => a.scrollWidth))), causes: [...facts.wide, ...(facts.inner ?? []).flatMap((a) => a.wide)].map((w) => ({ element: clean(w.el, 160), claimed: Boolean(w.allowed) })) },
    notes,
    blank: !(facts.visibleChars > 0) && !(facts.visibleMedia > 0),
  };
}

const unique = (list) => [...new Set(list)];

/** The same defect on several widths is one line that names them all. */
export function merge(perWidth) {
  const byKey = new Map();
  for (const { label, result } of perWidth) {
    for (const f of result.findings) {
      const key = `${f.kind}\u0000${f.element}`;
      const known = byKey.get(key);
      byKey.set(key, known ? { ...known, widths: unique([...known.widths, label]) } : { ...f, widths: [label] });
    }
  }
  return [...byKey.values()];
}

/** 2 when the page is blank, or another one than was asked; else 1 with findings; else 2 when a part was not measured; else 0. */
export function verdict(perWidth, failures = []) {
  const blank = perWidth.filter((w) => w.result.blank).map((w) => w.label);
  const findings = merge(perWidth);
  if (blank.length > 0 || perWidth.length === 0 || perWidth.some((w) => w.result.elsewhere)) return { code: 2, findings, blank };
  if (findings.length > 0) return { code: 1, findings, blank };
  const partial = failures.length > 0 || perWidth.some((w) => w.result.unmeasured.length > 0);
  return { code: partial ? 2 : 0, findings, blank };
}
