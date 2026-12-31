# XXXX. Search past sessions by meaning through a program the person chooses

<!-- adr.v1: number + title -->

- **Status:** proposed
- **Date:** 2026-12-31
- **Deciders:** maintainer
- **Decision class:** two-way door while it is experimental; the two contracts are one-way once published
- **Supersedes:** —
- **Superseded by:** —
- **Review by:** when labelled questions from real sessions exist, before it stops being experimental

## Context

<!-- adr.v1: context -->

`emberdoor memory recall` compares words: a search for "invoice" does not find "bill" (REQ-SP-038). On 2026-12-31 the
maintainer allowed search by meaning as an optional module, off by default (D172). Two limits come from elsewhere: the kernel takes no
runtime dependency (`fact-0002`), and nothing is downloaded or sent without the person's yes (the coordinator's condition). Comparing meanings needs a model that turns text into numbers. The two sister
plugins use models for English only, and sessions here are partly in Italian.

Not built yet. This page is the design to review first.

## Decision drivers

<!-- adr.v1: drivers[] -->

| # | Driver (source → stimulus → response measure) | 25010 characteristic | Weight |
|---|---|---|---|
| D1 | A cloned project → brings its own settings → programs started by them: 0 | Security | 40 |
| D2 | A hostile or broken answer → is read → text of it shown to the model: 0 characters | Security | 25 |
| D3 | A person who does nothing → installs or updates Emberdoor → packages added and downloads made: 0 | Compatibility | 25 |
| D4 | A person who writes in Italian → chooses the model → changes needed in Emberdoor: 0 | Flexibility | 10 |

## Considered options

<!-- adr.v1: options[] -->

### Option A — A program of the person's own, reached by a declared command

Emberdoor sends the question and the passages on standard input and gets back a list of ids with a score. The model, its
language and its licence are the person's choice.

### Option B — A plugin of ours that ships a library and a model

Ready to use, but it brings a tree of packages and a model of 23 MB or more to download, keep patched and choose for everybody.

### Option C — Keep the search by words

Nothing to build. The question that uses other words still finds nothing.

## Scoring

<!-- adr.v1: options[].score. 1 = poor, 5 = good; weight × score -->

| Option | D1 (40) | D2 (25) | D3 (25) | D4 (10) | Total |
|---|---|---|---|---|---|
| A | 4 | 4 | 5 | 5 | 435 |
| B | 4 | 4 | 2 | 2 | 330 |
| C | 5 | 5 | 5 | 1 | 460 |

C scores highest because it does nothing: it does not give the module that the maintainer allowed. Between the two that
do, A is ahead. The scores are the author's judgement, not a measurement.

## Decision outcome

<!-- adr.v1: decision -->

Option A. The strongest argument against it: few people have such a program, so few will use it.

**Where it is declared.** In the person's own file, the one that holds the switch for the transcripts
(`<Claude folder>/emberdoor/recall.json`), as a list: the absolute path of the program, then its arguments. No file of a project
counts. It is started without a shell, with a short list of environment variables, only by `recall --meaning <words>`, never by a hook.

**So that a project cannot choose what runs.** `["python3", "search.py"]` started in the project would run the project's own
`search.py`. Therefore:

- The working folder is always the person's `<Claude folder>/emberdoor`, never the project.
- The program and every argument that names a file are absolute paths. After links are followed, none may lead into a project: not the one
  being searched, and not any folder that holds a state folder of ours. Otherwise nothing is started, exit 2.
- An argument that is not an absolute path and names something that exists in the working folder is refused too.

**Who may write the declaration.** Only a person, in an editor. The same file is the switch for the transcripts, and today no gate has an
opinion when an agent writes it. Before anything is built, the write gates have to refuse that file to an agent, for every tool that writes
and for the shell, and `recall --on` keeps asking for a terminal. A program that already runs as the person can still write it: the page
has to say so.

**What goes in** (`recall-question.v1`, JSON): the question, the number of results wanted, and the passages, each with an id and
its text. The id is a digest of the text, so the program can keep its own numbers and not compute them again. The passages are the ones
the search by words may read: Emberdoor's records, and the transcripts only if the person switched them on. Recognised secrets are
taken out first. Beyond a stated size the newest are sent, and the answer says how many were left out.

**What comes back** (`recall-scores.v1`, JSON): a list of `{ id, score }`, the score from 0 to 1. Nothing else is allowed.

**Exits.** 0 when the answer was read. 2, never an empty result, when no program is declared, it is missing, it fails, it takes
longer than its time, or its answer does not satisfy the contract. The search by words is still there, by its own command.

**What a hostile answer could do:**

| It tries to | What happens |
|---|---|
| Put instructions in front of the model | No text of the answer is printed: every excerpt comes from our own copy, marked as quoted text. Its error output is not shown either |
| Name a passage that was not sent, or one twice | The whole answer is refused, exit 2 |
| Send an endless answer, or never end | Size and time have a limit; then the program is stopped, exit 2 |
| Hide a session, or push one up | It can. The scores are its own, so the output says which program ordered the list |
| Read files or use the network | It can: it runs with the person's rights. Declaring it is that trust, and the page has to say that the passages reach it |

## Consequences

<!-- adr.v1: consequences.positive / .negative / .risks -->

- **Positive:** no package, model or download in Emberdoor; any language; removing one line switches it off.
- **Negative:** nothing works out of the box, and the quality depends on a program we do not test.
- **Risk:** a program that sends the passages away. Emberdoor cannot see it. Likelihood low, impact high; owner: the person who declares it.

## Fitness function

<!-- adr.v1: fitnessFunction -->

Tests with stand-in programs, no model: a declaration in the project starts nothing; a program, an argument or a link that
leads into a project starts nothing; a file of the project with the name of an argument is not run; an agent cannot write the declaration; each row of the table above that says "refused"
or "stopped" ends with 2 and prints none of the program's text; without a declaration nothing is started. Whether it finds more than words do is a
separate measurement, not made, and no page may claim it before.

## Related

- D59, D74, D172; REQ-SP-030, REQ-SP-035 to -038 in `docs/research/parity/superpowers.md`.
