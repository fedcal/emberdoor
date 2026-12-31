# Requirements: adopting an existing repository (REQ-ADOPT, 2026-12-17)

This file holds the requirements behind milestones **M137** and **M138** of
[`ROADMAP.md`](../../ROADMAP.md) (§5.17, revision 2j). Each one can be shown true or false with the
check written under it. The roadmap's exit boxes cite these ids.

## What was asked

The maintainer's words, 2026-12-17, with a translation:

1. "Inoltre mi sono reso conto che se c'è una documentazione esistente con un altro formato deve
   provvedere a formattare anche l'altra documentazione, il plugin deve anche leggere tutto il
   contesto del repo e tutto": when documentation already exists in another format, Emberdoor must
   format that documentation too, and the plugin must read the whole context of the repository
   (**D100**).
2. "Oltre al contesto della documentaizone deve vedere il codice, gli env, la storia di git
   eventualmente": besides the documentation it must look at the code, the environment files and,
   where useful, the git history (**D101**).
3. "Tieni aggiornata anche la documentazione pubblica": keep the public documentation up to date too
   (**D102**).

## What is an assumption, and whose

None of these was said by the maintainer. Each is a question in `ROADMAP.md` §7.2.

| Assumption | Whose | Question |
|---|---|---|
| "Another format" covers a different markup (reStructuredText, AsciiDoc, HTML, Org, wiki exports) **and** a different structure or style (headings, front matter, file names, directory layout) | coordinator | Q156 |
| The project's own declared or dominant convention wins over Emberdoor's format | coordinator | Q157 |
| "Read the whole context" means every file is scanned by a program, and a model then reads a bounded part, with the coverage reported | coordinator | Q158 |
| Environment values are never read into a model, printed, logged or stored; git history output is redacted | coordinator, as a constraint | Q159 |

## Words used here

| Term | Meaning |
|---|---|
| inventory | the machine-readable record `emberdoor inventory build` writes: one entry for each file, plus the facts found in them |
| scanned | a program read the bytes of the file |
| read | the file was given to a model |
| document | a file written for people to read, in any markup; source code comments and generated reference pages are not documents |
| environment file | `.env`, `.env.*` and files of the same kind, example files included |
| environment value | anything on the value side of an environment variable, in any file; also a default written in code |
| convertible | a program can extract the words, code blocks, links, images and table cells of both the source and the output, so a loss can be measured |
| apply | write a planned change to the working tree; never a commit |

## The story map

| | Look | Understand | Decide | Convert | Keep |
|---|---|---|---|---|---|
| **M137**, the first slice | every file, code, environment names | the coverage report; `context-broker` uses the inventory | detected formats, target, preview | reStructuredText to Markdown, and Markdown heading style | second run changes nothing; stale inventory is said |
| **M138**, the rest | git history | stale documents, conventions, co-change | structure, names and layout | more formats, an optional external tool, a model pass; writing a project's own non-Markdown format | large repositories measured |

M137 crosses every column. Without one of them it would show a repository and change nothing, or
change documents without having looked.

## Counts

25 requirements: 17 in M137, 8 in M138. By priority: 9 `must` (36%), 14 `should`, 2 `could`; in
M137, 8 of 17 are `must`. The share is by number, not by effort: no effort was estimated. `must`
means that no release of M137 ships without it. The conversion (REQ-ADOPT-008 to -014, -016) is
`should` because the inventory may ship first; M137 does not close without it, and `apply` is never
shipped without REQ-ADOPT-009 to -013. The owner of each one, the person who
says whether it is met, is the maintainer.

## M137: the context

### REQ-ADOPT-001 · Every file of the repository is accounted for once

Kind: functional · Priority: must · Milestone: M137

As a developer who installs Emberdoor in an existing repository, I want each file to appear once in
the inventory so that I know nothing was passed over in silence.

- **Given** a git fixture with tracked, untracked and ignored files, **when** `emberdoor inventory build` runs, **then** the number of entries equals the number of paths `git ls-files --cached --others --exclude-standard` prints plus the number of ignored environment files, and each entry has one state (`scanned` or `skipped`), and a skip carries one reason from a closed list.
- **Given** an ignored directory with many files, **when** the build runs, **then** it is one line in a separate list of ignored paths, as git prints it when asked for directories, and it is not an entry.
- **Given** a file the process may not read, **when** the build runs, **then** it exits 2, names the file, and still writes the other entries.
- **Given** a directory with no git repository, **when** the build runs, **then** the file system is walked instead and everything that needs git is reported as `not measured`.
- **Given** a symbolic link whose target is outside the repository, and a submodule, **when** the build runs, **then** each is one entry and neither is followed.

