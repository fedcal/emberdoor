---
name: prepare-board-pack
description: Prepare the pack a board reads before it meets - what happened since the last meeting, the decisions asked, each figure with its source and day, objectives, risks, and who disagrees - in one Markdown file, then check it and name each line that lacks something. Use before a board, partners' or association committee meeting, or to check a pack somebody else wrote. Writes no figure it was not given and sends nothing. Not for a project status report (emberdoor-pmo status-report), for the money model (emberdoor-economics business-plan), or for taking the decision (deliberate-decision).
argument-hint: "<pack.md> [--check]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: business
  emberdoor.io: "registers, decisions and exports of the project -> one board pack in six parts, checked"
license: Apache-2.0
---

# A pack the board can question

`--check` runs step 3 only and writes nothing.

## 1. Start from the form

Copy `${CLAUDE_SKILL_DIR}/templates/board-pack.md` to where the user keeps their packs, and ask for the day of the meeting and of
the one before. The form is this plugin's own. No law or standard on board reporting was read for it: if the user's statutes or
their lawyer ask for more, add it.

## 2. Fill in the six parts

| Part (in Italian) | Each entry carries (in Italian) | Where to look |
|---|---|---|
| Since the last meeting (Dall'ultima riunione) | what was decided, and what happened | the last pack; `node ${CLAUDE_PLUGIN_ROOT}/scripts/review-due.mjs` |
| Decisions asked (Decisioni richieste) | Options (Opzioni), Why (Perché), Expected result (Risultato atteso), Review on (Verifica il), Proposed by (Proposta da) | `.emberdoor/deliberations/`, `docs/adr/` |
| Figures (Cifre) | Source (Fonte), On (Misurata il) | `compute-metrics`, the exports |
| Objectives (Obiettivi) | From (Da), Target (Traguardo), Now (Ora), Due (Entro il), Owner (Responsabile), Source, On | `.emberdoor/registers/key-results` |
| Risks (Rischi) | Response (Risposta), Owner, Review on | the `risk.v1` files, the `assumptions` register |
| Dissent (Dissenso) | Reason (Motivo) | the dissents of each deliberation, word for word |

Above the parts stand Meeting (Riunione) and Last meeting (Riunione precedente).

- Write no figure, name or day the user or a file did not give you. Ask, or leave the `<<...>>` in place: the check names it.
- A figure stands in Figures or Objectives, with its source and day. Anywhere else it is a repetition of one of those.
- Options are separated by `;`. Carrying on as today is one of them.
- When a part has nothing to say, write `- None: ` and why. Never remove the part. Figures cannot be none.
- A number that nobody measured is `Now: not measured yet`, never a guess.
- Ask who disagrees with each decision asked, and keep their words.

## 3. Check

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/board-pack-lint.mjs board/2027-01-20.md
```

`0`: nothing found. `1`: each fault, with file, line and what to do. `2`: no file, one that cannot be read, one with none of the six
parts, or one with a line over 10,000 characters or more than 2,000,000 in all. Correct the pack with the user and run it again until it exits `0`.

| Finding | What to ask |
|---|---|
| `figure-without-source` | Where does this number come from, and of which day is it? |
| `entry-lacks` | Who knows? Ask them, and do not fill it in yourself |
| `one-option` | What happens if the board says no? |
| `day-after-meeting`, `day-not-after-meeting` | Which of the two days is wrong? |
| `source-not-found` | Was the export moved, or never saved? |
| `source-outside` | Can a copy of the file go into the project? The check never looks outside it |

Text wholly in square brackets, such as `[name]`, and words such as TBC or unknown count as no answer.

What the check does not do:

- It does not open the sources, and it does not compare the objectives with the `key-results` register. Compare them yourself.
- It leaves alone a count below ten, a bare number from 1900 to 2100 (read as a year), code, the words of a dissent, the numbers in
  the name of a source, and the number of a page or a meeting in a heading.
- It does not see a figure written in letters. A bare number up to 31 beside a month is read as a day: for "In March 12 customers
  left", write "12 customers left in March 2027".
- A figure with no currency or unit in the text matches the same number in Figures, whatever its currency or unit
  there, except a percentage: 12 does not match 12%.
- It does not read comments, or the settings between two lines of dashes at the top of the file.
- What a decision costs, its options and the result it expects are what the board is asked to weigh: read those yourself.

## 4. The meeting

A person reads the pack, answers for it and sends it. Afterwards each decision taken goes to `decision-steward`, with its expected
result and its day, and opens the first part of the next pack.
