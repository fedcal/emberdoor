# Requirements: the desktop app (REQ-DESK, 2026-12-24)

What Emberdoor Desktop must do. The architecture is [ADR-0010](../adr/0010-build-the-desktop-app-with-electron.md),
**proposed**. The slices are in [`desktop-app-milestones.md`](desktop-app-milestones.md); `DA-1` to
`DA-6` are placeholders until the roadmap's owner assigns numbers.

## What was asked

The maintainer, 2026-12-24, relayed by the coordinator:

1. An app for several systems in which a person configures a project, its tools, environments and
   approvers, then sees and approves the delivery.
2. Emberdoor provides only the integration. The costs are borne by whoever uses the software.
3. The app must show how to integrate Emberdoor with the person's platforms.

## Counts

38 requirements. By slice: DA-1 20, DA-2 5, DA-3 3, DA-4 3, DA-5 6, DA-6 1. By priority: 35 `must`, 2 `should`, 1 `could`. Built and tested on macOS arm64: 19; built with a limit that its state names, or written and not run: 7; planned: 12.

## What is an assumption, and whose

| Assumption | Whose |
|---|---|
| The weights that choose Electron: security of the decision first, then upkeep | architect |
| Until the delivery cycle defines its file, the configuration is kept by the app, outside the project | architect |
| The recorded person is the account of the computer, and the app says that it cannot verify it | architect |
| "Connected" is shown only after a check; a value entered by a person is not a check | architect |
| The colour comes from the documentation site's accent, `#a8481c`, with Emberdoor's palette tool | architect |
| The name "Emberdoor Desktop" | coordinator's brief; "emberdoor" is crowded (fact-0031) |

## Not in scope

