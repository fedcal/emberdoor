---
title: Shared parsers
description: The standard-library parsers in emberdoor-core/lib/parse that domain checks share, their result convention and what each one refuses to guess.
sidebar:
  order: 7
last_reviewed: "2026-12-08"
---

`plugins/emberdoor-core/lib/parse/` holds the parsers that domain checks share. Each one is written
once, uses only the Node standard library, and is covered by fixtures for CRLF, BOM, empty and
malformed input. Import everything from `lib/parse/index.mjs`.

These are measuring tools, not validators. They read what a check needs and refuse to guess about
the rest.

## Result convention

Every parser returns one of two shapes and never throws to its caller:

```js
{ ok: true,  value, ...extras }
{ ok: false, status: 'could-not-measure', reason, detail?, line? }
```

A hook that receives `ok: false` must report `could-not-measure`. It must not report `pass` and it
must not treat the input as empty. `reason` is a stable, machine-readable code such as
`unterminated-quote` or `binary-plist`. `line` is 1-based when the position is known.

Input may be a string or bytes (`Buffer`, `Uint8Array`). Bytes are decoded strictly: UTF-8, UTF-8
with BOM, UTF-16LE or UTF-16BE with BOM, and UTF-16LE without a BOM when the NUL pattern makes it
obvious. Invalid sequences, NUL bytes in text, input larger than 16 MiB and a non-text argument are
all `could-not-measure`. Parsed maps use null-prototype objects, so a key named `__proto__` is data.

## The parsers

| Function | Reads | Refuses (`could-not-measure`) |
|---|---|---|
| `parseCsv(input, { header, delimiter })` | CSV as in RFC 4180 §2 | unterminated or stray quotes; with `header: true`, rows whose field count differs |
| `parseIni(input)` | INI and `.inf`, UTF-8 or UTF-16 | a line that is not a section, comment or `key=value` |
| `parseProperties(input)` | Java `.properties`, continuations and `\uXXXX` | an invalid `\u` escape |
| `parseYaml(input)` | indentation maps and lists, plain and quoted scalars | anchors, aliases, tags, flow collections, block scalars, merge keys, tabs, duplicate keys, several documents |
| `tokenizeXml(input)`, `parsePlist(input)` | XML tokens; XML property lists as values | unterminated constructs, unknown entities, binary `bplist00` |
| `tokenizePbxproj(input)`, `parsePbxproj(input)` | OpenStep `project.pbxproj` tokens and tree | unterminated strings or comments, unexpected characters, unbalanced structure |
| `loadSshdConfig(file)`, `effectiveSshd(entries, context)` | `sshd_config` with `Include` and `Match` | Include cycles and depth over 16, unreadable files, malformed `Match` |
| `parseCidr`, `cidrContains`, `cidrOverlaps`, `cidrSize`, `parseCidrList` | IPv4 and IPv6 blocks | leading-zero octets, zone identifiers, out-of-range prefixes |
| `parseHolidays`, `createCalendar` | a user-supplied holiday file | invalid dates; years outside a declared `# covers:` range |

### CSV

Quoted fields keep their embedded line breaks exactly. `\r\n`, `\n` and `\r` all end a record, and
the last record may omit its line break, as RFC 4180 §2 allows.

### INI and `.inf`

The encoding of `secedit` output is `[UNVERIFIED]`, so both UTF-8 and UTF-16 are accepted. Keys
before any section go to section `""`. A repeated key keeps the last value and is listed in the
`duplicates` extra.

### YAML subset

This is not a YAML implementation. It exists so a check can read simple policy files. Anything
outside the subset is `could-not-measure` instead of a silent misreading.

### XML and plist

`tokenizeXml` is a tokenizer and not a validator: it does not check that tags nest. A `DOCTYPE` is
skipped, never fetched and never expanded, so external entities and entity-expansion bombs have no
effect. Only the five predefined entities and numeric references are decoded. `parsePlist` turns
an XML property list into values: `<date>` becomes `{ date }` and `<data>` becomes `{ data }`
with the base64 text left undecoded. A binary `bplist00` file is `could-not-measure`.

### pbxproj

`tokenizePbxproj` yields punctuation and strings with comments dropped. `parsePbxproj` builds the
dictionary and array tree and caps nesting at 256 levels. It is not an Xcode project model.

### sshd

The semantics follow research-02 C15 (confidence `high`):

