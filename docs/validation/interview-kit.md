# Interview kit

This kit lets the maintainer run the Track V interviews (V1 and V2) the same way with every person. It is one of the two kits delivered by milestone M87 in [`ROADMAP.md`](../../ROADMAP.md); the other is the [tester kit](./tester-kit.md). Results go to [`results.md`](./results.md). Privacy review: [2026-12-07](./privacy-review-2026-12-07.md).

**Audience:** the maintainer, who runs the interviews (decision D25). **Frozen:** the instrument may change only until the pilot interview is done (see [Kit changelog](#kit-changelog)).

## Rules that apply to every interview

1. Ask about the problem before you mention Emberdoor. Emberdoor appears only in [block 6](#script-30-minutes).
2. Ask about the past, not the future. Ask "when did that last happen", never "would you use".
3. Do not name the pain. The words "ignored rule" and "false done" are yours to code, not to say. Use the neutral prompts in the script.
4. Do not correct, defend or sell. Silence after an answer is part of the method.
5. Record only what the person chose to say. Do not ask for repository names, employer names, code, screenshots or file contents.
6. Keep notes outside this repository. Commit only the counts defined in [`results.md`](./results.md).

## Screener

Run the screener before you book the 30 minutes. Ask the questions in this order. Record only pass or fail. Assign no interaction id to a person who fails.

| # | Question | Pass | Fail |
|---|---|---|---|
| S1 | In a normal week, do you use Claude Code on at least 3 days? | Yes | No, or "I tried it once" |
| S2 | Think of the repository you used it on most in the last 30 days. Does it have automated tests that you can run from a command? | Yes | No tests, or tests nobody runs |
| S3 | Do you use Claude Code on that repository as the person doing the work, not only as a reviewer or an observer? | Yes | No |
| S4 | Have you ever contributed to Emberdoor, or seen its code before today? | No | Yes |

Pass rule: S1, S2 and S3 are "pass" **and** S4 is "pass". Anything else fails.

A person who fails the screener is thanked and not interviewed. A failed screener is not counted anywhere. A person who passes counts toward V1 and V2 only after a completed interview that uses this kit and the [coding sheet](#coding-sheet).

Why S4: V1 to V4 count people who did not write Emberdoor (roadmap §5.13). Colleagues and friends may be interviewed (decision D25) if they pass S1 to S3.

## Consent text

Send this with the booking message, and read it aloud at the start of the call. Do not start taking notes until the person says yes. The kit does not use recording.

> Thank you for your time. I am testing whether a problem I think Claude Code users have is real, before I build more.
>
> **Who I am.** I am [full name], the maintainer of Emberdoor, an individual developer in Italy. I alone am responsible for what I collect. Contact: [email]. Taking part is voluntary; saying no changes nothing between us.
>
> **What I ask.** About 30 minutes of questions about how you used Claude Code in the last 30 days. I ask about things that happened, not opinions about a product. Near the end I show you one sentence and ask what you understand by it.
>
> **What I do not ask.** I do not need your name, employer, repository names, code, file contents or screenshots. Do not share them. If you start to, I will not write them down. You can say "skip" to any question with no reason needed.
>
> **What I keep.** Notes only. I do not record audio or video and use no transcription or AI note-taking tool. The call runs on [tool]; its provider carries the call but gets no notes from me. In an encrypted folder on my own computer, not synced to any cloud, I keep my notes, a one-page coding sheet and a list linking your name and contact to a random id. I show them to no one. I delete all of it, and the messages we exchanged to arrange this call, within 30 days of publishing the study's verdict and at the latest 6 months after today.
>
> **What I publish.** Only totals, such as "6 of 10 people described X", in a public repository. No names; no quotes unless you approve the exact words in writing. With ten participants, someone who knows you took part might guess how your answers were counted; I cannot rule that out.
>
> **Withdrawing.** You can stop at any point, or write to [email] later. Within 14 days I delete your notes, coding sheet, id entry and our messages, correct the published totals, and confirm to you. Earlier totals stay in the repository's history; they contain no names.
>
> Is it fine to continue? Do you agree that I take notes on these terms?

The retention period (30 days after the verdict, at most 6 months) and the 14-day withdrawal response come from the [privacy review](./privacy-review-2026-12-07.md), not from the roadmap. Fill every `[bracket]` before the pilot; see [Before the pilot](#before-the-pilot--maintainer-checklist).

Record the answer as `consent: yes, kit 2026-12-07` or `consent: no` in your notes. On "no", end the call; nothing from it counts.

## Interaction ids

Give each person who passes the screener a **random** id, for example four characters drawn from a random generator, never numbered in the order you meet people. Keep the table that maps ids to people outside the repository, in the encrypted folder named in the consent text. Never publish an id next to a code. Results publish totals only; the roadmap's "anonymised interaction ids" (§5.13.1) are kept in your private notes, not in `results.md`.

## Script (30 minutes)

Total: 30 minutes. Times are a ceiling for each block. If a block ends early, do not fill the time with extra questions.

| Block | Minutes | Purpose |
|---|---|---|
| 1. Opening and consent | 0–3 | Consent, set expectations |
| 2. Context | 3–6 | How they use Claude Code, with no problem implied |
| 3. Rules and instructions | 6–13 | V1 route A: a written rule the agent ignored |
| 4. Finishing work | 13–20 | V1 route B: a "done" with no passing test run |
| 5. Workarounds | 20–24 | What they do about it today (probe only if a problem came up) |
| 6. The sentence | 24–28 | V2: restate the D22 sentence |
| 7. Close | 28–30 | Thanks, withdrawal reminder, referral ask |

### Block 1. Opening and consent (3 minutes)

1. Read the [consent text](#consent-text). Get a clear yes.
2. Say: "There are no right answers. I am interested in what actually happened, including when it went fine."

### Block 2. Context (3 minutes)

Ask:

1. "Tell me about the last time you used Claude Code. What were you doing?"
2. "What does a typical session look like, from when you start to when you stop?"

Do not ask what they dislike. Do not mention rules, tests or "done". Note which of these they bring up on their own, since it feeds the unprompted test.

### Block 3. Rules and instructions (7 minutes)

This block tests the first V1 route. The question must not say that rules get ignored.

Ask:

1. "Do you write any instructions for Claude Code that it should follow in your repository? In what kind of file: CLAUDE.md, a rules file, a skill?" (If yes: continue. If no: go to block 4.)
2. "Tell me about the last time one of those instructions mattered in a session."
3. "What happened?"

Prompts to keep the person talking, in this order, and only these:

- "Can you walk me through it?"
- "What did you do next?"
- "When was that?"

Do not ask "did it ever ignore a rule" or "was it followed". If the person describes, in their own words, an instruction the agent did not follow, write down whether it was within 30 days. If they give no date, ask once: "Roughly when was that, this month or earlier?"

### Block 4. Finishing work (7 minutes)

This block tests the second V1 route. The question must not say that "done" can be wrong.

Ask:

1. "Tell me about the last time Claude Code told you a task was finished."
2. "What did you do when it said that?"
3. "Before you accepted it, what, if anything, had been run?"

Prompts, in this order, and only these:

- "Can you walk me through it?"
- "Then what happened?"
- "When was that?"

Do not ask "did it say done without running the tests". If the person reports a finished-claim with no passing test run, or a result they later found to be broken, write down whether it was within 30 days.

### Block 5. Workarounds (4 minutes)

Ask only if block 3 or 4 produced an incident. Otherwise skip to block 6.

1. "What do you do now, if anything, to avoid that?"
2. "How much time or effort does that take?"
3. "Have you looked for something to help with it?" (Do not name any tool. If the person names one, write it down.)

### Block 6. The sentence (4 minutes)

Do not describe Emberdoor before this block. Show the card below on the screen or read it once. Do not add or explain anything.

> **The D22 sentence (card text, shown cold).**
> Rules applied, not suggested. The rules Claude Code ignores in CLAUDE.md, Emberdoor enforces with deterministic hooks, and no "done" passes without a test run that passes.

This is the wording of decision D22 in [`ROADMAP.md`](../../ROADMAP.md) §7.2. Do not edit it between interviews. If it must change, the V2 inconclusive rule applies (see [thresholds](#pre-registered-thresholds)).

Ask:

1. "In your own words, what does that say a tool does?" Write the answer down as close to verbatim as you can, and do not help.
2. "Who do you think it is for?"
3. "What, if anything, is unclear?"

After the person has answered all three, and not before, you may answer questions. If asked, state the limit plainly: today the secret and protected-path gates cover Write and Edit tool calls, shell writes are not yet judged, and hooks are a seatbelt, not a sandbox. Link: [limits page](https://emberdoor.federicocalo.dev/en/start/limits/).

### Block 7. Close (2 minutes)

1. Remind the person they can withdraw. Repeat how.
2. Ask: "If you know someone who fits, would you pass my contact on to them?" Do not press, and do not ask for names.
3. Ask only if the person has shown interest: "May I send you the install instructions?" This is the route to the [tester kit](./tester-kit.md). Interest is not a V1 or V2 datum.
4. Thank them.

## Coding sheet

Fill the sheet **within one hour after the call**, from your notes, before you read any other interview. Do not change a code after you have seen later interviews, except through the decision rules below. One sheet per interaction id. Keep it outside the repository.

### V1 codes (problem)

V1 counts the pain if the person volunteers, **unprompted**, in the last 30 days, **either** a written rule (CLAUDE.md, a rules file, a skill) the agent ignored, **or** a "done" claimed with no passing test run. This is the wording of the roadmap's V1 row.

| Code | Meaning | Where it can arise |
|---|---|---|
| `V1-RULE` | The person volunteered, unprompted, a written rule (CLAUDE.md, a rules file, a skill) that the agent ignored, with a date in the last 30 days | Block 3, or anywhere else |
| `V1-DONE` | The person volunteered, unprompted, a "done" claimed with no passing test run, with a date in the last 30 days | Block 4, or anywhere else |
| `V1-BOTH` | Both of the above | Any |
| `V1-NONE` | Neither | Any |

A person is a **V1 yes** if the code is `V1-RULE`, `V1-DONE` or `V1-BOTH`. `V1-BOTH` counts once. Record the code, not the story.

### V2 codes (message)

V2 shows the D22 sentence cold at the end of the same conversations. The person restates it. It confirms if the person restates "it enforces my rules" or "it blocks done-without-test" (roadmap V2 row).

| Code | Meaning |
|---|---|
| `V2-RULES` | The restatement says the tool enforces the person's rules |
| `V2-DONE` | The restatement says the tool blocks a "done" without a test run |
| `V2-BOTH` | Both |
| `V2-OTHER` | The restatement is about something else, for example "it is a linter", "it makes Claude better", "it is a security tool" |
| `V2-BLANK` | The person could not restate it, or declined |

A person is a **V2 yes** if the code is `V2-RULES`, `V2-DONE` or `V2-BOTH`.

### Decision rules for ambiguous answers

Apply these rules in order and write down the rule number you used. They exist so that two readings of the same notes give the same code.

**Unprompted (V1).**

1. An incident counts as unprompted only if the person raised it **before** you used any of these words: ignore, ignored, skip, skipped, "done", finished, complete, test, tests. The neutral prompts in blocks 3 and 4 use "finished" in one question; an incident described in answer to that exact question counts. An incident described only after a follow-up that goes beyond the listed prompts does not.
2. If you are unsure whether a prompt led the person, code as `V1-NONE` for that route.
3. An incident the person raises in block 2 or 5, or at any other point before block 6, counts if it meets rule 1.
4. An incident raised only after the D22 sentence was shown (block 6 or later) never counts for V1.

**Last 30 days (V1).**

5. Record "within 30 days: yes/no", not the date. The date the person gives, or the date you can compute from "last week", decides it. If the person mentions health, an employer or a named colleague, do not write it down. "A while ago", "sometimes" and "it happens" with no incident do not count.
6. If the person gives no date after the one allowed follow-up, code `V1-NONE` for that incident.
7. If the incident is more than 30 days before the interview date, it does not count; the code is `V1-NONE` unless another incident qualifies.

**Written rule and ignored (V1-RULE).**

8. "Written rule" means text the person or their team wrote into CLAUDE.md, a rules file or a skill. A verbal instruction typed in a chat message in that session is not a written rule.
9. "Ignored" means the person says the agent did the opposite of, or did not do, what the written rule says. A rule the agent followed badly, or that was unclear, does not count unless the person says the agent did not follow it.
10. A rule that could not load (for example the file was missing) is `V1-NONE` for that incident.

**No passing test run (V1-DONE).**

11. Count the incident if the agent said the work was finished, and the person says no test, build or lint command had passed **before** that claim, or that tests were never run.
12. Do not count an incident where tests ran and passed but the code was still wrong. That is a different problem.
13. Do not count an incident where the repository has no tests (the screener should have excluded it; if it did not, note it and do not count).

**V2 restatement.**

14. Judge the person's first full restatement, from question 1 of block 6. Later answers, after a question from you, do not change the code.
15. `V2-RULES` needs the idea that the tool makes the agent obey instructions or rules, in the person's words. "It reminds Claude of the rules" is `V2-OTHER`, because "suggested" is the thing the sentence rejects.
16. `V2-DONE` needs the idea that completion is refused or blocked without a passing test, in the person's words. "It runs tests" is `V2-OTHER`.
17. A person who reads the sentence aloud again with no change in words is `V2-BLANK`.
18. If you cannot decide between two codes, use the one that is **not** a V2 yes, and write "ambiguous" next to it. Report the number of ambiguous codes in `results.md` as a note, never hidden.

**All codes.**

19. Never recode a finished sheet. If you made a mistake, write a correction line dated and keep the original.
20. If a call is cut short before block 6, V2 is `not asked` and the person does not count toward V2. V1 still counts if block 3 and block 4 were both asked.

### Pre-registered thresholds

Copied verbatim from [`ROADMAP.md`](../../ROADMAP.md) §5.13.1 (Pre-registered thresholds), rows V1 and V2. If this table and the roadmap differ, the roadmap wins and the table is a defect in this kit.

| # | Test | Adapted to D22 | Confirm | Kill | Inconclusive band → action |
|---|---|---|---|---|---|
| V1 | Problem | 10 conversations with distinct weekly Claude Code users on repositories with tests. The pain counts if the person volunteers, **unprompted**, in the last 30 days, **either** a written rule (CLAUDE.md, a rules file, a skill) the agent ignored, **or** a "done" claimed with no passing test run | ≥ 6 of 10 | ≤ 2 of 10 | 3–5: five more conversations; confirm at ≥ 9 of 15, kill at ≤ 4 of 15 |
| V2 | Message | The D22 sentence shown cold at the end of the same conversations; the person restates it | ≥ 7 of 10 restate "it enforces my rules" or "it blocks done-without-test" | ≤ 4 of 10 | 5–6: rewrite the sentence and test it on 5 new people (confirm at ≥ 4 of 5) |

Rules from the same section that bind this kit:

- Thresholds "may be changed only before the first datum of that test is recorded, and only by a revision entry in §11."
- Counting rules: "only distinct people with a recorded interaction count. Friends who 'like the idea' do not count."
- Closure rule: "Each inconclusive band is used **once** per test; a second non-confirm after the extension is read as a **kill**. So V1 at 15 people confirms at ≥ 9, and anything from 5 to 8 is a kill."
- Decision rule: V2 does not block the Track V gate once its retest confirms.

## Before the pilot — maintainer checklist

The [privacy review](./privacy-review-2026-12-07.md) approved the kit with changes. It is a technical review, not legal advice. Do not start the pilot until every item below is done.

**Fill the brackets** in the [consent text](#consent-text): `[full name]`, `[email]`, `[tool]` (the call tool).

**Questions for a lawyer or DPO** (from the review; not engineering judgement):

- Does data-protection law apply to this activity, or does a personal-activity exemption?
- Is consent the right basis?
- What is the statutory deadline for requests? None was verified; 14 days is kit policy.
- Is a formal processing record required?
- Does the call tool or GitHub involve a transfer that needs anything further?

**Open choices, awaiting the maintainer's confirmation:**

- [ ] The exact D22 card sentence in [block 6](#block-6-the-sentence-4-minutes) (wording taken from roadmap §7.2).
- [ ] The operational definition of "unprompted" in [coding rules 1–4](#decision-rules-for-ambiguous-answers) (written by the kit author, not the roadmap).
- [ ] Retention: 30 days after the published verdict, at most 6 months (from the review; the roadmap sets only a 90-day verdict time box).

**Practice from the review:** send the consent text with the booking message; keep one private page of what is held, where, the deletion date and each withdrawal; set a calendar reminder for deletion; never paste notes into an AI or cloud tool.

## Kit changelog

The kit is frozen after the pilot interview. The pilot is one interview, not counted in V1 or V2. Record every change the pilot caused below, with the date, before the first counted interview (M87 exit criterion). After the first counted interview, do not edit the screener, the script, the card or the coding sheet. An interview run without the frozen sheet does not count toward V1 or V2.

| Date | Change | Reason |
|---|---|---|
| 2026-12-07 | Created. | Milestone M87. |
| 2026-12-07 | Applied the [privacy review](./privacy-review-2026-12-07.md): consent text names the controller and a contact; notes only, no recording, no AI tools; retention tied to the verdict; "nothing that identifies you" replaced by an honest totals statement; withdrawal covers every store, 14 days with confirmation; random ids never beside a code and none for failed screeners; third-party names no longer collected; the "where do they live" prompt narrowed; "within 30 days: yes/no" replaces recorded dates. Results: OS table dropped. Tester kit: consent notice added. Issue form: redaction wording. | Privacy review, blockers B1–B4 and should-fix S1–S3. |
