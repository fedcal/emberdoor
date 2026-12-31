# Business operations: procedures, their owners, and keeping them current

**No practitioner access. Every workflow claim below is capped at confidence: medium.**

Domain brief for M33. Read on 2026-12-31. It follows the nine sections of `emberdoor-research:research-domain`. It describes the field and
recommends nothing. What Emberdoor does with it is in [ADR-0015](../adr/0015-keep-one-place-for-procedures.md).

**A departure from the protocol.** The question set below was completed after the first searches, not before them. It can carry the
view of the sources that were read first.

**Budget.** 10 searches and 22 addresses. Eight addresses gave no text: see section 8.

## 1. Question set

The caller's question: *what do organisations do about process and procedure at the level of the whole organisation (ISO 9001, ISO 22301,
SOP practice, process ownership), so that a register check can be scoped or refused?*

| # | Question | Class | Result |
|---|---|---|---|
| Q1 | Who answers for a process, and for what? | actor | answered |
| Q2 | Who writes a procedure, and who approves it? | actor | answered |
| Q3 | What makes somebody write a procedure at all? | trigger | partially answered |
| Q4 | In which order does a procedure go from need to use to retirement? | sequence | answered |
| Q5 | Who decides that a procedure is out of date? | decision | answered |
| Q6 | What does a procedure contain, and what else is kept beside it? | artifact | partially answered |
| Q7 | Where does a rule make written procedures mandatory? | constraint | one example only |
| Q8 | How often is a procedure reviewed? | deadline | answered |
| Q9 | What happens when somebody does not follow it? | exception | answered for one regulated sector |
| Q10 | What do people in the field call a good procedure? | quality | answered |
| Q11 | How many organisations have plans for a disruption? | money, volume | answered for one country and one kind of disruption |
| Q12 | What do ISO 9001 and ISO 22301 require about procedures? | constraint | dropped: the standards are sold, and nobody here read them |

## 2. Actors

| Role | Where it sits | What it does | Measured on | Claims |
|---|---|---|---|---|
| Process owner | senior, across departments; at CERN inside the service managers' team | answers for one or more processes from end to end; sets measures; decides on changes | the process meeting its goals | C1, C2 |
| Operations manager | general management | sets departmental policies, goals and procedures with others; runs daily work | productivity, goals reached, cost | C3 |
| Subject expert | does the work | writes the procedure, or helps to | not found | C4 |
| Approver | supervisor and, where there is one, quality | reviews and approves | not found | C4, C6 |
| Person who follows it | does the work | needs the current copy at the place of work | not found | C5 |
| Continuity planner | own function or part of another | finds which activities cannot stop, for how long, and tests the plan | not found | C9, C10 |

No cited figure for how many processes one owner holds was found.

## 3. Current workflow

Reconstructed from documents. Every step is `inferred`. No durations were found.

| Step | Actor | Input | Output | Tool today | Rule-driven or habit-driven |
|---|---|---|---|---|---|
| 1. Decide which work needs a procedure | management | list of activities | list of procedures to write | not found | habit; rule-driven where a sector rule names it (C6) |
| 2. Write it | people who do the work | how it is done now | draft | document or worksheet | habit (C4) |
| 3. Have somebody else try it | another person with the training | draft | corrected draft | paper or screen | habit (C4) |
| 4. Approve it | supervisor, quality | draft | dated version | signature | rule-driven for US drug makers (C6), otherwise habit |
| 5. Put it where the work is done | document keeper | approved version | copy at the place of work | paper or electronic | habit (C5) |
| 6. Follow it, and write down any deviation | person at work | procedure | record | form or log | rule-driven for US drug makers (C6), otherwise habit |
| 7. Review it when the work changes, and on a fixed day | named person | procedure, changes | new date, new version or none | calendar | habit; every 1 to 2 years is one agency's example (C7) |
| 8. Withdraw it when nobody works that way | same person | procedure | archived copy | file | habit (C7) |

## 4. Glossary

"Collision" is the number of `.mjs` files under `plugins/` that contain the word, counted on 2026-12-31.

| Term | Definition | Authority | Counter-example | Collision |
|---|---|---|---|---|
| Standard operating procedure (SOP) | written instructions that document a routine or repetitive activity of an organisation (C4) | the organisation; EPA for its own guidance | a policy, which says what must be true and not how | procedure: 2 |
| Process | work with a goal that crosses people or departments, such as order to cash (C1) | the process owner | an operating system process | 458, almost all in the other sense |
| Process owner | the person accountable for one or more processes being carried out as specified and meeting their goals (C2) | the organisation | the person who drew the map | none looked for |
| Playbook, runbook | best practice written ahead of time for a person who must act (C8) | the team on call | a script that acts alone | runbook: 23 |
| Deviation | work that departs from the written procedure (C6) | the sector rule | a change to the procedure, approved before the work | 1 |
| Business continuity plan | how the organisation keeps its activities going during and after a disruption (C9) | the organisation | a plan to restore one system | continuity: 2 |
| Maximum tolerable downtime | the total time an interruption of an activity is accepted (C9) | the person who answers for the activity | the time a repair usually takes | none looked for |
| Recovery time objective (RTO) | the longest a system may be unavailable before the effect is not acceptable (C9) | as above | a promise to customers | none looked for |
| Recovery point objective (RPO) | the point in time, before the disruption, to which data can be recovered (C9) | as above | how often a copy is made | none looked for |
| Withdrawn procedure | one taken out of the current file and archived, because nobody works that way (C7) | the person who keeps the file | a deleted file | none looked for |

