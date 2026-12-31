# Jira in the app

Slice J2 of [the plan](../../../docs/requirements/app-tasks-plan.md): the import, the reading again, the states, a new task and the taking of one work with Jira. Not published: it is behind the switch `tasks`.

## Who speaks with Jira

The program of the product, `plugins/emberdoor-pmo/scripts/jira-task.mjs`, which the app starts from the plugin that Claude Code has installed and switched on (`src/computer/tasks/jira-tool.mjs`). It takes one question and gives one answer.
**The app never has the key.** It has the *name* of the key and the email, for one site, in its own store (`src/parts/jira/`). They come from the person. The site comes from the file of the project, so a project that names another site finds no key.

The key is one **without scopes**: one with scopes needs a `cloudId`, which the program takes and `jira.save` does not ask for.

## The page that connects it

Screens E-48 (connecting) and E-49 (connected) are one page, `src/parts/jira/`, reached from the card of Jira among the connections (B-01, `src/parts/connect/linked-card.jsx`). The Italian words are those of the approved drawing, except for what it does not show: a project that is not named, a check that was not finished, some words of the card and of the line below. Those, and all the English ones, are proposed.

- **Nothing is asked of Jira until a press.** To open the app, the card or the page only reads what is known here (`jira.read`). `jira.check` asks once, can be stopped (`jira.stop`), and at most ten times in a minute.
- **What looks like the key itself** leaves the field at once (`typedInto` in `src/core/tasks/jira-link.mjs`). It gets into no state of the window and no command, so into no file and no log. The computer's side refuses it again. It is a help, not a proof: a key of a form that nobody knows, shorter than 60 characters, would be taken for a name, and be looked for as one.
- **The command to copy** is made on the computer's side, never by the window, and only for an email of letters, digits and `._%+-`. An email with another sign works too, and the page says in words what to type. The key is not in the command.
- **To save and to disconnect** are asked in the dialog of the system. Disconnecting takes the email and the name away from this computer, and touches neither the key nor a file of the project: the page says how to take the key away. It stops a check of that site that is under way, and never a write.
- **A site that the project does not name any more** is listed on both pages, with a button to disconnect it, and the card leads there when the project does not name Jira at all. A document of the store that is no JSON has no site to show, so it is not listed.
- **What Jira last said** is remembered in memory, whichever part had asked (`src/computer/tasks/jira-seen.mjs`): the name of the account, its rights, or why not. On the disk stands only the time of the last answer. Another email or key, or disconnecting, forgets all of it, also when an answer to the one before comes late.
- "This account does not see the project" is said only when Jira said who the account is. A site that does not exist gives the same reason and no name.

| What is missing | `reason` | `detail` |
|---|---|---|
| anything, on Windows | `program-missing` | `not-on-windows` |
| the plugin, or Node | `program-missing` | `plugin-missing`, `node-missing` |
| an answer from Claude Code about its plugins | `program-missing` | `claude-silent` |
| the email and the name of the key | `not-signed-in` | `no-key-name` |
| the key under that name | `not-signed-in` | `key-not-found` |
| a key that Jira takes | `not-signed-in` | `key-refused` |

## What a part gets

`createJiraProgram(given)` (`src/computer/tasks/jira-program.mjs`) answers as the reader of GitHub does (interface 2.1), and is a writer for `tasks.writes` (2.2).

- **A list** is asked one page at a time. It is never whole when a task came twice or Jira no longer takes the place to go on from: it is a part, with `moved`, and begins again. Tasks that are here and that the choice leaves out are asked for in a second list.
- **`transitions(id)`** gives the state now and the steps that Jira offers from there.
- **A write is never ended from here**, because nobody would know what it had sent. It is `not-sent` only when no program was started, or when it says so itself; without an answer it is `unknown`.
- Each part has a program of its own, which reads one thing at a time. Two parts may read together.

## Sending what was changed here

The program writes one person and a state, so only those are offered. The step is asked just before the preview: when the state is no longer the one that was read, or no step leads there, nothing is prepared.

## Taking a task

Jira has one person for a task, so the change names one, or nobody. The state moves only by a step that Jira offers now ([the states](state-map.md)). Who has the task is read again before the second write.

## Not done here

- A title, a text and the labels that were changed here cannot be sent: the program does not write them.
- **There is no page to change the person or the state of a task of a platform**, so nothing leads to that sending yet.
- Jira gives account numbers and no names, except that of the own account.
- **Jira does not work on Windows yet.** The program has no way to read the store of the system there, and takes only a key from a variable. The app could hand one on only by reading the key itself, which it never does. It says so before anything is started.

## Not proven

Nothing was tried on a real Jira. The tests run the real program against an invented one (`test/tasks/jira.mjs`).
