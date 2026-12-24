# What the parts `connect` and `config` give to their screens

The screens draw; these two parts say what is true. A screen reads `state`, and calls an action by its name.
Nothing is taken away from an old screen until the new one is in: the old names are listed at the end.

## Connect

| State | What it is |
|---|---|
| `guides` | the shared guides. Each guide has `check`: the command that this app can run by itself, or `null` |
| `connections` | `{ <guide>: { state, why, checkedAt } }` for the checks that were made since the project was opened. Not saved |

`connectionOf(guide.id, state)` (`src/core/connection.mjs`) answers `{ state, why, checkedAt }` for every guide, checked or
not. A screen uses only this.

| `state` | `why` |
|---|---|
| `connected` | `checks-passed` (the product itself), `check-passed` |
| `not-connected` | `checks-failed`, `plugin-absent`, `plugin-off`, `check-failed` |
| `unchecked` | `no-check` (this app cannot; the person runs the command of the guide), `check-not-made` (it can, nobody asked), `check-program` (the program is not on this computer), `check-unfinished`, `no-project`, `no-claude`, `checks-unclear`, `checks-not-run` |

- **Action** `checkConnection(id)`. Draw its button only when `guide.check` is not null, with `starts="connections.check"` and
  the command beside it. The check uses the network, through the person's own program, so it starts only when a person asks.
- An item of a section can have `label` (such as `CLI`) and `links`, ids of the `links` of its guide or of `guides.common.links`.
- **Paid plans**: `plansOf(guides)` (`src/core/guides.mjs`) answers `[{ id, guide, name, text, without, links }]`. The page of a link
  opens with `openGuidePage(id)`. There is no other list.
- The app never looks into a place for credentials, not even to see whether a name is there: there is no such answer.

## Configuration: a form on `.foundry/delivery.json`

There is one configuration: the project's own file, the one the command line reads. `state.form` is null while it is read.

| `form.` | What it is |
|---|---|
| `state` | `found`, `absent` (a new file will be made), `newer`, `unreadable`, `failed` (the disk did not answer) |
| `problem` | with `unreadable`: `{ code, line, field }`; `code` is `syntax`, `twice`, `shape`, `schema`, `text`, `size`, `link` |
| `draft` | what the fields show, by dotted name. Every value is a text. `null` when there is no form |
| `errors` | `[{ field, code }]`, also just after opening: what is missing or wrong in the file |
| `kept` | names of what the file has and the form does not show. It stays as it is |
| `comments` | how many comments the file has. They stay, but the command line does not read a file with comments |
| `strict` | false when the command line could not read the form of the file (comments, or a comma at the end of a list) |
| `unsaved` | something was typed |
| `review` | null, or the difference to show before writing |

The fields are data: `FORM` (`src/core/delivery-form.mjs`) is a list of groups `{ id, fields }` and of lists
`{ id, list: true, ordered, most, fields }`. A field is `{ id, kind, required, choices }`. A screen goes through `FORM` and names no
field. Label: `config.<group>.<field>`; hint, when there is one: the same with `.hint`; a choice: `config.<group>.<field>.<choice>`.
An item of a list is `<list>.<number>.<field>`.

A review is `{ id, creates, added, removed, lines, lost }`:

- `lines`: `[{ kind, text, line }]`, `kind` is `same`, `added`, `removed`, or `skipped` with `count` in place of the text.
- `lost`: `[{ kind: 'field' | 'comment' | 'secret', name }]`. Show it above the lines, and not only by colour.

**Actions**: `loadForm()`, `setFormField(name, text)`, `addFormItem(list)`, `removeFormItem(list, index)`, `moveFormItem(list, index)` (one
earlier), `dropComments(yes)`, `reviewForm()`, `closeReview()`, `writeForm()`.

1. `reviewForm()` fills `errors` and moves to `config-errors`, or fills `review` and moves to `config-review`. With nothing to change it says so.
2. `writeForm()` asks with a dialog of the system. Cancel is the first choice, and then nothing was touched.
3. A file that changed on the disk after it was read is never written over: the person reads it again.

## What goes away when both screens use the above

`draft`, `saved`, `errors`, `unsaved`, `limits`; the commands `config.load`, `config.save`, `limits.read`, `limits.open`; the texts `limit.*`;
`src/core/{config,platform-limits,platforms,credential-stores,setup}.mjs`; `src/services/projects.mjs`. The first format of the app's own
copy was never released, so nothing is carried over from it.
