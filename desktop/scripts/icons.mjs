/**
 * Where the approved icons are: in brand/kit/app-icons, made by the brand's own script and never drawn here. Those
 * for Linux are named after the app's id, as the system looks for them.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP } from '../src/core/identity.mjs';

const ICONS = fileURLToPath(new URL('../../brand/kit/app-icons/', import.meta.url));
const HICOLOR = path.join(ICONS, 'linux', 'hicolor');
const SYSTEM = { darwin: path.join('macos', 'app.icns'), win32: path.join('windows', 'app.ico') };

/** The folder that Linux calls a theme, whole: one icon for each size and one that can be scaled. */
export const LINUX_ICONS = HICOLOR;
/** What the window shows on Windows and on Linux. */
export const WINDOW_ICON = path.join(HICOLOR, '256x256', 'apps', `${APP.id}.png`);
export const STORE_LOGOS = path.join(ICONS, 'windows', 'store-assets');
/** The same logos at each scale and size in pixels that Windows asks for. */
export const STORE_SIZES = path.join(ICONS, 'windows', 'msix');

/** What goes into the program itself, or undefined: on Linux a program has no icon. */
export const systemIcon = (platform) => (SYSTEM[platform] ? path.join(ICONS, SYSTEM[platform]) : undefined);
