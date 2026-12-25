# What the parts `connect` and `config` give to their screens

The screens draw; these two parts say what is true. A screen reads `state`, and calls an action by its name.

## Connect

| State | What it is |
|---|---|
| `guides` | the shared guides (`src/core/guides.mjs`) |
| `connections` | `{ <guide>: { state, why, checkedAt } }` for the checks that were made since the project was opened. Not saved |

`connectionOf(guide.id, state)` (`src/core/connection.mjs`) answers `{ state, why, checkedAt }` for every guide, checked or
not. A screen uses only this.

| `state` | `why` |
|---|---|
| `connected` | `checks-passed` (the product itself), `check-passed` |
| `not-connected` | `checks-failed`, `plugin-absent`, `plugin-off`, `check-failed` |
| `unchecked` | `no-check` (this app cannot; the person runs the command of the guide; `whyShown` makes it `by-key-name` where the app reads the platform with a key of which it knows only the name), `check-not-made` (it can, nobody asked), `check-program` (the program is not on this computer), `check-unfinished`, `no-project`, `no-claude`, `claude-late` (it did not answer in time), `plugin-unknown` (installed, but Claude Code did not say whether it is on), `checks-unclear`, `checks-not-run` |

- **Action** `checkConnection(id)`. Draw its button only when `checkOf(guide)` is not null: it is the command that this app can
  run by itself, and stands beside the button. The check uses the network, through the person's own program, so it starts only
  when a person asks. It runs in the home folder and does nothing with the project.
- An item of a section can have `label` (such as `CLI`) and `links`, ids of the `links` of its guide or of `guides.common.links`.
- **Paid plans**: `plansOf(guides)` answers `[{ id, guide, name, text, without, links }]`. The page of a link opens with
  `openGuidePage(id)`. There is no other list.
- **What the project's file says of a platform**: `writtenFor(guide.id, state.form?.draft)` (`src/core/delivery-form.mjs`) answers
  `{ written: [{ field, value }], missing: [field] }`, or null when the file does not name that platform. It works without the form
  being shown.
- The app never looks into a place for credentials, not even to see whether a name is there: there is no such answer.

## Configuration: a form on `delivery.json`

There is one configuration: the project's own file, the one the command line reads. `state.form` is null while it is read.

| `form.` | What it is |
|---|---|
| `state` | `found`, `absent` (a new file will be made), `newer`, `unreadable`, `failed` (the disk did not answer) |
| `problem` | with `unreadable`: `{ code, line, field }`; `code` is `syntax`, `twice`, `shape`, `schema`, `text`, `size`, `link`, `many`; the text is `form.problem.<code>`. `many` has `count` and `most` too |
| `draft` | what the fields show. Every value is a text; `valueAt(draft, name)` (`src/core/at.mjs`) reads one by its dotted name. `null` when there is no form |
| `errors` | `[{ field, code, line }]`, also just after opening: what is missing or wrong in the file. The text is `invalid.<code>`. `field` can be a whole list (`at-least-one`, `many`), and with `hidden-secret` a place that no field shows, or an empty text |
| `errorsMore` | how many `hidden-secret` there are besides the first fifty, which are in `errors`. Add it wherever `errors` are counted |
| `kept`, `keptMore` | the first fifty names of what the file has and the form does not show, and how many come after them. It stays as it is |
| `comments` | how many comments the file has. They stay, but the command line does not read a file with comments |
| `strict` | false when the command line could not read the form of the file (comments, or a comma after a last value) |
| `unsaved` | something was typed |
| `review` | null, or the difference to show before writing |
| `check` | null, or what the command line says of the file on the disk: `{ verdict, reason, count }`, `verdict` is `ready`, `findings` or `not-checked`. The sentence is `checkSummary(check)` (`src/core/delivery-check.mjs`), as `[key, values]`. Typing takes it away |
| `changed` | true when the file is another one by now: `loadForm()` beside it, and the text `form.again.loses` |

### The folder of the project

The file is in the folder that keeps the state of the project. That folder has the present name, `.emberdoor`, or the earlier
one, `.emberdoor`: a project keeps the one it was made with. The app never renames it and never makes a second one. The rule is
that of the command line (`src/computer/state-folder.mjs`):

| What the project has | The folder that counts |
|---|---|
| neither | the present name; it is made when the file is first written |
| one of them | that one |
| both, and one has a `config.json` | the one that has it |
| both, and both have a `config.json` | the present name |
| both, and neither has a `config.json` | the earlier name, so that a folder made by accident never takes over |

`state.delivery` and `form` give its name in `folder`. `other` is the second folder when it has a delivery file too, else null: the
app names that file and never reads or writes it. When another folder counts by the time of the writing, nothing is written and
the answer is `changed`.

