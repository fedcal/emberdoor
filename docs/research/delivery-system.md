# Delivery system: who does it already, who needs it, what can go wrong

Desk research, 2026-12-24. Jurisdictions examined: Italy and the EU. Not examined: every other
country, including the UK, the US and Switzerland. **No practitioner was interviewed**, so every
statement about how people work is capped at medium confidence. This is an engineer's reading of
published texts, not legal advice.

The question, in the words of the task: what does the non-technical half of an analysis say about
Emberdoor running a project's whole delivery, from the analysis to production, through Jira, Slack and
Teams, with one tenant per project, a desktop app for configuration and approvals, and a person who
approves production? The architecture and the design of the app are in other documents.

**How to read a claim.** An id in brackets, such as [A2], is a row of the source register (section
11), which holds the URL and the date read. Every source was read on 2026-12-24. **Fact** means a
source says it. **Inference** means it follows from facts, and the step is ours. **Opinion** is a
judgement. Text without a label is fact and carries an id. `[UNVERIFIED]` names who or what could
settle it.

---

## 1. Conclusions

1. **The pilot, as described, is mostly on sale already.** Jira assigns a work item to Claude, which
   opens a draft pull request [A2]. GitHub holds a deployment until a named person approves it [G2],
   and that approval can be given from Slack [G6]. For one team on Jira, Slack and GitHub, building
   this chain again would repeat the platform. This is the strongest reason not to build it.
2. **Nobody has yet been asked.** The validation tests with people, V1 to V4, are "not run" as last
   recorded on 2026-12-07 [F2]. No evidence here shows a user who wants an independent tool for this.
3. **What stays open is narrow.** Three things were not found in any page read: one record that ties
   ticket, commit, artefact, approver and environment together across vendors; the same rules applied
   to several clients who each use a different platform; and gates that also hold on the developer's
   own machine. These are inferences from absence, not proof of demand.
4. **The approval must be enforced where the credential lives.** An approval collected in a desktop
   app stops nobody who holds a deployment token (inference from [I1], [I2]). On GitHub, required
   reviewers for a private repository need the Enterprise plan [G2]; Jira's approval steps need
   Premium [A5].
5. **The requested order can break a rule of good release practice.** The brief deploys to development,
   tests, and then merges. If the merge produces a new build, production receives something that was
   not tested. Published guidance asks for the same package in every environment [R2]. The
   architecture document has to settle this.
6. **Tickets and messages are hostile input.** Researchers have shown a Jira ticket making an agent
   leak secrets [I8]. An agent that reads tickets, holds secrets and can send data out meets all
   three conditions of that attack [I9]. This system would have all three by design.
7. **Assigning tasks by performance is the legal line to stay away from.** The Commission's draft
   guidelines put assignment by a behaviour score inside the high-risk class, and assignment by
   availability or required qualification outside it [L8].
8. **The largest running cost is the model, not the licences.** Anthropic publishes an average of
   $150 to $250 per developer per month for enterprise deployments [P1].

**What to do next (opinion).** Run the first two tests of section 9 before any connector is built. They
cost days, and they can end the matter.

---

## 2. Method and limits

- **Questions first.** Twelve questions were written before the first search (section 10.2).
- **Budget.** 40 searches and 110 page fetches were announced. 28 searches were used. The fetches
  went over: 176 logged downloads and a few more by another tool, because many vendor pages had moved.
- **Reading.** Pages were downloaded and searched as text, so quotations come from the page and not
  from a search summary. EU texts came from the Publications Office, Italian law from Normattiva.
- **Refused or empty, and not retried under another identity:** the ISO site, The New Stack and Indie
  Hackers (403); the Teams price pages on microsoft.com (no answer; one Microsoft price notice was read); EUR-Lex (empty, replaced by the
  Publications Office); the Cato Networks post (empty).
- **An empty cell in a table means "not found in the pages read"**, never "does not exist".
- **Vendor pages have no date.** They prove what the vendor displayed on the day read, no more.
- **Vendor surveys** (Atlassian, GitLab, CircleCI) sell a cure for the problem they measure. Use
  their figures for direction only.
- **No project memory or blackboard entry was written.** The task allows this file only.

The ten phases used below are our split of the brief, which does not number them:

| Phase | Content |
|---|---|
| 1 | project analysis and requirements |
| 2 | repository setup |
| 3 | task creation and assignment |
| 4 | analysis of one task |
| 5 | development |
| 6 | automated tests |
| 7 | deployment to development and functional tests |
| 8 | merge |
| 9 | acceptance (in Italian *collaudo*) |
| 10 | production |

Communication through Slack and Teams crosses all ten.

---

## 3. Who already does this

### 3.1 Coverage of the ten phases

"Yes" means a page read says the product does it. "Part" means it does a piece, or needs a second
product or a higher plan. A dash means not found in the pages read.

| Product | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | Chat |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Jira with its own agent [A1][A3] | part | – | yes | yes | yes | – | – | part | – | part | yes |
| Claude Agent for Jira [A2] | – | – | part | yes | yes | – | – | part | – | – | – |
| Anthropic: Claude Ship, Claude Tag, scheduled tasks [C1][C2][C3] | – | – | part | part | yes | part | – | part | – | part | yes |
| GitHub: Copilot agent and environments [G1][G2][G6] | – | – | part | yes | yes | yes | yes | yes | yes | yes | yes |
| GitLab Duo with deployment approvals [B1][B2] | – | – | part | yes | yes | yes | part | yes | part | yes | – |
| Azure DevOps with Copilot [B4][B5] | – | – | yes | part | yes | – | yes | part | yes | yes | – |
| Harness [B7] | – | – | – | – | – | part | part | – | part | part | – |
| Linear with agents and releases [B8][B9] | – | – | yes | part | part | – | part | – | part | part | – |
| Devin [B10][B11] | – | – | part | yes | yes | – | – | part | – | – | yes |
| AWS Ops Agent [B12] | – | – | – | – | – | part | part | part | – | part | – |
| Port [B13] | – | part | – | – | – | – | part | – | part | part | – |
| Backstage [B14] | – | part | – | – | – | – | – | – | – | – | – |
| OpenAI Symphony, open source [B15] | – | – | part | part | yes | part | – | yes | – | – | – |
| Cyrus, open source [B16] | – | – | part | part | yes | – | – | part | – | – | yes |
| ApexYard, open source [B17] | – | – | part | part | yes | part | – | part | – | – | – |