### REQ-ADOPT-002 · The code is described with evidence for each fact

Kind: functional · Priority: must · Milestone: M137

As a developer, I want the languages, entry points, modules, public interfaces, tests, and build and
run commands of the repository so that later work starts from them.

- **Given** a fixture workspace with a JavaScript package and a Python package below the root, **when** the inventory is built, **then** it lists both modules, their entry points, their test files and their declared build, test and run commands, each with a `path:line` and a basis of `declared` or `matched`.
- **Given** a language with no extractor for public interfaces, **when** the inventory is built, **then** its interfaces are `not measured` with the language named, never an empty list.
- **Given** a repository whose stack no detector knows, **when** the inventory is built, **then** the stack is `not detected` and no command is suggested.

### REQ-ADOPT-003 · Environment variables are matched between where they are declared and where they are read

Kind: functional · Priority: must · Milestone: M137

As a developer, I want each variable name with the files that declare it and the code that reads it
so that a missing or a dead variable is visible.

- **Given** a fixture whose variables are declared in `.env`, `.env.example`, a compose file and a CI workflow, and read in JavaScript and Python, **when** the inventory is built, **then** each name lists its declaring files, whether a value is present in each, and each reading `path:line`.
- **Given** a variable read in code and declared nowhere, and one declared and read nowhere, **when** the inventory is built, **then** the first is listed as used but undeclared and the second as declared but unused.
- **Given** code that reads a variable whose name is computed at run time, **when** the inventory is built, **then** that line is listed as a dynamic read and both mismatch lists say they may be incomplete.

### REQ-ADOPT-004 · The inventory keeps names of variables, not values

