// Emberdoor: writes a palette as a manifest, CSS, design-token JSON and an HTML preview.
// Apache-2.0. Node >= 22, standard library only.

import { parseCssColor } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { simulate, VISIONS } from './palette-color.mjs';

/** Which state uses which token, and what carries it besides colour. Kept here so that output and checks agree. */
export const STATE_TOKENS = { success: 'success', warning: 'warning', error: 'danger', information: 'info', neutral: 'neutral' };
export const CUES = {
  success: { icon: 'check', shape: 'circle', label: 'Success' },
  warning: { icon: 'exclamation', shape: 'triangle', label: 'Warning' },
  error: { icon: 'cross', shape: 'octagon', label: 'Error' },
  information: { icon: 'letter-i', shape: 'circle', label: 'Information' },
  neutral: { icon: 'dash', shape: 'square', label: 'Note' },
};

/** Media query that applies a theme when the page has not chosen one. Later ones win, so order matters. */
const MEDIA = {
  light: '(prefers-color-scheme: light)',
  dark: '(prefers-color-scheme: dark)',
  hc: '(prefers-contrast: more)',
  'hc-dark': '(prefers-contrast: more) and (prefers-color-scheme: dark)',
};
const ENHANCED = { text: 7, 'non-text': 4.5 };
const SURFACES = ['default', 'sunken', 'raised', 'overlay'].map((s) => `--color-surface-${s}`);

/** Each theme as a map of every name to its value, the form the checkers measure. */
export const tokenMaps = (p) => new Map(Object.entries(p.themes).map(([t, sem]) => [t, new Map([
  ...Object.entries(p.primitives), ...Object.entries(sem).map(([k, ref]) => [k, `var(${ref})`]),
])]));

/** The manifest both checkers read. */
export function toManifest(p) {
  const on = (names, backgrounds, kind) => names.flatMap((f) => backgrounds.map((b) => ({ foreground: `--color-${f}`, background: b, kind })));
  const tokens = Object.values(STATE_TOKENS);
  const pairs = [
    ...on(['text-default', 'text-muted', 'text-subtle', 'text-link', ...tokens.map((t) => `text-${t}`)], SURFACES, 'text'),
    ...on(['border-strong', 'focus-ring', 'action-primary', 'action-primary-hover', 'action-primary-active', 'border-selected', ...tokens.flatMap((t) => [`surface-${t}`, `border-${t}`])], SURFACES, 'non-text'),
    ...on(['text-on-accent'], ['', '-hover', '-active'].map((s) => `--color-action-primary${s}`), 'text'),
    ...on(['text-default'], ['--color-surface-selected', ...tokens.map((t) => `--color-surface-${t}-subtle`)], 'text'),
    ...on(['border-selected'], ['--color-surface-selected'], 'non-text'),
    ...tokens.flatMap((t) => [
      ...on([`text-on-${t}`], [`--color-surface-${t}`], 'text'),
      ...on([`text-${t}`], [`--color-surface-${t}-subtle`], 'text'),
      ...on([`border-${t}`], [`--color-surface-${t}-subtle`], 'non-text'),
    ]),
  ];
  const enhanced = Object.keys(p.themes).filter((t) => t.startsWith('hc')).flatMap((t) => [t, MEDIA[t]]);
  return {
    generatedBy: `emberdoor design-palette, seed ${p.seed}, strategy ${p.strategy}`,
    pairs,
    themeThresholds: Object.fromEntries(enhanced.map((t) => [t, ENHANCED])),
    separation: { min: 0.08, role: 'solid' },
    states: Object.fromEntries(Object.entries(STATE_TOKENS).map(([name, t]) => [name, {
      solid: `--color-surface-${t}`, onSolid: `--color-text-on-${t}`, text: `--color-text-${t}`, subtle: `--color-surface-${t}-subtle`, border: `--color-border-${t}`, cue: CUES[name],
    }])),
    exempt: [
      { foreground: '--color-text-disabled', background: '--color-action-disabled', why: 'inactive control, WCAG 2.2 SC 1.4.3' },
      { foreground: '--color-border-default', background: '--color-surface-default', why: 'decorative divider; use border-strong for the edge of a control' },
    ],
  };
}

export function toCss(p) {
  const lines = (o) => Object.entries(o).map(([k, v]) => `  ${k}: ${v};`).join('\n');
  const names = Object.keys(p.themes);
  const body = (t) => `  color-scheme: ${t.endsWith('dark') ? 'dark' : 'light'};\n${lines(Object.fromEntries(Object.entries(p.themes[t]).map(([k, ref]) => [k, `var(${ref})`])))}`;
  const indent = (s) => s.replace(/^/gm, '  ');
  return [
    `/* Made by emberdoor design-palette from the seed ${p.seed}, strategy "${p.strategy}". Edit the seed, not this file. */`,
    `/* Primitives: components never use these. The number says how dark a step is. */\n:root {\n${lines(p.primitives)}\n}`,
    `/* Roles: what components use. */\n:root,\n[data-theme='${names[0]}'] {\n${body(names[0])}\n}`,
    ...names.slice(1).map((t) => `[data-theme='${t}'] {\n${body(t)}\n}`),
    ...names.slice(1).map((t) => `@media ${MEDIA[t]} {\n  :root:not([data-theme]) {\n${indent(body(t))}\n  }\n}`),
  ].join('\n\n').concat('\n');
}

