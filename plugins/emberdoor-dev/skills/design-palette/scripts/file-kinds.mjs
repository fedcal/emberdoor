// Emberdoor: what a check does with a file that it has no reader for. Apache-2.0. Node >= 22, standard library only.
//
// A check brings the closed list of what it reads. This file has the closed list of what styles nothing: documents,
// pictures, fonts, sound, archives, locks. Every other file, also of a kind that nobody thought of, is named. It is NOT READ,
// and the exit code says so, when a colour is noticed in it or when its kind draws. A Dockerfile with no colour is named only.
import { closeSync, openSync, readFileSync, readSync } from 'node:fs';
import path from 'node:path';
import { parseCssColor } from '../../design-tokens/scripts/check-token-contrast.mjs';

const list = (s) => new Set(s.trim().split(/\s+/));
const STYLES_NOTHING = list(`.md .markdown .rst .adoc .txt .text .log .rtf .pdf .doc .docx .odt .ppt .pptx .odp .xls .xlsx .ods .csv .tsv
  .png .jpg .jpeg .gif .webp .avif .bmp .ico .icns .tif .tiff .heic .psd .ai .eps .fig .sketch .xcf
  .mp3 .mp4 .m4a .m4v .mov .avi .webm .wav .ogg .flac .aiff .woff .woff2 .ttf .otf .eot
  .zip .gz .tgz .tar .bz2 .xz .7z .rar .jar .war .aar .class .pyc .so .dylib .dll .exe .bin .wasm .o .a .db .sqlite .sqlite3 .parquet
  .lock .lockb .map .snap .patch .diff .sum .tsbuildinfo .pem .crt .cer .key .p12 .pfx .jks .keystore .pub .asc .sig .sha256 .po .pot .mo`);
