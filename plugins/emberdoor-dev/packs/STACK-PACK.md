# Writing a stack pack

A stack pack is one JSON file, `packs/<id>.json`, in `pack.v6` with `"kind": "stack"`. That format is experimental and
can change until it is frozen; `pack.v3` is frozen and still read. Any plugin can ship
one. The fields are described in `pack.v6.schema.json`, the rules the schema cannot hold are in
`emberdoor-core/lib/stack-packs/rules.mjs`, and `node-typescript.json` beside this page is a whole example. This page
says only what those three do not: how to decide.

## How a project is recognised

`detect.stacks` names stacks of `emberdoor-core/data/stacks.json`, the only list of marker files. When the file you
look for is missing there, add it there: a pack cannot hold one. A framework shares the marker of its language, so
it adds `detect.evidence`, for example a dependency in `package.json`, asked in the folder of the marker.

## Where a check belongs

Take the first that fits.

| The defect is found by | Put it in | Because |
|---|---|---|
| comparing a version with its support dates | `lifecycle`: the product's id | the dates are in one dated table; a pack never holds a version or a date of its own |
| a static tool projects of this stack already have | `tools` | the tool knows the language; a pattern would not |
| one file and one pattern, or a file that must exist | `checks`, kind `regex`, `json-path` or `glob` | no code |
| a tool that no single run answers for: several runs, or a report to read as JSON | `checks`, kind `script`, with the tool in `starts` | use `scripts/shared/tool.mjs`: no shell, nothing fetched, the time of a tool |
| several files read together | `checks`, kind `script`, under `scripts/<pack id>/` | code only where data does not reach |
| nothing but a reader | `reading` | it is shown as unread, never as a finding |

An item in `reading` that a tool can find belongs in `tools`. Say so in `look` when the tool finds it only in
some projects.

## Rules

1. **Nothing is downloaded.** A tool comes from the project's `node_modules` or from PATH. When it is missing the
   answer is could-not-measure, not an install.
   A program that fetches or writes a lockfile by itself is told not to by environment variables, one list for all
   packs (`NOTHING_FETCHED` in `emberdoor-core/lib/stack-packs/tools.mjs`). Add to it when a new tool needs one.
   When a setting of the project would make the tool use the network, write a file or run another program in its
   place, a check answers `unknown` and the tool names that check in `after`: it is then not started. See
   `scripts/rust/check.mjs`. **What such a check does not read is unknown**, never absent: read YAML with
   `scripts/shared/yaml-lite.mjs`, ask `unreadable` first, and take a null of `child` or `items` as unknown. A setting
   that hides every finding, or a file it names and that is not there, is a reason as well.
2. **Nothing is written into the project.** Point caches and build records at `{temp}`. Try the real tool on a
   project in a clean git state, then look at `git status`. Never write "never changes a file" when code of the project
   runs: say what Emberdoor asks of the tool, and put the rest in `notCovered`.
3. **Silence proves nothing.** `output.looked` must match a line that appears only when the tool read a file of
   the project. Some tools exit 0 when their configuration selects no file.
   The line may be on the other stream than the findings; a finding is read only on the stream the pack names.
4. **Count what the tool counted.** When it prints how many problems it found, describe that line in `output.totals`. A
   finding in a form the pattern misses is then could-not-measure, not a shorter list. When it prints no total, say so in
   `notCovered`.
5. **Say what code of the project runs**, in `runsCode`: a build script, a macro, a configuration that is a program. It is
   printed before the start. `null` only when none does.
6. **Check the whole project.** Try a workspace with a root and a member, and a configuration that excludes a part.
7. **Name every exit code you know, and no other.** The rest is could-not-measure.
8. **A check that expects absence is `heuristic`** when the pattern can miss a form.
9. **Every item has a source read on `checkedOn`**, and a `failureMode` that says what goes wrong and when.
   "Best practice" is not a failure mode.
10. **`lastReviewed` stays `null`** until a person who works with the stack has reviewed the pack.

A script prints one JSON object, `{ "findings": [{ "file", "line", "text" }], "unknown": ["reason"], "heuristic": true }`,
and exits 0, 1 or 2; a reason in `unknown` always means 2. It uses the Node standard library and imports nothing
from another plugin: installed plugins live in separate folders.

## Before it ships

- Add the stack, with the same `detect`, to `emberdoor-core/data/known-stacks.json`, so that a person who has only
  the core plugin learns that the pack exists. A test compares the two.
- Test each check three ways: the defect is there (1), it is not (0), it cannot be told (2). Use a stand-in for the
  tool, as `test/node-typescript-pack.test.mjs` does, and try the real one by hand.
- Record what the real tool prints and replay it: `test/review-pack-helpers.mjs` runs a pack on the recordings of
  `test/fixtures/review-packs/`.
- Ask what the tool answers when it read no file: no source at all, and a configuration that excludes everything. When
  it says that all is well, add a check that answers could-not-measure, as `scripts/flutter/exclusions.mjs` does.
- Put each line of `notCovered` on the page `how-to/check-a-stack`, in English and Italian, and the tool in its tables. A
  test counts them.
- Run `node site/scripts/run-gen.mjs`: the limits page lists every stack with no pack, and changes by itself.