## 5. Regulatory frame

| Instrument | Jurisdiction | Section | Obligation | Who is liable | Consequence | Text date |
|---|---|---|---|---|---|---|
| Code of Federal Regulations, title 21 | US | § 211.100(a) | written procedures for production and process control, approved by the units concerned and by quality control | manufacturers of finished pharmaceuticals (title of part 211) | not read | copy at Cornell, undated |
| same | US | § 211.100(b) | procedures are followed and documented when the work is done; a deviation is recorded and justified | same | not read | same |

These rows show how one sector writes the obligation. Whether any rule applies to a user of Emberdoor is a legal question: flagged for review.

ISO 9001 and ISO 22301 are voluntary standards, not law. A certification body reports that ISO 9001:2026 was published on 16 September 2026,
and that organisations certified to the 2015 edition have three years to move (C11). ISO 22301:2019 has an amendment of 2024 (C12).

- **Jurisdictions examined:** US, and there one rule only.
- **Jurisdictions not examined:** IT, EU, GB and all others.

## 6. Quality bar

What the sources call good: short, written by the people who do the work, tried by somebody who did not write it, at hand where the work is
done, dated, and withdrawn when it is no longer true (C4, C5, C7).

What a list of procedures cannot see by itself:

1. **Whether the work is done that way.** "The best written SOPs will fail if they are not followed" (C5).
2. **Whether somebody tried it.** A review date says that a person looked. It does not say that the steps ran.
3. **Whether it is at hand** for the person who needs it, at the moment they need it (C5).
4. **Whether the review was real.** EPA asks that reviewing should not be cumbersome, so that it happens (C7).

## 7. Known failure modes

- **Nobody owned the test.** GitLab, 31 January 2017: the backup procedure was not tested regularly, "because there was no ownership, as a
  result nobody was responsible for testing this procedure" (C13).
  > **This system will fail if** a procedure has no named person **because** nobody notices that it stopped working.
- **It failed in silence.** The same incident: the backup ended with an error, and the messages about it were rejected by the mail server
  (C13).
  > **This system will fail if** a check that could not run looks like a check that passed **because** the only sign of failure was never seen.
- **The text left out the surprising part.** The same incident: a command waited in silence, and neither the runbook nor the official
  document said clearly that it would. An engineer then removed data from the wrong server (C13).
  > **This system will fail if** a procedure says what to type and not what one sees **because** a person under pressure reads silence as a fault.
- **It describes work nobody does any more.** EPA asks for such a procedure to be withdrawn (C7).
  > **This system will fail if** nothing asks on a fixed day whether the procedure is still true **because** an old text looks like a current one.

## 8. Contradictions and unknowns

**Contradictions.** One, about the owner's part in writing. CERN gives the process owner accountability for "process design and documentation"
(C2, S2, 2017). SAP Signavio says that the role "is not about documenting workflows" (C1, S6, undated). Rule applied: the higher tier wins, so
C2 stands. Both agree that the owner answers for the result.

**Unknowns**

| What | How to settle it | Why it is open |
|---|---|---|
| What ISO 9001:2026 and ISO 22301:2019 say about documented information and owners | read the standards | they are sold; iso.org answered 403 |
| Whether ISO 9001:2026 changed anything about process owners | same | the certification body's page does not say |
| How often procedures are really followed | a study of work as it is done | the one study found answered 403 |
| How practitioners in small companies keep procedures | interviews | the two searches for forums gave vendor pages; one engineering article answered 403 |
| Q3: what makes a small company write its first procedure | interviews | no source read says it |

**Dropped:** Q12, for the reason in the first row.

**No text from:** iso.org (403), apqc.org, blog.ansi.org, scholars.houstonmethodist.org and medium.com (403), fda.gov (404), services.bis.gov.in (404). iso.org was tried at two addresses. Three more pages were read and are not cited: Ready.gov,
the 2025 edition of the UK survey, and an undated page of ASPCApro.

## 9. Source register

All read on 2026-12-31. Tier and confidence follow `references/source-ladder.md`. A source with no date is capped at low.

