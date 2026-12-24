// Emberdoor: does a focus rule that removes the outline put something visible in its place? (WCAG 2.2 SC 2.4.7)
// Apache-2.0. Node >= 22, standard library only. Used by static-scan.mjs.

import { extname } from 'node:path';
import { extractDeclarations } from '../../design-tokens/scripts/check-token-contrast.mjs';

const ZERO = /^[+-]?0*\.?0*(px|em|rem|%|pt|vw|vh|ch|ex)?$/;
const LENGTH = /^[+-]?(\d+\.?\d*|\.\d+)(px|em|rem|%|pt|vw|vh|ch|ex)?$/;
const RESET = /^(none|hidden|initial|unset|inherit|revert|revert-layer)$/;

const CLEAR_HEX = /#(?:[0-9a-f]{3}0|[0-9a-f]{6}00)(?![0-9a-f])/i;

/** A colour no one can see: `transparent`, or an alpha of 0, written in a function or in hex (`#0000`, `#fff0`, `#rrggbb00`). */
export function invisibleColour(value) {
  return /\btransparent\b/i.test(value)
    || CLEAR_HEX.test(value)
    || /\/\s*0*\.?0+%?\s*\)/.test(value)
    || /(rgba|hsla)\([^)]*,\s*0*\.?0+%?\s*\)/i.test(value);
}

/** Splits a value on spaces, with each function kept whole and marked as an invisible colour or not. */
function tokens(value) {
  return value.replace(/[\w-]+\([^()]*\)/g, (f) => (invisibleColour(f) ? 'transparent' : 'colour')).trim().toLowerCase().split(/\s+/)
    .map((t) => (CLEAR_HEX.test(t) ? 'transparent' : t));
}

/** True when this declaration hides the outline. */
export function hidesOutline(name, value) {
  const v = value.trim().toLowerCase();
  const t = tokens(v);
  if (name === 'outline') return t.some((x) => x === 'none' || x === 'hidden' || x === 'transparent' || ZERO.test(x));
  if (name === 'outline-style') return v === 'none' || v === 'hidden';
  if (name === 'outline-width') return ZERO.test(v);
  if (name === 'outline-color') return invisibleColour(v);
  return false;
}

function visibleShadow(value) {
  return splitTopLevel(value).some((shadow) => {
    const t = tokens(shadow);
    if (t.includes('transparent') || RESET.test(shadow.trim())) return false;
    return t.filter((x) => LENGTH.test(x)).some((x) => !ZERO.test(x));
  });
}

function splitTopLevel(value) {
  const parts = [];
  let depth = 0;
  let current = '';
  for (const c of value) {
    if (c === '(') depth += 1;
    if (c === ')') depth -= 1;
    if (c === ',' && depth === 0) { parts.push(current); current = ''; } else current += c;
  }
  return [...parts, current];
}

/** True when this declaration, in a focus rule, shows something in place of the outline. */
export function showsFocus(name, value) {
  const v = value.trim().toLowerCase();
  const t = tokens(v);
  if (RESET.test(v)) return false;
  if (/^outline(-style|-width|-color)?$/.test(name)) return !hidesOutline(name, v);
  if (name === 'box-shadow') return visibleShadow(v);
  if (/^border(-(top|right|bottom|left|block|inline)(-(start|end))?)?$/.test(name)) return !t.some((x) => RESET.test(x) || x === 'transparent' || ZERO.test(x));
  if (/^border.*-width$/.test(name)) return !ZERO.test(v);
  if (/^border.*-style$/.test(name)) return !RESET.test(v);
  if (/^border.*-color$/.test(name) || /^background(-color)?$/.test(name)) return !t.includes('transparent');
  if (/^text-decoration(-line)?$/.test(name)) return v !== 'none';
  return false;
}

/** The candidates in one stylesheet. */
export function scanStyles(file, text) {
  const all = extractDeclarations(text, { lineComments: extname(file) !== '.css' });
  const focusRule = (selector) => /:focus(-visible|-within)?\b/.test(selector);
  return all.filter((d) => hidesOutline(d.name, d.value))
    .filter((d) => !/:not\(:focus-visible\)/.test(d.selector))
    // Another style replaces the outline only in a focus rule: a border that is always there shows no focus.
    .filter((d) => !focusRule(d.selector) || !all.some((o) => o !== d && o.selector === d.selector && sameConditions(o, d) && showsFocus(o.name, o.value)
      && !(/^border.*-color$/.test(o.name) && hidesBorder(all.filter((x) => x.selector === d.selector && sameConditions(x, d))))))
    .map((d) => `${file}  "${d.selector}" removes the outline and shows nothing else  [SC 2.4.7 Focus Visible (AA)]`);
}

/** A border colour shows nothing when the same rule takes the border away. */
const hidesBorder = (rule) => rule.some((x) => (/^border(-width|-style)?$/.test(x.name)) && !showsFocus(x.name, x.value));

const sameConditions = (a, b) => a.conditions.join('|') === b.conditions.join('|');
