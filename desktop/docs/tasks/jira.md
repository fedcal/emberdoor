# Jira in the app

Slice J2 of [the plan](../../../docs/requirements/app-tasks-plan.md): the import, the reading again, the states, a new task and the taking of one work with Jira. Not published: it is behind the switch `tasks`.

## Who speaks with Jira

The program of the product, `plugins/emberdoor-pmo/scripts/jira-task.mjs`, which the app starts from the plugin that Claude Code has installed and switched on (`src/computer/tasks/jira-tool.mjs`). It takes one question and gives one answer.
**The app never has the key.** It has the *name* of the key and the email, for one site, in its own store (`src/parts/jira/`). They come from the person. The site comes from the file of the project, so a project that names another site finds no key.

**There is no page yet where a person types them**: no approved drawing has one. Until there is, nobody can use Jira from the app. `jira.read`, `jira.save` and `jira.forget` are ready for it, and the last two ask in the dialog of the system. `jira.forget` takes the email and the name away from this computer, and touches neither the key nor a file of the project.

An email with a sign that a shell reads (`$`, a quote, `;`, a space) is refused, so it can stand in a command to copy. The key is one **without scopes**: one with scopes needs a `cloudId`, which the program takes and `jira.save` does not ask for.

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
- Jira gives account numbers and no names, except that of the own account.
- **Jira does not work on Windows yet.** The program has no way to read the store of the system there, and takes only a key from a variable. The app could hand one on only by reading the key itself, which it never does. It says so before anything is started.

## Not proven

Nothing was tried on a real Jira. The tests run the real program against an invented one (`test/tasks/jira.mjs`).
