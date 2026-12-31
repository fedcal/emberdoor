// Emberdoor: what a check does with a file that it has no reader for. Apache-2.0. Node >= 22, standard library only.
//
// Three closed lists, and one rule for all the rest. A check brings the list of what it reads. This file has two: documents,
// pictures, fonts, sound and archives, which are counted; and kinds in which no interface is written, such as SQL or a
// Dockerfile, which are named and change the exit code only when a colour is noticed in them. Any other file may be the source
// of a program that draws. It is NOT READ, whatever stands in it, unless the project names its folder in its settings.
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
const NAMES = /^(licen[cs]e(-mit|-apache|-apache-2\.0|-bsd)?|notice|readme|changelog|authors|contributors|codeowners|copying|\.git(ignore|attributes|keep|modules)|\.keep|\.editorconfig|\.npmrc|\.nvmrc|\.node-version|\.(docker|prettier|eslint|npm|stylelint)ignore|\.browserslistrc|\.(python|ruby|tool)-versions?|\.ds_store)$/i;
/** Files with secrets are never opened, only counted. */
const ENVIRONMENT = /^\.env(\.[\w-]+)*$|\.env(\.(example|sample|template|dist|local|test|dev|development|staging|prod|production))*$/i;
/** Data and settings: they may define a colour, and draw nothing. A check of what is drawn leaves them out too. */
export const DATA = list('.json .json5 .jsonc .webmanifest .geojson .jsonl .yaml .yml .toml .ini .cfg .conf .properties .xsd .plist .resx .strings .sql .graphql .proto .svg');
const LABEL = {
  '.py': 'Python', '.java': 'Java', '.kt': 'Kotlin', '.kts': 'Kotlin', '.go': 'Go', '.rs': 'Rust', '.cs': 'C#', '.rb': 'Ruby', '.swift': 'Swift', '.dart': 'Dart', '.scala': 'Scala', '.sh': 'Shell', '.tex': 'TeX', '.r': 'R',
  '.c': 'C', '.h': 'C', '.cc': 'C++', '.cpp': 'C++', '.hpp': 'C++', '.m': 'Objective-C', '.mm': 'Objective-C++', '.ex': 'Elixir', '.exs': 'Elixir', '.lua': 'Lua', '.sql': 'SQL', '.styl': 'Stylus', '.sass': 'Sass (indented)',
  '.pug': 'Pug', '.haml': 'Haml', '.slim': 'Slim', '.mdx': 'MDX', '.xaml': 'XAML', '.qml': 'QML', '.storyboard': 'Apple storyboard', '.xib': 'Apple interface file', '.svg': 'SVG', '.xml': 'XML',
};
/** Kinds in which no interface is written: databases, contracts between programs, machines, builds, tables of data. */
const NO_INTERFACE = list(`.sql .proto .graphql .gql .prisma .tf .tfvars .hcl .mk .cmake .dockerfile .geojson .jsonl .ndjson .mod .work .http
  .service .timer .socket .mount .caddy .cf .factories .pro .entitlements .xcconfig .xcprivacy .resolved`);