- `Include` globs expand in lexical order, in place;
- the first value obtained for a keyword wins, so a drop-in included at the top of the main file
  beats a later line in that file;
- a `Match` block scopes the lines after it until the next `Match`, or the end of its file.

Two details are `[UNVERIFIED]` and should be confirmed against `sshd -T -C` on the host: the list
of keywords that accumulate values (`ACCUMULATING`) and the rule that a matching `Match` block
overrides a global value. A `Match` condition that the supplied `context` cannot decide is listed
in `unresolved`, never guessed.

The `50-cloud-init.conf` case is a fixture. `Include /etc/ssh/sshd_config.d/*.conf` sits at the
top, the drop-in says `PasswordAuthentication yes`, and the main file later says
`PasswordAuthentication no`. The effective value is `yes`.

### CIDR

Arithmetic uses `BigInt`. Output follows RFC 5952 §4: lowercase, no leading zeros, the longest run
of two or more zero groups becomes `::`, and the leftmost run wins a tie. IPv4 octets with leading
zeros are rejected because decimal and octal readings differ.

### Business calendar

The standard library has no holiday data, so the holiday file is supplied by the project: one
`YYYY-MM-DD [label]` per line, `#` for comments. A line `# covers: 2026-2027` declares which years
the file is complete for. A query outside that range is `could-not-measure`, because silently
treating an uncovered year as all business days would be wrong. Dates are handled in UTC.
`businessDaysBetween(from, to)` counts the days in `(from, to]`.

<!-- gen:parsers:start -->

## Public exports

| Module | Exports |
|---|---|
| `result.mjs` | `COULD_NOT_MEASURE`, `ok`, `cnm`, `guard`, `dict` |
| `text.mjs` | `MAX_INPUT_BYTES`, `decodeText`, `normalizeNewlines`, `readLines`, `lineAt` |
| `csv.mjs` | `parseCsv` |
| `ini.mjs` | `parseIni` |
| `properties.mjs` | `parseProperties` |
| `yaml.mjs` | `parseYaml` |
| `xml.mjs` | `tokenizeXml`, `parsePlist`, `decodeEntities` |
| `pbxproj.mjs` | `tokenizePbxproj`, `parsePbxproj` |
| `sshd.mjs` | `parseSshdText`, `loadSshdConfig`, `effectiveSshd`, `matchApplies`, `firstArg`, `ACCUMULATING`, `MAX_INCLUDE_DEPTH` |
| `cidr.mjs` | `parseIp`, `parseCidr`, `formatIp`, `formatCidr`, `cidrContains`, `cidrOverlaps`, `cidrSize`, `parseCidrList` |
| `calendar.mjs` | `parseHolidays`, `createCalendar`, `toDay`, `fromDay` |

## Reason codes

The literal reason codes passed to `cnm()`, per module. A few more are built at run time (for example `unterminated-<type>` in `csv.mjs`) or come from `decodeText`; 45 module and code pairs are listed (38 distinct codes). `MAX_INPUT_BYTES` is `16 * 1024 * 1024` (16 MiB), exported from `text.mjs`.

| Module | Reason codes |
|---|---|
| `calendar.mjs` | `bad-count`, `bad-covers`, `bad-date`, `bad-range`, `uncovered-year` |
| `cidr.mjs` | `bad-address`, `bad-prefix`, `invalid-input` |
| `csv.mjs` | `ragged-row`, `stray-quote`, `text-after-quote`, `unterminated-quote` |
| `ini.mjs` | `bad-line`, `bad-section` |
| `pbxproj.mjs` | `bad-character`, `bad-pbxproj`, `unterminated-comment`, `unterminated-string` |
| `properties.mjs` | `bad-unicode-escape` |
| `result.mjs` | `internal-error` |
| `sshd.mjs` | `bad-include`, `bad-match`, `include-cycle`, `include-too-deep`, `invalid-input`, `missing-argument`, `unreadable-file`, `unterminated-quote` |
| `text.mjs` | `binary-input`, `binary-plist`, `invalid-encoding`, `invalid-input`, `too-large` |
| `xml.mjs` | `bad-attribute`, `bad-plist`, `bad-tag`, `duplicate-attribute`, `encoding-mismatch`, `not-a-plist`, `too-many-attributes`, `too-many-tokens`, `unknown-entity`, `unterminated-attribute`, `unterminated-doctype`, `unterminated-tag` |

<!-- gen:parsers:end -->
