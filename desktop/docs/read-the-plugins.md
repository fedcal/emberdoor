# Read the plugins of Claude Code

The page "Plugins" shows what is installed on this computer. Looking at it only reads. A change is a command that the person copies, or that the app runs from a button: one of
the closed list in `src/core/plugin-actions.mjs`, for a plugin of ours, from a marketplace whose address is ours, after
the person has seen the command and said yes (`src/parts/plugins/computer.mjs`).

- `src/computer/plugins.mjs` asks, `src/core/plugin-list.mjs` reads the answer and makes the commands to copy, `src/parts/plugins` is the page.
- To leave the page out of a build, take away its line in `src/parts/index.mjs`.

## What is asked

`claude --version`, then `claude plugin list --json`, in the folder of the open project, or in the home folder when none is open: which
plugins are on depends on the folder. It is asked when the page is first shown, once for each project, and when the person asks. The app
opens no file of Claude Code: its settings can hold a secret. It needs no sign-in and gives no token.

The form of the answer is the documented one, under ["JSON output"](https://code.claude.com/docs/en/plugins/cli-reference), read on
24 December 2026 and tried with Claude Code 2.1.358.

| On the page | From | Note |
|---|---|---|
| name, and where it comes from | `id`, which is `name@marketplace` | `inline`, `skills-dir` and `synced` stand in place of a marketplace |
| version | `version`; `folderVersion` for one read from a folder | `unknown` is "not known" |
| on or off | `enabled`, "in your merged settings" | `projectEnabled` is not used: a setting of the person can overrule the project |
| only for another folder | `projectPath` | the folder itself is not shown |
| there is a problem | `errors` is not empty | its text stays out: it can name folders |

An installation has one object for each place it was made for. The page shows one line for each plugin: the installation for this folder,
or one that is not for another folder, or else one of the others, whose commands are only copied and run there. An entry in another form is counted on the page, and so is one whose name or marketplace has
a space or more than 100 letters. A name that is like ours in small letters and without `-` and `_`, but is not one of ours, has a warning.

**On or off is read in one place**, `src/core/plugin-state.mjs`, for this page, Home, Connections and the checks. When `enabled` is
missing, or is no yes or no, the state is "not known": no page shows the plugin as on, the checks do not start its program, and no command
to switch it is offered.

`mcpServers`, `installPath`, `projectPath` and the texts of `errors` and `notes` never reach the window.

## Whether a newer version exists

**The list does not say it**, and `--available` leaves out the version of ours (4.7 MB of others, tried on 24 December 2026). So the page
names a newer version only when something on this computer proves it:

- the version is before `FIRST_GOOD` (`src/core/emberdoor-version.mjs`), which people can install, or the plugin has the earlier name;
- the same plugin is installed with a later version for another folder.

Otherwise it is "not known", never "up to date", with the commands that find out: `claude plugin marketplace update`, then `claude plugin
update`. For the plugins of others nothing is said.

## Commands to copy

Only for ours: a name that we have published, from one of our marketplaces, in lower case letters. The name of a plugin or a marketplace of
somebody else never becomes part of a command, because a person would paste it in a terminal.

## Commands that the app runs

Install, enable, update, remove, and the update of a marketplace of ours (`src/core/plugin-actions.mjs`). Each one runs only after a system
dialog that lists it, at most 18 for each yes. After the yes the list and the addresses are read again, and anything that differs is refused.
Install, enable and update need a marketplace listed with our repository and no reference. The app never adds `-y`, never switches a plugin
off and never cuts a command off: after 120 seconds it says that it does not know yet. `remove` passes `--keep-data` when the help of
`uninstall` has it; otherwise the dialog says that the saved data are deleted.

## When there is no list

The page says "not known" and why. It never shows an empty list instead.

| What happens | How it is seen | `reason` | What next |
|---|---|---|---|
| Claude Code is not there | no program on the path | `no-claude` | install it, look again |
| It does not say its version | an error, no number | `silent` | look again |
| An npm installation on Windows with no program of its own | `claude.cmd` alone | `cannot-ask` | update Claude Code |
| It ends with an error | its code is not 0 | `refused`. **An older version can be the cause:** no document says from which version the command exists, so the page gives the version that was found and does not guess | update it, or run the command |
| It takes more than 10 seconds for either command, or an earlier command of it is still going then | the clock; only the waiting ends | `timeout` | look again; if it happens again, quit the app and open it again |
| It prints more than 1 MiB | the limit of `run.mjs`; the rest is read and dropped | `too-much` | run the command |
| It cannot be started | the system refuses | `failed` | run the command |
| Another form: no array, or no entry with the documented fields | checked field by field | `odd` | update Claude Code or this app |
| Another project is opened, or the window closes, meanwhile | the open project says so | none: the waiting ends, the answer is dropped | the page asks again for the new project |

**Claude Code is never cut off.** Its changelog names sign-outs after a short command ended in the middle of a renewal, so for `--version` and
`plugin list` only the waiting ends, and no signal is sent. Home, the checks and this page share one rule in `run.mjs`: while one command of
Claude Code is going, no second one starts; it waits for its turn within its own 10 seconds. One that never ends therefore gives "not known" until it is
stopped by hand or the app is quit and opened again, which asks anew: the page, Home, the checks and Connections say so, only in this case. When the app closes it does not wait: on macOS and Linux the program goes on alone and can save what it has to, but what it prints
then has no reader. It holds nothing that the app had open: on Linux a program gets all of that unless it is taken away, and `run.mjs` does it. On Windows it ends with the app; this was read, not tried.

Asking twice changes nothing. More than five times in a minute is refused, with `error.too-often`. A `claude` inside the open project is not
started, unless the project is the home folder or above it.

## Known limits of the commands

`claude` is started without `SSH_AUTH_SOCK` and the proxy variables, so an update can fail for a marketplace that was added as
`git@github.com:`, or behind a proxy. The page says that it failed and gives the command for a terminal. A marketplace of ours that is pinned
to a tag is refused like one from elsewhere.

## Never seen for real

On a Mac with Claude Code 2.1.358 the real list was read whole: 37 plugins, from marketplaces, folders and a claude.ai account. Not seen for real:
a plugin for a single session, one from a folder of skills, a list on Linux or Windows, and a version of Claude Code without the command. They
are in the tests, in the documented form.