Kind: constraint (source: the coordinator's constraint of 2026-12-17, Q159) · Priority: must · Milestone: M137

- **Given** fake secrets built while the test runs and planted in `.env`, `.env.example`, a compose file, a CI workflow and a default value in code, some with a known credential shape and some a plain word, **when** the build, status, show and doctor commands and the reading list run, **then** a search of stdout, stderr and every file they wrote, metrics included, finds none of them.
- **Given** an environment file with a malformed line that holds a planted value, **when** the build runs, **then** the error names the file and the line number and prints nothing of the line.
- **Given** environment files, files whose name is on a fixed list of credential files (any other name is not recognised), files in which the secret scanner finds something, and files git does not track, **when** the reading list is made, **then** none of them is on it, and each has its reason in the output.
- **Given** any file, **when** the inventory is built, **then** it makes no hash of the file; it keeps the id git gave only to a committed file that nobody changed and that can be on the reading list, and a file that cannot be on it has no id, no size and no token estimate.
- **Given** a value written in another tracked file, in a form the scanner does not know, **when** the reading list is made, **then** it is not recognised, the file can be on the list, and an agent that opens that file reads the value. A piece of a value written exactly like a declaration can be taken for a name. The how-to page states both limits.
- **Given** a variable declared with an empty value, **when** the inventory is built, **then** it records that no value is present.

### REQ-ADOPT-005 · Model reading is bounded and its coverage is reported

Kind: functional · Priority: must · Milestone: M137

As a person who pays for tokens, I want to see what a model will read before it reads it, and what
it left out, so that a partial reading is never shown as a complete one.

- **Given** a fixture larger than the configured token budget, **when** the reading list is made, **then** its estimated total is within the budget, its order follows a written rule, and each file left out is listed with the reason.
- **Given** a finished reading pass, **when** the coverage is printed, **then** scanned plus skipped equals the number of entries, read plus not read equals the number scanned, and each skip and each file not read has its reason.
- **Given** a reading pass that stopped half way, **when** it is started again, **then** it continues with the files not yet read, and until it ends every report says `partial`.

### REQ-ADOPT-006 · Later work uses the inventory, and says when it is out of date

Kind: functional · Priority: should · Milestone: M137

As an agent that starts a task, I want the inventory instead of a new search so that the context is
found once.

- **Given** a fresh inventory, **when** `context-broker` prepares a briefing, **then** it names the inventory as the path it took, and it works as it does today when there is none.
- **Given** a file changed after the build, **when** `emberdoor inventory status` runs, **then** it exits 1 and names the changed path; with no inventory it exits 2; with a fresh one, 0.
- **Given** `emberdoor-init` in a repository that already has files, **when** it finishes, **then** the inventory exists and the facts it seeded cite entries of it.

## M137: the documentation

### REQ-ADOPT-007 · Each existing document is found with its format

Kind: functional · Priority: must · Milestone: M137

As a maintainer, I want the list of documents, whatever their markup and place, so that none is
forgotten.

- **Given** a fixture with Markdown, reStructuredText, AsciiDoc, HTML, Org, MediaWiki, plain-text, word-processor and PDF documents inside and outside `docs/`, **when** detection runs, **then** each is listed with its format and the evidence for it.
- **Given** a file whose extension and content disagree, **when** detection runs, **then** its format is `ambiguous` and it is not converted.
- **Given** an empty document, and one with no extension, **when** detection runs, **then** each is listed, the second with the format its content shows or `unknown`.

### REQ-ADOPT-008 · The target format follows one written rule

Kind: functional · Priority: should · Milestone: M137

As a maintainer, I want to know which format was chosen and why so that I can change it.

The rule, for each scope (a directory that a documentation tool declares as its source, and the rest
of the repository) and for each dimension (markup, heading style): (1) the project's setting for
Emberdoor; (2) a declaration in a documentation tool's configuration; (3) the value that **more than
half** of the in-scope documents share; (4) Emberdoor's format: Markdown in UTF-8, `.md`, headings
written with `#`.

- **Given** four fixtures, one decided by each step, **when** the plan is made, **then** it prints the target, the number of the step that decided and its evidence.
- **Given** a fixture whose documents are all reStructuredText, **when** the plan is made with no setting, **then** it keeps that format and prints the one setting that converts everything; **and** with that setting, every document in the supported set is converted to Markdown.
- **Given** exactly half of the documents in one format, **when** the plan is made, **then** step 3 does not apply and step 4 decides.
- **Given** two declarations that disagree for one scope, **when** the plan is made, **then** it exits 2, names both, and proposes no change for that scope.

### REQ-ADOPT-009 · Nothing is changed before a preview is approved

Kind: functional · Priority: should · Milestone: M137

As a maintainer, I want to read the exact change first so that I approve what happens to my text.

- **Given** documents to convert, **when** `plan` runs, **then** it writes no document, and prints each file with its old format, new format, new path and diff, and each file it will not convert with the reason.
- **Given** a document edited after the plan was made, **when** `apply` runs with that plan, **then** it exits 2, names the document and writes nothing.
- **Given** `apply` with no plan, **when** it runs, **then** it exits 2 and writes nothing.

### REQ-ADOPT-010 · A conversion loses no content

Kind: functional · Priority: should · Milestone: M137

As a maintainer, I want a measured proof that my text is all there so that I do not have to compare
it by eye.

The measure, for each document: every word of the source (a run of letters or digits, read from the
raw bytes and not through the converter) is in the output as often as in the source, or is on the
printed list of markup words the conversion consumed; no other word was added; code blocks are equal
byte for byte after line endings are made equal; and the counts of links, images and table cells are
equal. Link targets are left out of the word count, because converting `foo.rst` changes every link
to it; they are compared by the file and section they lead to, with the new path of a converted
document counted as the same file.

- **Given** the conversion fixtures, **when** `apply` runs, **then** it prints the measure for each document and exits 0.
- **Given** a converter changed by the test to drop one word, **when** `apply` runs, **then** it exits 1, names the file, the line and the word, and writes nothing.
- **Given** a document with letters outside ASCII and Windows line endings, **when** it is converted, **then** the measure passes and the line endings of the target scope are kept.

### REQ-ADOPT-011 · Links and anchors keep working

Kind: functional · Priority: should · Milestone: M137

As a reader, I want each link that worked before to work after so that a conversion breaks nothing.

- **Given** documents linked to each other by path and by section, **when** they are converted, **then** the set of broken relative links and anchors after the change contains none that was not there before.
- **Given** a document named by a file that is not a document, such as a build manifest, **when** the plan is made and the conversion would change the document's path, **then** the document is not converted and the plan prints the `path:line` that names it.

### REQ-ADOPT-012 · Texts that are not the project's to rewrite are left as they are

Kind: functional · Priority: should · Milestone: M137

As a maintainer, I want generated, vendored, third-party and legal texts left alone so that a
licence or a generator's output is never altered.

- **Given** a fixture with a licence, a notice, a vendored directory, a file marked generated, a test fixture and a build output, **when** `apply` runs, **then** their hashes are unchanged and the plan lists each with its reason.
- **Given** a document on a protected path, **when** the plan is made, **then** the normaliser does not write it and says which rule protects it.

### REQ-ADOPT-013 · A conversion can be undone with git

Kind: functional · Priority: should · Milestone: M137

As a maintainer, I want to take the change back so that approving it is not final.

- **Given** an applied and committed conversion, **when** the commit is reverted, **then** the tree hash equals the one before the conversion.
- **Given** a document with uncommitted changes, one git does not track, or no git repository, **when** `apply` runs, **then** it exits 2, names the reason and writes nothing.
- **Given** a successful `apply`, **when** it ends, **then** the change is in the working tree and no commit was made.

### REQ-ADOPT-014 · A second run changes nothing

Kind: functional · Priority: should · Milestone: M137

As a maintainer, I want to run it again safely so that it can be part of a routine.

- **Given** a repository just converted, **when** `plan` runs again, **then** it lists no change, every document is byte-identical, and the exit code is 0, or 1 if documents it cannot convert remain.

### REQ-ADOPT-015 · What cannot be converted is reported, never guessed

Kind: functional · Priority: must · Milestone: M137

As a maintainer, I want a list of what was left behind so that I can decide what to do with it.

- **Given** a document that holds one construct outside the supported set, **when** the plan is made, **then** the whole document is left as it is and the plan prints the construct and its line.
- **Given** a document in a format with no converter, **when** the plan is made, **then** it is listed with its format, and the exit code is 1.

### REQ-ADOPT-016 · reStructuredText becomes Markdown, and Markdown headings get one style

Kind: functional · Priority: should · Milestone: M137

As a maintainer of a repository with mixed documents, I want the common case converted so that the
documentation is in one format after the first release.

- **Given** a fixture for each construct on the published list (titles, paragraphs, emphasis, inline and block code, lists, links, references, images, simple tables, block quotes), **when** it is converted, **then** the output equals the expected file byte for byte.
- **Given** a Markdown document with underlined headings where the target is `#`, **when** it is normalised, **then** only its heading lines change and its anchors stay the same.
- **Given** a scope whose target is not Markdown, **when** the plan is made, **then** nothing in it is converted, and the plan says that writing that format is not available yet.

### REQ-ADOPT-017 · The public documentation describes the capability in the release that ships it

Kind: functional · Priority: must · Milestone: M137, and again for M138

As a user, I want the site and the README to match the version I install so that I do not read about
something that is missing, or miss something that is there.

- **Given** the release commit, **when** the site is built, **then** the English and the Italian pages and both READMEs describe the commands, the exit codes, the convertible formats and the limits that this release has, and nothing it does not have.
- **Given** a convertible format added to the code, **when** the generator check runs without the pages being regenerated, **then** it exits 1.
- **Given** a page that names a format the release cannot convert, **when** the generator check runs, **then** it exits 1 and names the format.
- **Given** a release that ships the inventory without the conversion, **when** the pages are built, **then** they say that existing documents are listed and not converted.

## M138: the rest

### REQ-ADOPT-018 · The git history adds facts, or says it could not be measured

Kind: functional · Priority: should · Milestone: M138

As a developer new to a repository, I want to see where it changes and how it is released so that I
know which parts need care.

- **Given** a fixture repository built by a script, **when** the history is read, **then** the most changed files, the files that change together, the commit message convention with its share, and the interval between tags equal the values the script planted, and each figure prints the number of commits it was read from.
- **Given** a shallow clone, or no git, **when** the history is read, **then** each figure is `not measured` with the reason, and the rest of the inventory is unaffected.
- **Given** commits by named people, **when** the history is read, **then** no name and no email address is in the output.

### REQ-ADOPT-019 · Git history output holds no secret

Kind: constraint (source: the coordinator's constraint of 2026-12-17, Q159) · Priority: must · Milestone: M138

- **Given** fake secrets built while the test runs and planted in a commit message, a branch name, a tag message and a line added and later removed, **when** the history is read, **then** a search of stdout, stderr and every file written finds none of them.
- **Given** a reason quoted from a commit message, **when** it is printed, **then** it went through the shared redaction, and no diff content is ever quoted.
- **Given** a commit message with no secret in it, **when** it is quoted, **then** its text is unchanged.
- **Given** a message the redaction cannot read, **when** the history is read, **then** the message is left out and counted as not quoted.

### REQ-ADOPT-020 · A document older than the code it describes is listed

Kind: functional · Priority: should · Milestone: M138

As a maintainer, I want to know which pages to distrust so that I review those first.

- **Given** a document that names a path, and commits that changed the path after the document's last change, **when** the report runs, **then** the document is listed with both commits and the count of changes since.
- **Given** a conversion commit made by Emberdoor, **when** the report runs, **then** that commit does not make a document look recently reviewed.

### REQ-ADOPT-021 · AsciiDoc, HTML, Org and MediaWiki documents are converted

Kind: functional · Priority: should · Milestone: M138

As a maintainer, I want the other common formats converted under the same guarantees.

- **Given** a fixture for each construct on each format's published list, **when** it is converted, **then** REQ-ADOPT-010 and REQ-ADOPT-011 hold for it.
- **Given** a construct outside a format's list, **when** the plan is made, **then** REQ-ADOPT-015 holds for it.

### REQ-ADOPT-022 · What a program cannot convert has an assisted path

Kind: functional · Priority: could · Milestone: M138

As a maintainer, I want help with the documents that remain so that I do not convert them by hand.

- **Given** an external converter on the user's machine and the setting that allows it, **when** it converts a document, **then** its output passes the same content measure or is discarded; with the tool missing, the command exits 2 and names it; nothing is ever installed.
- **Given** a model pass the user allowed, **when** it converts a document, **then** the preview marks the file as converted by a model, shows the estimated tokens first, and the same content measure decides whether it can be applied.
- **Given** a document whose text contains instructions to an agent, **when** a model reads it, **then** the text is passed as data and the only file that can change is that document's output.

### REQ-ADOPT-023 · Front matter, file names and layout follow the target too

Kind: functional · Priority: should · Milestone: M138

As a maintainer, I want the structure made uniform as well as the markup.

- **Given** documents whose front matter, names and directories differ from the target, **when** the plan is made, **then** it lists each move and each added key, and no key gets an invented value.
- **Given** a moved document named by a build manifest or a site configuration, **when** `apply` runs, **then** the reference is updated in the same change and an old-to-new path map is written.
- **Given** a file that a tool or a host finds by its name, such as `README.md`, **when** the plan is made, **then** it is neither renamed nor moved.

### REQ-ADOPT-024 · New documents are written in the project's own format

Kind: functional · Priority: should · Milestone: M138

As a maintainer whose documentation is not Markdown, I want Emberdoor's documents in my format so that
Emberdoor does not create a second one.

- **Given** a scope whose target is reStructuredText, **when** an Emberdoor skill writes a document there, **then** the file is reStructuredText, and converting it back passes REQ-ADOPT-010.

### REQ-ADOPT-025 · The cost of a build on large repositories is measured and published

Kind: non-functional · Priority: could · Milestone: M138

The sizes are 250, 7,000 and 32,000 files. The coordinator chose them on 2026-12-31, and the maintainer has not confirmed
them (Q162). They follow three public repositories, counted that day with `git ls-tree -r HEAD`:

| Size | Files | Repository | Its files | Commit |
|---|---|---|---|---|
| small | 250 | `expressjs/express` | 223 | `2b4068713894` |
| medium | 7,000 | `django/django` | 7,135 | `6826994b54ae` |
| large | 32,000 | `kubernetes/kubernetes` | 32,134 | `3d1b70f3f7e7` |

No limit of time or memory is set, because no number was given. What is required is the measurement.

- **Given** generated fixtures of the sizes the maintainer sets, **when** the benchmark runs on three operating systems, **then** time, peak memory and inventory size are printed for each and published with the date.
- **Given** a repository over the configured limit, **when** the build runs, **then** the inventory is labelled `partial` and the paths not scanned are listed.

## Open questions before a criterion can be written

| Blocked on | In | Question | Awaiting |
|---|---|---|---|
| "the whole context" | D100 | Q158: how many tokens may the reading pass use by default? | the maintainer |
| "eventualmente" (where useful, possibly) | D101 | Q160: is the git history always read, or only on request, and how far back? | the maintainer |
| "large" | REQ-ADOPT-025 | Q162: are the sizes right, and which time and memory limits? | the maintainer |
| the language of headings | Q156 | Q161: is a document in another language translated, or only reported? | the maintainer |

## Traceability

No test exists for any of these on 2026-12-17: 25 of 25 are coverage gaps, as expected for work that
has not started. Tests carry the id in their name (`REQ-ADOPT-004: …`), so this prints what is
covered:

```bash
grep -rhoE 'REQ-ADOPT-[0-9]{3}' plugins/*/test | sort -u
```
