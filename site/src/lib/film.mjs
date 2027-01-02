// The logic of the film player: pure functions, used when the site is built and in the browser.
// The page's wiring is film-player.ts; the films and their chapters are in src/data/film.json.

export const SPEEDS = [0.75, 1, 1.25, 1.5];
export const SUBTITLES = ['off', 'it', 'en'];
const KEY = 'emberdoor-film';
const DEFAULTS = Object.freeze({ muted: false, volume: 1, subtitles: 'off', speed: 1 });

/** The names the film of one language is made with. */
export function filmFiles(lang) {
  const stem = `emberdoor-v1-${lang}`;
  return {
    video: `${stem}.mp4`,
    silent: `${stem}-muto.mp4`,
    poster: `${stem}-poster.jpg`,
    subtitles: { it: `${stem}.it.vtt`, en: `${stem}.en.vtt` },
  };
}

export const megabytes = (bytes) => String(Math.round(bytes / 1e6));

const whole = (seconds) => (Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0);

export function clock(seconds) {
  const s = whole(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const UNITS = { en: [['minute', 'minutes'], ['second', 'seconds']], it: [['minuto', 'minuti'], ['secondo', 'secondi']] };

/** A time as a screen reader should say it. */
export function spoken(seconds, lang) {
  const s = whole(seconds);
  const said = [Math.floor(s / 60), s % 60].map((n, i) => `${n} ${UNITS[lang][i][n === 1 ? 0 : 1]}`);
  return (s < 60 ? said.slice(1) : said).join(' ');
}

export const chapterAt = (chapters, seconds) => chapters.findLast((c) => c.start <= seconds) ?? chapters[0];

const VALID = {
  muted: (v) => typeof v === 'boolean',
  volume: (v) => typeof v === 'number' && v >= 0 && v <= 1,
  subtitles: (v) => SUBTITLES.includes(v),
  speed: (v) => SPEEDS.includes(v),
};

/** `storage` is a function, because reading `localStorage` itself can throw. */
export function readChoices(storage) {
  let kept = null;
  try {
    kept = JSON.parse(storage().getItem(KEY));
  } catch {
    // Storage is refused or holds something else: the defaults.
  }
  return Object.fromEntries(
    Object.entries(DEFAULTS).map(([name, value]) => [name, VALID[name](kept?.[name]) ? kept[name] : value]),
  );
}

/** False when the choice could not be kept; it then holds for this page only. */
export function writeChoices(storage, choices) {
  try {
    storage().setItem(KEY, JSON.stringify(choices));
    return true;
  } catch {
    return false;
  }
}

const seek = (by) => ({ do: 'seek', by });
const part = (share) => ({ do: 'part', share });

/**
 * What a key does while the focus is in the player, or null to leave it to the browser.
 * `on` is what has the focus: 'timeline', 'volume', 'select', 'control' (button, link, summary) or 'player'.
 */
export function keyAction({ key, ctrlKey, metaKey, altKey }, on) {
  if (ctrlKey || metaKey || altKey || on === 'select') return null;
  const moves = key.startsWith('Arrow') || key === 'Home' || key === 'End';
  if (on === 'volume' && moves) return null;
  if (key === ' ') return on === 'control' ? null : { do: 'toggle' };
  if (key === 'ArrowLeft') return seek(-5);
  if (key === 'ArrowRight') return seek(5);
  if (key === 'ArrowUp') return on === 'timeline' ? seek(5) : { do: 'volume', by: 0.1 };
  if (key === 'ArrowDown') return on === 'timeline' ? seek(-5) : { do: 'volume', by: -0.1 };
  if (key === 'Home') return part(0);
  if (key === 'End') return part(1);
  if (/^[0-9]$/.test(key)) return part(Number(key) / 10);
  const letter = { k: { do: 'toggle' }, j: seek(-10), l: seek(10), m: { do: 'music' }, c: { do: 'subtitles' }, f: { do: 'fullscreen' } };
  return Object.hasOwn(letter, key.toLowerCase()) ? letter[key.toLowerCase()] : null;
}

const TIME = /^(?:(\d+):)?(\d\d):(\d\d\.\d{3}) -->/;
const REFERENCES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&nbsp;': ' ' };

/** The cues of a WebVTT file as `{ start, lines }`, without their markup. */
export function parseVtt(text) {
  return text.split(/\r?\n\r?\n/).flatMap((block) => {
    const lines = block.split(/\r?\n/).filter(Boolean);
    const at = lines.findIndex((l) => TIME.test(l));
    if (at === -1) return [];
    const [, h = 0, m, s] = lines[at].match(TIME);
    const said = lines.slice(at + 1).map((l) => l.replace(/<[^>]*>/g, '').replace(/&(?:amp|lt|gt|nbsp);/g, (r) => REFERENCES[r]));
    return [{ start: Number(h) * 3600 + Number(m) * 60 + Number(s), lines: said }];
  });
}
