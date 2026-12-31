// Emberdoor: the utility classes of Tailwind in a text, by what they style. Apache-2.0. Node >= 22, standard library only.
// `text-[#ff0000]` writes a value in place. `p-4` and `bg-brand-500` take one from the theme, but only in a project that
// uses Tailwind: other libraries have a `p-4` too.

const SIDES = '(?:[trblxyse]|bs|be)?';
const CATEGORY = [
  ['spacing', new RegExp(`^(?:p${SIDES}|m${SIDES}|scroll-[pm]${SIDES}|gap(?:-[xy])?|space-[xy]|inset(?:-[xy])?|top|right|bottom|left|start|end)$`)],
  ['radius', /^rounded(?:-(?:[trblse]|tl|tr|bl|br|ss|se|es|ee))?$/],
  ['motion', /^(?:duration|delay|ease|animate|transition)$/],
];
const COLOURED = /^(?:bg|text|border(?:-[trblxyse])?|ring|ring-offset|fill|stroke|from|via|to|divide|outline|shadow|accent|caret|decoration|placeholder)$/;
const COLOUR = /^(?:color:)?(?:#[0-9a-f]{3,8}|(?:rgba?|hsla?|oklch|oklab|hwb|lab|lch|color(?:-mix)?)\(.*)$/i;
const ARBITRARY = /(?<![\w\].-])((?:[\w@/-]+:)*)(!?-?)([a-z]+(?:-[a-z]+)*)-\[([^\]\s"'`]+)\]/g;
const SCALE = /(?<=[\s"'`])(?:[\w@/-]+:)*!?-?(?:((?:p|m)(?:[trblxyse]|bs|be)?|gap(?:-[xy])?|space-[xy]|inset(?:-[xy])?|top|right|bottom|left)-(?:\d+(?:\.\d+)?|px)|(rounded)(?:-(?:[trblse]|tl|tr|bl|br))?(?:-(?:sm|md|lg|xl|[2-4]xl|full))?|(shadow)-(?:2?xs|sm|md|lg|xl|2xl)|(duration|delay)-\d+|(?:bg|text|border|ring|fill|stroke|from|via|to|divide|outline|accent|caret|decoration|placeholder)-[a-z]+(?:-[a-z]+)*-(?:50|[1-9]00|950))(?=[\s"'`/])/g;

const categoryOf = (utility, value) => {
  if (COLOURED.test(utility) && (COLOUR.test(value) || /^(?:color:)?(?:var\(\s*)?--/.test(value))) return 'colour';
  if (utility === 'shadow') return 'shadow';
  return CATEGORY.find(([, re]) => re.test(utility))?.[0] ?? null;
};

/** `[{ at, text, utility, value, category }]`: the classes that write their value in square brackets. */
export const arbitraryClasses = (text) => [...text.matchAll(ARBITRARY)].map((m) => {
  const value = m[4].replaceAll('_', ' ');
  return { at: m.index, text: m[0], utility: m[3], value, category: categoryOf(m[3], value) };
});
/** `[{ at, text, category }]`: the classes that take a step of the theme. A colour class counts when it names a step (`-500`). */
export const scaleClasses = (text) => [...text.matchAll(SCALE)].map((m) => ({ at: m.index, text: m[0], category: m[1] ? 'spacing' : m[2] ? 'radius' : m[3] ? 'shadow' : m[4] ? 'motion' : 'colour' }));
/** Whether a file says that the project uses Tailwind. */
export const usesTailwind = (file, text) => /(^|\/)tailwind\.config\.\w+$/.test(file) || (/\.p?css$/.test(file) && /@(?:import|reference)\s+["']tailwindcss|@tailwind\s+\w|@theme\b/.test(text)) || (/(^|\/)package\.json$/.test(file) && /"(?:@tailwindcss\/[\w-]+|tailwindcss)"\s*:/.test(text));
