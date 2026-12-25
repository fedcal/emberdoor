// The files that carry no name: icons for the three systems, the bar of the system, the browser and the profiles.
import { BRAND, SLATE as S } from '../../../brand/source/brand.mjs';
import { BODY, LINUX_SIZES, MACOS_POINTS, TRAY_ICO, WINDOWS_LOGOS, WINDOWS_SCALES, WINDOWS_TARGETS } from '../../../brand/source/sizes.mjs';
import { appTile, document, finished, place, trayGlyph } from './art.mjs';

const SMALL = 32; // up to here the simple drawing is used
export const image = (group, path, purpose, w, h, svg, more = {}) => ({ group, path, purpose, w, h, svg, kind: 'image', ...more });
/** The icon in a transparent square, `body` of the side wide. */
export const icon = (n, { theme = 'dark', body = 1, id = 'i', w = n, h = n } = {}) => { const side = n * body; return document(w, h, place(appTile(id, theme, { small: side <= SMALL }), (w - side) / 2, (h - side) / 2, side)); };

/** Small icon with a margin: 1 px at 16, 3 px at 32. */
const snug = (n) => document(n, n, place(appTile('sn', 'dark', { small: true, inset: n === 16 ? 2 : 3 }), 0, 0, n));

function macos() {
  const g = 'Icona macOS'; const at = 'app-icons/macos'; const inset = (1024 * (1 - BODY)) / 2;
  const set = MACOS_POINTS.flatMap((p) => [1, 2].map((x) => ({ name: `icon_${p}x${p}${x === 2 ? '@2x' : ''}.png`, n: p * x })));
  const full = document(1024, 1024, place(appTile('ms', 'dark', { square: true }), 0, 0, 1024)); const front = document(1024, 1024, place(finished('mf', 'dark'), inset, inset, 1024 * BODY));
  return [
    ...set.map(({ name, n }) => image(g, `${at}/app.iconset/${name}`, `macOS, icona a ${n} px`, n, n, n <= SMALL ? snug(n) : icon(n, { body: BODY }))),
    { group: g, path: `${at}/app.icns`, purpose: 'macOS, l’icona dell’app: tutte le misure in un file', kind: 'icns', from: set.map((s) => `${at}/app.iconset/${s.name}`), svg: icon(256, { body: BODY }) },
    image(g, `${at}/layers/full.svg`, 'macOS, quadrato intero: gli angoli li taglia il sistema', 1024, 1024, full), image(g, `${at}/layers/full.png`, 'macOS, quadrato intero in PNG', 1024, 1024, full),
    image(g, `${at}/layers/front.svg`, 'macOS, solo il segno: lo strato davanti per Icon Composer', 1024, 1024, front, { back: 'dark' }),
  ];
}
function windows() {
  const g = 'Icona Windows'; const at = 'app-icons/windows';
  const logo = ([name, w, h], s) => { const W = (w * s) / 100; const H = (h * s) / 100; const n = Math.min(W, H); return { W, H, svg: icon(n, { body: ['Square44x44Logo', 'StoreLogo'].includes(name) ? 1 : 0.66, w: W, h: H }) }; };
  return [
    { group: g, path: `${at}/app.ico`, purpose: 'Windows, l’icona dell’app: tutte le misure in un file', kind: 'ico', sizes: WINDOWS_TARGETS, draw: (n) => icon(n), svg: icon(256) },
    ...WINDOWS_LOGOS.flatMap((l) => WINDOWS_SCALES.map((s) => { const { W, H, svg } = logo(l, s); return image(g, `${at}/msix/${l[0]}.scale-${s}.png`, `Windows Store, ${l[0]} al ${s}%`, W, H, svg); })),
    ...['StoreLogo', 'Square44x44Logo', 'Square150x150Logo'].map((name) => { const { W, H, svg } = logo(WINDOWS_LOGOS.find(([n]) => n === name), 100); return image(g, `${at}/store-assets/${name}.png`, `Windows Store, ${name}: il file che lo script msix.mjs cerca`, W, H, svg); }),
    ...WINDOWS_TARGETS.flatMap((n) => [['', 'dark', ''], ['_altform-unplated', 'dark', ', tema scuro'], ['_altform-lightunplated', 'light', ', tema chiaro']].map(([form, theme, words]) => image(g, `${at}/msix/Square44x44Logo.targetsize-${n}${form}.png`, `Windows, barra e Start a ${n} px${words}`, n, n, icon(n, { theme })))),
  ];
}
function linux() {
  const g = 'Icona Linux'; const at = 'app-icons/linux/hicolor';
  return [
    ...LINUX_SIZES.map((n) => image(g, `${at}/${n}x${n}/apps/${BRAND.id}.png`, `Linux, icona a ${n} px`, n, n, icon(n, { body: n <= SMALL ? 1 : BODY }))),
    image(g, `${at}/scalable/apps/${BRAND.id}.svg`, 'Linux, icona che si ingrandisce senza perdere', 512, 512, icon(512, { body: BODY, id: 'ls' })),
  ];
}
function tray() {
  const g = 'Barra di sistema'; const glyph = (n, ink) => document(n, n, place(trayGlyph(ink), 0, 0, n * 2));
  return [
    ...[['', 16], ['@2x', 32]].map(([x, n]) => image(g, `tray/iconTemplate${x}.png`, `Barra dei menu di macOS, ${n} px: nero su trasparente, il colore lo mette il sistema`, n, n, glyph(n, S[1000]), { back: 'light' })),
    { group: g, path: 'tray/tray.ico', purpose: 'Windows, area di notifica', kind: 'ico', sizes: TRAY_ICO, draw: (n) => icon(n), svg: icon(32) },
    ...[['chiaro', S[0], 'dark'], ['scuro', S[900], 'light']].flatMap(([word, ink, back]) => [24, 48].map((n) => image(g, `tray/segno-${word}-${n}.png`, `Linux, area di notifica: segno ${word}, ${n} px`, n, n, glyph(n, ink), { back }))),
  ];
}
function web() {
  const g = 'Browser e profili'; const round = (n, body) => { const tile = appTile('av', 'dark', { square: true }); const cut = tile.indexOf('</defs>') + 7; const rect = tile.slice(0, tile.indexOf('/>', cut) + 2); return document(n, n, place(rect, 0, 0, n) + place(finished('avm', 'dark'), (n * (1 - body)) / 2, (n * (1 - body)) / 2, n * body)); };
  return [
    image(g, 'web/favicon.svg', 'Scheda del browser, disegno che si adatta', 32, 32, icon(32, { id: 'fv' })), { group: g, path: 'web/favicon.ico', purpose: 'Scheda del browser, per i browser più vecchi', kind: 'ico', sizes: [16, 32, 48], draw: (n) => icon(n), svg: icon(32) },
    ...[180, 192, 512].map((n) => image(g, `web/icon-${n}.png`, `Icona per telefoni e segnalibri, ${n} px`, n, n, icon(n))),
    image(g, 'web/avatar-1024.png', 'Foto profilo: il segno resta dentro anche se il sito la taglia in tondo', 1024, 1024, round(1024, 0.86)),
  ];
}
export const icons = () => [...macos(), ...windows(), ...linux(), ...tray(), ...web()];
