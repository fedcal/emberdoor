# Requirements: the desktop app (REQ-DESK)

What the Emberdoor app must do. Written on 2026-12-24, brought up to date with the app of 0.3.7 on 2026-12-25. The
architecture is [ADR-0010](../adr/0010-write-the-desktop-interface-in-react-native.md). The milestones are in
[`ROADMAP.md`](../../ROADMAP.md), and [`desktop-app-milestones.md`](desktop-app-milestones.md) says which one carries what.

**The numbers never move.** `REQ-DESK-001` to `-044` are here. A requirement that a later decision replaces keeps its
number and says what takes its place. Do not give a new requirement one of these:

| Numbers | Where they are |
|---|---|
| `-045`, `-046`, `-169` | drafts of M193, the page of the plugins |
| `-180` to `-275` | the journey of a task (M187 to M192), one sentence each in `app-tasks-plan.md` on the branch `work/app-tasks`, not merged |

ADR-0013 and ADR-0014, cited below, are on that branch too, and are still proposed.

## What was asked

The maintainer, 2026-12-24, relayed by the coordinator:

1. An app for several systems in which a person configures a project, its tools, environments and
   approvers, then sees and approves the delivery.
2. Emberdoor provides only the integration. The costs are borne by whoever uses the software.
3. The app must show how to integrate Emberdoor with the person's platforms.
4. The interface is written in React Native, to be more open to any change (D133).
5. The app says "Created by federicocalo.dev", has a page for all the contributors, and leads to the repository, the author's site and the documentation (D135, D139).
6. Everything is developed in a professional and flexible way.

Later the same day and the next: the app is a platform of tasks (D157), Claude works inside its window (D159), and approvals are given in the
app (D163). None of the three is in the first preview.

## Counts

44 requirements. By milestone: M165 25, M167 5, M168 4, M169 3, M170 6, M171 1. By priority: 41 `must`, 2 `should`, 1 `could`.
Built: 31. Built in part, or built and off: 5. Planned: 8.

"Built" means that the code is in `desktop/` and tested by script. It does not close a box of the roadmap: those are proven one by one.

## What is an assumption, and whose

| Assumption | Whose |
|---|---|
| The weights in ADR-0010: no terminal first, then upkeep and openness to other platforms | architect |
| The configuration is the project's own delivery file, which the app writes after showing the difference | architect; the maintainer has not confirmed it |
| A project has at most 50 environments, the limit of the delivery file. Earlier versions of this page said 50, then 20 | the format of the delivery cycle |
| The recorded person is the account of the computer, and the app says that it cannot verify it | architect |
| "Connected" is shown only after a check; a value entered by a person is not a check | architect |