### The fields

They are data: `FORM` (`src/core/delivery-fields.mjs`) is a list of groups `{ id, fields }` and of lists
`{ id, list: true, ordered, least, most, fields }`. A screen goes through `FORM` and names no field. In a list the fields are those of
`<list>.<number>.<field>`; only a list that is `ordered` has the button to move.

The items of a list can have `lists` of their own, as the approvers of an environment: `environments.<number>.approvers` is then the
name of a list, for the actions too, and `environments.<number>.approvers.<number>.accountId` that of a field.

The forms and limits are those of the contracts `tenant.v1` and `environment.v1`, and `test/unit/delivery-contract.test.mjs` compares
them with the files of the plugins. It opens and saves every example of the plugin too. To run it against the plugins of another folder:
`DESKTOP_PLUGINS=<folder> node --test test/unit/delivery-contract.test.mjs`. Where the files are not there, it says so and is skipped.

| Mark of a field | What it means |
|---|---|
| `with` | it says nothing without the field named here: both, or neither (`artifact.kind`, `artifact.name`) |
| `open` | the contract takes other values than the choices. One that is in the file is shown as it is written there, and stays |

`wordsOf(group, field)` answers the keys: `label` (with `{number}` in a list), `hint` or null, and `choice(one)`. The title of a group is
`form.group.<id>`, its explanation the same with `.explain`, an empty choice `form.none`.

| `kind` | How to draw it |
|---|---|
| `choice` | one of `field.choices`, or none when it is not `required` |
| `yes-no` | `yes`, `no` or none |
| `slug`, `variable`, `site`, `url`, `repository`, `branch`, `project`, `text`, `channel`, `environment`, `path`, `artifact`, `account`, `amount` | one line of text |

The id of what a reader can be moved to is the dotted name of the field: one field, one place. Besides those, `<list>.add` for the
button that adds an item, `config-errors`, `config-review` and `title`. After an item is added the reader is on its first field; after one
is moved, on it; after one is removed, on the next, or on the one before, or on `<list>.add`.

### The difference

A review is `{ id, creates, added, removed, lines, linesMore, lost, lostMore }`; the two `More` count what the page is not given:

- `lines`: `[{ kind, text, line }]`, `kind` is `same`, `added`, `removed`, or `skipped` with `count` in place of the text.
- `lost`: `[{ kind: 'field' | 'comment' | 'secret', name }]`. Show it above the lines, and not only by colour.

### The actions

`loadForm()`, `setFormField(name, text)`, `addFormItem(list)`, `removeFormItem(list, index)`, `moveFormItem(list, index)` (one earlier),
`dropComments(yes)` (`draft.dropComments` says whether), `reviewForm()`, `closeReview()`, `writeForm()`, `checkForm()`. The commands
behind them are `config.open`, `config.review`, `config.write` and `config.check`.

`checkForm()` runs `delivery check` of the installed plugin (button `form.check`, explanation `form.check.explain`). It also runs by itself
after a write, without a notice. A plugin that does not have it yet gives `not-checked` with `no-check`. It never holds up a write.

1. `reviewForm()` fills `errors` and moves to `config-errors`, or fills `review` and moves to `config-review`. With nothing to change it
   says so. Anything typed after that takes the review away.
2. `writeForm()` asks with a dialog of the system. Cancel is the first choice, and then nothing was touched.
3. It ends in one of three ways: written; not written because the person said no, and the review is still there; or not written because
   the file has changed on the disk (`changed`).

### What holds, whatever a screen does

- Every request names the project on the page. When another folder was chosen meanwhile it is refused with `other-project`, and this is
  checked again after the question.
- What is written is made on the computer's side, from the text that was read, for the last difference shown, once.
- Just before the new file takes the place of the old one, the old one is read again and must be the same, byte for byte.
- What may be a credential in a field of the file is not sent to the window, nor shown in the difference: the known shapes, whatever
  stands where the name of a variable belongs without having the form of one, and an address that has a user, a password, a query or
  a part after `#`. The field is empty and says why (`invalid.secret`, `invalid.covered`), and what was there is named as lost.
- In the difference, a value that no field shows and a comment are covered when they look like a credential or are called one
  (`password`, `secret`, `token`, `key`). This is a help and not a guarantee: a password that looks like a word, under a name that says
  nothing, is shown. So is one of capital letters only, written as the name of a variable.
- A credential of a known shape in a place that no field shows stops the writing.
- A list with more items than a delivery file may have is not opened as a form: the page says how many there are and how many it may
  have. Of what a page shows in part, the rest is counted: names that no field shows (50), environments (50), errors (50), what is lost
  (200), lines of the difference (2,000), names in the question of the system (10).
- The question of the system names the places that change, so it can be read without trusting the page behind it.
