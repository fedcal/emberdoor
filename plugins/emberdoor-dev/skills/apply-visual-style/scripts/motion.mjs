// Emberdoor: what a stylesheet lacks when it moves things. Shared by the checks of this skill.
// Apache-2.0. Node >= 22, standard library only.

const MOTION = /^(-webkit-)?(transition|animation)(-(duration|timing-function|delay|property|name))?$/;
const TIME = /(?<![\w.-])\d*\.?\d+m?s\b/;
const EASING = /\b(ease(-in|-out|-in-out)?|linear|cubic-bezier|steps|step-(start|end))\b/;
const REDUCED = 'prefers-reduced-motion';
/** Properties whose change moves nothing on the screen. */
const STILL = /^(color|background-color|border-color|outline-color|fill|stroke|opacity|box-shadow|visibility|none|text-decoration-color)$/;

const isReduced = (d) => d.conditions.some((c) => c.includes(REDUCED) && c.includes('reduce'));
const isZero = (value) => value.split(',').every((v) => /^\s*(none|0m?s|0?\.0*1ms|0\.0+1s)\s*$/.test(v));
const withoutVars = (value) => value.replace(/var\([^()]*\)/g, ' ');

/** True for a transition that only fades colours or opacity. An animation is taken to move. */
function staysPut(d) {
  if (!d.name.includes('transition')) return false;
  if (/-(duration|timing-function|delay)$/.test(d.name)) return true; // says how long, not what
  return d.value.split(/,(?![^(]*\))/).every((part) => STILL.test(part.trim().split(/\s+/)[0]));
}

/** A selector and the simple selectors of its parts: `.card:hover` is stopped by a rule for `.card` or `*`. */
const stops = (rule, selector) => rule.split(',').some((part) => ['*', selector, selector.replace(/:{1,2}[\w-]+(\([^)]*\))?/g, '')].includes(part.trim()));

/**
 * What the declarations of these rules lack. `all` holds every declaration, so that a rule for `*` or a token set to
 * zero under reduced motion counts.
 */
export function motionFindings(rules, all) {
  const moving = rules.filter((d) => MOTION.test(d.name) && !isReduced(d) && !/^(none|unset|initial|inherit)$/.test(d.value.trim()));
  if (!moving.length) return [];
  const out = [];
  const literal = moving.filter((d) => TIME.test(withoutVars(d.value)) || EASING.test(withoutVars(d.value)));
  for (const d of literal) out.push(`${d.selector}: \`${d.name}: ${d.value}\` writes a time or a curve in place: use a duration and an easing token, so that one setting changes all of them`);
  const reduced = all.filter(isReduced);
  for (const selector of new Set(moving.filter((d) => !staysPut(d)).map((d) => d.selector))) {
    const tokens = moving.filter((d) => d.selector === selector).flatMap((d) => [...d.value.matchAll(/var\(\s*(--[\w-]*(?:duration|motion|time)[\w-]*)/g)].map((m) => m[1]));
    const byToken = tokens.length > 0 && tokens.every((t) => reduced.some((d) => d.name === t && isZero(d.value)));
    const byRule = reduced.some((d) => /^(-webkit-)?(transition|animation)(-duration)?$/.test(d.name) && isZero(d.value) && stops(d.selector, selector));
    if (!byToken && !byRule) out.push(`${selector}: it moves, and no @media (prefers-reduced-motion: reduce) rule stops it (a rule of this recipe; WCAG 2.2 SC 2.3.3, which asks for it after an interaction, is level AAA)`);
  }
  return out;
}
