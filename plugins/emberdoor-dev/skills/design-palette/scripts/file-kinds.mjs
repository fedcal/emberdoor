// Emberdoor: what a check does with a file that it has no reader for. Apache-2.0. Node >= 22, standard library only.
//
// Two closed lists, and everything else in between is named. A check brings the list of what it reads. This file has the
// list of what styles nothing: documents, pictures, fonts, sound, archives, locks. Any other kind, also one that nobody
// thought of, is NOT READ, so a new language never passes in silence.
import path from 'node:path';

const list = (s) => new Set(s.trim().split(/\s+/));
const STYLES_NOTHING = list(`.md .markdown .rst .adoc .txt .text .log .rtf .pdf .doc .docx .odt .ppt .pptx .odp .xls .xlsx .ods .csv .tsv
  .png .jpg .jpeg .gif .webp .avif .bmp .ico .icns .tif .tiff .heic .psd .ai .eps .fig .sketch .xcf
  .mp3 .mp4 .m4a .m4v .mov .avi .webm .wav .ogg .flac .aiff .vtt .srt .woff .woff2 .ttf .otf .eot
  .zip .gz .tgz .tar .bz2 .xz .7z .rar .jar .war .aar .class .pyc .so .dylib .dll .exe .bin .wasm .o .a .db .sqlite .sqlite3 .parquet
  .lock .lockb .map .snap .patch .diff .sum .tsbuildinfo .pem .crt .cer .key .p12 .pfx .jks .keystore .pub .asc .sig .sha256 .po .pot .mo`);
const NAMES = /^(licen[cs]e|notice|readme|changelog|authors|contributors|codeowners|copying|\.git(ignore|attributes|keep|modules)|\.keep|\.editorconfig|\.npmrc|\.nvmrc|\.node-version|\.(docker|prettier|eslint|npm)ignore|\.ds_store)$/i;
/** Files with secrets are never opened, only counted. */
const ENVIRONMENT = /^\.env(\..+)?$|\.env(\.\w+)?$/i;
/** Data and settings: they may define a colour, and draw nothing. A check of what is drawn leaves them out too. */
export const DATA = list('.json .json5 .jsonc .yaml .yml .toml .ini .cfg .conf .properties .xml .xsd .plist .resx .strings .sql .graphql .proto .svg');
const LABEL = {
  '.py': 'Python', '.java': 'Java', '.kt': 'Kotlin', '.kts': 'Kotlin', '.go': 'Go', '.rs': 'Rust', '.cs': 'C#', '.rb': 'Ruby', '.swift': 'Swift', '.dart': 'Dart', '.scala': 'Scala', '.sh': 'Shell', '.tex': 'TeX', '.r': 'R',
  '.c': 'C', '.h': 'C', '.cc': 'C++', '.cpp': 'C++', '.hpp': 'C++', '.m': 'Objective-C', '.mm': 'Objective-C++', '.ex': 'Elixir', '.exs': 'Elixir', '.lua': 'Lua', '.sql': 'SQL', '.styl': 'Stylus', '.sass': 'Sass (indented)',
  '.pug': 'Pug', '.haml': 'Haml', '.slim': 'Slim', '.mdx': 'MDX', '.xaml': 'XAML', '.qml': 'QML', '.storyboard': 'Apple storyboard', '.xib': 'Apple interface file', '.svg': 'SVG', '.xml': 'XML',
};
const HOLDS_COLOUR = /["'\s:=({]#(?:[0-9a-f]{6}|[0-9a-f]{8})\b|colou?r["']?\s*[:=]\s*["']?#[0-9a-f]{3,8}\b|\bColou?r(?:\.|::|\s*\()\s*\w|\bRGBA?\s*[({]|\brgba?\(|<color\b/i;

/** `{ quiet: '.png' }` for a kind that styles nothing, `{ unread: 'Java' }` for every other kind that has no reader. */
export function withNoReader(file, also = new Set()) {
  const base = path.basename(file);
  const ext = path.extname(base).toLowerCase();
  if (NAMES.test(base) || NAMES.test(base.replace(/\.\w+$/, ''))) return { quiet: 'project papers' };
  if (ENVIRONMENT.test(base)) return { quiet: 'environment files' };
  if (STYLES_NOTHING.has(ext) || also.has(ext)) return { quiet: ext };
  return { unread: LABEL[ext] ?? (ext ? `${ext} files` : 'files with no extension') };
}

/** Whether a colour seems to stand in the text. It only decides which places are named first. */
export const seemsToHoldColour = (text) => HOLDS_COLOUR.test(text);
/** `Shell: a.sh, b.sh and 3 more; Go: main.go`. Every kind is named, with its first files. */
export const kindsLine = (kinds) => [...kinds].map(([kind, files]) => `${kind}: ${files.slice(0, 2).join(', ')}${files.length > 2 ? ` and ${files.length - 2} more` : ''}`).join('; ');
/** `12 .png, 3 .woff2`. */
export const countsOf = (left) => Object.entries(left).map(([k, n]) => `${n} ${k}`).join(', ');
