# Review artefact of M139: two runs of `emberdoor platform`

Both runs were made on 2026-12-31, on macOS.

## Emberdoor itself, Claude Code 2.1.352 to 2.1.358

- `claude-code.out`: what `status`, `delta` and `check` printed. "Last checked" was 2.1.352 then. For the three
  pairs in which a later entry reverses an earlier one, the text of the entries is taken out of the output.
- `claude-code-2.1.352-2.1.358.json`: the 301 entries, each with its id, its line in the source, the SHA-256 of its
  text, its class, the files it touches and the reason.

**The text of the entries is not here.** The source is
[the changelog of Claude Code at commit `ff48a07d3757`](https://github.com/anthropics/claude-code/blob/ff48a07d3757af172f872b73df0d97143f0330d9/CHANGELOG.md)
of 2026-12-24, so its lines stay where the record says. Its owner publishes it with all rights
reserved, and `AUTHORING.md` rule 2 forbids copying it. `check` ran on the whole record, which stays on the machine that made it. To compare: save the changelog of that commit as
`.foundry/scratch/claude-code-changelog.md`, set "last checked" back to 2.1.352, run
`emberdoor platform delta claude-code`, and take the SHA-256 of each `text`.

Classes: 277 not relevant, 23 documentation, 1 opportunity (move the pinned version of the release gate to 2.1.353
or later, which refuses a component file that never loads). A class is the judgement of the model that read the
entries, and nobody has read them a second time. Nothing was tested on a version below 2.1.358.

`places` listed 475 lines that name a version, 263 of them neither current nor dated on the same line. Those outside
the changelogs and the roadmap were read as a list: they are minimum versions, version numbers of other things on the
same line, and measurements dated in a line nearby. None was changed. The command cannot tell those apart.

## A project whose platform is not Claude Code

`fixture/` is a small project on an invented framework, with an invented changelog. `fixture/run.out` holds every
step: the difference, the record (`record.json`), the check of the classes, the statements, the places, the project's
own tests, and the state after the update, in which all four versions agree.
