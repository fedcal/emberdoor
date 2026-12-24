# Privacy review of the M87 validation instruments

Reviewer: `privacy-engineer` agent (emberdoor-legal). Date: 2026-12-07. Reviewed: branch `feat/m87-kit` at `6c18c98`.
**Technical review, not legal advice; have a DPO or lawyer confirm anything consequential.**
`[brackets]` are for the maintainer to fill. Line numbers refer to the files at `6c18c98`.

## Blockers (before the pilot)

**B1. No controller, no stable contact.** `docs/validation/interview-kit.md:37-49` never says who is responsible, and withdrawal goes through "the channel you used to book this call" (:47). Purpose and voluntariness are otherwise adequate. Insert after the first paragraph:
> **Who I am.** I am [full name], the maintainer of Emberdoor, an individual developer in Italy. I alone am responsible for what I collect. Contact: [email]. Taking part is voluntary; saying no changes nothing between us.

**B2. Recording, sharing and retention.**
- :35 says "the recording"; :43 says notes only.
- "Not shared with anyone" (:43) is untrue once a call tool, synced notes or an AI note-taker is involved.
- The id-to-person table (:57), coding sheets (:157) and booking messages are undisclosed.
- 12 months is not tied to the purpose: the roadmap time-boxes the verdict at 90 days after M87 (`ROADMAP.md:4774`), and "when the validation track ends" is undefined.

Replace "What I keep":
> **What I keep.** Notes only. I do not record audio or video and use no transcription or AI note-taking tool. The call runs on [tool]; its provider carries the call but gets no notes from me. In an encrypted folder on my own computer, not synced to any cloud, I keep my notes, a one-page coding sheet and a list linking your name and contact to a random id. I show them to no one. I delete all of it, and the messages we exchanged to arrange this call, within 30 days of publishing the study's verdict and at the latest 6 months after today.

**B3. "Nothing that identifies you" overpromises (:45).**
- `results.md:10,47` publishes ids assigned "in the order you meet them" (:57), so anyone who knows the order can read them, and a gap reveals who withdrew.
- A 0-of-10 or 10-of-10 result discloses every participant's code.

Make ids random, never beside a code. Replace "What I publish":
> **What I publish.** Only totals, such as "6 of 10 people described X", in a public repository. No names; no quotes unless you approve the exact words in writing. With ten participants, someone who knows you took part might guess how your answers were counted; I cannot rule that out.

**B4. Withdrawal reach, and testers get no consent text.**
- The withdrawal text covers 2 of 8 stores (notes, live counts). It omits coding sheets, the id table, booking messages, the call tool, the public issue and git history.
- `tester-kit.md:70` applies the terms by reference only, while the default channel is a public issue (:39).
- On 7 days: for one person a missed promise is worse than a longer one, so set 14 days plus a confirmation.

Replace "Withdrawing":
> **Withdrawing.** You can stop at any point, or write to [email] later. Within 14 days I delete your notes, coding sheet, id entry and our messages, correct the published totals, and confirm to you. Earlier totals stay in the repository's history; they contain no names.

Add to `tester-kit.md` before "Install":
> **Before you start.** Taking part is voluntary. I am [name], [email]. I keep your answers and pasted report on the terms above. A GitHub issue is public and tied to your handle; edits stay in its history and are emailed to watchers, so I cannot fully erase it. You may answer by private message instead; it counts the same. To withdraw, write to me: I delete what I hold within 14 days and delete your issue if you ask.

## Should-fix

**S1. `results.md` small cells.** Exact threshold counts cannot be suppressed, so the rules are:
- Publish only what a threshold needs.
- Drop the OS table (:69-75). At n=5, one Windows tester plus a public issue naming their OS identifies their outcome. The "Install failures on Windows or macOS" column is enough.
- Publish per-rule fire totals (:88-92) only when at least 3 testers contributed; otherwise publish one total.
- No cross-tabulation and no quotes in this file.
- Deviations (:96-102) and withdrawal corrections (:27) say "count corrected" with a date, with no id and no reason.

**S2. Minimisation.**
- Block 7 Q2 (:151) collects third-party names. Use: "If you know someone who fits, would you pass my contact on to them?"
- Block 3 Q1 "Where do they live?" (:93) invites paths. Use: "In what kind of file: CLAUDE.md, a rules file, a skill?"
- Failed screeners get ids (:18): assign none.
- Rules 5-7 (:199-201): record "within 30 days: yes/no", not the date.
- Add to rule 5 (:13): "If the person mentions health, an employer or a named colleague, do not write it down."

**S3. Issue form.**
- `.github/ISSUE_TEMPLATE/tester-feedback.yml:57` "keep everything else verbatim" invites user names, home directories and host names inside error text. Use: "The step and the error text. Replace your user name, home directory, host name, repository and organisation names with `<redacted>`."
- Add to the warning (:8): "This issue is public and tied to your GitHub handle; edits stay in its history. To answer privately, write to [email]."

**S4. `emberdoor gates report`, requirements for the implementer.** The log holds more than the M87 exit test names ("file paths and command text", `ROADMAP.md:5054`):
- `file` (`plugins/emberdoor-core/hooks/guard-write.mjs:98-135`)
- `tool`, MCP tool names up to 200 characters, which can name an employer's server (`hooks/connector-gate.mjs:124-134`)
- `reason`, free text (`hooks/guard-bash.mjs:258`)
- `skill` (:262)
- `query` and `agent` (`mcp/server.mjs:163,279`)

Require:
1. Output built from an allow-list (event kind, gate id, count), never by passing fields through.
2. Gate ids checked against the built-in registry; anything else prints as `other`.
3. Only the three `gate_*` kinds.
4. No timestamps, project root, host or user name, including in headers and error messages.
5. A malformed line is skipped without being echoed.
6. The fixture carries every field above plus a gate id containing a path.

## Nice-to-have (outside the documents)

- Send the consent text with the booking message and write `consent: yes, kit 2026-12-07` in the notes.
- Keep one private page recording what is held, why, where, the deletion date, and each withdrawal with what was done.
- Set a calendar reminder for deletion.
- Never paste notes into an AI or cloud tool.

**Questions for a lawyer, not engineering judgement:**
- Does data-protection law apply to this activity, or does a personal-activity exemption?
- Is consent the right basis?
- What is the statutory deadline for requests? None was verified; 14 days is kit policy.
- Is a formal processing record required?
- Does the call tool or GitHub involve a transfer needing anything further?

## Verdict

**Approved with the listed changes.** The instruments are minimal by design and the script is well disciplined. No counted or pilot interview should start before B1-B4 are applied and the brackets are filled; S1-S3 should land before the kit freezes after the pilot; S4 must hold before any V4 paste is requested.
