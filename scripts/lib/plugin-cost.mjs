// What a plugin costs in tokens as Claude Code itself estimates it, in the two terms its marketplace shows:
// "Every turn" and "When invoked" (https://code.claude.com/docs/en/plugins/measure, read 2026-12-31).
export const DATA_REL = 'scripts/data/plugin-cost.json';

const FIGURE = String.raw`(?:~|< ?)([\d,.]+)(k?)`;
const PART = new RegExp(String.raw`^ {2}(\S+) +${FIGURE} +${FIGURE}$`);
const amount = (digits, k) => Math.round(Number(digits.replaceAll(',', '')) * (k ? 1000 : 1));

/** `{ everyTurn, whenInvoked: { part: tokens } }` from what `claude plugin details` printed, or `{ reason }`. */
export function parseDetails(printed) {
  const lines = printed.split(/\r?\n/);
  const cost = lines.indexOf('Projected token cost');
  const every = cost < 0 ? null : new RegExp(`^ {2}Always-on: +${FIGURE} tok`).exec(lines[cost + 1] ?? '');
  if (!every) return { reason: 'the output has no "Always-on" figure' };
  const head = lines.findIndex((l, i) => i > cost && /^ {2}component +always-on +on-invoke$/.test(l));
  if (head < 0) return { reason: 'the output has no table of parts' };
  const end = lines.findIndex((l, i) => i > head && !l.trim());
  const rows = lines.slice(head + 1, end < 0 ? undefined : end);
  const wrong = rows.find((l) => !PART.test(l));
  if (wrong !== undefined || !rows.length) return { reason: rows.length ? `a row of the table was not understood: ${wrong.trim()}` : 'the table of parts is empty' };
  const parts = rows.map((l) => PART.exec(l)).map((m) => [m[1], amount(m[4], m[5])]);
  return { everyTurn: amount(every[1], every[2]), whenInvoked: Object.fromEntries(parts) };
}

/** `{ plugins }` when every one was read, or `{ reason }`: a total that lacks a plugin would be published as a total. */
export function measureAll(plugins, { details, estimates }) {
  if (!plugins.length) return { reason: 'no plugin was found' };
  const out = {};
  for (const plugin of plugins) {
    let read;
    try { read = parseDetails(details(plugin)); } catch (err) { read = { reason: err.message }; }
    if (read.reason) return { reason: `${plugin.name}: ${read.reason}` };
    out[plugin.name] = { ...read, ours: estimates[plugin.name] };
  }
  return { plugins: out };
}

/** The cheapest and the dearest part of a plugin, when it is used. */
export function invokedRange({ whenInvoked }) {
  const all = Object.values(whenInvoked);
  return [Math.min(...all), Math.max(...all)];
}

export function totals({ plugins }) {
  const all = Object.values(plugins);
  const sum = (key) => all.reduce((n, p) => n + p[key], 0);
  const ranges = all.map(invokedRange);
  return { everyTurn: sum('everyTurn'), ours: sum('ours'), invoked: [Math.min(...ranges.map((r) => r[0])), Math.max(...ranges.map((r) => r[1]))] };
}
