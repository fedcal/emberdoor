/**
 * What the screens need from a platform beyond React Native's own components. This is the whole
 * adapter: src/web/platform.jsx is the one for the desktop window, and a native build adds another.
 *
 *   ask(command, input)  the way to the commands; answers `{ ok, data }` or `{ ok, error }`
 *   listen(name, hear)   `hear` is called when the computer's side says that `name` has changed
 *   semantics(meaning)   props for what React Native has no name for on every platform: `level`,
 *                        `describedBy`, `invalid`, `required`, `current`, `controls`, `language`,
 *                        `focusable`, `working`, and `data`, the names that tests look for
 *   focus(id)            moves the keyboard and the screen reader to the element with that id
 *   Select               one choice out of a few: `{ id, labelledBy, describedBy, value,
 *                        options, onChange, colour }`; `describedBy` is there only for a problem
 *   describe(window)     tells the system the title, the language and the theme in use
 *   useMoreContrast()    true when the person asked the system for more contrast
 *   useWindowState()     `{ zoom, zooms, fullScreen }`, up to date; the zoom is in percent
 *   changeWindow(change) asks for `{ zoom: 'in' | 'out' | 'reset' | 125 }` or `{ fullScreen: true }`
 *   monospace            the font for commands
 */
import { createContext, useContext } from 'react';

export const PLATFORM_PARTS = Object.freeze(['ask', 'listen', 'semantics', 'focus', 'Select', 'describe', 'useMoreContrast', 'useWindowState', 'changeWindow', 'monospace']);

export const InterfaceContext = createContext(null);

/** What every component of the interface can use: `{ platform, session, state, t, colour, parts, screens }`. */
export const useInterface = () => useContext(InterfaceContext);