const NO_INTERFACE_NAME = /^((docker|container)file(\..+)?|(docker-)?compose(\.[\w-]+)*\.ya?ml|makefile|procfile|caddyfile|_headers|_redirects|\.shellcheckrc|(sonar-project|(maven|gradle)-wrapper)\.properties|cargo\.toml|pyproject\.toml|pom\.xml|gradle\.properties|pnpm-(lock|workspace)\.yaml|\.(gitlab-ci|travis|pre-commit-config|golangci|markdownlint|yamllint|hadolint)\.ya?ml|\.(prettier|eslint|babel|swc|markdownlint)rc)$/i;
const NO_INTERFACE_PLACE = /(^|\/)\.(github|gitlab|circleci|husky)\//;
/** Marks of a colour, a help to find it and no proof that there is none. */
const MARKS = [
  /["'\s:=({,>]#(?:[0-9a-f]{8}|[0-9a-f]{6})\b/i, // "#ff0000"
  /colou?r[\w-]*["'\])]*\s*[:=,(]\s*["'{]*(?:#[0-9a-f]{3,8}\b|0x[0-9a-f]{6,8}\b)/i, /\b0xff[0-9a-f]{6}\b/i,
  /\w*colou?rs?(?:\.|::)\w/i, /\w*colou?r\w*\s*[({]\s*(?:["'#]|\.\w|0x|\d)/i, /\[(?:NS|UI|CI)Color\b/, // UIColor.red, Color::Rgb(, [NSColor redColor]
  /\\(?:definecolor|textcolor|colorbox|color)\b/, /\.(?:foregroundStyle|tint|fill|stroke|background)\(\s*\.\w/,
  /\brgba?\s*\(\s*\d|\bRGBA?\s*[({]/, /<color\b/i,
];
const NAMED = /colou?r[\w-]*(?:<\/key>\s*<string>|["'\])]*\s*(?:[:=,(]|=>|->|\bis\b)\s*["'.:]*)([a-z]{3,})\b/gi;
/** A length or a style of another toolkit, for a check that also measures those. */
const STYLE_MARKS = /\d\.(?:dp|sp)\b|\d(?:dp|sp)["'<]|\b(?:padding|margin|cornerRadius|EdgeInsets|setStyleSheet|borderRadius)\b\s*[(.:=]|\bstyle\s*=\s*["']/;

/** `{ quiet: '.png' }` for a kind that styles nothing, `{ unread: 'Java', draws }` for every other one. */
export function withNoReader(file, also = new Set()) {
  const base = path.basename(file);
  const ext = path.extname(base).toLowerCase();
  if (NAMES.test(base)) return { quiet: 'project papers' };
  if (ENVIRONMENT.test(base) && !LABEL[ext]) return { quiet: 'environment files' };
  if (STYLES_NOTHING.has(ext) || also.has(ext)) return { quiet: ext };
  return { ...(NO_INTERFACE.has(ext) || NO_INTERFACE_NAME.test(base) || NO_INTERFACE_PLACE.test(file) ? { draws: false } : { draws: true }), unread: LABEL[ext] ?? (ext ? `${ext} files` : 'files with no extension') };
}

/** Whether a colour seems to stand in the text. It says that a file must be looked at, not which colour it holds. */
export const seemsToHoldColour = (text) => MARKS.some((re) => re.test(text)) || [...text.matchAll(NAMED)].some((m) => !/^(transparent|currentcolor|inherit|none)$/i.test(m[1]) && parseCssColor(m[1].toLowerCase()));

export const NUL = 'file with a NUL byte';
const CHUNK = 64 * 1024;
/** Whether a file has a NUL byte: it is no text that a reader of UTF-8 can follow. */
function hasNul(full) {
  const fd = openSync(full, 'r');
  try { const b = Buffer.alloc(CHUNK); for (let n; (n = readSync(fd, b, 0, CHUNK, null)) > 0;) if (b.subarray(0, n).includes(0)) return true; return false; } finally { closeSync(fd); }
}

/** Collects the files that a check has no reader for. `lengths` when the check measures more than colours. */
export function strangers({ lengths = false, maxBytes = 2 * 1024 * 1024 } = {}) {
  const kinds = new Map(); const quiet = {};
  return {
    quiet,
    /** Looks at one file. It throws when the file cannot be opened. */
    meet(root, file, size, also) {
      const { quiet: silent, unread, draws } = withNoReader(file, also);
      if (silent) { quiet[silent] = (quiet[silent] ?? 0) + 1; return; }
      const full = path.join(root, file);
      if (hasNul(full)) { kinds.set(NUL, [...(kinds.get(NUL) ?? []), { file, gap: true }]); return; }
      const text = size > maxBytes ? null : readFileSync(full, 'utf8');
      const why = text === null ? 'too large to look at' : seemsToHoldColour(text) ? 'a colour was seen in it' : lengths && STYLE_MARKS.test(text) ? 'a style was seen in it' : null;
      kinds.set(unread, [...(kinds.get(unread) ?? []), { file, why, gap: draws || why !== null }]);
    },
    /** Kinds that change the exit code, each with the files where something was seen first. */
    unread: () => [...kinds].map(([kind, l]) => [kind, l.filter((f) => f.gap)]).filter(([, l]) => l.length).map(([kind, l]) => [kind, l.toSorted((a, b) => Boolean(b.why) - Boolean(a.why)).map((f) => (f.why ? `${f.file} (${f.why})` : f.file))]),
    /** Kinds that are only named. */
    unnoticed: () => [...kinds].map(([kind, l]) => [kind, l.filter((f) => !f.gap).map((f) => f.file)]).filter(([, l]) => l.length),
  };
}
/** The line about the kinds that are only named. */
export const unnoticedLine = (kinds, what = 'colour') => `No reader, and no ${what} noticed, in kinds that hold no interface: ${kindsLine(kinds)}.`;
/** `Shell: a.sh, b.sh and 3 more; Go: main.go`. Every kind is named, with its first files. */
export const kindsLine = (kinds) => [...kinds].map(([kind, files]) => `${kind}: ${files.slice(0, 2).join(', ')}${files.length > 2 ? ` and ${files.length - 2} more` : ''}`).join('; ');
/** `12 .png, 3 .woff2`. */
export const countsOf = (left) => Object.entries(left).map(([k, n]) => `${n} ${k}`).join(', ');