/** Design Tokens Community Group format, 2025.10: a Community Group report, not a W3C standard. */
export function toDesignTokens(p) {
  const colour = (hex) => ({ $type: 'color', $value: { colorSpace: 'srgb', components: parseCssColor(hex).rgb.map((c) => Number((c / 255).toFixed(5))), alpha: 1, hex } });
  const at = (name) => /^--([a-z]+)-(\w+)$/.exec(name).slice(1);
  const primitive = {};
  for (const [name, hex] of Object.entries(p.primitives)) { const [fam, step] = at(name); primitive[fam] = { ...primitive[fam], [step]: colour(hex) }; }
  const themes = Object.fromEntries(Object.entries(p.themes).map(([t, sem]) => [t, Object.fromEntries(Object.entries(sem)
    .map(([k, ref]) => [k.slice(2), { $type: 'color', $value: `{primitive.${at(ref).join('.')}}` }]))]));
  return { $schema: 'https://www.designtokens.org/schemas/2025.10/format.json', primitive, ...themes };
}

// ---------- preview ----------

const GLYPH = {
  check: '<path d="M4 8.5 7 11.5 12 5"/>', exclamation: '<path d="M8 4.5v4.5M8 11.4v.2"/>', cross: '<path d="M5 5l6 6M11 5l-6 6"/>',
  'letter-i': '<path d="M8 7.2v4.4M8 4.6v.2"/>', dash: '<path d="M4.5 8h7"/>',
};
const OUTLINE = {
  circle: '<circle cx="8" cy="8" r="7.5"/>', triangle: '<path d="M8 .5 15.8 15H.2z"/>', octagon: '<path d="M5 .5h6L15.5 5v6L11 15.5H5L.5 11V5z"/>', square: '<path d="M.5.5h15v15H.5z"/>',
};

function panel(p, theme, vision) {
  const c = (name) => simulate(p.primitives[p.themes[theme][`--color-${name}`]], vision);
  const states = Object.entries(STATE_TOKENS).map(([name, t]) => {
    const icon = `<svg width="20" height="20" viewBox="0 0 16 16" aria-hidden="true"><g fill="${c(`surface-${t}`)}">${OUTLINE[CUES[name].shape]}</g><g fill="none" stroke="${c(`text-on-${t}`)}" stroke-width="1.8" stroke-linecap="round">${GLYPH[CUES[name].icon]}</g></svg>`;
    return `<li style="background:${c(`surface-${t}-subtle`)};border-color:${c(`border-${t}`)};color:${c('text-default')}">${icon}<span><b style="color:${c(`text-${t}`)}">${CUES[name].label}</b> Text of the message.</span><i style="background:${c(`surface-${t}`)};color:${c(`text-on-${t}`)}">${CUES[name].label}</i></li>`;
  }).join('');
  const button = (bg, fg, label) => `<span class="b" style="background:${c(bg)};color:${c(fg)}">${label}</span>`;
  return `<section style="background:${c('surface-default')};color:${c('text-default')}"><h3>${theme}, ${vision}</h3>
<p>Body text, <span style="color:${c('text-muted')}">muted text</span> and <span style="color:${c('text-link')};text-decoration:underline">a link</span>.</p>
<p>${button('action-primary', 'text-on-accent', 'Default')}${button('action-primary-hover', 'text-on-accent', 'Hover')}${button('action-primary-active', 'text-on-accent', 'Active')}<span class="b" style="background:${c('action-primary')};color:${c('text-on-accent')};outline:3px solid ${c('focus-ring')};outline-offset:2px">Focus</span>${button('action-disabled', 'text-disabled', 'Disabled')}<span class="b" style="background:${c('surface-selected')};color:${c('text-default')};box-shadow:inset 0 0 0 2px ${c('border-selected')}">Selected</span></p>
<ul>${states}</ul></section>`;
}

const PREVIEW_STYLE = 'body{font:16px/1.5 system-ui,sans-serif;margin:0;padding:1rem;background:#fff;color:#111}h1,h2,h3{line-height:1.2}h3{font-size:1rem;margin:0 0 .5rem}.g{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,20rem),1fr));gap:1rem}section{padding:1rem;border:1px solid #767676}ul{list-style:none;margin:0;padding:0;display:grid;gap:.5rem}li{display:flex;gap:.6rem;align-items:center;border:1px solid;padding:.5rem .6rem}li span{flex:1}i{font-style:normal;font-size:.85rem;padding:.1rem .5rem}.b{display:inline-block;padding:.4rem .7rem;margin:0 .5rem .5rem 0}.n{max-width:70ch}';

/** One page with every option, in the light and dark themes, with the three simulated visions. */
export function toPreview(options, describe) {
  const parts = options.map((p) => {
    const themes = Object.keys(p.themes).filter((t) => !t.startsWith('hc')).concat(Object.keys(p.themes)).slice(0, 2);
    const panels = [...new Set(themes)].flatMap((t) => VISIONS.map((v) => panel(p, t, v)));
    return `<h2>${p.strategy}</h2><p class="n">${describe(p)}</p><div class="g">${panels.join('')}</div>`;
  });
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Palette options for ${options[0].seed}</title><style>${PREVIEW_STYLE}</style></head>
<body><h1>Palette options for ${options[0].seed}</h1>
<p class="n">protan, deutan and tritan show the same colours as a model simulates them for people with those deficiencies. The tritan result is an approximation. A model does not replace a test with people.</p>
${parts.join('\n')}
</body></html>
`;
}