No longer assumptions: Electron as the shell (confirmed, D149); the colours (the product's own palette, [`desktop-palette.md`](../design/desktop-palette.md)); the
name (the app is called Emberdoor).

## Not in scope

Running the delivery (it belongs to the project's own CI), selling or hosting anything, signing in to
Claude, storing the value of a secret, an app for phones. The layers leave one possible; none is scheduled.

The sign-in to Claude stays out also after D159: the person signs in to their own Claude Code.

## Requirements

### REQ-DESK-001 · A project is opened by the person

Priority: must · Milestone: M165 · State: built

As a project lead, I want to choose a folder so that the app works on my project and on no other.

- **Given** no project is open, **when** the person chooses a folder in the system dialog, **then** the app shows its name and path.
- **Given** the window sends a path, **when** any command runs, **then** the path is ignored.

### REQ-DESK-002 · The app finds the programs it works with

Priority: must · Milestone: M165 · State: built

As a person who opened the app from an icon, I want it to find Claude Code, Emberdoor and Node.js so that I need no terminal.

- **Given** Claude Code is on the PATH of the login shell only, **when** the app looks, **then** it is found, with its version.
- **Given** a program hangs or gives no version, **when** the app looks, **then** the state is "not known", never "found".

### REQ-DESK-003 · The checks of `emberdoor doctor` are shown

Priority: must · Milestone: M165 · State: built

As a project lead, I want the results in words I can scan so that I know what to fix.

- **Given** the plugin is installed, **when** the person runs the checks, **then** each line has a word, a mark and a colour, and the summary follows the exit code.
- **Given** the text cannot be read or disagrees with the exit code, **when** it is shown, **then** the summary says so and never says passed.
- **Given** a version of the plugin that is too old for the checks, **when** the person asks for them, **then** they are not run, and the app says to update the plugin.

### REQ-DESK-004 · The configuration is checked before it is saved

Priority: must · Milestone: M165 · State: built

As a project lead, I want to enter the tenant, tools, environments and approvers and learn what is wrong at once.

- **Given** two environments with the same id, or a required field left empty, **when** the person asks to save, **then** nothing is written, and each problem links to its field.
- **Given** a valid form, **when** the person asks to save, **then** the app shows the difference first, and writes the project's delivery file only after a yes in a dialog of the system.
- **Given** a form that was written, **when** the project is opened again, **then** the same values are shown.
- **Given** changes not saved, **when** the person opens another folder, **then** the app asks before losing them. Closing the window asks too.

### REQ-DESK-005 · The app holds names of credentials, never values

Priority: must · Milestone: M165 · State: built

As the owner of a token, I want the app to refuse it so that it cannot leak it.

- **Given** a credential, **when** it is entered, **then** it is a place from a list and a name in the strict form of that place, and there is no field for its value.
- **Given** each kind of real credential, **when** it is typed in any field, for any place, **then** it is refused, not repeated in the message, and in no file.
- **Given** the page, **when** it is read, **then** it says that this is a help and not a guarantee.

### REQ-DESK-006 · Only a person decides

Priority: must · Milestone: M165 · State: built

As an approver, I want the decision to need my own answer so that no program can give it for me.

- **Given** a script in the page, **when** it calls every command, **then** every promotion is still waiting.
- **Given** the system dialog, **when** the person presses Enter without choosing, **then** nothing is decided.
- **Given** a promotion that changes while the dialog is open, **when** the person answers, **then** nothing is decided, and the app says why.
- **Given** a new command, **when** it is written, **then** it cannot reach the function that decides.

**Later, in part replaced.** The rule stays: only a person decides, in a dialog of the system. What changes is where the yes goes. Today a decision is noted only in the example; by D163 and ADR-0013 the app will send the yes to production to the platform with the person's account, and write the other two in the repository (`REQ-DESK-216`, `-242`, `-245`; M188, M190).

### REQ-DESK-007 · Invented data is marked as a demo

Priority: must · Milestone: M165 · State: built

As a visitor, I want to know what is not real.

- **Given** data that does not come from a real cycle, **when** it is shown, **then** the page, each card, the task list and the dialog say so.

### REQ-DESK-008 · An approval is never shown as enforced when it is not

Priority: must · Milestone: M165 · State: built

As an approver, I want to know whether my decision holds the release.

- **Given** a cycle that names no platform that holds the release, **when** a promotion is shown, asked about or decided, **then** the words are "Not enforced" and "noted", never "approved".
- **Given** a cycle that names the platform, **when** it is shown, **then** the platform is named.

**Unchanged by D163.** An approval given in the app is called enforced only where the platform enforces it, and after the answer was read back.

### REQ-DESK-009 · What needs a paid plan is said, without prices

Priority: must · Milestone: M165 · State: built

As the person who pays the providers, I want to know what my plan does not enforce.

- **Given** a protection that depends on a plan, **when** the configuration is opened, **then** the page says which plan, what is not enforced without it, and links to the provider's page with the day it was read.
- **Given** any text of the app, **when** the tests run, **then** it holds no price.

### REQ-DESK-010 · The app is useful without Claude Code

Priority: must · Milestone: M165 · State: built

As a person without Claude Code, I want to configure and to see what waits.

- **Given** no Claude Code, Emberdoor or Node.js, **when** the app is used, **then** configuration and approvals work, and the page says what is missing and what to do.

### REQ-DESK-011 · Every text is in English and Italian

Priority: must · Milestone: M165 · State: built

As an Italian speaker, I want the whole app in my language.

- **Given** the two languages, **when** the tests run, **then** they have the same keys with the same values in them.
- **Given** a language chosen, **when** the app is opened again, **then** it is kept.

### REQ-DESK-012 · The window meets WCAG 2.2 AA

Priority: must · Milestone: M165 · State: built in part: nobody has done it with a screen reader

As a person who uses a keyboard, a zoom or a screen reader, I want to do everything others do.

- **Given** each view, in both languages and both themes, **when** axe-core runs, **then** it finds nothing.
- **Given** only the keyboard, **when** a person opens a project, runs the checks and changes view, **then** it is possible.
- **Given** a window 320 pixels wide, **when** each view is shown, **then** nothing is cut off sideways.
- **Given** a zoom of 100% or 200%, **when** something is being said, **then** it does not cover what has the focus.
- **Given** a person with a screen reader, **when** they do the same tasks, **then** the result is written down (**not done**).

### REQ-DESK-013 · `emberdoor doctor` has a `--json` output

Priority: must · Milestone: M168 · State: planned

As the app, I want a stable format so that I read no prose. This is a change of the kernel's command line, not of the app.

- **Given** `emberdoor doctor --json`, **when** it runs, **then** it prints each check with its id, state and detail, and the exit code is the same as without it.

### REQ-DESK-014 · The window is locked down

Priority: must · Milestone: M165 · State: built

As a user, I want the page to have no more power than a page.

- **Given** the page, **when** it tries to reach the network, navigate, open a window, parse HTML or use Node.js, **then** it fails.
- **Given** a message from any other window, **when** it arrives, **then** no command runs.

### REQ-DESK-015 · The window can ask only for listed commands

Priority: must · Milestone: M165 · State: built

As a reviewer, I want one list to read.

- **Given** the bridge and the app, **when** the tests run, **then** their two lists are the same.
- **Given** a command, **when** it is read, **then** none takes a path, an address or a program name, and nothing is started through a shell.

### REQ-DESK-016 · The package keeps its hardening

Priority: must · Milestone: M165 · State: built

As a user, I want the app I install to refuse to be driven by others.

- **Given** a built package, **when** it is checked, **then** its fuses are set, only the app is inside, it starts, and it refuses every switch but its own check.
- **Given** a built package, **when** it is checked, **then** its size and the time to start are under their limits.

### REQ-DESK-017 · No data about use is collected or sent

Priority: must · Milestone: M165 · State: built

As a user, I want no telemetry.

- **Given** the app in use, **when** its page makes any request outside the app, **then** it is cancelled.
- **Given** a released copy that can verify a list of versions, **when** it looks for a newer one, **then** it asks only this project's own site and releases, says nothing about use, and the person can switch it off.

The person's own programs, such as `gh` and `claude`, speak to their services when the person asks for a reading or a check.

### REQ-DESK-018 · The app and the plugins are separate

Priority: must · Milestone: M165 · State: built

As a user of the plugins, I want nothing to change for me.

- **Given** the plugins and the app, **when** the tests run, **then** neither imports the other, and the app has no runtime dependency.
- **Given** the screens, **when** the tests run, **then** they use React Native only, and all of them are drawn without a browser.

### REQ-DESK-019 · The app is built and tested on three systems

Priority: must · Milestone: M165 · State: built: the workflow passes on the three systems. On Windows no person has used the app

As the maintainer, I want to learn on every change which system breaks.

- **Given** a pull request that changes the app, **when** the workflow runs, **then** it tests, packages and starts the app on Windows, macOS and Linux, and publishes nothing.

### REQ-DESK-020 · Claude Code is opened, never imitated

Priority: must · Milestone: M165 · State: built

As a Claude Code user, I want it opened in my project with my own sign-in.

- **Given** Claude Code installed and used once, **when** the person asks for it, **then** the system opens its documented link with the folder and no prompt.
- **Given** the app, **when** it runs, **then** it asks for no sign-in and reads no file of Claude Code.

**Later, in part replaced.** By D159 and ADR-0014 Claude Code will also work inside the window (`REQ-DESK-223`; M189, M192). It stays the person's own program, unmodified and with their account, and the app still asks for no sign-in and keeps no credential. That part is not published before Anthropic has answered (Q203). Opening it with the link stays as the second way.

### REQ-DESK-021 · The Connect view lists the platforms with their state

Priority: must · Milestone: M167 · State: built: the app checks Emberdoor, GitHub and GitLab. For the others it says that it cannot

As a project lead, I want to see what is connected.

- **Given** a platform, **when** it is listed, **then** its state is "not connected", "connected" or "could not be checked".
- **Given** a platform the app cannot ask, **when** it is listed, **then** the state is never "connected", and the reason is given.
- **Given** the Emberdoor plugin installed, **when** its checks failed or were not run in this project, **then** the state is not "connected".

### REQ-DESK-022 · Each platform has a complete guide

Priority: must · Milestone: M167 · State: built, from the shared file

As a project lead, I want to connect a platform without searching elsewhere.

- **Given** a platform, **when** its guide is opened, **then** it has the steps, the least permissions, how to check, how to disconnect, what needs a paid plan and what is not available yet.
- **Given** the system of the person, **when** a guide has commands, **then** only the commands of that system are shown, and those nobody tried say so.
- **Given** the list, **when** it is shown, **then** the first guide is how to add Emberdoor to an existing project.

### REQ-DESK-023 · The guides have one source

Priority: must · Milestone: M167 · State: built: the site and the app read the same file

As the maintainer, I want to write each step once.

- **Given** the bilingual file that generates the site's pages, **when** the app is built, **then** the view shows the same content, with no network.
- **Given** a file with a missing language, an unknown field or an address that is not https, **when** the app is built, **then** the build fails.
- **Given** a file with a newer format, **when** it is shown, **then** the page says to update the app.

### REQ-DESK-024 · Links open in the system browser, from the list only

Priority: must · Milestone: M167 · State: built

As a user, I want no unexpected address.

- **Given** an address that is not in the guides' file, **when** the page asks for it, **then** nothing opens.

### REQ-DESK-025 · The app never asks for the value of a token

Priority: must · Milestone: M167 · State: built

As the owner of a token, I want to put it only where the platform or my system keeps it.

- **Given** the Connect view, **when** it is read, **then** it has no field for a value.

### REQ-DESK-026 · A program can be chosen by hand

Priority: should · Milestone: M168 · State: planned

As a person with an unusual installation, I want to say where Claude Code or Node.js is.

- **Given** a program that is not found, **when** the person chooses it in the system dialog, **then** it is used, after it gave its version.

### REQ-DESK-027 · The tenant file is the one of the command line

Priority: must · Milestone: M168 · State: built in part: the app writes the file and has it checked by the installed plugin. That one configuration is enough for everything is still to be proven in M168

As a team, we want one configuration, in the repository.

- **Given** the tenant file that the delivery cycle defines, **when** the app saves a change, **then** it writes that file, shows the difference first, and `emberdoor delivery check` accepts it.
- **Given** the project's file, **when** the app is closed, **then** the app keeps no second copy of the configuration.

### REQ-DESK-028 · The cycle shown is the real one

Priority: must · Milestone: M169 · State: built in part: under a real project the app shows what its file says and, when the person asks, what GitHub says. The output of the cycle is not read yet

As a project lead, I want to see tasks, evidence and releases.

- **Given** the `--json` output of the cycle, **when** the app shows it, **then** each state has the same word as in the command line: enforced, stated or manual.
- **Given** the app closed, **when** a cycle is in progress, **then** it goes on (REQ-DELIV-055).

### REQ-DESK-029 · An enforced approval is given on its platform

Priority: must · Milestone: M169 · State: built in part: the page of the platform is opened, and what waits is read from GitHub. Never tried with a release that was really waiting

As an approver, I want to decide where the decision counts.

- **Given** a promotion that a platform holds, **when** the person asks to approve it, **then** the app opens the platform's page, and shows the result only after reading it back.

**Later replaced** by `REQ-DESK-245` (M190), from D163 and ADR-0013: the yes is given in the app, sent with the person's account and read back. The page of the platform is opened when the platform asks for one more step, and stays as the other way. For the preview, and until M190, this requirement holds as it is written.

### REQ-DESK-030 · Agent activity comes from the stream of M66

Priority: could · Milestone: M171 · State: planned

As a developer, I want to see which agents work.

- **Given** the events of `emberdoor-office`, **when** the app shows them, **then** it reads them with the same reader, and writes no second stream.

**Its limit since D140 and D158.** This is about sessions started **outside** the app. Those that the app starts itself are in `REQ-DESK-250` to `-269` (M192), and need no recorder.

### REQ-DESK-031 · The macOS app is signed and notarised

Priority: must · Milestone: M170 · State: planned

As a Mac user, I want to open the app without a warning.

- **Given** a release, **when** it is downloaded on another Mac, **then** the system opens it and names the developer.

### REQ-DESK-032 · The Windows app is signed

Priority: must · Milestone: M170 · State: planned

As a Windows user, I want to know who made the app.

- **Given** a release, **when** its properties are read, **then** the signature is valid and names the publisher.

### REQ-DESK-033 · The Linux package keeps the sandbox

Priority: must · Milestone: M170 · State: built for a .deb package. The workflow installs it on Ubuntu, starts it and looks for the sandbox

As a Linux user, I want the protection others have.

- **Given** Ubuntu 24.04, **when** the package is installed and started, **then** Chromium's sandbox is on, without `--no-sandbox`.

### REQ-DESK-034 · An update is verified and chosen

Priority: must · Milestone: M170 · State: built, and off: it starts with the first signed list of versions

As a user, I want no change I did not accept.

- **Given** a new version, **when** the app offers it, **then** the person starts it, and a package with a wrong signature is refused.

### REQ-DESK-035 · The browser engine stays supported

Priority: must · Milestone: M170 · State: planned

As a user, I want security fixes to reach me.

- **Given** the version of Electron in use, **when** a scheduled check runs, **then** it fails when that major is not among the latest three.

### REQ-DESK-036 · Names and terms are confirmed

Priority: must · Milestone: M170 · State: planned

As the maintainer, I want to know that I may distribute this.

- **Given** the four questions of ADR-0010, **when** the first public download is prepared, the preview included, **then** each has a written answer, with who gave it and when.

### REQ-DESK-037 · Several projects stay apart

Priority: should · Milestone: M169 · State: built

As a consultant, I want to change customer without mixing them.

- **Given** two projects, **when** the person changes from one to the other, **then** each is read alone, and nothing of the first is shown.

### REQ-DESK-038 · One command uses the built app and shows what it did

Priority: must · Milestone: M165 · State: built

As the maintainer, I want proof that I can repeat, not a claim.

- **Given** the sources, **when** `npm run prove` runs, **then** it builds the app, starts it, opens a project, the guides, the form and the approvals, saves a picture of each screen, closes it, and stops nothing else.
- **Given** an error in the console, a request outside the app, a refused secret found in a file, or an app that does not close, **when** the command ends, **then** its exit code is 1.
- **Given** no build, no display, or a planted problem that is not seen, **when** the command ends, **then** its exit code is 2.

### REQ-DESK-039 · What the app remembers survives its updates

Priority: must · Milestone: M165 · State: built

As a person who updates the app, I want to find what I entered.

- **Given** a configuration or preferences saved by an older version, **when** they are read, **then** they are shown in the new form, and what no longer fits is empty and said.
- **Given** a file saved by a newer version, **when** it is read or a save is asked, **then** the file is left as it is, and the app says to update.
- **Given** a damaged file, **when** a new one is saved, **then** the damaged one is kept beside it.
- **Given** another way to keep data, **when** it is written, **then** it passes the same tests as the files, and no screen and no rule changes.

### REQ-DESK-040 · Platforms and environments are data

Priority: must · Milestone: M165 · State: built

As a team with its own tools, we want the app to follow us.

- **Given** a new platform, **when** its entry and its texts are added, **then** its fields are shown, checked and saved with no change to a screen.
- **Given** a project, **when** its environments are entered, **then** they can be any number up to 50, the limit of the delivery file, with any names, in the order a version goes through them, and each says whether a person approves first.

### REQ-DESK-041 · Every operation says how it ended

Priority: must · Milestone: M165 · State: built

As a user, I want to know what happened, now and later.

- **Given** an operation, **when** it ends, **then** it is done, not done with the reason, or "could not tell".
- **Given** the list of the last operations, **when** the person reads it, **then** it has the time, the operation and how it ended, and no name, folder or value.
- **Given** that list, **when** the person deletes it, **then** it is empty, and it was never sent anywhere.

### REQ-DESK-042 · The app says who made it and where to go

Priority: must · Milestone: M165 · State: built

As a visitor, I want to know whose work this is.

- **Given** any page, **when** it is read to its foot, **then** it says "Created by federicocalo.dev" or "Creata da federicocalo.dev".
- **Given** the About page, **when** it is opened, **then** it has the version, the licence, the licences of the software inside, the line that the project is not affiliated with or endorsed by Anthropic, and the ways to the repository, the contributors, the place to report a problem, and the author's site and the documentation in the language of the app.
- **Given** one of those addresses, **when** the tests run, **then** it is on the app's list, and the documentation is a page the site has.

### REQ-DESK-043 · All the contributors have a page

Priority: must · Milestone: M165 · State: built: the site and the app read the same file

As a contributor, I want to be named.

- **Given** the file the site uses, **when** the app is built, **then** its page shows the same people, with no network and no pictures.
- **Given** a person who asked to be left out, **when** the package is checked, **then** nothing about them is inside.
- **Given** a build without that file, **when** the page is shown, **then** it says that the people are invented.

### REQ-DESK-044 · A project is created from the app

Priority: must · Milestone: M168 · State: planned

As a person who does not use a terminal, I want to start a project from the app so that nothing has to be prepared for me.

- **Given** an empty folder, **when** the person asks to create a project, **then** the app shows what will be written, and writes it only after they accept.
- **Given** a folder that already has files, **when** the person asks the same, **then** no file is replaced.

**No milestone names it yet.** M168 is the nearest: it writes the project's delivery file, and does not create a project.
