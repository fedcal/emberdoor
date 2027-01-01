/**
 * The adapter for the desktop window: React Native's components drawn by react-native-web. Only the
 * files of this folder know the DOM. See src/ui/platform.mjs for what each part has to do.
 */
import { useSyncExternalStore } from 'react';
import { ENTRANCE } from '../ui/aspect.mjs';
import { MOTION, NO_MOTION, WAIT } from '../ui/look.mjs';
import { Drawing, useDrawings } from './drawings.jsx';
import { changeWindow, getWindow, watchWindow } from './window.mjs';

const semantics = ({ level, describedBy, invalid, required, current, controls, language, focusable, working, unavailable, sweeping, data }) => ({
  'aria-level': level,
  'aria-describedby': describedBy,
  'aria-invalid': invalid || undefined,
  'aria-required': required || undefined,
  'aria-current': current === true ? 'page' : current || undefined,
  'aria-controls': controls,
  'aria-busy': working || undefined,
  'aria-disabled': working || unavailable || undefined,
  lang: language,
  tabIndex: focusable ? -1 : undefined,
  dataSet: sweeping ? { ...data, sweeping: 'yes' } : data,
});

/** React Native has no list of choices, so each platform brings its own: here the browser's, with the look of base.css. */
function Select({ id, labelledBy, describedBy, invalid, value, options, onChange }) {
  return (
    <select id={id} aria-labelledby={labelledBy} aria-describedby={describedBy} aria-invalid={invalid || undefined} value={value} onChange={(event) => onChange(event.target.value)}>
      {options.map((option) => <option key={option.value} value={option.value} lang={option.language}>{option.text}</option>)}
    </select>
  );
}

/** It lies over the whole choice and is not seen: the mouse, the arrows and the reader meet the browser's own control. */
const Radio = ({ id, group, label, language, checked, onPick }) => <input type="radio" id={id} name={group} aria-label={label} lang={language} checked={checked} onChange={onPick} />;

const Icon = ({ path, colour, size }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={colour} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={path} /></svg>
);

const Light = ({ colour, place }) => <div style={{ position: 'absolute', ...place, backgroundImage: `radial-gradient(closest-side, ${colour}, transparent)` }} />;

/** Each sheet comes up a little after the one before. It moves and does not fade, so its text can be read at every moment. */
function enter(id) {
  [...(document.getElementById(id)?.children ?? [])].slice(0, ENTRANCE.most).forEach((sheet, i) => {
    sheet.animate([{ transform: `translateY(${ENTRANCE.rise}px)` }, { transform: 'none' }], { duration: ENTRANCE.time, delay: i * ENTRANCE.step, easing: `cubic-bezier(${MOTION.curve.join()})`, fill: 'backwards' });
  });
}

/** Of a group of choices, the one that is taken, or else the first: the group itself takes no keyboard. */
const placeToType = (element) => (element?.getAttribute('role') === 'radiogroup' ? element.querySelector('input:checked') ?? element.querySelector('input') : element);

const nameOf = (key) => `--${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;

/**
 * A new theme is there at once. The gradual change is for what the pointer does: on a new theme the words would already
 * have their new colour on a surface that still has the old one.
 */
const settle = () => { for (const change of document.getAnimations()) if (change instanceof CSSTransition) change.finish(); };
let shownLook = null;

function describe({ title, language, theme, moves, surround }) {
  const root = document.documentElement;
  document.title = title;
  root.lang = language;
  // The figures of the agents look for it: brand/source/figures/style.mjs.
  root.setAttribute('data-motion', moves ? 'on' : 'none');
  if (theme === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', theme);
  const { quick, normal, sweep, curve } = moves ? MOTION : NO_MOTION;
  const times = { quick: `${quick}ms`, normal: `${normal}ms`, sweep: `${sweep}ms`, curve: `cubic-bezier(${curve.join()})`, sweepEnd: `${(1 / WAIT.part - 1) * 100}%` };
  for (const [key, value] of Object.entries({ ...surround, ...times })) root.style.setProperty(nameOf(key), typeof value === 'number' ? `${value}px` : value);
  const now = JSON.stringify(surround);
  if (shownLook !== null && shownLook !== now) settle();
  shownLook = now;
}

const LESS = Object.freeze({ contrast: '(prefers-contrast: more)', transparency: '(prefers-reduced-transparency: reduce)', motion: '(prefers-reduced-motion: reduce)' });
const asked = Object.entries(LESS).map(([name, query]) => [name, window.matchMedia(query)]);
const read = () => Object.freeze(Object.fromEntries(asked.map(([name, query]) => [name, query.matches])));
let less = read();
/** The same object until something changes: React compares it. */
function watch(listener) {
  const changed = () => { less = read(); listener(); };
  for (const [, query] of asked) query.addEventListener('change', changed);
  return () => { for (const [, query] of asked) query.removeEventListener('change', changed); };
}

export const platform = Object.freeze({
  ask: (command, input) => window.emberdoor.ask(command, input),
  listen: (name, hear) => { window.emberdoor.listen(name, hear); },
  semantics,
  focus: (id) => placeToType(document.getElementById(id))?.focus(),
  Select,
  Radio,
  Icon,
  Drawing,
  useDrawings,
  Light,
  glass: (blur) => (blur > 0 ? { backdropFilter: `blur(${blur}px)` } : null),
  enter,
  describe,
  useLess: () => useSyncExternalStore(watch, () => less),
  useWindowState: () => useSyncExternalStore(watchWindow, getWindow),
  changeWindow,
  monospace: 'ui-monospace, Menlo, Consolas, monospace',
});