Running the delivery (it belongs to the project's own CI), selling or hosting anything, signing in to
Claude, storing the value of a secret, an app for phones.

## Requirements

### REQ-DESK-001 · A project is opened by the person

Priority: must · Slice: DA-1 · State: built

As a project lead, I want to choose a folder so that the app works on my project and on no other.

- **Given** no project is open, **when** the person chooses a folder in the system dialog, **then** the app shows its name and path.
- **Given** the window sends a path, **when** any command runs, **then** the path is ignored.

### REQ-DESK-002 · The app finds the programs it works with

Priority: must · Slice: DA-1 · State: built

As a person who opened the app from an icon, I want it to find Claude Code, Emberdoor and Node.js so that I need no terminal.

- **Given** Claude Code is on the PATH of the login shell only, **when** the app looks, **then** it is found, with its version.
- **Given** a program hangs or gives no version, **when** the app looks, **then** the state is "not known", never "found".

### REQ-DESK-003 · The checks of `emberdoor doctor` are shown

Priority: must · Slice: DA-1 · State: built

As a project lead, I want the results in words I can scan so that I know what to fix.

- **Given** the plugin is installed, **when** the person runs the checks, **then** each line has a word, a mark and a colour, and the summary follows the exit code.
- **Given** the text cannot be read or disagrees with the exit code, **when** it is shown, **then** the summary says so and never says passed.

### REQ-DESK-004 · The configuration is checked before it is saved

Priority: must · Slice: DA-1 · State: built

As a project lead, I want to enter the tenant, tools, environments and approvers and learn what is wrong at once.

- **Given** two environments with the same address, or a production without an approver, **when** the person saves, **then** nothing is saved, and each problem links to its field.
- **Given** a valid form, **when** it is saved and the project is opened again, **then** the same values are shown, and nothing was written in the project.

### REQ-DESK-005 · The app holds names of credentials, never values

Priority: must · Slice: DA-1 · State: built

As the owner of a token, I want the app to refuse it so that it cannot leak it.

- **Given** a text with the shape of a known token, **when** the person saves, **then** it is refused, not repeated in the message, and in no file.
- **Given** a credential field, **when** it is saved, **then** it is a reference to where the credential is kept.

### REQ-DESK-006 · Only a person decides

Priority: must · Slice: DA-1 · State: built

As an approver, I want the decision to need my own answer so that no program can give it for me.

- **Given** a script in the page, **when** it calls every command, **then** every promotion is still waiting.
- **Given** the system dialog, **when** the person presses Enter without choosing, **then** nothing is decided.
- **Given** a promotion that changes while the dialog is open, **when** the person answers, **then** nothing is decided, and the app says why.

### REQ-DESK-007 · Invented data is marked as a demo

Priority: must · Slice: DA-1 · State: built

As a visitor, I want to know what is not real.

- **Given** data that does not come from a real cycle, **when** it is shown, **then** the page, each card, the task list and the dialog say so.

### REQ-DESK-008 · An approval is never shown as enforced when it is not

Priority: must · Slice: DA-1 · State: built

As an approver, I want to know whether my decision holds the release.

- **Given** a cycle that names no platform that holds the release, **when** a promotion is shown, asked about or decided, **then** the words are "Not enforced" and "noted", never "approved".
- **Given** a cycle that names the platform, **when** it is shown, **then** the platform is named.

### REQ-DESK-009 · What needs a paid plan is said, without prices

Priority: must · Slice: DA-1 · State: built

As the person who pays the providers, I want to know what my plan does not enforce.

- **Given** a protection that depends on a plan, **when** the configuration is opened, **then** the page says which plan, what is not enforced without it, and links to the provider's page with the day it was read.
- **Given** any text of the app, **when** the tests run, **then** it holds no price.

### REQ-DESK-010 · The app is useful without Claude Code

Priority: must · Slice: DA-1 · State: built

As a person without Claude Code, I want to configure and to see what waits.

- **Given** no Claude Code, Emberdoor or Node.js, **when** the app is used, **then** configuration and approvals work, and the page says what is missing and what to do.

### REQ-DESK-011 · Every text is in English and Italian

Priority: must · Slice: DA-1 · State: built

As an Italian speaker, I want the whole app in my language.

- **Given** the two languages, **when** the tests run, **then** they have the same keys with the same values in them.
- **Given** a language chosen, **when** the app is opened again, **then** it is kept.

### REQ-DESK-012 · The window meets WCAG 2.2 AA

Priority: must · Slice: DA-1 · State: built in part

As a person who uses a keyboard, a zoom or a screen reader, I want to do everything others do.

- **Given** each view, in both languages and both themes, **when** axe-core runs, **then** it finds nothing.
- **Given** only the keyboard, **when** a person opens a project, runs the checks and changes view, **then** it is possible.
- **Given** a window 320 pixels wide, **when** each view is shown, **then** nothing is cut off sideways.
- **Given** a person with a screen reader, **when** they do the same tasks, **then** the result is written down (**not done**).

### REQ-DESK-013 · `emberdoor doctor` has a `--json` output

Priority: must · Slice: DA-3 · State: planned

As the app, I want a stable format so that I read no prose. This is a change of the kernel's command line, not of the app.

- **Given** `emberdoor doctor --json`, **when** it runs, **then** it prints each check with its id, state and detail, and the exit code is the same as without it.

### REQ-DESK-014 · The window is locked down

Priority: must · Slice: DA-1 · State: built

As a user, I want the page to have no more power than a page.

- **Given** the page, **when** it tries to reach the network, navigate, open a window, parse HTML or use Node.js, **then** it fails.

### REQ-DESK-015 · The window can ask only for listed commands

Priority: must · Slice: DA-1 · State: built

As a reviewer, I want one list to read.

- **Given** the bridge and the app, **when** the tests run, **then** their two lists are the same.
- **Given** a command, **when** it is read, **then** none takes a path, an address or a program name, and nothing is started through a shell.

### REQ-DESK-016 · The package keeps its hardening

Priority: must · Slice: DA-1 · State: built

As a user, I want the app I install to refuse to be driven by others.

- **Given** a built package, **when** it is checked, **then** its fuses are set, only the app is inside, it starts, and it refuses a debugger port.

### REQ-DESK-017 · Nothing is sent anywhere

Priority: must · Slice: DA-1 · State: built

As a user, I want no telemetry.

- **Given** the app in use, **when** its page makes any request outside the app, **then** it is cancelled.

### REQ-DESK-018 · The app and the plugins are separate

Priority: must · Slice: DA-1 · State: built

As a user of the plugins, I want nothing to change for me.

- **Given** the plugins and the app, **when** the tests run, **then** neither imports the other, and the app has no runtime dependency.

### REQ-DESK-019 · The app is built and tested on three systems

Priority: must · Slice: DA-1 · State: written, not run

As the maintainer, I want to learn on every change which system breaks.

- **Given** a pull request that changes the app, **when** the workflow runs, **then** it tests, packages and starts the app on Windows, macOS and Linux, and publishes nothing.

### REQ-DESK-020 · Claude Code is opened, never imitated

Priority: must · Slice: DA-1 · State: built

As a Claude Code user, I want it opened in my project with my own sign-in.

- **Given** Claude Code installed and used once, **when** the person asks for it, **then** the system opens its documented link with the folder and no prompt.
- **Given** the app, **when** it runs, **then** it asks for no sign-in and reads no file of Claude Code.

### REQ-DESK-021 · The Connect view lists the platforms with their state

Priority: must · Slice: DA-2 · State: built; the app can check only Emberdoor

As a project lead, I want to see what is connected.

- **Given** a platform, **when** it is listed, **then** its state is "not connected", "connected" or "could not be checked".
- **Given** a platform the app cannot ask, **when** it is listed, **then** the state is never "connected", and the reason is given.
- **Given** the Emberdoor plugin installed, **when** its checks failed or were not run in this project, **then** the state is not "connected".

### REQ-DESK-022 · Each platform has a complete guide

Priority: must · Slice: DA-2 · State: built, read from the shared file when it is present

As a project lead, I want to connect a platform without searching elsewhere.

- **Given** a platform, **when** its guide is opened, **then** it has the steps, the least permissions, how to check, how to disconnect, what needs a paid plan and what is not available yet.
- **Given** the list, **when** it is shown, **then** the first guide is how to add Emberdoor to an existing project.

### REQ-DESK-023 · The guides have one source

Priority: must · Slice: DA-2 · State: built; the shared file is on another branch

As the maintainer, I want to write each step once.

- **Given** the bilingual file that generates the site's pages, **when** the app is built, **then** the view shows the same content, with no network.
- **Given** a file with a missing language, an unknown field or an address that is not https, **when** the app is built, **then** the build fails.

### REQ-DESK-024 · Links open in the system browser, from the list only

Priority: must · Slice: DA-2 · State: built

As a user, I want no unexpected address.

- **Given** an address that is not in the guides' file, **when** the page asks for it, **then** nothing opens.

### REQ-DESK-025 · The app never asks for the value of a token

Priority: must · Slice: DA-2 · State: built

As the owner of a token, I want to put it only where the platform or my system keeps it.

- **Given** the Connect view, **when** it is read, **then** it has no field for a value.

### REQ-DESK-026 · A program can be chosen by hand

Priority: should · Slice: DA-3 · State: planned

As a person with an unusual installation, I want to say where Claude Code or Node.js is.

- **Given** a program that is not found, **when** the person chooses it in the system dialog, **then** it is used, after it gave its version.

### REQ-DESK-027 · The tenant file is the one of the command line

Priority: must · Slice: DA-3 · State: planned

As a team, we want one configuration, in the repository.

- **Given** the tenant file that the delivery cycle defines, **when** the app saves a change, **then** it writes that file, shows the difference first, and `emberdoor delivery check` accepts it.
- **Given** a configuration kept by the app until then, **when** the file exists, **then** the app offers to move it, and keeps no second copy.

### REQ-DESK-028 · The cycle shown is the real one

Priority: must · Slice: DA-4 · State: planned

As a project lead, I want to see tasks, evidence and releases.

- **Given** the `--json` output of the cycle, **when** the app shows it, **then** each state has the same word as in the command line: enforced, stated or manual.
- **Given** the app closed, **when** a cycle is in progress, **then** it goes on (REQ-DELIV-055).

### REQ-DESK-029 · An enforced approval is given on its platform

Priority: must · Slice: DA-4 · State: built on invented data; reading the result back is planned

As an approver, I want to decide where the decision counts.

- **Given** a promotion that a platform holds, **when** the person asks to approve it, **then** the app opens the platform's page, and shows the result only after reading it back.

### REQ-DESK-030 · Agent activity comes from the stream of M66

Priority: could · Slice: DA-6 · State: planned

As a developer, I want to see which agents work.

- **Given** the events of `emberdoor-office`, **when** the app shows them, **then** it reads them with the same reader, and writes no second stream.

### REQ-DESK-031 · The macOS app is signed and notarised

Priority: must · Slice: DA-5 · State: planned

As a Mac user, I want to open the app without a warning.

- **Given** a release, **when** it is downloaded on another Mac, **then** the system opens it and names the developer.

### REQ-DESK-032 · The Windows app is signed

Priority: must · Slice: DA-5 · State: planned

As a Windows user, I want to know who made the app.

- **Given** a release, **when** its properties are read, **then** the signature is valid and names the publisher.

### REQ-DESK-033 · The Linux package keeps the sandbox

Priority: must · Slice: DA-5 · State: planned

As a Linux user, I want the protection others have.

- **Given** Ubuntu 24.04, **when** the package is installed and started, **then** Chromium's sandbox is on, without `--no-sandbox`.

### REQ-DESK-034 · An update is verified and chosen

Priority: must · Slice: DA-5 · State: planned

As a user, I want no change I did not accept.

- **Given** a new version, **when** the app offers it, **then** the person starts it, and a package with a wrong signature is refused.

### REQ-DESK-035 · The browser engine stays supported

Priority: must · Slice: DA-5 · State: planned

As a user, I want security fixes to reach me.

- **Given** the version of Electron in use, **when** a scheduled check runs, **then** it fails when that major is not among the latest three.

### REQ-DESK-036 · Names and terms are confirmed

Priority: must · Slice: DA-5 · State: planned

As the maintainer, I want to know that I may distribute this.

- **Given** the four questions of ADR-0010, **when** the first public download is prepared, **then** each has a written answer, with who gave it and when.

### REQ-DESK-037 · Several projects stay apart

Priority: should · Slice: DA-4 · State: planned

As a consultant, I want to change customer without mixing them.

- **Given** two projects, **when** the person changes from one to the other, **then** each is read alone, and nothing of the first is shown.

### REQ-DESK-038 · One command uses the built app and shows what it did

Priority: must · Slice: DA-1 · State: built, run on macOS arm64 only

As the maintainer, I want proof that I can repeat, not a claim.

- **Given** the sources, **when** `npm run prove` runs, **then** it builds the app, starts it, opens a project, the guides, the form and the approvals, saves a picture of each screen, closes it, and stops nothing else.
- **Given** an error in the console, a request outside the app, a refused secret found in a file, or an app that does not close, **when** the command ends, **then** its exit code is 1.
- **Given** no build, no display, or a planted problem that is not seen, **when** the command ends, **then** its exit code is 2.
