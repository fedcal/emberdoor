# Tester kit

This kit tells a tester what to do and tells the maintainer what to ask, on day 0 and day 14, so that V3 (first success) and V4 (retention) are measured the same way for every installer. It is one of the two kits delivered by milestone M87; the other is the [interview kit](./interview-kit.md). Results go to [`results.md`](./results.md).

**Audience:** external people who install Emberdoor on their own repository, and the maintainer who follows them (decision D25).

## Who qualifies

A tester counts toward V3 and V4 only if all of these are true:

- They use Claude Code at least 3 days in a normal week.
- They install on their own repository, and that repository has tests they can run from a command.
- They did not write Emberdoor.
- They install from the README alone. The maintainer does not help with the install and does not share a screen. If the tester asks for help, the maintainer writes down the question and the step it came from, and answers after the install attempt ends (roadmap V3: "from the README alone").

A person who does not qualify may still install and send feedback. Their run does not count toward V3 or V4.

## Before you start

Send this to the tester before the install, as part of the invitation.

> Taking part is voluntary. I am [full name], [email]. I keep your answers and pasted report on the terms of the [interview kit consent text](./interview-kit.md#consent-text). A GitHub issue is public and tied to your handle; edits stay in its history and are emailed to watchers, so I cannot fully erase it. You may answer by private message instead; it counts the same. To withdraw, write to me: I delete what I hold within 14 days and delete your issue if you ask.

## Install

Follow the **Install** section of the [README](https://github.com/fedcal/emberdoor#install). This kit does not repeat the commands, because they change between releases. The README is the source; a step that is missing from the README is a finding to report, not a step to guess.

Success for V3 is one of these, within 30 minutes of starting the install:

- a gate fires on your repository, or
- `emberdoor doctor` passes.

Start a timer when you open the README. Stop it when one of the two happens, or at 30 minutes.

## What Emberdoor records and what you send

Emberdoor has no telemetry. It writes counts of gate events to a local file on your machine, `.emberdoor/metrics/events.jsonl`. Nothing is transmitted. You choose what to send.

`emberdoor gates report` prints counts per gate and rule ids only. It prints no file path and no command text. The roadmap specifies this behaviour for M87; if your installed version does not have the command yet, say so in the check-in and send nothing in its place. Do not paste the raw `events.jsonl`, which can hold paths and commands.

Before you send anything, read it. Do not send secrets, private code, repository names or employer names.

## Day-0 check-in

The maintainer sends these questions as soon as the tester says the install attempt has ended, or at 30 minutes, whichever comes first. The tester answers in a [tester-feedback issue](https://github.com/fedcal/emberdoor/issues/new?template=tester-feedback.yml) or by message. The questions are fixed.

| # | Question | Feeds |
|---|---|---|
| D0-1 | What is your operating system, your Node.js version (`node --version`) and your Claude Code version (`claude --version`)? | V3 (OS split) |
| D0-2 | Which Emberdoor plugins did you install and enable? | V3 |
| D0-3 | Did you follow only the README? Which step, if any, did you have to leave it for? | V3 ("README alone") |
| D0-4 | How many minutes passed between opening the README and the first of these: a gate firing on your repository, or `emberdoor doctor` passing? Write "did not happen" if neither did within 30 minutes. | V3 |
| D0-5 | Which of the two happened first: a gate fired, or `emberdoor doctor` passed? | V3 |
| D0-6 | If something blocked you, which step was it, and what did the output say? Remove secrets and private paths before you paste. | V3 diagnosis |
| D0-7 | What would you remove or change in the install steps? | V3 diagnosis |

V3 coding, from the roadmap: a tester is a **success** if D0-4 is 30 or less and D0-5 names a gate fire or an `emberdoor doctor` pass. Any failed install on Windows or macOS is recorded as an install failure, which is a kill condition for V3.

## Day-14 check-in

The maintainer sends these questions 14 days after the tester's install, once. The tester can use Emberdoor as they like in between. The maintainer does not remind the tester to use it and does not ask during the 14 days.

| # | Question | Feeds |
|---|---|---|
| D14-1 | Is Emberdoor still enabled on your repository today? (yes / no) | V4 |
| D14-2 | If no: when did you disable it, and why? | V4 diagnosis |
| D14-3 | In a Claude Code session, have the Bash tool run `emberdoor.mjs gates report` (the CLI answers to its file name; see the CLI reference) and paste the output. It shows counts and rule ids only. If the command is not in your installed version, say so. | V4 |
| D14-4 | In the last 14 days, did a gate fire on your real work, as opposed to a test you set up to see it fire? Which gate, in your own words, without code or paths. | V4 |
| D14-5 | Did any gate stop you from doing something you wanted to do? What did you do about it? | V4 diagnosis |
| D14-6 | What would you remove? | V4 diagnosis |

V4 coding, from the roadmap: a tester is **retained** if D14-1 is yes **and** the pasted report in D14-3 shows at least 1 gate fire in real use (confirmed by D14-4). A tester who disabled Emberdoor, or whose report shows no gate fire, is not retained. Count only testers who answered; a tester who does not answer is recorded as "no response" and counts as not retained, never as unknown.

## What the maintainer records

Record in [`results.md`](./results.md) only the counts defined there. Keep the tester's identity, answers and pasted reports outside the repository. Use a random id in your private notes, never in the repository. The consent notice above and the [interview kit consent text](./interview-kit.md#consent-text) apply.

A Track V installer whose run meets the terms of roadmap row E4 also fills an E4 row (decision D25).

## Open items

- The [privacy review](./privacy-review-2026-12-07.md) approved this kit with changes. Fill `[full name]` and `[email]` before sending the notice.
- The `emberdoor gates report` command shipped in release 0.2.10 (`plugins/emberdoor-core/lib/gates-report.mjs`). The review's requirements for it (allow-listed output) must hold before any V4 paste is requested.