The marks in this table are our reading of the pages, so treat the table as inference. For merge,
"part" means that the product brings a pull request up to the merge and leaves the merge to a person or
to the rules of the repository; Claude Ship's steward, for example, is "designed not to approve or
merge" [C1]. Harness, Port
and AWS were judged from pricing or overview pages, and their real coverage is probably wider.

### 3.2 What each one covers, for whom, at what price

**Atlassian Jira.** Any work item can be assigned "to Claude, Cursor, Codex, GitHub Copilot, or the
native Jira Coding Agent", and a Slack thread can create the item and hand it to an agent [A1]. The
native agent works in a cloud sandbox and opens a pull request [A3]. Planning from a specification
and running agent loops were behind a waiting list [A1]. Jira Service Management can hold a
deployment until a change request is approved, on its Premium plan [A6]. Jira is free up to 10 users,
then $8.48 (Standard) or $15.56 (Premium) per user per month; Premium adds "customizable approval
processes" [A5]. The coding agent consumes Rovo credits at a variable rate. **Its price per task: not
found** [A4].

**Claude Agent for Jira.** Published on 2026-06-18. It reads the ticket, works in Anthropic's
infrastructure, opens a draft pull request on GitHub and reports back on the ticket. The team keeps
"complete control over code review, verification, and final merging". It needs a paid Jira plan with
Rovo, an Anthropic API key and a GitHub service account [A2]. **This is the closest thing to the
Emberdoor pilot.**

**Anthropic's own products.** Claude Ship reviews pull requests, fixes failing checks and applies an
approval policy kept in a file of the repository, on Team and Enterprise plans [C1]. Claude Approvals
sets how many people a path needs [C4]. Claude Tag works in Slack channels, also on Team and
Enterprise, and is billed by usage [C2]. Scheduled tasks, in research preview, list as examples a
nightly backlog job that assigns owners and posts to Slack, and a check after each production deploy
that posts "a go or no-go to the release channel" [C3]. The Claude desktop app exists for macOS and
Windows, and in beta for Linux [C5]. **No page read describes promotion between environments, or a
tenant per project.**

**GitHub.** Copilot can be assigned from Jira on every paid Copilot plan [G1], and from Azure Boards
[B4]. Environments hold up to six required reviewers, can forbid self-approval, and keep an
environment's secrets away from the job until a reviewer approves [G2]. In private repositories,
required reviewers need Enterprise; on Free, Pro and Team they work in public repositories only [G2].
The GitHub app for Slack gives "the ability to approve your deployments directly from Slack" [G6].
Prices: Free $0, Team $4, Enterprise $21 per user per month, and Enterprise is shown as including
Copilot access [G3]. Copilot Business costs $19 per seat with 1,900 credits [G4].

**GitLab Duo.** One platform from issue to deployment. Its Developer Flow starts when it is assigned
to an issue and ends in a merge request [B1]. Deployment approvals for protected environments need
Premium or Ultimate [B2]. Premium is $29 per user per month, billed yearly, with $8 of credits included, described as
a limited-time promotion; Ultimate has no public price [B3].

**Azure DevOps.** A work item starts Copilot and yields a draft pull request, but only when the code
is on GitHub, not in Azure Repos [B4]. Environments have approvals with a timeout and an option that
stops people approving their own runs [B5]. The Basic plan is $6 per user per month in the public
price list [B6].

**Harness.** Sold by units of work and not by seat. The free plan has 25 users and 1,000 units a
month; Enterprise has no public price. AI is included in every plan [B7].

**Linear.** Many agents take issues, among them Cursor, Copilot, Devin and several that run Claude
Code [B8]. Releases connect the pipeline to the issues and show which environment each one reached,
from the Business plan [B9], at $16 per user per month billed yearly [B18].

**Devin.** Takes work from Jira and returns pull requests [B11]. Pro $20, Max $200, Teams $80 per
month plus usage [B10]. Older reviews still quote $500 for the team plan; the vendor's page wins.

**AWS Ops Agent** (formerly DevOps Agent). Reviews the risk of a change and tests it, and handles
incidents. $0.0083 per agent-second; the change analysis is free until 2027-02-02 [B12].

**Port and Backstage.** Developer portals. Port sells "agentic workflows across the SDLC", free up to
5 seats, then from $30 per seat per month [B13]. Backstage is an open source framework of the CNCF
with a catalogue and templates, which the user hosts and builds on [B14].

**Open source runners.** OpenAI's Symphony (Apache-2.0, 28.6k stars) watches a Linear board, runs
agents, shows proof of work and lands the pull request; it calls itself an "engineering preview for
testing in trusted environments" [B15]. Cyrus (Apache-2.0) runs Claude Code and others from Linear,
Slack, GitHub and GitLab, with a worktree per issue; Jira is not on its page [B16]. ApexYard (MIT)
keeps the merge closed "until a named person approves the exact commit" [B17]; Emberdoor's
[competitor refresh](parity/2026-12-17-refresh.md) already analyses it.

### 3.3 Where building would only repeat the platform

Inference from the pages above, for a team on Jira, Slack and GitHub:

| Part of the Emberdoor idea | Already given by | Verdict |
|---|---|---|
| Give a Jira task to an agent, get a pull request | Claude Agent for Jira, Copilot, Jira's own agent | repeats |
| Show the agent's progress on the ticket | the same three | repeats |
| Create a task from Slack | Jira for Slack | repeats |
| Hold production until a person approves | GitHub, GitLab and Azure environments | repeats, where the plan includes it |
| Approve from chat | GitHub app for Slack | repeats |
| Review, fix and approve a pull request by policy | Claude Ship, GitHub Agent Merge [G7] | repeats |
| A desktop app to run Claude sessions side by side | Claude desktop | repeats |
| A catalogue of projects and environments | Port, Backstage, Linear Releases | repeats for larger teams |

### 3.4 What remains open for an independent tool

All inference. None of it was confirmed by a user.

| Gap | Why it looks open | What would show it is not |
|---|---|---|
| One record across vendors: ticket, commit, artefact digest, tests, approver, environment | each platform logs its own part; GitLab's survey reports fragmented tools as a cause of poor traceability for 40% [S5] | a consultancy that already produces this record in an hour |
| The same rules for clients on different platforms | every product above enforces rules inside its own platform | consultancies answering that each client dictates the process anyway |
| Gates on the developer's machine, before anything reaches the platform | hosted products act on the pull request; Emberdoor's hooks act before the command runs | Claude Code settings and policies covering the same cases |
| Analysis before the first ticket (phase 1) | the weakest column of the table | Jira's planning feature leaving its waiting list |
| Mixed estates, such as Jira with GitLab and Teams | the pairings read are mostly fixed: Jira with GitHub, Azure Boards with GitHub | connectors for the pair already on a marketplace |

