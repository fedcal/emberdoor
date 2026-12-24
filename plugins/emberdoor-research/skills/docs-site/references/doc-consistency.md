# The document consistency check

`scripts/doc-consistency.mjs` finds where a tree of Markdown documents contradicts itself. It works
on the sources, so it needs no site generator and no network. It measures check 6 (internal links
and anchors) and the orphan list of Step 0, and adds three defects a link checker cannot see.

```bash
node ${CLAUDE_SKILL_DIR}/scripts/doc-consistency.mjs docs
node ${CLAUDE_SKILL_DIR}/scripts/doc-consistency.mjs docs --json
node ${CLAUDE_SKILL_DIR}/scripts/doc-consistency.mjs docs --config path/to/config.json
```

| Check | Finding | Needs |
|---|---|---|
| `broken-link` | a relative link names a path that does not exist; case counts on every platform | — |
| `broken-anchor` | a `#fragment` matches no heading (GitHub's slug) and no explicit `id` in the target | — |
| `orphan` | no chain of links reaches the file from an entry index | — |
| `duplicate-id` | one id has two definitions in its family | `idFamilies` |
| `stale-range` | an index announces `R-01…R-23` while `R-35` is defined | `idFamilies` |
| `retired-term` | a term withdrawn by a decision is still in use | `retiredTerms` |

Exit codes: `0` clean, `1` at least one error, `2` could not measure (missing directory, no
Markdown, no entry index, an unusable configuration, an id family with no definition). `2` wins
over `1`. A check with no configuration is printed as `skipped`, never as passed.

## Configuration

The script reads `--config`, or the nearest `.emberdoor/doc-consistency.json` at or above the docs
directory. Every path is a glob relative to the docs directory, with forward slashes: `**` crosses
directories, `*` and `?` do not. An unknown key is an error, so a typo cannot turn a check off.

```json
{
  "indexes": ["README.md"],
  "exclude": ["drafts/**"],
  "idFamilies": [
    { "name": "ADR", "prefix": "ADR-", "files": ["adr/*.md"], "definedBy": "file-name" },
    { "name": "Risk", "prefix": "R-", "files": ["risks/register.md"], "definedBy": "table-row" }
  ],
  "retiredTerms": [
    {
      "term": "RabbitMQ",
      "reason": "ADR-0012 moved order events to SQS",
      "replacement": "SQS",
      "allow": [{ "path": "adr/**", "reason": "decision history" }]
    }
  ],
  "severity": { "orphan": "warning" }
}
```

| Key | Meaning | Default |
|---|---|---|
| `indexes` | the entry files from which every document must be reachable | `README.md`, `index.md`, `index.mdx` at the top |
| `exclude` | files no check reads; a link to one still has to resolve | none |
| `idFamilies[].definedBy` | where a definition lives: `file-name` (`0012-x.md` or `ADR-0012-x.md`), `heading` (the heading starts with the id) or `table-row` (the first cell does) | required |
| `idFamilies[].files` | the only files whose ids are definitions; everywhere else an id is a mention | required |
| `retiredTerms[].term` | a whole word or phrase, any case unless `caseSensitive` is `true` | one of the two |
| `retiredTerms[].pattern` | a regular expression instead of `term` | one of the two |
| `retiredTerms[].reason`, `allow[].reason` | why; required, so that the exception can be reviewed | required |
| `severity` | `error`, `warning` or `off` for each check | `error` |

## How to configure it

1. Run it without a configuration and fix the links first: an orphan is often a broken link.
2. Add one `idFamilies` entry per register. Point `files` at the register alone, because a summary
   table elsewhere that starts with the same ids would be read as a second definition.
3. When a decision replaces a tool or a word, add the retired term in the same change. Allow the
   decision records and the archive, not the directory that is inconvenient to fix.

## Limits

- `stale-range` reads the entry indexes and every `README.md` and `index.md`. It reports only a
  range that starts at the first id: `REQ-0040…0043` is a legitimate sub-range.
- `retired-term` also searches code blocks and HTML comments, because a command that names a
  retired tool is the worst place for it. It ignores link targets.
- External links and site-absolute links (`/guide/`) are counted and not checked.
- It is not a CommonMark parser: a fence indented as code, or a heading produced by a component or
  an include, is not understood. Anchors follow GitHub's rules; another generator may differ.
- It does not know whether two documents state different values for the same thing. That still
  takes a reader.
