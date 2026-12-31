---
title: Adapt to a new version of <PLATFORM>
trigger: <PLATFORM> update, new version of <PLATFORM>, upgrade <PLATFORM>, <PLATFORM> changelog
owner: <TEAM-OR-PERSON>
lastVerified: <YYYY-MM-DD>
risk: medium
---

# Adapt to a new version of <PLATFORM>

> Copy to `.emberdoor/runbooks/adapt-to-<platform>.md` and fill in every `<PLACEHOLDER>`. A platform is
> anything the project runs on and does not control: a language runtime, a framework, a provider's API, the
> agent runtime. Nothing here needs a program of Emberdoor: a text editor, git and the project's own tests are enough.

## When to use

- `<PLATFORM>` published a version newer than the one the project was last checked on.
- Something stopped working after `<PLATFORM>` updated itself.

Not for a dependency the project can stay behind on at no cost: write the date to look again and stop.

## Preconditions

1. The project's tests pass on the version it uses now. Keep the output: step 5 compares with it.
2. The address where `<PLATFORM>` publishes its changes is known: `<CHANGELOG-URL>`.
3. The work happens on a branch of its own.

## Steps

### 1. Detect the difference

Write four versions, each with the place it was read from:

| Version | Where it is read |
|---|---|
| pinned | `<FILE>` and its line: the lock file, the CI workflow, the container file |
| installed | the output of `<PLATFORM-COMMAND> --version` on the machine that runs the project |
| last checked | the line of the project that says which version somebody last checked it on, with its date |
| newest | the first version heading of `<CHANGELOG-URL>` |

**Done when:** all four are written, or the missing one says why it could not be read. If they are equal, stop here.

### 2. Read the original entries

Save the changelog as it is published, with its address and today's date. Copy every entry after "last checked"
up to "newest", word for word, one row each, with its version and its line. Do not work from a summary, a blog
post or a model's memory: in the run that this procedure comes from, a summary misread at least nine entries.

Look for a version that is missing between two others, and for a page that stops before "last checked": the
source is then cut, and the record is not whole.

**Done when:** the number of rows equals the number of entries counted in the source, and no version is missing.

### 3. Classify

Read to the end of the interval before you act on anything: a later entry can take back an earlier one. Then give
each row one class.

| Class | Meaning | What the row must also have |
|---|---|---|
| `breaks` | something the project does stops working or works differently | the file it touches |
| `native` | the platform now does what the project had written itself | the file, and the tests run on the native feature |
| `opportunity` | the project could use it | the file it would change |
| `documentation` | only what a page or a comment says changes | the page |
| `not-relevant` | the project has nothing it touches | the reason, in a few words |

Put a pair where the later entry reverses the earlier one side by side; both get the class of the later one. An
entry that looks harmless can break a check: ask of each one which of the project's checks reads what it changes.

**Done when:** no row is without a class, and every class but the last names a file that exists.

### 4. Update

In this order: what `breaks`, then the pins, then data and pages. For a `native` row, run the project's existing
tests against the platform's own feature first. Remove the project's version only if they pass; if not, keep it and
write which test failed.

Find each place that states a version: `git grep -n "<PLATFORM>"`. A sentence about the past, with its date
("measured on 3.0 on 5 January"), stays as it was written. A sentence about the present gets the new version.

**Done when:** every place on that list says the new version, or is a dated statement or a minimum version.

### 5. Prove it

Run the tests of precondition 1 on the new version. Then write, for each statement the update added, its version,
its date and one of three bases:

- **run**: the command and its output;
- **read**: the address of the page;
- **not verified**: what would settle it.

Change the "last checked" line last, with the date.

**Done when:** the tests pass, and no statement is without a basis. "Run" with no output does not count.

## Gates

- Step 2: do not classify a record that is not whole.
- Step 4: do not remove the project's own version of anything before its tests pass on the native one.

## Rollback

Put the pin back and revert the branch. If the platform updates itself and cannot be held back, there is no
rollback: fix what `breaks` first and leave the rest for later.

## Known traps

| Symptom | Fix |
|---|---|
| An entry was acted on and the next version took it back | Read the whole interval first (step 3) |
| A check that worked on the old version cannot be repeated on the new one | Say so beside the statement; it is then "not verified", not "run" |
| A check still passes, but because the platform now gives it an empty answer | Run each check once on something that must fail |

## Definition of done

The record, the classes and the statements are committed or linked from the pull request, and the "last checked"
line names the new version and the day.

## Changelog

- <YYYY-MM-DD> - Copied from the template of `emberdoor-core`.