| Claim | Statement | Tier | Source | Published | Confidence |
|---|---|---|---|---|---|
| C1 | A process owner is accountable for one process from end to end and decides which changes go on | S6 | [SAP Signavio](https://www.signavio.com/wiki/bpm/business-process-owner/) | undated | low |
| C2 | A process owner is accountable for processes carried out as specified, for their design and documentation, and defines the measures | S2 | [CERN Service Management](https://services.web.cern.ch/node/23.html) | 2017-01-30 | medium |
| C3 | Operations managers review performance data and establish departmental policies, goals and procedures | S4 | [O*NET 11-1021.00](https://www.onetonline.org/link/summary/11-1021.00) | updated 2026 | medium |
| C4 | An SOP documents a routine activity; people who know the work write it; it helps when somebody else tries the draft | S4 | [EPA QA/G-6](https://www.epa.gov/sites/default/files/2015-06/documents/g6-final.pdf), EPA/600/B-07/001, sections 1.1, 2.1, 2.2 | 2007-04 | medium |
| C5 | SOPs fail if they are not followed, and need to be at hand where the work is done | S4 | same, section 1.2 | 2007-04 | medium |
| C6 | Drug makers need written, approved procedures, follow them, and record and justify deviations | S1 text, read in a copy | [21 CFR 211.100 at Cornell](https://www.law.cornell.edu/cfr/text/21/211.100) | undated | low, until read at ecfr.gov |
| C7 | Review when the work changes and for example every 1 to 2 years; withdraw what nobody follows; name who keeps it current | S4 | EPA QA/G-6, section 2.3 | 2007-04 | medium |
| C8 | Google reports about three times better repair time with a playbook than without | S5, the company about itself | [Site Reliability Engineering, chapter 1](https://sre.google/sre-book/introduction/) | 2017 | low: no method is given |
| C9 | Definitions of continuity plan, maximum tolerable downtime, RTO and RPO | S4 | [NIST SP 800-34 Rev. 1](https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-34r1.pdf), sections 2.2.1 and 3.2.1 | 2010-05 | medium |
| C10 | A professional body has a practice for programme management and one for exercising, assessing and maintaining the plan | S2 | [DRI International](https://drii.org/resources/professionalpractices/EN) | 2023 edition | medium |
| C11 | ISO 9001:2026 was published on 16 September 2026, with three years to move | S6, a company that sells certification | [DNV](https://www.dnv.com/ca/news/2026/ba_new-edition-of-the-quality-management-system-standard-iso-9001-released/) | 2026-09-21 | low: not read at iso.org |
| C12 | ISO 22301:2019 has Amendment 1 of 2024, on climate action | search result only | not opened | 2024-02 | low, `[UNVERIFIED]` |
| C13 | The backup procedure had no owner, was not tested, and failed in silence | S5, the company about itself | [GitLab](https://about.gitlab.com/blog/2017/02/10/postmortem-of-database-outage-of-january-31/) | 2017-02-10 | medium |
| C14 | In the UK 33% of businesses have a continuity plan that covers cyber security: 29% of micro, 44% of small, 73% of medium and 85% of large ones | S4 | [Cyber security breaches survey 2025/2026](https://www.gov.uk/government/statistics/cyber-security-breaches-survey-20252026/cyber-security-breaches-survey-20252026), figure 3.9 | 2026-04-30 | medium: it asks about cyber security only |

EPA QA/G-6 says that it is valid for up to five years from its date. It is used here for how the field speaks, not as a rule in force.

**Searches, by angle**

| # | Angle | Searches | Outcome |
|---|---|---|---|
| 1 | Regulator, standards body | "standard operating procedures guidance preparation EPA QA/G-6 what an SOP must contain review"; "ISO 9001 process approach clause 4.4 processes inputs outputs owner ISO/TC 176 guidance document"; "ISO 9001:2026 published edition replaces ISO 9001:2015 transition period iso.org"; two on ISO 22301 and its amendment | EPA, CFR, NIST; ISO not readable |
| 2 | Professional body | from the ISO 22301 searches | DRI International |
| 3 | Vendor documentation | "process owner responsibilities business process management end-to-end accountability survey challenges" | SAP Signavio, CERN |
| 4 | Recruitment | none: O*NET opened directly | O*NET; no job advertisement was read |
| 5 | Practitioner community | "'SOPs' nobody reads outdated employees don't follow standard operating procedures small business owner forum experience"; "Hacker News OR Server Fault discussion how do you keep runbooks and operational documentation up to date practitioners comments" | dry: vendor pages only |
| 6 | Failure record | "why employees do not follow standard operating procedures outdated SOP study work-as-imagined work-as-done procedural drift" | GitLab, Google; the study answered 403 |
| 7 | Institutional research | "national statistics office businesses with a business continuity plan percentage ONS OR Eurostat OR 'Statistics Canada' survey" | UK survey |

Attempted: 7 of 7. With a source that was read: 6 of 7.