/** By their whole name: `NOTICE` is a paper of the project, `Notice.java` is not. */
const NAMES = /^(licen[cs]e|notice|readme|changelog|authors|contributors|codeowners|copying|\.git(ignore|attributes|keep|modules)|\.keep|\.editorconfig|\.npmrc|\.nvmrc|\.node-version|\.(docker|prettier|eslint|npm)ignore|\.ds_store)$/i;
/** Files with secrets are never opened, only counted. */
const ENVIRONMENT = /^\.env(\.[\w-]+)*$|\.env(\.(example|sample|template|dist|local|test|dev|development|staging|prod|production))*$/i;
/** Data and settings: they may define a colour, and draw nothing. A check of what is drawn leaves them out too. */
export const DATA = list('.json .json5 .jsonc .webmanifest .geojson .jsonl .yaml .yml .toml .ini .cfg .conf .properties .xsd .plist .resx .strings .sql .graphql .proto .svg');
const LABEL = {
  '.py': 'Python', '.java': 'Java', '.kt': 'Kotlin', '.kts': 'Kotlin', '.go': 'Go', '.rs': 'Rust', '.cs': 'C#', '.rb': 'Ruby', '.swift': 'Swift', '.dart': 'Dart', '.scala': 'Scala', '.sh': 'Shell', '.tex': 'TeX', '.r': 'R',
  '.c': 'C', '.h': 'C', '.cc': 'C++', '.cpp': 'C++', '.hpp': 'C++', '.m': 'Objective-C', '.mm': 'Objective-C++', '.ex': 'Elixir', '.exs': 'Elixir', '.lua': 'Lua', '.sql': 'SQL', '.styl': 'Stylus', '.sass': 'Sass (indented)',
  '.pug': 'Pug', '.haml': 'Haml', '.slim': 'Slim', '.mdx': 'MDX', '.xaml': 'XAML', '.qml': 'QML', '.storyboard': 'Apple storyboard', '.xib': 'Apple interface file', '.svg': 'SVG', '.xml': 'XML',
};
/** Kinds that draw something: not read is a gap, whatever stands in them. */
const DRAWS = list('.styl .sass .pug .jade .haml .slim .mdx .xaml .axaml .qml .storyboard .xib .cshtml .razor .marko .riot .imba .elm');
const MARKS = [
  /["'\s:=({,>]#(?:[0-9a-f]{8}|[0-9a-f]{6})\b/i, // "#ff0000"
  /colou?r[\w-]*["'\])]*\s*[:=,(]\s*["'{]*(?:#[0-9a-f]{3,8}\b|0x[0-9a-f]{6,8}\b)/i, /\b0xff[0-9a-f]{6}\b/i,
  /\w*colou?rs?(?:\.|::)\w/i, /\w*colou?r\w*\s*[({]\s*[\w"'.#-]/i, /\[(?:NS|UI|CI)Color\b/, // UIColor.red, Color::Rgb(, [NSColor redColor]
  /\\(?:definecolor|textcolor|colorbox|color)\b/, /\.(?:foregroundStyle|tint|fill|stroke|background)\(\s*\.\w/,
  /\brgba?\s*\(\s*\d|\bRGBA?\s*[({]/, /<color\b/i,
];
const NAMED = /colou?r[\w-]*(?:<\/key>\s*<string>|["'\])]*\s*(?:[:=,(]|=>|->|\bis\b)\s*["'.:]*)([a-z]{3,})\b/gi;
/** A length or a style of another toolkit, for a check that also measures those. */
const STYLE_MARKS = /\d\.(?:dp|sp)\b|\d(?:dp|sp)["'<]|\b(?:padding|margin|cornerRadius|EdgeInsets|setStyleSheet|borderRadius)\b\s*[(.:=]|\bstyle\s*=\s*["']/;

/** `{ quiet: '.png' }` for a kind that styles nothing, `{ unread: 'Java' }` for every other kind that has no reader. */
export function withNoReader(file, also = new Set()) {
  const base = path.basename(file);
  const ext = path.extname(base).toLowerCase();
  if (NAMES.test(base)) return { quiet: 'project papers' };
  if (ENVIRONMENT.test(base) && !LABEL[ext]) return { quiet: 'environment files' };
  if (STYLES_NOTHING.has(ext) || also.has(ext)) return { quiet: ext };
  return { unread: LABEL[ext] ?? (ext ? `${ext} files` : 'files with no extension') };
}

/** Whether a colour seems to stand in the text. It says that a file must be looked at, not which colour it holds. */
export const seemsToHoldColour = (text) => MARKS.some((re) => re.test(text)) || [...text.matchAll(NAMED)].some((m) => !/^(transparent|currentcolor|inherit|none)$/i.test(m[1]) && parseCssColor(m[1].toLowerCase()));

const HEAD = 8192;
function isBinary(full) {
  const fd = openSync(full, 'r');
  try { const b = Buffer.alloc(HEAD); const start = b.subarray(0, readSync(fd, b, 0, HEAD, 0)); return start.includes(0) && !/^(\xff\xfe|\xfe\xff)/.test(start.toString('latin1')); } finally { closeSync(fd); }
}
const decoded = (b) => (b[0] === 0xff && b[1] === 0xfe ? b.toString('utf16le') : b[0] === 0xfe && b[1] === 0xff ? Buffer.from(b).swap16().toString('utf16le') : b.toString('utf8'));

/** Collects the files that a check has no reader for. `lengths` when the check measures more than colours. */
export function strangers({ lengths = false, maxBytes = 2 * 1024 * 1024 } = {}) {
  const kinds = new Map(); const quiet = {};
  return {
    quiet,
    /** Looks at one file. It throws when the file cannot be opened. */
    meet(root, file, size, also) {
      const { quiet: name, unread } = withNoReader(file, also);
      const full = path.join(root, file);
      const silent = name ?? (isBinary(full) ? 'binary files' : null);
      if (silent) { quiet[silent] = (quiet[silent] ?? 0) + 1; return; }
      const text = size > maxBytes ? null : decoded(readFileSync(full));
      const why = text === null ? 'too large to look at' : seemsToHoldColour(text) ? 'a colour was seen in it' : lengths && STYLE_MARKS.test(text) ? 'a style was seen in it' : DRAWS.has(path.extname(file).toLowerCase()) ? 'its kind draws' : null;
      kinds.set(unread, [...(kinds.get(unread) ?? []), { file, why }]);
    },
    /** Kinds that change the exit code, each with the files that do so first. */
    unread: () => [...kinds].filter(([, l]) => l.some((f) => f.why)).map(([kind, l]) => [kind, l.toSorted((a, b) => Boolean(b.why) - Boolean(a.why)).map((f) => (f.why ? `${f.file} (${f.why})` : f.file))]),
    /** Kinds that are only named. */
    unnoticed: () => [...kinds].filter(([, l]) => !l.some((f) => f.why)).map(([kind, l]) => [kind, l.map((f) => f.file)]),
  };
}
/** The line about the kinds that are only named. */
export const unnoticedLine = (kinds, what = 'colour') => `No reader, and no ${what} noticed, which is no proof: ${kindsLine(kinds)}. Leave them out on purpose with --exclude.`;
/** `Shell: a.sh, b.sh and 3 more; Go: main.go`. Every kind is named, with its first files. */
export const kindsLine = (kinds) => [...kinds].map(([kind, files]) => `${kind}: ${files.slice(0, 2).join(', ')}${files.length > 2 ? ` and ${files.length - 2} more` : ''}`).join('; ');
/** `12 .png, 3 .woff2`. */
export const countsOf = (left) => Object.entries(left).map(([k, n]) => `${n} ${k}`).join(', ');
