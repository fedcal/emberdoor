// The files with words, and the whole list. `named: true` marks what changes when the app's name changes.
import { APP, COPPER as C, FONT, FRAMEWORK, SLATE as S } from '../../../brand/source/brand.mjs';
import { sheet } from '../../../brand/source/press.mjs';
import { GITHUB_MAX_BYTES, LINKEDIN_MAX_BYTES } from '../../../brand/source/sizes.mjs';
import { appTile, document, frameworkTile, oneInk, place, THEME } from './art.mjs';
import * as cards from './cards.mjs';
import { icon, icons, image } from './icons.mjs';
import { animated, animatedPage } from './motion.mjs';
import { html } from './sheet.mjs';
import { block } from './text.mjs';

/** Logos: three layouts, four colourings, for the app and for the framework. */
const COLOURS = [['su-scuro', 'dark', S[0]], ['su-chiaro', 'light', S[900]], ['nero', null, S[1000]], ['bianco', null, S[0]]];
function lockup(f, who, layout, [colour, theme, ink]) {
  const framework = who === 'framework'; const name = framework ? FRAMEWORK.name : APP.name; const words = theme === 'dark' ? THEME.dark.text : ink;
  // One ink has no tile around the app's mark, so the mark grows to the same optical size.
  const alone = () => (framework ? oneInk('framework', ink) : `<g transform="translate(16 16) scale(1.35) translate(-16 -16)">${oneInk('app', ink)}</g>`);
  const symbol = theme ? (framework ? frameworkTile() : appTile(`l${layout[0]}${colour.length}`, theme)) : alone();
  if (layout === 'simbolo') return { w: 512, h: 512, svg: document(512, 512, place(symbol, 0, 0, 512)) };
  const size = 116; const cap = f.capHeight(size, 650); const width = f.width(name, size, 650); const set = (x, y, align) => block(f, { text: name, x, y, size, weight: 650, fill: words, align }).svg;
  if (layout === 'orizzontale') { const w = Math.ceil(316 + width); return { w, h: 256, svg: document(w, 256, place(symbol, 0, 0, 256) + set(312, (256 - cap) / 2, 'left'), name) }; }
  const w = Math.ceil(Math.max(width, 288) + 8); return { w, h: 470, svg: document(w, 470, place(symbol, (w - 288) / 2, 0, 288) + set(w / 2, 356, 'center'), name) };
}
const logos = (f) => ['app', 'framework'].flatMap((who) => ['orizzontale', 'verticale', 'simbolo'].flatMap((layout) => COLOURS.flatMap((c) => {
  const { w, h, svg } = lockup(f, who, layout, c); const label = `Logo ${who === 'app' ? 'dell’app' : 'del framework'}, ${layout}, ${c[0].replace('-', ' ')}`;
  const more = { back: ['su-scuro', 'bianco'].includes(c[0]) ? 'dark' : 'light', named: who === 'app' && layout !== 'simbolo' }; const g = who === 'app' ? 'Logo dell’app' : 'Logo del framework';
  return [image(g, `logo/${who}/${layout}-${c[0]}.svg`, label, w, h, svg, more), image(g, `logo/${who}/${layout}-${c[0]}.png`, label, w * 2, h * 2, svg, more)];
})));

/** The app's name with its line under it, for the first time it is met. */
const lined = (f) => (APP.under ? ['it', 'en'] : []).flatMap((lang) => COLOURS.flatMap(([colour, theme, ink]) => {
  const words = theme === 'dark' ? THEME.dark.text : ink; const soft = theme ? THEME[theme].muted : ink; const x = 312; const size = 108; const small = 46; const top = 62;
  const symbol = theme ? appTile(`r${lang}${colour.length}`, theme) : `<g transform="translate(16 16) scale(1.35) translate(-16 -16)">${oneInk('app', ink)}</g>`;
  const name = block(f, { text: APP.name, x, y: top, size, weight: 650, fill: words }); const line = block(f, { text: APP.under[lang], x: x + 4, y: name.bottom + 42, size: small, weight: 500, fill: soft });
  const w = Math.ceil(x + Math.max(name.box.w, line.box.w + 4) + 4); const svg = document(w, 256, place(symbol, 0, 0, 256) + name.svg + line.svg, `${APP.name}, ${APP.under[lang]}`);
  const more = { back: ['su-scuro', 'bianco'].includes(colour) ? 'dark' : 'light', named: true }; const label = `Logo dell’app con la riga sotto il nome, ${lang === 'it' ? 'in italiano' : 'in inglese'}, ${colour.replace('-', ' ')}`;
  return [image('Logo dell’app', `logo/app/con-riga-${colour}.${lang}.svg`, label, w, 256, svg, more), image('Logo dell’app', `logo/app/con-riga-${colour}.${lang}.png`, label, w * 2, 512, svg, more)];
}));

