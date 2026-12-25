# Jira in the app

Slice J2 of [the plan](../../../docs/requirements/app-tasks-plan.md): the import, the reading again, the states, a new task and the taking of one work with Jira. Not published: it is behind the switch `tasks`.

## Who speaks with Jira

The program of the product, `plugins/emberdoor-pmo/scripts/jira-task.mjs`, which the app starts from the plugin that Claude Code has installed and switched on (`src/computer/tasks/jira-tool.mjs`). It takes one question and gives one answer.
**The app never has the key.** It has the *name* of the key and the email, for one site, in its own store (`src/parts/jira/`). They come from the person. The site comes from the file of the project, so a project that names another site finds no key.

**There is no page yet where a person types them**: no approved drawing has one. Until there is, nobody can use Jira from the app. `jira.read` and `jira.save` are ready for it, and `jira.save` asks in the dialog of the system.

| What is missing | `reason` | `detail` |
|---|---|---|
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

## Taking a task

Jira has one person for a task, so the change names one, or nobody. The state moves only by a step that Jira offers now ([the states](state-map.md)). Who has the task is read again before the second write.

## Not done here

- What was changed here in a task of Jira cannot be sent there, except by taking it.
- Jira gives account numbers and no names, except that of the own account.
- On Windows the program takes only a key from the environment, which the app does not pass on.
- The text of a task of Jira is not read again before an approval ([approval.md](approval.md)).

## Not proven

Nothing was tried on a real Jira. The tests run the real program against an invented one (`test/tasks/jira.mjs`).
