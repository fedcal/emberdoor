/** Text from a web page, as a report may show it. */
import { flat } from './printable.mjs';

/** Text from a page is data. It is one line, cut short, and stripped of control and direction characters. */
export function clean(value, max = 60) {
  const text = flat(value ?? '').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 3)}...` : text;
}
export const quoted = (value, max) => JSON.stringify(clean(value, max));