const pic = (group, path, purpose, c, more = {}) => image(group, path, purpose, c.w * (more.scale ?? 1), c.h * (more.scale ?? 1), document(c.w, c.h, c.under + c.words), { card: c, ...more });
const social = (f) => { const g = 'Immagini social'; return [
  ...['it', 'en'].flatMap((l) => [
    pic(g, `social/linkedin-post-1080x1350.${l}.png`, 'LinkedIn, immagine verticale del post', cards.opening(f, l), { max: LINKEDIN_MAX_BYTES }),
    pic(g, `social/quadrata-1080x1080.${l}.png`, 'Immagine quadrata', cards.square(f, l), { max: LINKEDIN_MAX_BYTES }),
    pic(g, `social/verticale-1080x1920.${l}.png`, 'Immagine alta, per storie e video brevi', cards.tall(f, l)),
    pic(g, `social/anteprima-link-1200x630.${l}.png`, 'Quello che appare quando si incolla il link', cards.linkPreview(f, l), { max: LINKEDIN_MAX_BYTES }),
    pic(g, `social/youtube-copertina-video-3840x2160.${l}.png`, 'YouTube, copertina del video', cards.thumbnail(f, l), { scale: 2 })]),
  pic(g, 'social/github-1280x640.png', 'GitHub, immagine del repository', cards.github(f), { max: GITHUB_MAX_BYTES }),
  pic(g, 'social/youtube-canale-2560x1440.png', 'YouTube, testata del canale', cards.banner(f)),
]; };
const text = (path, purpose, body, more = {}) => ({ group: 'Video', path, purpose, kind: 'text', text: body, ...more });
function video(f) {
  const g = 'Video'; const guide = `<rect x="60" y="60" width="960" height="1230" fill="none" stroke="${C[300]}" stroke-width="3" stroke-dasharray="14 10"/><path d="M0 1100h1080" stroke="${S[0]}" stroke-width="3" stroke-dasharray="4 8"/>`; const moving = animated();
  return [
    pic(g, 'video/apertura-senza-parole.png', 'Apertura senza parole: ci si può scrivere sopra', cards.bareOpening()),
    pic(g, 'video/opening.png', 'Cartello di apertura', cards.opening(f, 'it')), pic(g, 'video/problem.png', 'La regola scritta nelle istruzioni', cards.problem(f, 'it')),
    pic(g, 'video/limits.png', 'Che cosa non fa ancora', cards.limits(f, 'it')), pic(g, 'video/closing.png', 'Cartello finale', cards.closing(f, 'it')), pic(g, 'video/cover.png', 'Copertina, uguale all’apertura', cards.opening(f, 'it')),
    pic(g, 'video/lower-third.png', 'Targhetta con il nome, fondo trasparente', cards.lowerThird(f, 'it'), { back: 'light', named: true }),
    image(g, 'video/logo.png', 'Simbolo nell’angolo, fondo trasparente', 512, 512, icon(512)),
    image(g, 'video/watermark.png', 'Filigrana, fondo trasparente', 256, 256, document(256, 256, `<g opacity=".7">${place(oneInk('app', S[0]), 0, 0, 256)}</g>`), { back: 'dark' }),
    image(g, 'video/safe-area.png', 'Guida dei margini, da sovrapporre mentre si monta', 1080, 1350, document(1080, 1350, guide), { back: 'dark' }),
    text('video/subtitle-style.json', 'Carattere e colori dei sottotitoli', `${JSON.stringify({ font: FONT.videoName, fontSize: 46, text: THEME.dark.text, background: S[900], accent: C[300] }, null, 2)}\n`),
    text('video/logo-animato.svg', 'Logo animato: si ferma da solo, e sta fermo per chi chiede meno movimento', `${moving}\n`, { svg: moving, w: 1080, h: 1080 }),
    text('video/logo-animato.html', 'Logo animato in una pagina, con il tasto per rivederlo', animatedPage(moving), { svg: moving }),
  ];
}
const press = (facts) => [['it', 'scheda-stampa.it.html', 'Scheda per la stampa e regole dei loghi, in italiano'], ['en', 'press-sheet.en.html', 'La stessa scheda, in inglese']]
  .map(([lang, file, purpose]) => text(`press/${file}`, purpose, html(sheet(lang, facts), lang), { group: 'Stampa', named: true }));
/** @param facts the figures of the press sheet, from `readFacts` */
export const pieces = (f, facts) => [...icons(), ...video(f), ...logos(f), ...lined(f), ...social(f), ...press(facts)];
