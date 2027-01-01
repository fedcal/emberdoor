/**
 * What the screens need from a platform beyond React Native's own components. This is the whole
 * adapter: src/web/platform.jsx is the one for the desktop window, and a native build adds another.
 *
 *   ask(command, input)  the way to the commands; answers `{ ok, data }` or `{ ok, error }`
 *   listen(name, hear)   `hear` is called when the computer's side says that `name` has changed
 *   semantics(meaning)   props for what React Native has no name for on every platform: `level`,
 *                        `describedBy`, `invalid`, `required`, `current`, `controls`, `language`,
 *                        `focusable`, `working`, `unavailable`, `sweeping`, which moves it from one side of its place to the
 *                        other and back until it goes away, and `data`, the names that tests look for
 *   focus(id)            moves the keyboard and the screen reader to the element with that id
 *   Select               one choice out of many: `{ id, labelledBy, describedBy, invalid, value, options, onChange }`
 *   Radio                what is pressed and read of one choice out of a few in sight, over what the kit draws:
 *                        `{ id, group, label, language, checked, onPick }`
 *   Icon                 a line drawing on a grid of 24: `{ path, colour, size }`. It is never read out
 *   Drawing              a picture out of `nodes`, `{ tag, attributes, children }` with the names of SVG (figures.jsx). Only what the
 *                        app has written itself is drawn with it
 *   useDrawings          `({ sheet, motion })` answers a `ref` for what holds the pictures: `sheet` is how they look, and
 *                        `motion(root)` gives `{ scan, stop }`, called after each drawing and when the page goes away
 *   Light                one light of the field: `{ colour, place }`, brightest at the centre and nothing at the edge
 *   glass(blur)          the style that blurs what passes behind, or null where that cannot be done
 *   enter(id)            brings in what is inside that element, once. Not called when nothing has to move
 *   describe(window)     tells the system the title, the language, the theme, whether things move, and `surround` of theme.mjs.
 *                        What is pressed changes its look little by little there, and at once when nothing moves
 *   useLess()            what the person asked the system for: `{ contrast, transparency, motion }`, each true when it
 *                        is more contrast, less transparency, less motion
 *   useWindowState()     `{ zoom, zooms, fullScreen }`, up to date; the zoom is in percent
 *   changeWindow(change) asks for `{ zoom: 'in' | 'out' | 'reset' | 125 }` or `{ fullScreen: true }`
 *   monospace            the font for commands
 */
import { createContext, useContext } from 'react';

export const PLATFORM_PARTS = Object.freeze(['ask', 'listen', 'semantics', 'focus', 'Select', 'Radio', 'Icon', 'Drawing', 'useDrawings', 'Light', 'glass', 'enter', 'describe', 'useLess', 'useWindowState', 'changeWindow', 'monospace']);

export const InterfaceContext = createContext(null);

/** What every component can use: `{ platform, session, state, t, parts, screens }`, and the look of theme.mjs: `{ styles, colour, widthClass, moves, … }`. */
export const useInterface = () => useContext(InterfaceContext);
