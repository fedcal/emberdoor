/**
 * The adapter for the desktop window: React Native's components drawn by react-native-web. Only the
 * files of this folder know the DOM. See src/ui/platform.mjs for what each part has to do.
 */
import { useSyncExternalStore } from 'react';
import { changeWindow, getWindow, watchWindow } from './window.mjs';

const MORE_CONTRAST = window.matchMedia('(prefers-contrast: more)');

const semantics = ({ level, describedBy, invalid, required, current, controls, language, focusable, working, data }) => ({
  'aria-level': level,
  'aria-describedby': describedBy,
  'aria-invalid': invalid || undefined,
  'aria-required': required || undefined,
  'aria-current': current ? 'page' : undefined,
  'aria-controls': controls,
  'aria-busy': working || undefined,
  'aria-disabled': working || undefined,
  lang: language,
  tabIndex: focusable ? -1 : undefined,
  dataSet: data,
});

/** React Native has no list of choices, so each platform brings its own: here, the browser's. */
function Select({ id, labelledBy, describedBy, value, options, onChange, colour }) {
  const look = { color: colour('text-default'), backgroundColor: colour('surface-raised'), borderColor: colour('border-strong') };
  return (
    <select id={id} aria-labelledby={labelledBy} aria-describedby={describedBy} aria-invalid={describedBy ? true : undefined} value={value} style={look} onChange={(event) => onChange(event.target.value)}>
      {options.map((option) => <option key={option.value} value={option.value} lang={option.language}>{option.text}</option>)}
    </select>
  );
}

function describe({ title, language, theme, colour }) {
  const root = document.documentElement;
  document.title = title;
  root.lang = language;
  if (theme === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', theme);
  root.style.setProperty('--focus-ring', colour('focus-ring'));
  root.style.setProperty('--page', colour('surface-default'));
}

const watchContrast = (listener) => { MORE_CONTRAST.addEventListener('change', listener); return () => MORE_CONTRAST.removeEventListener('change', listener); };

export const platform = Object.freeze({
  ask: (command, input) => window.foundry.ask(command, input),
  listen: (name, hear) => { window.foundry.listen(name, hear); },
  semantics,
  focus: (id) => document.getElementById(id)?.focus(),
  Select,
  describe,
  useMoreContrast: () => useSyncExternalStore(watchContrast, () => MORE_CONTRAST.matches),
  useWindowState: () => useSyncExternalStore(watchWindow, getWindow),
  changeWindow,
  monospace: 'ui-monospace, Menlo, Consolas, monospace',
});