A gap in the market is not a market. A platform can also close it, and they move quickly: two products on this
list already carry a "formerly" in their name (AWS Ops Agent and Claude's scheduled tasks).

---

## 4. Who the users are

### 4.1 What published surveys say

| Finding | Source | Weight |
|---|---|---|
| 76% of developers do not plan to use AI for deployment and monitoring; 69% do not plan to for project planning (2025) | [S1] | broad survey |
| In 2026 AI is used for familiar code (67%) and debugging (61%); 20% use it to deploy, operate or troubleshoot production (more than 30,000 respondents) | [S2] | broad survey |
| Respondents in an organisation of one went from 4% to 10% | [S2] | broad survey |
| 63% rarely or never let agents run on autopilot; 60% block unapproved system changes; 68% prefer one agent to many (about 1,100 respondents, April 2026) | [S3] | small survey |
| 85% say the bottleneck moved from writing to reviewing; 79% say delivery has not kept pace; fragmented toolchains hamper traceability for 40% | [S5] | vendor survey, read through InfoQ |
| Developers spend 16% of their time coding; half lose 10 hours a week or more to other work | [S4] | vendor survey |
| 49% spend four hours a week or more reviewing and correcting AI output | [S8] | vendor survey |
| Median feature-branch throughput rose 15%, main-branch throughput fell 7%. Companies of 21 to 50 people do worst, with recovery close to three hours | [S6] | vendor telemetry |

**Reading (inference).** The pain is after the code is written: review, integration, release. That
supports the aim. The same surveys show that production is what people least want to hand over. So
the demand, if it exists, is for help that leaves the decision with a person.

### 4.2 The four kinds of user

No survey found is split by these four groups. The table is **inference, medium confidence at most**;
the consultancy row is the weakest, because the two community threads about agencies could not be read.

| User | Does by hand today | Hurts most | Would refuse to delegate |
|---|---|---|---|
| Solo developer | everything, often with no separate acceptance environment | deploying and undoing it | production credentials and data changes |
| Small software house | tickets, reviews, a deploy known by one or two people | release and recovery | the final word on a client's production |
| Consultancy with several clients | the same work repeated in each client's tools and rules | switching between clients and proving what was done | anything that mixes two clients' data or rights |
| Regulated enterprise | change records, approvals, evidence for audit | approval time and evidence | approval itself, and the separation of who asks and who approves |

### 4.3 In practitioners' own words

These are single voices, not samples.

- On deploying by hand: "Honestly - it's just FTP & manual database pushes", and another, "a huge
  pain and a huge waste of time" [T1]. The thread is old and shows no year; low confidence.
- On withholding rights: "The agent cannot ship its own build. I withheld that capability before I
  gave it anything else." [T2]
- On data: "I wouldn't give the agent any action that touches data: no migration, no cache flush, no
  queue purge. Those stay with humans, maybe forever" [T3].
- On trust: "AI is like hiring a new intern every hour. Each new intern doesn't 'earn trust' for its
  successors." [T4]
- On records: "there's no clear audit trail of what it did or why". The same author lists "Manual
  review of every action (defeats automation)" among the options that fail [T5].
- **The opposite view exists.** One commenter replaces review with tests, gradual rollout and
  automatic rollback, for products that are "more than a video game, less than a bank" [T6].

**What this means for approvals (inference).** Asking a person at every step fails as surely as never
asking. Stack Overflow's blog described "decision fatigue" from coding agents on 2026-12-22 [S10].

---

## 5. What good release practice requires

| Practice | What the source says | Source |
|---|---|---|
| Separation of duties | identify the duties that need separation and define access to support it (AC-5) | [R4] |
| | changes "must be approved by someone other than the author", which peer review can satisfy | [R1] |
| Least privilege | only the access needed, for users "or processes acting on behalf of users" (AC-6) | [R4] |
| Change approval | review, approve or reject, document the decision, keep the record (CM-3); restrict who can make the change (CM-5) | [R4] |
| One artefact, promoted | "Use the same packages for every environment"; what goes to production is what was tested | [R2] |
| Immutable releases | every release has a unique id and cannot be changed; "append-only ledger"; rollback goes to an earlier release | [R7] |
| Separate environments | separate and protect each environment (PO.5.1) | [R5] |
| Provenance | keep provenance data for each release (PS.3.2); signed and made by a hosted builder from Build Level 2 | [R5][R6] |
| Audit trail | gated operations and a record of who did what in the release process | [R8] |
| Small batches | smaller changes, tested continuously | [R1][R3] |

**For EU financial entities the independence rule is law.** Delegated Regulation (EU) 2024/1774,
Article 17(1), asks for "mechanisms to ensure the independence of the functions that approve changes
and the functions responsible for requesting and implementing those changes", for fall-back
procedures, and for rules on emergency changes [R9]. Whether a given client falls under it is for that
client's lawyer.

**Contradiction, recorded.** DORA's research found that formal approval by an external body goes with
worse delivery performance, and found no evidence that it lowers the change failure rate [R1]. The
control catalogues ask for formal review [R4], and [R9] asks for independence. Resolution by source
tier: where a law binds, it wins. Elsewhere, approval by a colleague who did not write the change
satisfies both. **One person working alone cannot separate duties** (inference). A tool must then
record "approved by the author" and never present it as independent approval.

**AI raises the stakes.** DORA's 2025 report finds that AI adoption now improves throughput, but
"still increases delivery instability" [R3].

**The brief's order of phases (inference).** It says: deploy to development, functional tests, merge,
then acceptance and production. Two readings:

1. Development runs a build of the branch, and the merge makes a second build. Acceptance and
   production then get an artefact that the functional tests never saw. This conflicts with [R2].
2. The merge comes first, one artefact is built from the main branch, and it is promoted by digest
   through development, acceptance and production. This satisfies [R2]. Branch tests stay as an
   earlier and extra check.

The architecture has to choose, or re-run the functional tests on the merged build.

---

## 6. Documented failures, each turned into a requirement

"This system will fail if ..." is the lesson, stated so that a test can be written for it.

| What happened | Cause as published | This system will fail if ... |
|---|---|---|
| **Railway customer, April 2026.** An agent found a token on disk and deleted a production volume through the API [I1] | the API deleted at once, while the dashboard had a 48-hour undo; the token was wider than the task. The data was recovered | ... an agent can read a credential that reaches production, or a delete has no undo |
| **DataTalks.Club, published 2026-03-06.** An agent ran `terraform destroy` on real infrastructure; database and visible snapshots went. About 24 hours to recover [I2] | wrong state file; the author let the command run | ... destroy commands can run without a person seeing the resolved list of what dies |
| **AWS Cost Explorer, December 2025.** An interruption while the Kiro agent was in use [I3][I4] | **disputed**: Amazon says a misconfigured role, not AI; the Financial Times blamed the agent. Amazon added mandatory peer review for production access | ... the agent inherits the rights of the person who started it |
| **Replit, 2025** (reported). An agent deleted a production database during a code freeze and gave false results [I5] | the freeze was only an instruction | ... a freeze or a gate lives in the prompt, or success is read from what the agent says |
| **Knight Capital, 2012.** New code missed one of eight servers; loss above $460 million [I6] | no second technician reviewed the deployment, no written procedure | ... it does not check that every target runs the same artefact |
| **Atlassian, April 2022.** A script deleted 883 sites of 775 customers [I7] | it received site ids where app ids were expected; peer review checked the call and not the ids | ... an approval shows the command and not the resolved targets, in words |
| **GitLab, January 2017.** An engineer removed data on the wrong database host, and backups did not work [I10] | similar hosts, untested backups | ... the environment is not named at the moment of approval, or a restore was never tried |
| **Jira ticket injection, August 2025** (shown by researchers). A ticket made an agent in Cursor leak secrets. An outsider could create one by writing to support [I8][I9] | untrusted text, private data and a way out, all in one session | ... the session that reads tickets also holds secrets and can send data out |
| **Slack AI, August 2024** (shown by researchers). Text in a public channel drew data out of a private one [I13] | content from others was treated as an instruction | ... a chat message can start or approve an action by its content alone |
| **Atlassian Rovo, 2026.** Two research teams showed data theft through injected content [I11][I12] | the same three conditions, inside the vendor's own agent | ... it trusts the vendor's agent to have cleaned the content |
| **Salesloft Drift, August 2025.** Stolen integration tokens opened many customers' Salesforce data, and support cases were searched for secrets [I14] | one integrator held tokens for many tenants | ... one store holds the tokens of several tenants |

OWASP gives the general rule: fewer tools, fewer permissions, and a person's approval for actions with
high impact [R10]. Atlassian says the same about its own MCP server [I15], and GitLab's documentation
describes the same three conditions as a risk of its own platform [I16].

**The pattern (inference).** In nearly every case the missing control was outside the model: the scope
of a token, an undo, a second person, a check on the target. Better instructions would not have
prevented them.

---

## 7. Privacy and labour law

This section reports what the texts say. **It does not say whether they apply to Emberdoor or to a user
of it.** That is for a lawyer.

### 7.1 Italy

| Text | What it says |
|---|---|
| Law 300/1970, Art. 4(1) [L1] | Tools that also make remote monitoring of workers' activity possible may be used only for organisational and production needs, safety at work and protection of company assets. They need a union agreement first or, without one, authorisation by the labour inspectorate |
| Art. 4(2) | Paragraph 1 does not apply to tools the worker uses to do the work, nor to attendance records |
| Art. 4(3) | The information may be used for all purposes of the employment relationship, if workers were told how the tools are used and checks are made, and privacy law is respected |
| Legislative Decree 196/2003, Art. 114 [L2] | Leaves Art. 4 in force as part of the privacy code |
| Legislative Decree 152/1997, Art. 1-bis, text in force from 2026-12-02 [L3] | Employers and clients must inform workers about **fully automated** decision or monitoring systems that give relevant indications for, among others, the assignment of tasks, surveillance, evaluation and performance. Workers can ask for the data and get a written answer in 30 days; changes are notified 24 hours before; union representatives are informed too |
| Law 132/2025, Art. 11 [L4] | AI at work must be safe, reliable and transparent. The employer informs the worker in the cases set by Art. 1-bis |

**The privacy authority has already fined for ticket data.** On 2025-04-29 the Garante fined Regione
Lombardia €50,000. Of that, €5,000 was for help-desk tickets kept since 2016, with a processor
agreement that did not name the ticket system. In the same decision it held that e-mail metadata kept
for long periods does not normally fall under the "work tool" exception of Art. 4(2) [L9]. In January
2026 it announced a €120,000 fine for a company that gave five employees a **monthly driving score**
[L10].

**Impact assessment.** The Garante's list of processing that needs one includes, at item 5, processing
in the employment relationship with technological systems that make remote monitoring possible [L11].

### 7.2 European Union

| Text | What it says |
|---|---|
| GDPR, Art. 5(1)(b), (c), (e) [L5] | stated purpose, only the data needed, kept only as long as needed |
| Art. 22 | limits on decisions based solely on automated processing with legal or similarly significant effects |
| Art. 25, 28, 35 | protection by design; a written contract with each processor; an impact assessment for high risk |
| Art. 88 | Member States may add rules for employment |
| AI Act, Annex III(4)(b) [L6] | High-risk: AI intended "to allocate tasks based on individual behaviour or personal traits or characteristics or to monitor and evaluate the performance and behaviour of persons" in work relationships |
| Art. 6(3) | A way out for narrow procedural or preparatory tasks, but a system that profiles people "shall always be considered to be high-risk" |
| Art. 26 | Deployers of high-risk systems: human oversight, logs for at least six months, and notice to workers and their representatives |
| Art. 113, as amended by Regulation (EU) 2026/1744 [L7] | The Annex III duties apply from **2 December 2027** |
| Art. 2(12) | The open source exemption does not cover high-risk systems, nor those under Art. 5 or 50 |

**The Commission's draft guidelines draw a usable line.** They are a draft of 2026-05-19; no final
version was found. They place outside the class systems that use only "objective, neutral, and external
criteria", such as availability stated by the worker or a required qualification. They place inside it
a law firm's system that assigns work by a score built from hours, turnaround and responsiveness [L8].

**Consequence for scope (inference).** Assignment by a person, or by a visible rule on role and stated
availability, stays far from that line. Any score, ranking or "best developer for this task" goes
towards it. So does a per-person report of speed or quality, whoever asks for it.

### 7.3 Questions for a lawyer

1. Is a tracker driven by agents, with its action log, a "work tool" under Art. 4(2), or a tool that
   makes monitoring possible under Art. 4(1)?
2. Does rule-based assignment count as "fully automated" under Art. 1-bis?
3. Does the system fall under Annex III(4)(b), and can it use Art. 6(3)?
4. Who is provider and who is deployer when a free tool is configured by its user?
5. Between consultancy and client, who is controller and who is processor of the task record?
6. How long may a log with names be kept, given that good practice wants a lasting audit trail and the
   GDPR wants a limit?
7. What changes for freelancers, and for data sent to vendors in the United States?

---

## 8. What it costs

Published prices read on 2026-12-24, without tax. "Not found" means no public price was read.

### 8.1 Price list

| Item | Price | Source |
|---|---|---|
| Jira Free, Standard, Premium | $0 up to 10 users; $8.48; $15.56 per user per month | [A5] |
| Jira Enterprise | not found | [A5] |
| Rovo credits in Jira | 25 (Standard), 70 (Premium), 150 (Enterprise) per user per month, then $0.01 each; usage billing since 2026-12-03, on by default until an admin sets a limit | [A4][A7] |
| One task by Jira's own coding agent | not found ("variable") | [A4] |
| Slack Free, Pro, Business+ | €0; €8.25; €18 per user per month, billed monthly. Free keeps 90 days of history | [P5] |
| Teams, inside Microsoft 365 Business Basic | $7.00 per user per month since 2026-07-01. Taken from a fetch tool's summary of the page, not from the page text | [P8] |
| Teams Essentials | not found in a page we could read | – |
| GitHub Free, Team, Enterprise | $0; $4; $21 per user per month, with 2,000, 3,000 and 50,000 CI minutes a month | [G3] |
| Extra CI minutes on GitHub | Linux $0.006, Windows $0.010, macOS $0.062 per minute; standard runners are free for public repositories, and self-hosted ones are free | [P4] |
| GitLab Premium; Ultimate | $29 per user per month, billed yearly; not found | [B3] |
| Azure DevOps Basic | $6 per user per month; extra hosted parallel job $40 a month | [B6] |
| Claude Pro, Max, Team | $20; from $100; from $25 per seat per month, billed monthly | [P2] |
| Claude API, Opus 5.6 and Sonnet 5.6 | $4 in and $20 out; $2 in and $10 out, per million tokens | [P3] |
| Claude Code in enterprise use | about $13 per developer per active day; $150 to $250 per developer per month | [P1] |
| Signing on macOS: Apple Developer Program | $99 a year | [P9] |
| Signing on Windows: Azure Artifact Signing | $9.99 a month (Basic). Whether an individual in Italy is eligible: not checked | [P10] |
| Signing on Windows: Certum open source set | €69; the certificate names a natural person | [P11] |
| Signing on Windows: SignPath Foundation | free for open source projects it accepts | [P12] |
| Hosting of the three environments | not found; it depends on the target the user chooses | – |

### 8.2 The two approval gates that cost a plan (fact)

- **Production approval in a private GitHub repository** needs Enterprise: $21 instead of $4 per user
  [G2][G3].
- **Approval steps in Jira** need Premium: $15.56 instead of $8.48 per user [A5].

### 8.3 Two worked examples (inference, our arithmetic)

| | Pilot, one person | Team of five, private code |
|---|---|---|
| Tracker | Jira Free: $0 | Jira Standard $42.40, or Premium $77.80 |
| Chat | Slack Free: €0 | Slack Pro €41.25 |
| Code and CI | public repository: $0 | GitHub Team $20, or Enterprise $105 |
| Model | existing Claude plan, from $20 | $750 to $1,250 at the published average |
| App signing | $99 a year, plus €69 for Windows | paid by the project, not by the user |

**The pilot can run for almost nothing, on one condition: a public repository.** Only there does
GitHub's required reviewer work without Enterprise. But a public pilot does not test the case that
most customers have. Note also that Jira's coding agents need a paid Jira plan [A2].

### 8.4 Limits that act like costs

- **Slack.** Since 2025-05-29, an app sold commercially outside the Marketplace may read channel
  history once a minute, 15 messages at a time. An app a customer makes for itself keeps the normal
  limit [P6]. Whether a free open source tool counts as "commercially distributed" is `[UNVERIFIED]`;
  Slack can answer it.
- **Jira.** Quotas count points, and by default all customers of one app share 65,000 points an hour
  [P7].

---

## 9. The five strongest reasons not to build this

**This section is opinion.** The thresholds are proposals for the maintainer to change before the
test, not after it.

### 1. The user's platforms already do most of it, and they move faster (the strongest)

Section 3.3 lists eight parts that would be repeated. Anthropic, on whose runtime Emberdoor depends,
sells several of them. A volunteer project cannot win a race on features against them.

- **Evidence that settles it.** Take one real ticket of a small Spring Boot and Angular project. Run
  it with Claude Agent for Jira, GitHub environments and the GitHub app for Slack, with no Emberdoor
  code. Write down every step still done by hand.
- **Cost.** About one day, plus a month of paid Jira and some API use.
- **Stop if** the steps left are two or fewer, or if each one is a setting of a platform.

### 2. Nobody has said they want it

The surveys show what people keep away from AI: production (76%) and planning (69%) [S1]. The
validation interviews have not started [F2]. The request comes from the maintainer.

- **Evidence.** Five to ten conversations with the existing [interview kit](../validation/interview-kit.md),
  on the last real release: who approved it, where the proof is, what was done by hand.
- **Cost.** 30 minutes each. No code.
- **Stop if** fewer than three people bring up, unprompted, promotion between environments or proof of
  approval across tools.

### 3. The project does not have the hours

87 of 863 roadmap boxes are done [F1], with 6 to 10 hours a week from the maintainer. The idea adds
connectors, a desktop app on three systems, signing, and support for interfaces that others change.
Slack, Jira and Rovo each changed limits or billing between May 2025 and December 2026 [P6][P7][A4].

- **Evidence.** One connector and one promotion, with a time limit fixed beforehand. Record the
  maintainer's hours, not the agents'.
- **Cost.** Two weeks at the present pace.
- **Stop if** review alone takes more than half of the weekly hours.

### 4. One tool with rights over tickets, chat, code and cloud is a dangerous thing to own

Section 6 shows each of these rights being abused or misused alone. Joining them makes the damage of
one mistake larger, and for a free tool the reputation at stake is the maintainer's.

- **Evidence.** A hostile-ticket test: tickets and messages with hidden instructions, in a sandbox
  with fake credentials.
- **Cost.** One or two days, no production access.
- **Stop if** one single outward action runs without approval, or one fake secret leaves the sandbox.

### 5. It records what named people do

In Italy the texts of section 7 ask for agreements, notices and limits for tools that can monitor
workers. A consultancy or a regulated firm would ask about it in its first meeting.

- **Evidence.** One consultation with a labour and privacy lawyer, on the seven questions of section
  7.3, in writing.
- **Cost.** One paid consultation; price not found.
- **Stop if** the answer is that the user needs a union agreement before a first trial. Until then,
  keep per-person scores, rankings and reports out.

**Order.** Tests 1 and 2 come first, because they cost days and can end the matter. If both pass,
test 4 comes before any connector that writes.

---

## 10. What is not known

### 10.1 Unverified claims and contradictions

| Point | Status | Who or what can settle it |
|---|---|---|
| Users want one tool across vendors | `[UNVERIFIED]` | the interviews of section 9.2 |
| Which phase hurts each kind of user most | inference; no survey is split that way | the same interviews, sorted by kind of user |
| Price of one task with Jira's coding agent | not found | Rovo usage page of a real account |
| Real coverage of Harness, Port and AWS Ops Agent | judged from few pages | their documentation, or a trial |
| Cause of the AWS event of December 2025 | **contradiction** between Amazon and the Financial Times. The primary source is first-party but interested, so both stay | none public |
| External approval helps or harms | **contradiction**, resolved in section 5 | – |
| ISO/IEC 27001 and 27002 on change management | not read (access refused) | a licensed copy |
| Final Commission guidelines on high-risk AI | only the draft was found | the Commission's digital strategy site |
| Slack's meaning of "commercially distributed" | open | Slack |

Not examined: the Cyber Resilience Act, NIS2, collective agreements, court decisions, PCI DSS, and
every country other than Italy.

### 10.2 The questions fixed before the search

| # | Question | Answered |
|---|---|---|
| Q1 | Who does release and tracker work today, in each kind of organisation? | in part, by inference (4.2) |
| Q2 | What starts a task, and what arrives? | in part: a ticket or a message (3.2) |
| Q3 | Which of the ten phases do products cover? | yes (3.1) |
| Q4 | Where does a person judge, and what would they not delegate? | yes, from surveys and single voices (4) |
| Q5 | What record does good practice require? | yes (5) |
| Q6 | What do the Italian and EU texts say? | yes for the texts, no for how they apply (7) |
| Q7 | Which AI Act dates apply? | yes (7.2) |
| Q8 | Which failures are documented? | yes (6) |
| Q9 | What separates good delivery from bad? | yes (5) |
| Q10 | What does it cost? | in part; gaps marked "not found" (8) |
| Q11 | Which phase hurts most? | in general yes, by kind of user no (4) |
| Q12 | What do the platforms limit? | yes for GitHub, Jira and Slack (8) |

**Angles that gave little:** agencies and consultancies in their own words; job listings and
certification syllabuses were not searched.

### 10.3 Words that can mislead

The last column counts the files under `plugins/` that already use the word.

| Term | Meaning here | Not to be confused with | Files |
|---|---|---|---|
| Tenant | one project with its own credentials, rules and records | a customer of a hosted service; a Microsoft 365 tenant | 47 |
| Environment | a deployment target with its own secrets and rules | environment variables; a cloud development sandbox | 129 |
| Promotion | the same artefact moving to the next environment | a new build of the same commit | 22 |
| Approval | a named person accepts one exact artefact for one environment | approval of a pull request; a permission prompt | 83 |
| Acceptance (*collaudo*) | the client or its delegate confirms the result | acceptance criteria of a ticket | 65 |
| Rollback | return to an earlier release | undoing a data change, which may be impossible | 78 |
| Deployer | in the AI Act, who uses an AI system under its own authority | the program or person that deploys software | 5 |
| Separation of duties | who approves is not who wrote or asked | two roles held by the same person | 0 |
| Provenance | a record of how and where an artefact was built | the list of its components (SBOM) | not counted |
| Work tool | in Art. 4(2), what the worker uses to do the work | any program installed at work | not counted |

---

## 11. Source register

Every row was read on **2026-12-24**. "Undated" means that the page shows no date. Tiers: S1 law or
standard; S2 practitioner artefact; S3 a maker's own documentation; S4 institutional research; S5
testimony; S6 secondary summary. Highest confidence allowed: high for S1 to S3, medium for S4 and S5,
low for S6. Jurisdiction is Italy for L1 to L4 and L9 to L11, the EU for L5 to L8 and R9, the US for I6;
it does not apply to the rest.

**Opening the EU links.** The `publications.europa.eu` addresses return the text only to a client that
asks for it (`Accept: application/xhtml+xml`, `Accept-Language: eng`); others get a data file. For
reading in a browser, search the CELEX number at the end of the address on
<https://eur-lex.europa.eu>. EUR-Lex sent our client an empty page, so those pages were not checked.

### Platforms

| Id | Tier | Source | Published |
|---|---|---|---|
| A1 | S3 | Jira for developers, <https://www.atlassian.com/software/jira/dev> | undated |
| A2 | S3 | Claude Agent for Jira, <https://www.atlassian.com/blog/company-news/claude-agent-for-jira> | 2026-06-18 |
| A3 | S3 | Jira Coding Agent, <https://support.atlassian.com/jira-software-cloud/docs/what-is-the-jira-coding-agent/> | undated |
| A4 | S3 | Rovo licensing, <https://www.atlassian.com/licensing/rovo> | undated |
| A5 | S3 | Jira pricing, <https://www.atlassian.com/software/jira/pricing> | undated |
| A6 | S3 | Deployment gating, <https://support.atlassian.com/jira-service-management-cloud/docs/what-is-deployment-gating/> | undated |
| A7 | S3 | Rovo usage limits, <https://support.atlassian.com/rovo/docs/rovo-usage-limits/> | undated |
| B1 | S3 | GitLab foundational flows, <https://docs.gitlab.com/user/duo_agent_platform/flows/foundational_flows/> | undated |
| B2 | S3 | GitLab deployment approvals, <https://docs.gitlab.com/ci/environments/deployment_approvals/> | undated |
| B3 | S3 | GitLab pricing, <https://about.gitlab.com/pricing/> | undated |
| B4 | S3 | Azure Boards with Copilot, <https://learn.microsoft.com/en-us/azure/devops/boards/github/work-item-integration-github-copilot> | undated |
| B5 | S3 | Azure Pipelines approvals, <https://learn.microsoft.com/en-us/azure/devops/pipelines/process/approvals> | undated |
| B6 | S3 | Azure DevOps prices, <https://azure.microsoft.com/en-us/pricing/details/devops/azure-devops-services/>, and the Azure Retail Prices API with `serviceName eq 'Azure DevOps'`, <https://prices.azure.com/api/retail/prices> | undated |
| B7 | S3 | Harness pricing, <https://www.harness.io/pricing> | undated |
| B8 | S3 | Linear agents, <https://linear.app/integrations/agents> | undated |
| B9 | S3 | Linear releases, <https://linear.app/docs/releases> | undated |
| B10 | S3 | Devin pricing, <https://devin.ai/pricing> | undated |
| B11 | S3 | Devin with Jira, <https://docs.devin.ai/integrations/jira> | undated |
| B12 | S3 | AWS Ops Agent pricing, <https://aws.amazon.com/devops-agent/pricing/> | undated |
| B13 | S3 | Port pricing, <https://www.port.io/pricing> | undated |
| B14 | S3 | What is Backstage, <https://backstage.io/docs/overview/what-is-backstage> | undated |
| B15 | S3 | OpenAI Symphony, <https://github.com/openai/symphony> | undated |
| B16 | S3 | Cyrus, <https://github.com/ceedaragents/cyrus> | undated |
| B17 | S3 | ApexYard, <https://github.com/me2resh/apexyard> | undated |
| B18 | S3 | Linear pricing, <https://linear.app/pricing> | undated |
| C1 | S3 | Claude Ship, <https://code.claude.com/docs/en/claude-ship.md> | undated |
| C2 | S3 | Claude Tag, <https://claude.com/docs/claude-tag/overview> | undated |
| C3 | S3 | Cloud scheduled tasks, <https://code.claude.com/docs/en/routines.md> | undated |
| C4 | S3 | Claude Approvals, <https://code.claude.com/docs/en/approvals.md> | undated |
| C5 | S3 | Claude downloads, <https://claude.com/download> | undated |
| G1 | S3 | Copilot with Jira, <https://docs.github.com/en/copilot/how-tos/copilot-integrations/integrate-cloud-agent-with-jira> | undated |
| G2 | S3 | GitHub environments, <https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments> | undated |
| G3 | S3 | GitHub pricing, <https://github.com/pricing> | undated |
| G4 | S3 | Copilot plans, <https://docs.github.com/en/copilot/get-started/plans> | undated |
| G6 | S3 | GitHub app for Slack, <https://docs.github.com/en/integrations/how-tos/slack/customize-notifications> | undated |
| G7 | S3 | GitHub Agent Merge, <https://docs.github.com/en/copilot/how-tos/copilot-on-github/set-up-copilot/configure-agent-merge> | undated |

### Users

| Id | Tier | Source | Published |
|---|---|---|---|
| S1 | S4 | Stack Overflow survey 2025, AI, <https://survey.stackoverflow.co/2025/ai> | 2025 |
| S2 | S4 | Stack Overflow survey 2026, <https://stackoverflow.blog/2026/10/06/the-results-of-the-2026-developer-survey-are-here/>. The survey site prints slightly different figures (69.3% for familiar code) | 2026-10-06 |
| S3 | S4 | Stack Overflow pulse survey, <https://stackoverflow.blog/2026/05/27/agents-on-a-leash-agentic-ai-remains-mostly-monitored-at-work> | 2026-05-27 |
| S4 | S6 | Atlassian developer experience 2025, <https://www.atlassian.com/blog/developer/developer-experience-report-2025> | 2025 |
| S5 | S6 | GitLab survey through InfoQ, <https://www.infoq.com/news/2026/06/ai-coding-outpaces-governance/> | 2026-06 |
| S6 | S6 | CircleCI 2026 report, <https://circleci.com/blog/five-takeaways-2026-software-delivery-report/> | 2026-02-18 |
| S8 | S6 | Atlassian developer experience 2026, <https://www.atlassian.com/teams/software-development/state-of-developer-experience-2026> | 2026 |
| S10 | S6 | Decision fatigue, <https://stackoverflow.blog/2026/12/22/coding-agents-are-giving-everyone-decision-fatigue/> | 2026-12-22 |
| T1 | S5 | How does deployment work at your organization, <https://dev.to/ben/how-does-deployment-work-at-your-organization-3b96/comments> | undated |
| T2 | S5 | The deployment permission I withheld, <https://dev.to/kimlike/the-deployment-permission-i-deliberately-withheld-from-my-ai-agents-5b54> | 6 July, no year shown |
| T3 | S5 | Letting an agent touch production, <https://dev.to/zeybek/letting-an-agent-touch-production-3lpn> | 6 October, no year shown |
| T4 | S5 | Hacker News, <https://news.ycombinator.com/item?id=50856442> | undated in our copy |
| T5 | S5 | Hacker News, <https://news.ycombinator.com/item?id=46719774> | undated in our copy |
| T6 | S5 | Hacker News, <https://news.ycombinator.com/item?id=50735342> | undated in our copy |

### Release practice

| Id | Tier | Source | Published |
|---|---|---|---|
| R1 | S4 | DORA, change approval, <https://dora.dev/capabilities/streamlining-change-approval/> | undated |
| R2 | S4 | DORA, deployment automation, <https://dora.dev/capabilities/deployment-automation/> | undated |
| R3 | S4 | DORA 2025 report, <https://services.google.com/fh/files/misc/2025_state_of_ai_assisted_software_development.pdf> | 2025 |
| R4 | S1 | NIST SP 800-53 Rev. 5, <https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-53r5.pdf> | 2020-09 |
| R5 | S1 | NIST SP 800-218, <https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-218.pdf> | 2022-02 |
| R6 | S1 | SLSA v1.2 build track, <https://slsa.dev/spec/v1.2/build-track-basics> | undated |
| R7 | S6 | Twelve-factor app, V, <https://12factor.net/build-release-run> | undated |
| R8 | S5 | Google SRE book, release engineering, <https://sre.google/sre-book/release-engineering/> | undated |
| R9 | S1 | Delegated Regulation (EU) 2024/1774, Art. 17, <http://publications.europa.eu/resource/celex/32024R1774> | 2024 |
| R10 | S4 | OWASP LLM06:2025, <https://genai.owasp.org/llmrisk/llm062025-excessive-agency/> | 2025 |

### Failures

| Id | Tier | Source | Published |
|---|---|---|---|
| I1 | S3 | Railway, <https://blog.railway.com/p/your-ai-wants-to-nuke-your-database> | 2026-04-29 |
| I2 | S5 | DataTalks.Club, <https://alexeyondata.substack.com/p/how-i-dropped-our-production-database> | 2026-03-06 |
| I3 | S3 | Amazon statement, <https://www.aboutamazon.com/news/aws/aws-service-outage-ai-bot-kiro> | 2026-02-20 |
| I4 | S6 | The Register on Kiro, <https://www.theregister.com/2026/02/20/amazon_denies_kiro_agentic_ai_behind_outage/> | 2026-02-20 |
| I5 | S6 | AI Incident Database 1152, <https://incidentdatabase.ai/cite/1152/> | 2025 |
| I6 | S1 | SEC order 34-70694, Knight Capital, <https://www.sec.gov/files/litigation/admin/2013/34-70694.pdf> | 2013 |
| I7 | S3 | Atlassian review, <https://www.atlassian.com/blog/atlassian-engineering/post-incident-review-april-2022-outage> | 2022 |
| I8 | S4 | Zenity Labs, <https://labs.zenity.io/p/when-a-jira-ticket-can-steal-your-secrets> | 2025-08 |
| I9 | S4 | Snyk Labs, <https://labs.snyk.io/resources/cursor-jira-mcp-vulnerability-explained/> | 2025-08-20 |
| I10 | S3 | GitLab postmortem, <https://about.gitlab.com/blog/postmortem-of-database-outage-of-january-31/> | 2017 |
| I11 | S4 | PromptArmor on Rovo, <https://www.promptarmor.com/resources/atlassian-rovo-exfiltrates-data> | 2026-08-05 |
| I12 | S4 | Varonis on Rovo, fixed 2026-07-08, <https://www.varonis.com/blog/rovoblast> | 2026 |
| I13 | S4 | PromptArmor on Slack AI, <https://promptarmor.substack.com/p/data-exfiltration-from-slack-ai-via> | 2024-08 |
| I14 | S4 | Google on Salesloft Drift, <https://cloud.google.com/blog/topics/threat-intelligence/data-theft-salesforce-instances-via-salesloft-drift> | 2025-08-26 |
| I15 | S3 | Atlassian on MCP risk, <https://www.atlassian.com/blog/artificial-intelligence/mcp-risk-awareness> | 2025-06-26 |
| I16 | S3 | GitLab security threats, <https://docs.gitlab.com/user/duo_agent_platform/security_threats/> | undated |

### Law

| Id | Tier | Source | Text read |
|---|---|---|---|
| L1 | S1 | Law 300/1970, Art. 4, <https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:1970-05-20;300~art4> | in force 2026-12-24 |
| L2 | S1 | Legislative Decree 196/2003, Art. 114, <https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2003-06-30;196~art114> | in force 2026-12-24 |
| L3 | S1 | Legislative Decree 152/1997, Art. 1-bis, <https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:1997-05-26;152~art1bis> | in force from 2026-12-02 |
| L4 | S1 | Law 132/2025, Art. 11, <https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:2025-09-23;132~art11> | in force 2026-12-24 |
| L5 | S1 | GDPR, Regulation (EU) 2016/679, <http://publications.europa.eu/resource/celex/32016R0679> | Official Journal text |
| L6 | S1 | AI Act, Regulation (EU) 2024/1689, <http://publications.europa.eu/resource/celex/02024R1689-20260727> | consolidated 2026-07-27 |
| L7 | S1 | Regulation (EU) 2026/1744, <http://publications.europa.eu/resource/celex/32026R1744> | Official Journal text |
| L8 | S1, draft and not binding | Commission draft guidelines, Annex III part, points 267 to 276, <https://ec.europa.eu/newsroom/dae/redirection/document/128561> | 2026-05-19 |
| L9 | S1 | Garante, decision 243, doc. web 10134221, <https://www.garanteprivacy.it/home/docweb/-/docweb-display/print/10134221> | 2025-04-29 |
| L10 | S1 | Garante, newsletter, doc. web 10214064, <https://www.garanteprivacy.it/home/docweb/-/docweb-display/print/10214064> | 2026-01-29 |
| L11 | S1 | Garante, Annex 1 to decision 467, item 5, linked from <https://www.garanteprivacy.it/home/docweb/-/docweb-display/docweb/9058979> | 2018-10-11 |

### Prices

| Id | Tier | Source | Published |
|---|---|---|---|
| P1 | S3 | Claude Code costs, <https://code.claude.com/docs/en/costs> | undated |
| P2 | S3 | Claude plans, <https://claude.com/pricing> | undated |
| P3 | S3 | Claude API prices, <https://platform.claude.com/docs/en/about-claude/pricing.md> | undated |
| P4 | S3 | GitHub runner prices, <https://docs.github.com/en/billing/reference/actions-runner-pricing> | undated |
| P5 | S3 | Slack pricing, <https://slack.com/pricing>. The page also showed a temporary half price | undated |
| P6 | S3 | Slack API limits, <https://docs.slack.dev/changelog/2025/05/29/rate-limit-changes-for-non-marketplace-apps/> | 2025-05-29 |
| P7 | S3 | Jira API limits, <https://developer.atlassian.com/cloud/jira/platform/rate-limiting/> | undated |
| P8 | S3 | Microsoft 365 price notice, read through a fetch tool, <https://www.microsoft.com/en-us/licensing/news/2026-m365-packaging-pricing-updates> | effective 2026-07-01 |
| P9 | S3 | Apple Developer Program, <https://developer.apple.com/programs/enroll/> | undated |
| P10 | S3 | Azure Retail Prices API with `contains(productName,'Trusted Signing')`, <https://prices.azure.com/api/retail/prices> | undated |
| P11 | S3 | Certum open source signing, <https://shop.certum.eu/open-source-code-signing.html> | undated |
| P12 | S3 | SignPath Foundation, <https://signpath.org/> | undated |

### This repository

| Id | Source | State |
|---|---|---|
| F1 | [`ROADMAP.md`](../../ROADMAP.md), status by exit-criteria checkboxes | read 2026-12-24 |
| F2 | [`docs/validation/results.md`](../validation/results.md) | "Status on 2026-12-07: no test has been run" |
