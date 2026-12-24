# The firm itself: how a large consulting company is organised, and Emberdoor's operating model for a personal project

## 1. Header

| Field | Value |
|---|---|
| Slice | Not a service line: the **firm as an operating model**. How departments are organised, how an engagement runs from first contact to closure, who reviews whom, how work is priced and tracked, and how all of that becomes Emberdoor requirements |
| Brief | The shared brief of the consulting research (`CONSULTING-BRIEF.md`, in the repository's gitignored scratch directory for 2026-12-08), the slice instructions of the dispatch, and the coordinator's later instruction to reconcile the directory with the five sibling analyses |
| Requirement prefix | `REQ-CONS-ORG-NNN` |
| Firms covered | **24** with at least one firm-published document read today (Deloitte, PwC, EY, KPMG, BDO, Grant Thornton; Accenture, Capgemini, IBM, Cognizant, DXC, CGI; TCS, Infosys, Wipro, HCLTech, NTT DATA, NRI; Bain, BCG, Booz Allen Hamilton, Oliver Wyman, L.E.K., Kearney). In part: NEC, Roland Berger, Arthur D. Little. Search snippets only, and therefore not used: McKinsey. Not retrieved: Fujitsu (§2.2) |
| Sources | **153** registered: **103** retrieved, **36** partial, **14** not retrieved (Appendix A), all on 2026-12-08. Neutral references: 18 of the 153 |
| Inventory | **66** operating-model elements (§4.2), counted by command (§13.2) |
| Verdicts over 66 rows | EXISTS **20** · PLANNED **6** · GAP **36** · OUT OF REACH **1** · NOT APPLICABLE **3** |
| Requirements raised | **47**, `REQ-CONS-ORG-001` to `-047` (§6): `must` 22, `should` 18, `could` 4, `wont` 3. 187 acceptance criteria |
| Department designed | One: the **engagement office**, hosted by `emberdoor-business`, with the machinery in `emberdoor-core`. **2** new role agents, **5** skills, **2** new hook scripts and **3** hooks extended, **1** new contract (`mandate.v1`), **7** data files and one new scale dimension (§6.13). No new plugin |
| Directory of departments | **34** plugin rows (§7.2): 13 shipped, 12 planned, 9 proposed by the sibling analyses. **47** departments designed by those analyses are mapped to their hosts (§7.4), and the mechanisms specified twice are listed (§7.5) |
| Scenarios | Three (§8): launching a side project (21 steps), a paid feature with tax and privacy implications (24 steps, 1 out of reach), a hardware and robotics prototype (25 steps, 3 out of reach) |
| Emberdoor baseline | worktree branch `research/consulting-orgmodel`, based on `0c23f71` (2026-12-08); `ROADMAP.md` of that commit; 13 plugins, 81 agents, 84 skills, 15 contracts |
| Date | 2026-12-08 |
| Author role | `requirements-analyst` (emberdoor-pmo) |
| Status | proposed, not decided. Nothing here is a commitment to a date or a version. 19 questions for the maintainer are in §12.3 |

**What this document is.** §2 to §4 report how large firms are organised, from what they publish
(§3), normalised into 66 elements with a verdict each (§4). §5 records what Emberdoor already has.
§6 is the proposed operating model, as requirements with acceptance criteria that a command can
check. §7 is the directory of departments, §8 three scenarios with every handoff and its contract,
§9 the boundaries, §10 the answer to the fleet-audit risk, §11 to §13 priorities, open questions
and traceability.

**The three findings that shaped the design.**

1. **What firms publish in detail is the audit quality system, and it is mostly about who may
   decide and who may review.** Acceptance before any work, a reviewer appointed from outside the
   team, inspection of finished work, root cause. Pricing, staffing mechanics and client
   steering committees are published by almost nobody (§3.9). The neutral standard says
   explicitly what a sole practitioner may drop and what not (§3.8).
2. **Emberdoor already has the parts and none of them knows which request it serves** (§5.2). The
   gap is one record and a set of commands that compute state from records the machine already
   writes. Nothing an agent must type.
3. **A review chain cannot be read from 46 of Emberdoor's 81 agents today**, because their declared
   output contract carries no verdict (§5.2, K19); the name on an artifact is supplied by its
   writer (K2); and no code evaluates the eleven gate keys of the two shipped playbooks (K3). "Who
   signs off what, as contracts and gates" therefore starts with making a sign-off readable and
   its producer observed (REQ-CONS-ORG-013, -014, -017, -046).

**Reconciliation with the sibling analyses.** Five analyses of the service lines were written in
parallel with this one. §7.4 maps their 47 departments to host plugins; §7.5 lists the firm-layer
mechanisms that more than one of them specifies (department registry, work record, independent
reviewer, professional boundary, role usage). Industries are treated as packs, as the industries
analysis proposes. Which text becomes the requirement in each overlap is question Q18.

**What was not copied.** No sentence, table or figure layout of any source is reproduced. Short
attributed quotations appear in §3 and §9, each with its source id.

## 2. Sources and method

### 2.1 Method

1. **Only what firms and standard setters publish.** Transparency reports, annual and integrated
   reports, securities filings, careers and governance pages, codes of conduct, and the text of
   professional standards. No analyst report, press article or third-party summary was used.
2. **Retrieved on 2026-12-08, nothing from recall.** Five parallel research passes, one per
   group of §3.0, each run by a `domain-researcher` agent (read-only for the repository), using
   web search, web fetch and `curl` with a generic client string. No personal or project detail
   was put in any request; a site that asks automated clients for contact details was not given
   any.
3. **Every source is registered with its URL, its own date and a status**: `retrieved`,
   `partial` (with what was and was not read) or `not retrieved` (with the error). The complete
   register is Appendix A.
4. **Every fact was noted with a short verbatim quotation and a page or section.** The passes
   report that the quotations were compared mechanically with the extracted text of each source
   (for example 341 quotations in group A, 384 in group E, 239 in group C). Paraphrases were not
   machine-checked. This document cites source ids, not the notes; the notes hold 1,263 fact
   lines and are outside the repository (question Q17).
5. **A second, independent spot check was made for this document**: ten source URLs were requested
   again and three quotations compared with the live pages (§2.4).
6. **Absences are recorded as absences.** "Not published" means not found in the documents
   retrieved. Where a pass searched the full extracted text for a term and found nothing, §3 says
   so and cites the pass's notes as `[A-notes]` to `[E-notes]`.

### 2.2 Firms covered

| Group | Firms with at least one firm-published document read | Partial or not reached |
|---|---|---|
| A. Audit-led networks | Deloitte, PwC, EY, KPMG, BDO, Grant Thornton | EY's newest global report is script-rendered: global figures are FY24. PwC's newest global transparency report retrievable is the 2024 edition. Italy, India and Japan member firms not examined |
| B. IT integrators, Western | Accenture, Capgemini, IBM (IBM Consulting), Cognizant, DXC Technology, CGI | DXC text was read through OCR. CGI's 2025 annual report had no text layer. Atos and Sopra Steria not attempted |
| C. IT integrators, Indian and Japanese | TCS, Infosys, Wipro, HCLTech, NTT DATA, NRI | NEC: four report sections only. **Fujitsu: not retrieved** (every host returned a bot checkpoint). Infosys Form 20-F not retrieved; its integrated annual report was |
| D. Strategy houses | Bain, BCG, Booz Allen Hamilton, Oliver Wyman (through Marsh McLennan's annual report), L.E.K., Kearney | **McKinsey: search snippets only**; no page of its site could be fetched, so no McKinsey fact is used in §3. Roland Berger and Arthur D. Little: thin static pages. Simon-Kucher, Strategy& and EY-Parthenon: downloaded, not read |
| E. Neutral references | IAASB (ISQM 1, ISQM 2, ISA 220 Revised), IESBA Code (2025 edition, in a member body's copy), FAR Part 16, SFIA 9, the IIA Three Lines Model, GovS 002 and the UK gate review toolkit, the UK Consultancy Playbook, the Scrum Guide 2020, the ICMCI code, CMMI levels | **ISO 20700 not retrieved at all.** PRINCE2 only through a reseller page (not used in §3). PCAOB, PMI, ISA 230, e-CF, ISO abstracts, MCA: not retrieved. GovS 002 and CMMI were read through a model-mediated fetch |

Firms with a document read: 24 (six in each of groups A to D), plus NEC in part. Worldwide spread: North America, Europe, India and
Japan; no firm headquartered in China, Korea, Latin America, Africa or the Middle East was
reached.

### 2.3 Sources by status

| Group | Registered | Retrieved | Partial | Not retrieved | Fact lines in the notes |
|---|---|---|---|---|---|
| A. Audit-led networks | 38 | 26 | 8 | 4 | 227 |
| B. IT integrators, Western | 17 | 13 | 1 | 3 | 223 |
| C. IT integrators, Indian and Japanese | 14 | 10 | 4 | 0 | 197 |
| D. Strategy houses | 66 | 42 | 17 | 7 | 217 |
| E. Neutral references | 18 | 12 | 6 | 0 | 399 |
| **Total** | **153** | **103** | **36** | **14** | **1263** |

### 2.4 Spot check made for this document

| What | Result |
|---|---|
| Ten source URLs requested again with `curl` (A01, B01, E02, E06, B06, A41, E07, E15, D65, C01) | Nine returned HTTP 200 with a body of the expected type. A41 (PwC UK transparency report) returned 403 to this client; the pass's extracted text of that report is 380,193 characters and contains the phrase the pass cites, so the retrieval is not in doubt, but the URL is not reliably fetchable by script |
| FAR 16.102(c): "cost-plus-a-percentage-of-cost system of contracting shall not be used" | found on the live page with markup stripped |
| Scrum Guide: "typically 10 or fewer people" | found on the live page |
| SFIA: "Level 7 - Set strategy, inspire, mobilise" | found on the live page |
| Fourteen firm figures and terms used in §3, searched in the texts the passes extracted and kept: Accenture utilisation 93% and "18 ecosystem partners" at about 65% of revenue; Capgemini 4.33, book-to-bill 1.08, "Group Review Board", "flying squads"; Cognizant 10,010 and 256,900; KPMG US 73.4%; Deloitte 496,860; EY 14% of audit hours; CGI 105.6%; DXC 0.98x; Infosys 54% fixed-price | all fourteen found. This shows the notes match the extracted texts; it does not re-read the PDFs, and the CGI and DXC figures sit in OCR text |

Three quotations and fourteen figures out of some 1,260 fact lines is a sanity check, not a
verification of the notes.

## 3. How a large consulting firm is organised

Everything in this section is drawn from the sources of §2, retrieved on 2026-12-08. A bracketed
id is a source id of §2.2; a figure is given with the fiscal year its source prints. Statements of
the form "not published" mean "not found in the documents retrieved", which is weaker than "the
firm does not do it". Figures from different firms use different definitions and periods and must
not be ranked against each other.

### 3.0 The evidence base and its bias

| Group | Firms | What the published record is | What it is silent on |
|---|---|---|---|
| Audit-led networks | Deloitte, PwC, EY, KPMG, BDO, Grant Thornton | Transparency reports, which regulators require of audit firms, plus global annual reviews. They describe the **audit** lifecycle in detail: acceptance, independence, review, inspection, root cause | Pricing, engagement letters, client steering committees, sign-off of non-audit deliverables. A full-text search of the retrieved texts finds no fee model and no steering committee that governs a client engagement [A-notes, absence checks] |
| IT integrators, Western | Accenture, Capgemini, IBM, Cognizant, DXC, CGI | Annual reports and securities filings. They describe structure, contract types, revenue recognition, risk factors and operating metrics | Sales-to-delivery handover, bench management, closure and lessons learned are described in no filing read [B-notes]. Career ladders are absent from five of six |
| IT integrators, Indian and Japanese | TCS, Infosys, Wipro, HCLTech, NTT DATA, NRI, NEC (four report sections only) | Integrated annual reports, a Form 20-F, sustainability and ESG data books, one quarterly data sheet. The Japanese sources describe bid and project review bodies; the Indian ones describe the accounting of delivery risk | Approval thresholds; utilisation in annual documents (it lives in quarterly sheets) [C09] |
| Strategy houses | Bain, BCG, Booz Allen Hamilton, Oliver Wyman (through Marsh McLennan's annual report), L.E.K., Kearney; McKinsey at search-snippet level only; Roland Berger and Arthur D. Little thin | Careers pages (roles, development), codes of conduct, one sustainability report, two listed parents' filings | Proposal content, pricing method, staffing mechanics, kick-off, steering committees, named review steps, client-feedback results, utilisation and leverage are published by none [D-notes, "the main gap"] |

Two consequences for the design that follows. First, the most detailed published operating model
of a professional firm is the audit quality system, so §6 borrows its structure (acceptance,
independence of the reviewer, inspection, root cause) and not its regulatory content. Second, the
steps that firms publish least (pricing, staffing mechanics, client sign-off) are also the ones
that §6.10 drops or shrinks for one person; nothing in §6 rests on an unpublished practice.

### 3.1 Organising dimensions

| Dimension | What is published | Sources |
|---|---|---|
| **Service line** (also "function", "business", "line of service", "global business line", "horizontal") | Three lines at KPMG (Audit, Tax, Advisory), PwC (Advisory, Assurance, Tax and Legal) and Grant Thornton; four at EY, Deloitte UK and BDO UK. Among integrators the offering axis is primary at IBM Consulting (two business areas) and DXC (three segments). Strategy houses call it functional or capability practice | [A01] [A44] [A56] [A03] [A02] [A50] [B03] [B05] [D27] [D52] |
| **Industry** | Deloitte reports revenue by business, by region and by industry. Industry is the primary go-to-market axis at Cognizant (four industry segments), TCS, Infosys and HCLTech, crossed with service lines; Wipro crosses market units with global business lines | [A21] [B04] [C04] [C05] [C02] [C01] |
| **Geography** | Geography is the primary axis at Accenture (three geographic markets), Capgemini (four geographic strategic business units and one sector unit) and CGI (nine segments, with metro markets holding accountability). NTT DATA is organised first by legal operating company, Japan and outside Japan | [B01] [B02] [B06] [B07] [C07] |
| **The matrix** | Named as such: EY's Global Executive joins functions, service lines and geographies; PwC UK's audit line is itself a matrix of regional and product-led units; BCG speaks of "regions, practice areas, and business units"; Oliver Wyman of "industry, a capability, or a geography" | [A03] [A41] [D27] [D52] |
| **Who owns what in the matrix** | A client-facing unit owns the relationship and the profit and loss; a capability unit owns the offer and the skills. Accenture's markets carry relationship, sale, delivery, satisfaction and profit; Capgemini's business units are "accountable for the full P&L" while business lines manage pre-sales, solutioning and delivery | [B01] [B02] [B07] |
| **Network or company** | The six audit-led networks are networks of separate legal entities; the global entity coordinates, sets policy and serves no clients; its lever is suspension or expulsion. Partnership houses describe elected governance; listed firms describe one profit and loss | [A01] [A02] [A03] [A45] [A51] [A56] [D27] [D47] |
| **Delivery centres** | Structural everywhere. KPMG Delivery Network is itself a member firm, and central delivery centres supply about a quarter of KPMG US audit hours (FY25); EY Global Delivery Services; PwC Acceleration Centres; Deloitte Extended Delivery Models. Capgemini reports 66% of headcount offshore (2025); Cognizant 256,900 of 351,600 employees in India (2025); CGI's Asia Pacific delivery centres are a reporting segment. Bain's capability network owns workstreams on live cases | [A01] [A14] [A11] [A03] [A41] [A02] [B02] [B04] [B06] [D13] |
| **Capability and knowledge units** | Build, analytics and capability-centre units keep their own ladder while working on the same engagement (Bain BCN, BCG X and Platinion). Knowledge capture is a staffed function (Bain's product, practice and knowledge teams) | [D13] [D28] [D15] [D16] |
| **Alliances with technology vendors** | Accenture: 18 partners behind about 65% of revenue (FY2026), some of them also clients, suppliers and competitors. Capgemini: most engagements delivered with one or more partners. DXC: alliance companies "may be or become competitors". Strategy houses describe alliance staff embedded in delivery teams | [B01] [B02] [B05] [D23] [D61] [A25] |
| **Subcontractor tiers** | Formalised in the Japanese sources: NTT DATA certifies Business Partner Companies; NRI tiers its partners | [C07] [C10] |

The structures are not stable. In 2025 and 2026: Deloitte UK joined a new EMEA member firm; EY
cut its regions to ten; PwC UK merged two lines; Grant Thornton's UK firm was split into an audit
entity and an investor-controlled advisory and tax entity [A02] [A36] [A41] [A56] [A57]; and
Accenture's FY2026 filing replaces its service-line vocabulary with "Reinvention Partners" and
"Engines" [B01].

### 3.2 The engagement lifecycle, end to end, and who is accountable

| # | Step | What is published | Accountable | Sources | Not published |
|---|---|---|---|---|---|
| 1 | **Lead, pursuit and qualification** | Bid qualification panels or platforms at PwC UK, BDO UK and Grant Thornton UK; Deloitte UK reports tenders and the audit pipeline to its Audit Governance Board. Indian integrators describe pursuit teams. Bookings and "large deal" definitions are management-defined and differ by firm | A panel above the pursuing partner; a governance board | [A41] [A50] [A57] [A02] [C01] [C04] [B01] [B03] [C09] | Qualification criteria and scoring, by any integrator or strategy house |
| 2 | **Client and engagement acceptance and continuance** | A system-enforced gate that precedes any work and covers non-audit work too. It bundles client risk, engagement risk, independence and conflicts; having the skills and capacity to deliver is an explicit criterion at EY, PwC UK, Deloitte US, BDO and Grant Thornton. Named systems: KPMG's acceptance and setup system, EY PACE, PwC UK Acceptance & Continuance, BDO UK Client Take On Platform, Grant Thornton UK's Central Take-On Panel. Continuance at least annually for audits at KPMG US and EY Ireland. BCG publishes six "Clear" screening processes that can end in refusal | The engagement partner, with approval escalating beyond them as risk rises | [A01] [A04] [A36] [A41] [A23] [A50] [A51] [A56] [A57] [D26] [D27] | Acceptance criteria at integrators |
| 3 | **Independence and conflict checks** | Named network systems that split into the same four objects in each network: restricted-entity master data, service pre-approval workflow, personal holdings, business relationships. A non-audit service to an audit client is approved by the lead audit engagement partner, with central ethics or independence approval for public interest entities or higher risk. Strategy houses manage competitors by restricting individuals: BCG's 12-month rule and ethical walls. Bain: Legal runs a conflicts identification system | The audit engagement partner; an independence or ethics office | [A24] [A03] [A40] [A04] [A01] [A50] [A57] [D26] [D17] | — |
| 4 | **Proposal, pricing and bid review** | Capgemini names the body: a Group Review Board chaired by the chief executive "examines the major business proposals", fed by Business Risk Management teams; above size and complexity criteria the decision is its alone. NTT DATA's Project Review Committee acts from proposal preparation; NRI describes pre-order estimate reviews; NEC lists a contract risk assessment council. PwC UK's Commercial Excellence Team reviews significant engagements. Estimating effort at bid time is a disclosed risk factor at every integrator | A review board above the business unit; the chief executive at the top tier | [B02] [C07] [C10] [C12] [A41] [B01] [B04] [B05] [B06] | **Approval thresholds: published by no firm.** Proposal content, pricing method, rate cards and discount authority: published by no strategy house |
| 5 | **Contracting** | Capgemini: only the Group Legal Department and the Group Review Board may approve derogating clauses. CGI: a Client Partnership Management Framework of "high standards of contract management", whose misapplication is itself a disclosed risk. Consulting contracts are terminable on short notice (Accenture: as little as 30 days), managed services with longer notice and a termination charge | Legal, with the review board | [B02] [B06] [B01] [B04] | The engagement-letter step, in any audit-led network's report |
| 6 | **Staffing and resourcing** | Engagement partner assignment belongs to the function head or business-unit leadership, not to the partner. The need for specialists is assessed at acceptance and again at planning (KPMG). Staffing is described as a supply chain with a trained entry cohort and an internal market: fresher cohorts at TCS, Infosys and HCLTech, a talent marketplace at HCLTech, internal postings at NTT DATA. At Bain the manager selects the team | Service-line leadership for the leader; a resourcing function for the team | [A01] [A04] [A03] [C04] [C05] [C06] [C03] [D06] | Staffing mechanics, bench rules, supply and demand matching, by any strategy house or Western integrator |
| 7 | **Mobilisation and planning** | Audit pacing against dated milestones at Deloitte US, EY and KPMG US. Transition into a managed service is treated as set-up and not as a deliverable: Capgemini's transition phases "are not considered to be performance obligations"; DXC and Cognizant capitalise set-up costs | The engagement leader; for transitions, the delivery organisation | [A23] [A36] [A11] [B02] [B05] [B04] | Kick-off practice |
| 8 | **Delivery governance: direction, supervision, review** | Two review levels on audits. More experienced members supervise less experienced ones. One global methodology on one audit platform per network, localised by member firms (KPMG Clara, EY Canvas, PwC Aura, Deloitte Omnia, BDO Audit Process Tool, Grant Thornton Leap). Consultation on difficult matters is mandatory and documented, with a route for differences of opinion. At integrators: monthly cost-to-complete reviews (several levels at Capgemini, the project manager at CGI); named frameworks in the European and Canadian filings only | The engagement partner, who "remains ultimately responsible" in the neutral standard (§3.8) | [A03] [A23] [A01] [A36] [A41] [A24] [A50] [A56] [B02] [B06] [B07] | **Client steering committees: described by no source.** Stage gates as such: named by no firm; the neutral sources define them (§3.8) |
| 9 | **Quality and risk review during delivery** | The engagement quality reviewer is appointed by leadership or a central technical function, never by the engagement partner; the review finishes before the report is dated; it does not move responsibility off the partner. Scope: listed, public interest and designated higher-risk audits in most firms, every audit at KPMG US. A separate in-flight layer has grown beside it: coaching, pre-issuance, real-time or health-check reviews. Outside audit: independent reviews of in-flight advisory engagements and Tax Policy Panels at PwC, delivery reviews of higher-risk engagements at Deloitte UK. Integrators: Capgemini's "flying squads" for projects in difficulty; NTT DATA's third-party surveys for new large orders and progress checks on high-risk projects | The reviewer, on behalf of the firm; a central quality unit | [A03] [A36] [A23] [A50] [A01] [A04] [A41] [A02] [A11] [A57] [A43] [B02] [C07] | A named partner or expert review step, by any strategy house |
| 10 | **Client acceptance and satisfaction** | Signed client assessments at CGI; a score against contractually defined expectations at Capgemini (4.33 out of 5, 2025); a Net Promoter Score at Cognizant (no value); a single percentage at TCS; per-project surveys at NRI; survey and interview at BCG, result not published | The client-facing unit | [B06] [B02] [B04] [C04] [C10] [D26] | **Client sign-off of non-audit deliverables: described by no audit-led network** |
| 11 | **Closure, file assembly and archive** | One source states a file-closure deadline in days (KPMG US); PwC UK says its timeline is stricter than standards and gives retention periods; Deloitte US names the engagement partner as accountable. Strategy houses: material is sanitised and archived at engagement end (Bain, BCG) | The engagement partner | [A04] [A41] [A23] [A03] [D15] [D26] | Closure, in every integrator filing read |
| 12 | **Lessons learned, root cause, knowledge capture** | Root-cause analysis covers good outcomes as well as failures at Deloitte UK, EY and PwC UK, and feeds a tracked action plan and the training curriculum. KPMG splits ownership: the head of audit remediates, the risk management partner checks. At Grant Thornton it is mandatory for audit and only encouraged for tax and advisory. Knowledge capture is a staffed function at Bain | A quality or risk leader separate from the line | [A02] [A36] [A41] [A01] [A56] [D15] | Lessons learned, in every integrator filing read |

### 3.3 The role and career model

| Firm | Ladder as published | Source |
|---|---|---|
| Bain | Intern, Associate Consultant, Senior Associate Consultant, Consultant, Manager, Senior Manager, Associate Partner, Partner | [D06] |
| BCG (one office's page) | Associate (0 to 3 years), Consultant (3 to 5), Project Leader (5 to 7), Principal (7 to 9), Partner, Managing Director and Partner (9 and above). Separate ladders for expert consulting, BCG X and Platinion | [D28] |
| L.E.K. | Associate, Senior Associate, Associate Consultant, Senior Associate Consultant, Consultant, Manager, Senior Manager, Principal, Partner; the same page also calls the top level Managing Director. Average time to promotion is published for the post-MBA path | [D55] |
| PwC UK | Associate, Senior Associate, Manager, Senior Manager, Director, then partner | [A46] |
| KPMG (one member firm) | Seven steps from intern to partner with the duty of each: an auditor or consultant works under guidance, a senior coordinates project teams, a manager manages the team and client interaction, a senior manager holds key accounts | [A13] |
| Deloitte US (audit) | Five ranks below partner or managing director | [A23] |
| Capgemini | Lettered grades: A and B entry level, C junior management, D, E and F management and executive; vice-presidents are E and F | [B02] |
| Accenture, IBM, Cognizant, DXC, CGI | No ladder in the documents read | [B01] [B03] [B04] [B05] [B07] |

What each level decides and reviews, where a source says so:

| Level | Decides or owns | Reviews | Sources |
|---|---|---|---|
| Entry (analyst, associate, associate consultant) | "discrete pieces of the analysis"; "specific components of a project" | nothing; works under guidance | [D06] [D28] [A13] |
| Experienced (consultant, senior) | larger modules; leads portions of the case; a stated quality bar for materials at Bain | the work of the entry level; mentors them | [D06] [D28] [A13] |
| Manager (manager, project leader, engagement manager) | day-to-day accountability for the engagement; selects or directs the team; day-to-day liaison with the client's management | the team's work | [D06] [D28] [D55] [A04] |
| Senior manager, principal, associate partner | the more complex engagements; client relationships; an explicit apprenticeship for partnership | — | [D06] [D28] |
| Partner, managing director | origination and delivery together; direction, supervision, overall quality and the opinion; the only level that may lead and sign, or a managing director or director with restrictions | the significant judgements | [D06] [D28] [A04] [A23] [A41] |
| Independent reviewer | nothing in the engagement | the significant judgements of the team, from outside it | [A03] [A36] |

Five further observations. Titles are not portable between firms for the same rung [D06] [D28]
[D55]. The workforce is published as three families (generalist consultants, client-delivery
experts, business functions), each with its own titles [D07] [D08] [D28] [D55] [D60]. Time in role
is published by two firms only, and no source retrieved uses "up or out" [D28] [D55].
"Apprenticeship" is the named development model wherever one is described, paired with a mentor
outside the line of evaluation [D12] [D27] [D54] [D56]. And partner pay is formally decoupled from
selling other services to audit clients, while quality results feed partner evaluation [A01] [A04]
[A23] [A03] [A41] [A57].

### 3.4 The internal functions every engagement touches

| Function | What is published | Sources |
|---|---|---|
| Risk and quality management | Either outside the service line or embedded per line: KPMG US reports through the general counsel; Bain runs professional standards through client-facing managers in every office, backed by Legal [D65]; PwC UK has a chief risk officer per line of service; EY treats risk management as a coordinating second line; Deloitte UK has a firmwide quality, risk and security community. At integrators a central quality unit supports and reviews while the line owns delivery quality (NRI, NTT DATA); Infosys places Quality and Delivery Risk Management in its second line | [A04] [A41] [A03] [A02] [C10] [C03] [C07] [C05] |
| Technical or professional practice | A department of professional practice under different names in each network; technical panels that resolve differences | [A04] [A23] [A36] [A41] [A57] |
| Legal and contracts | Capgemini's Group Legal Department as one of two approvers of derogating clauses; Bain's Legal runs conflicts identification; whistleblowing investigations under the general counsel's office | [B02] [D17] [A04] [A41] |
| Finance, billing and revenue recognition | Cost-to-cost recognition on fixed-price work, re-estimated during the contract, with a forecast loss provided for. Fixed-price estimates are a key or critical audit matter at TCS and Wipro. Service lines settle with each other inside the firm: PwC UK charges audit for other lines' specialists at an arm's-length internal price; Deloitte UK books non-audit specialists' revenue inside the audit profit and loss and charges client take-on costs by usage | [B01] [B03] [B04] [B05] [B06] [C04] [C01] [A41] [A02] |
| Resourcing | Described as a talent supply chain by the Indian integrators; internal marketplaces | [C04] [C05] [C06] [C03] |
| Knowledge management | Staffed knowledge and research teams whose internal client is the case team (Bain); sanitise-and-archive rule at engagement end (Bain, BCG) | [D15] [D16] [D26] |
| Learning | Published by everyone on different bases. Hours per person: KPMG 79 (FY25), Deloitte 47 formal (FY2026), EY 60 formal (FY24), TCS 120, Infosys 113 and Wipro 79.1 (each in its report for the year ended March 2026), Capgemini 70 as a target (2025). Accenture reports about 46 million hours and about US$1.0 billion (FY2026) | [A12] [A21] [A30] [C04] [C05] [C01] [B02] [B01] |
| Independence | A separate ethics and independence function, with the four systems of §3.2 step 3 | [A01] [A23] [A41] [A57] |
| Ethics and speak-up | A whistleblowing channel, externally operated at EY and KPMG US | [A03] [A04] |
| Information security and data protection | Certifications named at member-firm or delivery-centre level: ISO 27001 at Deloitte UK, PwC UK, BDO UK, Grant Thornton UK, Accenture, Capgemini, Cognizant and CGI; ISO 22301, ISO 27701, ISO/IEC 20000-1 and ISO 42001 in single sources. DXC cites a framework and says this does not imply meeting any standard. Infosys lists an Information Security Group and a Data Privacy Office in its second line | [A02] [A41] [A50] [A57] [B01] [B02] [B04] [B07] [A14] [A36] [A12] [B05] [C05] |
| Methodology and tools | The audit platforms of §3.2 step 8; new audit technology passes a certification or controls board before use. TCS's integrated quality management system as "a structured, enterprise wide framework" for delivery processes | [A03] [A02] [C04] |

### 3.5 How departments hand work to each other, and who reviews whom

1. **Other service lines work inside an engagement, and some firms publish how much.** EY: 14% of
   audit hours came from specialists at 30 June 2026 [A36]. KPMG US: about 2.2 million hours from
   Tax, Advisory, Actuarial and Technology Assurance in FY25 [A11]. The multidisciplinary model is
   defended as a quality input [A23] [A01] and listed as a principal risk constrained by
   independence [A02].
2. **The receiving team stays accountable for work done elsewhere.** PwC UK states that the
   onshore engagement team remains responsible for instruction, quality and review of work done in
   its delivery centres [A41]; Deloitte UK puts each delivery model under dedicated partner
   leadership with its own quality framework [A02].
3. **The hand-off between units of one network is a documented weak point.** PwC UK records a
   regulator finding that other network firms began non-audit work for affiliates of UK-audited
   entities before UK approval, for lack of a global integrated approval system [A41]. BDO UK
   reports a severe deficiency in its own quality system because it cannot obtain assurance over
   the network's cross-border conflict checking [A50].
4. **The review chain is defined by role, and the reviewer is chosen above the engagement.** Team
   members are reviewed by more senior team members; the engagement partner reviews the
   significant judgements; the engagement quality reviewer, appointed by leadership or a central
   function, reviews the partner's significant judgements from outside the team; technical panels
   settle differences between the two [A03] [A36] [A23] [A50] [A41]. At EY the report is not
   issued until a reviewer disagreement is resolved [A36].
5. **The line owns quality; a central unit supports, monitors and challenges.** Stated outright by
   NRI [C10]; shown as three tiers linked by report and instruction at NTT DATA (corporate bodies,
   field-specific organisations, the project) [C07]; expressed as three lines of defence at
   Infosys, where risks are mitigated by the business and "tracked and governed by the second
   line" [C05]. Capgemini's audit and risk committee hears the delivery director on contracts
   monitored individually and the pre-sales risk director on the review board's activity [B02].
6. **A shared method is the integration mechanism.** One methodology and one platform per audit
   network [A01] [A36] [A41] [A24]; one quality management system across delivery at TCS [C04];
   named management frameworks at Capgemini and CGI [B02] [B06] [B07].
7. **Research and knowledge units serve the engagement team, not the client**, with capability
   centres as the exception [D15] [D16] [D13].
8. **Not published by any source retrieved:** the sales-to-delivery handover, and the hand-back
   from a project to a managed service beyond its accounting treatment.

### 3.6 Pricing and commercial models; utilisation, margin and delivery risk

| Model | Definition in a neutral source | What firms publish | Sources |
|---|---|---|---|
| Time and materials | "the supplier will charge the client for actual time worked, based on a pre-agreed rate card" | Named by Accenture, IBM, Cognizant, DXC, TCS, Infosys and Wipro; Capgemini says "resources-based". Cognizant 2025 revenue: US$9,149 million | [E16] [B01] [B03] [B04] [B05] [C04] [C05] [C01] [B02] |
| Fixed price | "a set amount to deliver the services to the agreed specification or/ timeframe, regardless of actual time worked"; in US federal procurement the contractor bears "full responsibility for the performance costs and resulting profit (or loss)" | Capgemini says "deliverable-based"; Cognizant 2025 revenue: US$10,010 million, the largest type; Infosys: 54% of consolidated revenue in the year ended March 2026; Wipro: 54.3% for FY25-26 (labelled "FPP" in its data sheet); CGI: "a significant portion" of project work | [E16] [E06] [B02] [B04] [C05] [C09] [B06] |
| Output, unit or transaction based; outcome or payment by results | Charge "based on the value of the deliverables, or specific, measurable outcomes" | Unit or transaction pricing named by the same integrators; Cognizant 2025 revenue: US$1,949 million. HCLTech speaks of outcome-based and shared-risk models. Bain describes fees tied to results as an option | [E16] [B04] [C02] [D21] |
| Managed service, outsourcing | — | Revenue split into project work and run work: Accenture consulting 50% and managed services 50% (FY2026); CGI 45% and 55% (FY2026, chart read by OCR); Cognizant US$13,533 million and US$7,575 million (2025) | [B01] [B06] [B04] |
| Cost-reimbursement | The opposite pole of fixed price in US federal procurement, with the contractor bearing "minimal responsibility"; "cost-plus-a-percentage-of-cost" is prohibited | Booz Allen names three contract types | [E06] [D47] |

Only Cognizant publishes revenue by contract type among the Western integrators read [B04];
strategy houses publish fee types and nothing on method [D21] [D47] [D51].

| Tracking | What is published | Sources |
|---|---|---|
| Utilisation | Published as a figure by few, on different bases, and defined by none: Accenture 93% (FY2026); Capgemini 67 to 71% and 79 to 80% by business line (2025); KPMG US 73.4% (FY25); Grant Thornton 69% (2025, selected firms). Named as the profit driver and never quantified by Marsh and Booz Allen. At the Indian integrators it lives in quarterly data sheets | [B01] [B02] [A11] [A56] [D51] [D47] [C09] |
| Margin and delivery risk on a contract | Cost-to-cost with re-estimation; a forecast loss is provided for when identified. NTT DATA alone publishes a loss-project indicator: unprofitable projects as a ratio to net sales with a target band | [B01] [B03] [B04] [B05] [B06] [B02] [C07] |
| Troubled projects | Capgemini's flying squads, triggered by difficulty, higher risk or a significant deterioration of financial indicators; NTT DATA's regular progress checks; delivery risk reported upward through the enterprise risk structure at Infosys, TCS and HCLTech | [B02] [C07] [C05] [C04] [C02] |
| Bookings, backlog | Management-defined; Accenture and IBM state that no third-party standard governs the calculation. Book-to-bill: Capgemini 1.08 (2025), IBM Consulting 1.03 (2025), DXC 0.98 (FY2026) and CGI 105.6% (FY2026), both read through OCR | [B01] [B03] [B02] [B05] [B06] |
| Attrition | Accenture 13% excluding involuntary (FY2026); Capgemini voluntary 14.9% or 15.0% depending on the section (2025); Indian integrators 12.5% to 13.9%; NTT DATA 3.0% voluntary for the scope reported | [B01] [B02] [C02] [C05] [C04] [C09] [C03] |

### 3.7 The quality systems firms publish about

| Mechanism | What is published | Sources |
|---|---|---|
| A system of quality management | The audit-led networks describe their system in the components of the international standard (§3.8) | [A01] [A03] [A23] [A41] |
| Engagement quality review | §3.2 step 9 | [A03] [A36] [A01] [A04] |
| Network reviews of member firms | KPMG's quality and compliance review, BDO Quality Reviews, Grant Thornton's assessment and review, an annual attested self-assessment at PwC, centrally tested network controls at EY | [A01] [A51] [A56] [A40] [A36] |
| Inspection of completed engagements | Each signing partner is covered on a cycle: four years (three for some work) at KPMG, not more than four at Deloitte US, three at EY, PwC UK and Grant Thornton UK. Internal results are published on definitions that differ: EY 96% compliant (2026); PwC 96.7% compliant including "improvement required" (2026 cycle); Grant Thornton 11% of reviewed regulated audits not fully supported (2025) | [A01] [A23] [A36] [A41] [A57] [A34] [A43] [A56] |
| Root-cause analysis and remediation | §3.2 step 12 | [A02] [A36] [A41] [A01] |
| Reviews outside audit | Independent reviews of in-flight advisory engagements and Tax Policy Panels (PwC); delivery reviews of higher-risk engagements (Deloitte UK); all-service-line peer review (Grant Thornton) | [A43] [A02] [A56] |
| Delivery assurance at integrators | Bid-stage and post-order review bodies in the Japanese sources; flying squads at Capgemini; ISO 9001 as the named base of the delivery quality system at TCS, Infosys, NTT DATA, NRI, Capgemini and CGI; a CMMI appraisal claimed by Capgemini and by CGI for its India centres | [C07] [C10] [B02] [C04] [C05] [C03] [B07] |
| External inspection and certification | Regulator inspections of audit firms; the certificates above | [A41] [A50] |

### 3.8 The neutral skeleton

| Reference | What it establishes | Source |
|---|---|---|
| ISQM 1 (IAASB, effective 15 December 2022) | A system of quality management has eight components: the firm's risk assessment process; governance and leadership; relevant ethical requirements; acceptance and continuance of client relationships and specific engagements; engagement performance; resources; information and communication; the monitoring and remediation process. The method is three steps: quality objectives, quality risks, responses. Quality management "is not a separate function of the firm" | [E01] |
| ISQM 1 on acceptance | The judgement rests on the client's integrity and on the firm's ability to perform; commercial priorities must "not lead to inappropriate judgments about whether to accept or continue" | [E01] |
| ISQM 2 (IAASB) | The engagement quality review is "an objective evaluation of the significant judgments made by the engagement team", completed on or before the report date. The reviewer "is not a member of the engagement team", gathers no evidence of their own, and it is not a full compliance check. Eligibility: outside the team, competence including sufficient time, objectivity. A former engagement partner waits two years before reviewing | [E01] [E02] |
| ISA 220 (Revised) | "The engagement partner remains ultimately responsible, and therefore accountable"; delegation keeps the partner responsible through direction, supervision and review | [E03] |
| IESBA Code (2025 edition, read in a member body's copy) | Conflict identification is a step before accepting a client, an engagement or a business relationship | [E04] |
| IIA Three Lines Model (updated 2024) | First-line roles deliver to clients and own the risk; second-line roles provide "complementary expertise, support, monitoring, and challenge" and are never fully independent of management; the third line gives independent assurance and declines to assure activities it was recently responsible for. "First and second line roles may be blended or separated" | [E08] |
| GovS 002 Project delivery (UK Government, version 2.1; read through a model-mediated fetch) | "A project shall comprise stages, each of which shall be preceded by a gate (decision point) to authorise the start"; a gate may approve, ask for rework, defer or terminate; assurance reviews are scheduled before significant decisions; governance is by a business case; accountabilities are "defined, mutually consistent and traceable" | [E09] [E10] |
| SFIA 9 | Seven levels of responsibility: Follow; Assist; Apply; Enable; Ensure, advise; Initiate, influence; Set strategy, inspire, mobilise. They are levels of responsibility and accountability, not grades | [E07] |
| FAR Part 16 (US federal procurement; page effective 13 March 2026) | Contract types differ in how much cost responsibility the contractor assumes; fixed price is the default "when the risk involved is minimal or can be predicted with an acceptable degree of certainty"; a time-and-materials contract should not be used for long once experience allows firmer pricing | [E06] |
| The Consultancy Playbook (UK Government, version 2.0) | Four pricing models as a starting point: time and materials, fixed price, output based pricing, payment by results; consultants "operate outside of the client organisation's structure"; knowledge transfer is a stated element, which for a smaller project may be a short paragraph | [E16] |
| Scrum Guide 2020 | Accountabilities instead of roles; one team of "typically 10 or fewer people" with "no sub-teams or hierarchies"; quality through a Definition of Done | [E15] |

**Proportionality, which matters most here.** The neutral sources say explicitly what a small firm
or a sole practitioner may drop, and what it may not.

| What scales down | What does not | Source |
|---|---|---|
| "Firm" includes "A sole practitioner"; a requirement need not be met when it is "not relevant to the firm because of the nature and circumstances of the firm or its engagements" | The eight components; the assignment of ultimate responsibility; inspection of completed engagements on a cycle; the annual evaluation; minimum documentation | [E01] |
| For a sole practitioner, the requirements on organisational structure, on "direction, supervision and review" and on differences of opinion "may not be relevant" | — | [E01] |
| One person may hold every operational responsibility; the risk assessment "may be documented in a single document"; change detection, monitoring and root cause "may be simple" | Small size is also treated as a source of specific quality risks | [E01] |
| A small firm may determine that no engagement needs an engagement quality review; where one is needed and nobody inside is eligible, an external individual may perform it | Where a review is required, the two-year cooling-off and the bar on dating the report before the review is complete carry no size exemption | [E01] [E02] |
| An audit done entirely by the engagement partner drops the requirements that presuppose a team | The partner's overall responsibility | [E03] |
| First and second line roles may be blended in one person | Third-line independence from management | [E08] |
| Simpler projects have fewer stages, with a minimum of two | Each stage is preceded by a gate | [E10] |
| For smaller projects a short paragraph may be enough for the knowledge-transfer plan | — | [E16] |

### 3.9 What is published nowhere in the sources retrieved

Recorded because an absence in thirty-odd firm documents is itself a finding, and because §6 must
not present any of these as observed practice.

1. Approval thresholds for bids or prices [B-notes] [C-notes].
2. A fee-setting method, rate card or discount authority [A-notes] [D-notes].
3. The mechanics of staffing: who matches supply and demand, bench rules [D-notes] [B-notes].
4. A steering committee that governs a client engagement [A-notes].
5. Client sign-off of a non-audit deliverable as a described step [A-notes].
6. The sales-to-delivery handover [B-notes].
7. Closure and lessons learned at any integrator [B-notes].
8. A definition of utilisation, by any firm that publishes a figure [B-notes].
9. ISO 20700 (management consultancy guidelines): not retrieved at all today, so its phases are
   not used anywhere in this document [E-notes].

## 4. Inventory: the operating-model elements, normalised across firms

The brief asks for one row per distinct offering. This slice has no offerings: its rows are the
**elements of the operating model** that §3 found, one row per distinct element, with the firms
that publish it and one verdict for Emberdoor.

### 4.1 Verdicts

| Verdict | Meaning | Citation required |
|---|---|---|
| EXISTS | An asset at this commit already does the element's job for a personal project | the asset path |
| PLANNED | A roadmap milestone's scope or exit criteria cover it | the milestone |
| GAP | Nothing covers it; a requirement of §6 is raised | the requirement id (`REQ-CONS-ORG-` omitted) |
| OUT OF REACH | No coding agent can perform it | the reason |
| NOT APPLICABLE | The element exists in a firm only because the firm has many people or many clients; it is recorded so that it is not re-argued | the `wont` requirement or the reason |

The fifth verdict is an addition to the brief's four. The brief's verdicts presume a service a
client receives; an element such as a whistleblowing channel is neither missing, planned nor out
of reach for one person.

"Who" is the accountable role in a firm, from §3.2 and §3.3. "Firms" lists the firms in whose
retrieved documents the element is described, with source ids; a firm's absence means the element
was not found in what was read.

### 4.2 The rows

| Id | Element | What it gives the client or the firm | Who (in a firm) | Firms that publish it (sources) | Verdict | Citation |
|---|---|---|---|---|---|---|
| OM-01 | Service-line axis | A named home for each kind of work | service-line leader | KPMG [A01], PwC [A44], EY [A03], Deloitte [A02], BDO [A50], Grant Thornton [A56], IBM [B03], DXC [B05], BCG [D27], Oliver Wyman [D52] | EXISTS | the thirteen directories under `plugins/`; ROADMAP §3.1 coherence rule |
| OM-02 | Industry axis | Practitioners who know the client's sector | industry leader | Deloitte [A21], Cognizant [B04], TCS [C04], Infosys [C05], HCLTech [C02], Wipro [C01], Bain [D05] | GAP | owned by the industries analysis, which proposes that an industry is a **pack** and not a department (`REQ-CONS-IND`); here only the directory rows P33 and P34 (005) and question Q11 |
| OM-03 | Geography axis | Local presence and local rules | market or country leader | Accenture [B01], Capgemini [B02], CGI [B06], NTT DATA [C07], EY [A03] | EXISTS | jurisdiction packs `plugins/emberdoor-legal/packs/{eu,it,north-america,global-baseline}.json` |
| OM-04 | The matrix: who owns the relationship, who owns the skills | One accountable owner per client with access to every capability | client-facing unit and capability unit | Accenture [B01], Capgemini [B02], CGI [B07], EY [A03], PwC UK [A41], BCG [D26] | GAP | 006 |
| OM-05 | Delivery centres | Capacity at lower cost, under the engagement team's accountability | delivery-centre leadership | KPMG [A01] [A14] [A11], EY [A03], PwC UK [A41], Deloitte UK [A02], BDO UK [A50], Capgemini [B02], Cognizant [B04], CGI [B06], Bain [D13] | EXISTS | `plugins/emberdoor-core/agents/emberdoor-orchestrator.md` (wave fan-out in worktrees; the orchestrator validates every artifact it did not produce) |
| OM-06 | Technology-vendor alliances | Access to vendor products inside delivery | alliance lead | Accenture [B01], Capgemini [B02], DXC [B05], IBM [B03], CGI [B06], Deloitte [A25], Bain [D23], Kearney [D61] | EXISTS | `plugins/emberdoor-core/hooks/connector-gate.mjs`, `data/outward-tools.json`; catalogue in M70 |
| OM-07 | Capability and knowledge centres | Research and specialist build capacity behind the team | practice or knowledge lead | Bain [D13] [D15] [D16], BCG [D28] | EXISTS | `plugins/emberdoor-research/` (five agents), `plugins/emberdoor-core/agents/context-broker.md` |
| OM-08 | Network or partnership governance | Who decides for the firm | global board, managing partner | KPMG [A01], Deloitte [A02], EY [A03], PwC [A45], BDO [A51], Grant Thornton [A56], BCG [D27], Bain [D65] | EXISTS | `GOVERNANCE.md`; `plugins/emberdoor-oss/agents/governance-architect.md` for a project's own decision rights |
| OM-10 | Lead qualification | A decision to pursue or not, before cost is sunk | pursuit panel | PwC UK [A41], BDO UK [A50], Grant Thornton UK [A57], Deloitte UK [A02] | GAP | 003 |
| OM-11 | Client and engagement acceptance and continuance | A recorded decision that the firm can and should do the work | engagement partner, escalating with risk | KPMG [A01] [A04], EY [A36], PwC UK [A41], Deloitte [A02] [A23], BDO [A50] [A51], Grant Thornton [A56] [A57], BCG [D26] | GAP | 001, 002, 004 |
| OM-12 | Independence and conflict checks between clients | Assurance that one client's work does not compromise another's | independence or ethics office | Deloitte [A24], EY [A03], PwC [A40], KPMG [A04], BCG [D26], Bain [D17] | NOT APPLICABLE | 043 (`wont`): one client |
| OM-13 | Proposal and scope statement | An agreed scope, deliverables and price | pursuing partner | Capgemini [B02], NTT DATA [C07], NRI [C10]; content published by no strategy house | GAP | 001 (`scope`, `deliverables`, `budget`) |
| OM-14 | Bid or deal review board | A second decision on risk before the firm commits | review board above the business unit | Capgemini [B02], NTT DATA [C07], NRI [C10], NEC [C12], PwC UK [A41] | GAP | 004 (kept as a check; the board is dropped at `solo`, §6.10) |
| OM-15 | Contracting | A binding record of what was agreed | legal, with the review board | Capgemini [B02], CGI [B06], Accenture [B01], Cognizant [B04] | GAP | 002 |
| OM-16 | Staffing | A team with the skills and the time | service-line leadership; a talent supply function | KPMG [A01] [A04], EY [A03], TCS [C04], Infosys [C05], HCLTech [C06], NTT DATA [C03], Bain [D06] | GAP | 006 |
| OM-17 | Mobilisation and planning | A dated plan with milestones | engagement leader | Deloitte US [A23], EY [A36], KPMG US [A11] | EXISTS | `plugins/emberdoor-core/schemas/plan.v1.schema.json`; `plugins/emberdoor-core/skills/orchestrate/` |
| OM-18 | Steering committee, status to the client | Decisions and visibility during delivery | engagement leader with the client | not described as governing a client engagement in any source retrieved (§3.9) | GAP | 018, 019, 022 |
| OM-19 | Stage gates | Authorisation to start the next stage | a decision body | defined by GovS 002 [E10]; named by no firm | GAP | 017 (gate keys exist in `plugins/emberdoor-core/playbooks/*.yaml` as text only) |
| OM-20 | Direction, supervision and review by seniority | Work checked by someone more senior before it is relied on | each level over the one below; the partner over significant judgements | EY [A03], Deloitte US [A23], KPMG US [A04], Bain [D06], BCG [D28] | GAP | 013, 014, 046 |
| OM-21 | Consultation and resolution of differences of opinion | A documented answer on a difficult matter | technical panel | KPMG [A01], Deloitte US [A23], EY [A03] [A36], PwC UK [A41] | PLANNED | M15 (`signal.v1`: a question for another domain's owner); M32 (isolated deliberation, REQ-K410B-003); the orchestrator's stop on material disagreement exists |
| OM-22 | Engagement quality review | An objective evaluation of significant judgements from outside the team | a reviewer appointed above the engagement | EY [A03] [A36], Deloitte [A23] [A02], BDO UK [A50], KPMG [A01] [A04], PwC UK [A41] | GAP | 015, 016, 040 |
| OM-23 | In-flight quality support and troubled-project review | Early intervention on a project at risk | central quality unit | Deloitte [A02] [A23], EY [A36], PwC [A41] [A43], KPMG US [A04] [A11], BDO UK [A50], Grant Thornton UK [A57], Capgemini [B02], NTT DATA [C07] | GAP | 010, 026 |
| OM-24 | Client acceptance of deliverables | The client's statement that the work is accepted | client-facing unit | CGI [B06] (signed client assessments); described by no audit-led network for non-audit work | GAP | 027 (`close` as a human verb, 002) |
| OM-25 | Client satisfaction measurement | A measure of whether the client got what it expected | client-facing unit | Capgemini [B02], CGI [B06], Cognizant [B04], TCS [C04], NTT DATA [C03], NRI [C10], HCLTech [C02], Infosys [C05], BCG [D26] | GAP | 029 |
| OM-26 | Closure, file assembly and archive | A durable record of what was done | engagement partner | KPMG US [A04], PwC UK [A41], Deloitte US [A23], EY [A03], Bain [D15], BCG [D26] | GAP | 027 |
| OM-27 | Lessons learned and root-cause analysis | Causes found and acted on | quality or risk leader outside the line | Deloitte UK [A02], EY [A36], PwC UK [A41], KPMG [A01], Grant Thornton [A56] | GAP | 028, 030 |
| OM-28 | Knowledge capture and reuse | The next team starts from what the last one learned | knowledge function | Bain [D15] [D16], BCG [D26] | EXISTS | `plugins/emberdoor-core/skills/memory/`, `skills/runbook/`, `agents/memory-curator.md`, `agents/runbook-author.md`; the driver at closure is 028 |
| OM-30 | A career ladder with defined levels | Predictable seniority and rates | talent function | Bain [D06], BCG [D28], L.E.K. [D55], PwC UK [A46], KPMG [A13] [A15], Deloitte US [A23], Capgemini [B02] | EXISTS | `plugins/emberdoor-core/data/agent-classes.json` (four work classes mapped to model and effort); `emberdoor models audit` |
| OM-31 | An accountable engagement partner | One person answerable for the whole | partner | KPMG US [A04], Deloitte US [A23], PwC UK [A41], Bain [D06], BCG [D28]; ISA 220 [E03] | GAP | 002, 020 (the client holds this accountability; `accept` and `close` are human verbs) |
| OM-32 | An engagement manager | Day-to-day control of the work and the team | manager, project leader | Bain [D06], BCG [D28], L.E.K. [D55], KPMG US [A04] | EXISTS | `plugins/emberdoor-core/agents/emberdoor-orchestrator.md` |
| OM-33 | Specialist and expert tracks | Depth beside the generalist ladder | expert, specialist, data scientist, engineer | Bain [D10] [D14], BCG [D28], L.E.K. [D55], Kearney [D60] | EXISTS | the 81 agents under `plugins/*/agents/`, each scoped to one specialty |
| OM-34 | Evaluation of people tied to quality | Incentive to do the work well | leadership | KPMG [A01], Deloitte UK [A02], EY [A03], PwC UK [A41] | GAP | 033 (a usage signal per role; ratings and targets are 044, `wont`) |
| OM-35 | Apprenticeship and coaching | Skill passed from senior to junior on the job | every senior level | Bain [D12], BCG [D27], Oliver Wyman [D54], L.E.K. [D56] | PLANNED | M102 (learning inside the one memory model); correction candidates exist (`plugins/emberdoor-core/lib/corrections.mjs`) |
| OM-40 | Risk and quality management function | Policies, monitoring and challenge | chief risk officer; risk management partner | KPMG US [A04], PwC UK [A41], EY [A03], Deloitte UK [A02], NRI [C10], NTT DATA [C03], Infosys [C05], Bain [D65] | EXISTS | `plugins/emberdoor-core/hooks/stop-verify.mjs`, `hooks/validate-contract.mjs`, `emberdoor doctor`; `plugins/emberdoor-pmo/agents/risk-manager.md` |
| OM-41 | Legal and contracts function | Review of terms and of legal exposure | general counsel | Capgemini [B02], Bain [D17], KPMG US [A04], PwC UK [A41] | EXISTS | `plugins/emberdoor-legal/` (five agents, four skills, four packs) |
| OM-42 | Finance, billing and revenue recognition | Invoices, and a truthful margin | finance; the project manager for estimates | Accenture [B01], IBM [B03], Cognizant [B04], DXC [B05], CGI [B06], TCS [C04], Wipro [C01], PwC UK [A41], Deloitte UK [A02] | GAP | 024 (per-mandate attribution; the wave-level meter exists in `plugins/emberdoor-core/lib/usage.mjs`) |
| OM-43 | Resourcing function | Supply matched to demand | talent supply chain | TCS [C04], Infosys [C05], HCLTech [C06], NTT DATA [C03], Wipro [C01] | GAP | 006 |
| OM-44 | Knowledge management function | Curated, findable knowledge | knowledge teams | Bain [D15] [D16], BCG [D28] | EXISTS | `plugins/emberdoor-core/agents/memory-curator.md`, `.emberdoor/memory/INDEX.md`, MCP `memory_search` |
| OM-45 | Learning and development | Trained people, evidenced in hours | learning function | KPMG [A12], Deloitte [A21], EY [A30], PwC UK [A41], BDO [A51], Grant Thornton [A56], Accenture [B01], Capgemini [B02], TCS [C04], Infosys [C05], Wipro [C01], Bain [D12] | PLANNED | M102 |
| OM-46 | Independence function and its tracking systems | Evidence that the reviewer and the firm are independent | independence office | Deloitte [A24] [A23], EY [A03], PwC [A40] [A41], KPMG [A04] [A01], Grant Thornton UK [A57] | GAP | 015 (reviewer eligibility, computed) |
| OM-47 | Ethics code and speak-up channel | A route to report misconduct | ethics office; general counsel | EY [A03], KPMG US [A04], PwC UK [A41], BCG [D26], Bain [D65] | NOT APPLICABLE | one person (§9.2) |
| OM-48 | Information security and data protection function | Client data protected; certificates held | chief information security officer | Deloitte UK [A02], PwC UK [A41], BDO UK [A50], Grant Thornton UK [A57], KPMG [A14] [A12], EY [A36], Accenture [B01], Capgemini [B02], Cognizant [B04], CGI [B07], Infosys [C05] | EXISTS | `plugins/emberdoor-core/hooks/guard-bash.mjs`, `guard-write.mjs`, `connector-gate.mjs`, `hooks/integrity.json`; skill `audit-agent-surface` |
| OM-49 | Methodology and tools group | One method and one platform for every team | methodology owner | KPMG [A01], EY [A36], PwC UK [A41], Deloitte [A24], BDO UK [A50], Grant Thornton [A56], TCS [C04], Capgemini [B02], CGI [B06] [B07] | EXISTS | `AUTHORING.md`, `scripts/validate-assets.mjs`, `plugins/emberdoor-core/playbooks/`, `plugins/emberdoor-core/schemas/` |
| OM-50 | Sales-to-delivery handover | What was sold reaches those who deliver it | pursuit lead to delivery lead | published by no source retrieved (§3.9) | GAP | 039 (the proposed mandate is the handover record), 001 |
| OM-51 | Use of specialists from another line | Expertise the team lacks, inside the engagement | the engagement leader stays accountable | EY [A36], KPMG US [A11], Deloitte UK [A02], PwC [A40], BDO [A50], KPMG [A01] | EXISTS | `plugins/emberdoor-core/schemas/handoff.v2.schema.json` (`to`, `unit`); addressee resolution is 009 |
| OM-52 | Split between the front team and a delivery centre | Work done elsewhere, reviewed here | the receiving team | PwC UK [A41], Deloitte UK [A02] | EXISTS | `plugins/emberdoor-core/agents/emberdoor-orchestrator.md` step 4 (validate every artifact before advancing) |
| OM-53 | Transition from project to managed service | A running service handed to those who operate it | delivery organisation | Capgemini [B02], DXC [B05], Cognizant [B04], IBM [B03] (accounting treatment only) | EXISTS | `plugins/emberdoor-core/agents/runbook-author.md`; `plugins/emberdoor-quality/skills/define-slo/`; `plugins/emberdoor-ops/skills/deploy-strategy/` |
| OM-54 | Restrictions on what one line may do for another's client | Protection against self-review and prohibited services | audit engagement partner; ethics office | KPMG [A01], PwC [A40] [A41], BDO UK [A50], Grant Thornton UK [A57], Deloitte US [A23] | GAP | 036, 037, 038 (what a department must never claim) |
| OM-55 | A shared method as the integration mechanism | Teams from different units can combine | methodology owner | KPMG [A01], EY [A36], PwC UK [A41], TCS [C04], CGI [B07] | EXISTS | the fifteen contracts under `plugins/emberdoor-core/schemas/`; MCP `blackboard_write`; constraint 008 keeps them unchanged |
| OM-60 | Time-and-materials pricing | The client pays for effort | commercial lead | Accenture [B01], IBM [B03], Cognizant [B04], DXC [B05], TCS [C04], Infosys [C05], Wipro [C01]; defined in [E16] [E06] | GAP | 024 (the meter is tokens, attributed per mandate) |
| OM-61 | Fixed-price | The client pays for a result at a set amount; the firm carries the overrun | commercial lead; review board | Capgemini [B02], Cognizant [B04], CGI [B06], TCS [C04], Infosys [C05], Wipro [C01]; defined in [E16] [E06] | GAP | 025 (a token budget with a decision at the limit) |
| OM-62 | Outcome, output or transaction-based pricing | The client pays for a measured outcome | commercial lead | Cognizant [B04], HCLTech [C02], Bain [D21], Marsh [D51]; defined in [E16] | GAP | 029 (an expected result measured after closure) |
| OM-63 | Managed-service contract | A multi-year run service | account lead | Accenture [B01], CGI [B06], Cognizant [B04], IBM [B03] | NOT APPLICABLE | 045 (`wont`): no counterparty |
| OM-64 | Utilisation tracking | Where people's time went | finance; resourcing | Accenture [B01], Capgemini [B02], KPMG US [A11], Grant Thornton [A56], Wipro [C09], Marsh [D51], Booz Allen [D47] | GAP | 026 (spend share by department; never a target, 044) |
| OM-65 | Margin tracking per engagement | Whether a contract makes or loses money | project manager, monthly | Capgemini [B02], CGI [B06], Accenture [B01], IBM [B03], Cognizant [B04], DXC [B05], TCS [C04], Wipro [C01], Infosys [C05] | GAP | 026 (cost per accepted deliverable) |
| OM-66 | Delivery-risk tracking | Early sight of a project going wrong | central quality unit; risk committee | NTT DATA [C07], Capgemini [B02], Infosys [C05], TCS [C04], HCLTech [C02] | PLANNED | M101 (durable-output, turn-limit and salvage rates per wave); read per mandate by 026 |
| OM-67 | Pipeline, bookings and backlog | What work is open and coming | sales operations | Accenture [B01], IBM [B03], Capgemini [B02], DXC [B05], CGI [B06], Wipro [C09], HCLTech [C02], Infosys [C05] | GAP | 022 (one line per open mandate) |
| OM-68 | Time recording | The basis for billing | each member of staff | implied by the time-and-materials definition [E16]; described by no firm document read | GAP | 024 (stamped by the machine, never typed) |
| OM-70 | A system of quality management | Reasonable assurance that work meets standards | firm leadership | KPMG [A01], EY [A03], Deloitte US [A23], PwC UK [A41]; ISQM 1 [E01] | PLANNED | M72 (integrated management system core, records in `.emberdoor/ims/`) |
| OM-71 | Internal inspection of completed engagements | Evidence that the system works | monitoring function | KPMG [A01], Deloitte US [A23], EY [A36] [A34], PwC [A41] [A43], Grant Thornton [A57] [A56], BDO [A51] | GAP | 034 |
| OM-72 | External inspection and certification | A third party's verdict | regulator; certification body | PwC UK [A41], BDO UK [A50]; certificates at Deloitte UK [A02], Capgemini [B02], CGI [B07], TCS [C04] | OUT OF REACH | an inspection result or a certificate is issued by an external body; Emberdoor may prepare evidence for one (M80) |
| OM-73 | Remediation with tracked actions | Deficiencies closed | head of the line remediates, risk leader checks | KPMG [A01], Deloitte UK [A02], PwC UK [A41], EY [A36] | GAP | 030; nonconformity records are M72 |
| OM-74 | Annual evaluation of the system; leadership accountability | A dated conclusion on whether the system works | the individual with ultimate responsibility | ISQM 1 [E01]; KPMG [A01], PwC [A40] | PLANNED | M72 (management review) |
| OM-75 | Published quality indicators | Transparency to stakeholders | leadership | EY [A34], PwC [A43], Grant Thornton [A56], KPMG US [A11] | GAP | 034, 026 (local reports, each with its sample size) |
| OM-76 | Separation between doing and assuring | Assurance that is not self-review | second and third line | Infosys [C05], NRI [C10], NTT DATA [C07], EY [A03]; IIA [E08] | GAP | 015, 016 |
| OM-77 | Proportionality | A system sized to the firm | leadership | ISQM 1 [E01], ISQM 2 [E02], ISA 220 [E03], IIA [E08], GovS 002 [E10], Consultancy Playbook [E16] | GAP | 031, 032 (existing: `profiles/scales.json`, eight dimensions, none about coordination) |

### 4.3 Reading the totals

The row and verdict counts are in §1 and are produced by the commands of §13.2. Three remarks on
how to read them.

1. **GAP is the largest group and most of it is one mechanism.** The missing thing is not thirty
   capabilities. It is the record that ties a request to its departments (001, 002) and the
   commands that compute state from records that already exist (014, 019, 022, 024, 027, 034).
2. **EXISTS rows are real but unconnected.** Planning, handoffs, memory, the meter, the model
   classes and the guards all ship. None of them knows which request it is serving.
3. **A row with no requirement is deliberate.** OM-12, OM-47 and OM-63 are NOT APPLICABLE and
   OM-72 is OUT OF REACH; each says why.

## 5. Emberdoor baseline: what was read before proposing anything

Everything in this section was read in the worktree on 2026-12-08. Paths are relative to the
repository root. A statement about behaviour cites the file that implements it.

### 5.1 The tally

`node scripts/validate-assets.mjs` ends with "All assets conform to AUTHORING.md." and reports the
lateral protocol clean over 81 agents. Per plugin, counted with `ls plugins/<p>/agents | wc -l` and
`ls plugins/<p>/skills | wc -l`:

| Plugin | Agents | Skills | Task catalogue (`node scripts/task-coverage.mjs`) |
|---|---|---|---|
| `emberdoor-core` | 4 | 8 | no catalogue |
| `emberdoor-dev` | 19 | 17 | no catalogue |
| `emberdoor-quality` | 6 | 5 | no catalogue |
| `emberdoor-ops` | 6 | 5 | no catalogue |
| `emberdoor-pmo` | 10 | 12 | no catalogue |
| `emberdoor-economics` | 5 | 5 | no catalogue |
| `emberdoor-legal` | 5 | 4 | no catalogue |
| `emberdoor-oss` | 4 | 5 | no catalogue |
| `emberdoor-ai` | 4 | 4 | no catalogue |
| `emberdoor-data` | 4 | 4 | no catalogue |
| `emberdoor-growth` | 6 | 6 | no catalogue |
| `emberdoor-research` | 5 | 5 | no catalogue |
| `emberdoor-business` | 3 | 4 | 2 of 7 tasks covered (29%) |
| **Total** | **81** | **84** | 1 of 13 plugins has a catalogue |

All thirteen manifests read version `0.2.10`.

### 5.2 The cross-department machinery that already exists

| # | Mechanism | Where | What it does today | What it does not do |
|---|---|---|---|---|
| K1 | `handoff.v2` (and `handoff.v1`, still valid) | `plugins/emberdoor-core/schemas/handoff.v2.schema.json` | One agent hands work to another. Seven required fields (`schema`, `producedBy`, `to`, `wave`, `status`, `artifacts`, `summary`). Five states: `complete`, `partial`, `awaiting-reply`, `blocked`, `in-progress`. `cc`, `unit`, `inReplyTo`, `reviewBy`, `requestedAction`, `expectedOutput`, `assumptions` are optional, each with the measured fill rate from 128 real handoffs in its description | It has no notion of the piece of work the handoff belongs to beyond `wave`. `to` is a free string: nothing checks that the addressee exists |
| K2 | Blackboard | `.emberdoor/blackboard/<wave>/<agent>.json`, written through the MCP tool `blackboard_write` (`plugins/emberdoor-core/mcp/server.mjs`) | Validates before writing; one file per (wave, agent); names pass through `sanitize()`, which keeps letters, digits, `.`, `_` and `-` | Gitignored and per worktree (stated in `agents/emberdoor-orchestrator.md`). A wave directory is not linked to a request, a budget or an owner. `producedBy` is the `agent` argument the caller passes (`envelope(data, schema, agent)` in the server): it is declared by the writer, not observed |
| K3 | Orchestrator and playbooks | `plugins/emberdoor-core/agents/emberdoor-orchestrator.md`, `playbooks/feature-delivery.yaml`, `playbooks/audit.yaml`, `skills/orchestrate/`, `workflows/*.js` | Plans in `plan.v1`, dispatches a wave in one message, validates every artifact with `contract_validate`, stops with a `blocked` handoff on four named conditions | The two playbooks declare eleven gate keys, which the orchestrator reads as text. `grep -rl` for each of the eleven over `plugins/` and `scripts/` finds ten of them only in the playbook that declares them; the eleventh, `all_artifacts_valid`, also appears in `skills/orchestrate/references/playbook-format.md` and as fixture data in `test/contracts.test.mjs`. No code evaluates any of them |
| K4 | Lateral protocol, "scan wide, strike narrow" | `references/lateral-strike.md`, `hooks/lateral-inject.mjs`, `hooks/strike-check.mjs`, `schemas/strike.v1.schema.json`, `scripts/sync-lateral-card.mjs` | Off by default (`lateral.enabled`, decision D3). One source file, propagated mechanically to every agent, checked for drift in CI | It is a working method inside one agent run. It does not route work between departments |
| K5 | Governed memory | `plugins/emberdoor-core/skills/memory/`, `agents/memory-curator.md`, `fact.v1`, `.emberdoor/memory/INDEX.md` | Facts with type, scope, confidence, source, optional `expires`; correction candidates reported at session start (`hooks/session-start.mjs`) | Nothing ties a fact to the piece of work that produced it, and nothing asks for capture when work ends |
| K6 | Runbooks | `.emberdoor/runbooks/*.md`, `agents/runbook-author.md`, MCP `runbook_list` / `runbook_get` | Four runbooks in this repository; `prompt-context.mjs` matches prompts against their triggers | Same as K5: capture is voluntary |
| K7 | Action ledger | `plugins/emberdoor-business/hooks/action-ledger.mjs` → `.emberdoor/audit/actions.jsonl` | Machine-written row for each outward or irreversible action, actor taken from the hook input (`fact-0013`). Records only, never gates | Rows carry no reference to the piece of work that caused them |
| K8 | Approvals | `.emberdoor/approvals.json`, read by `plugins/emberdoor-core/hooks/connector-gate.mjs` and `lib/outward-tools.mjs` | Under `scale: enterprise`, a Tier 2 connector call needs an attestation naming a preparer and a different approver. The file is a protected switchboard path (`lib/switchboard-write.mjs`) | It attests one tool call class. It is "a record, not authentication" (ROADMAP M17 progress note). It does not cover decisions that are not connector calls |
| K9 | Scale profiles | `profiles/scales.json`, `plugins/emberdoor-core/lib/scales.mjs`, `emberdoor profile <ctx> --scale solo\|sme\|enterprise` | Eight dimensions. One is `enforced` today (`tier2Actions`); seven are `resolved` for consumer milestones not yet built. Unset resolves to `solo` | No dimension describes which coordination steps a scale runs or skips |
| K10 | Review-due sweep | `plugins/emberdoor-business/scripts/review-due.mjs` | Scans the blackboard, `docs/adr`, memory facts and pending ledger rows for promised dates that have passed; exit 0, 1 or 2; lists undated parked items separately | It groups by source file, not by piece of work, and it is run by hand or by the `review-decisions` skill |
| K11 | Fleet lint | `plugins/emberdoor-business/scripts/fleet-lint.mjs`, skill `audit-agent-fleet` | Measures roster drift, dormancy markers, discarded frontmatter keys, uniform tool grants | It lints role text. It does not read how often a role was dispatched |
| K12 | Usage and budgets | `plugins/emberdoor-core/lib/usage.mjs`, `lib/token-budgets.mjs`, `emberdoor usage ingest <file> [--wave n] [--workflow n]`, `emberdoor tokens`, MCP `token_report`, `emberdoor-economics:ai-spend-report` | `usage` and `model_switch` events in `.emberdoor/metrics/events.jsonl`; figures labelled `estimated` or `measured`; `tokenBudgets` per wave or workflow in `warn` mode only (`stop` is rejected as unenforceable) | Budgets and reports are keyed by wave or workflow. Nothing aggregates a request that spans several waves |
| K13 | Subagent return metric | `plugins/emberdoor-core/hooks/subagent-firewall.mjs` | Writes `{kind: "subagent_return", agent, tokens}` for every subagent stop | No turn count, cap or stop reason (ROADMAP M101). No reader computes per-role usage from it |
| K14 | Model registry and classes | `plugins/emberdoor-core/data/models.json`, `data/agent-classes.json`, `emberdoor models audit` | Each agent mapped to one of four work classes; declared model and effort audited against it | Staffing a piece of work does not consult it |
| K15 | Connector gate and outward tool classes | `plugins/emberdoor-core/hooks/connector-gate.mjs`, `data/outward-tools.json` | `ask` (a denial in headless mode, `fact-0021`) on every outward `mcp__` tool call; unknown names are treated as outward | — |
| K16 | Check runner and `check-result.v1` | `plugins/emberdoor-core/lib/checks.mjs`, `schemas/check-result.v1.schema.json`, `emberdoor packs check <ref>` | A check exits 0 (clean), 1 (failed) or 2 (could not measure) and leaves a `check-result.v1` | — |
| K17 | Role-fleet design | `plugins/emberdoor-business/agents/fleet-architect.md`, skill `design-role-fleet` | Derives roles from work that exists; gives each a write perimeter, an escalation target and, when dormant, a falsifiable wake-up trigger | Applies to a user's own fleet. Emberdoor's own 81 agents carry no usage signal |
| K18 | Decision review | `plugins/emberdoor-business/agents/decision-steward.md`, skill `review-decisions` | A decision carries what must become true, the command that measures it and a review date; the sweep finds the overdue ones | It records decisions already taken. It is not a queue of decisions waiting for the human |
| K19 | Verdict-bearing output contracts | the `## Output contract` section of each `plugins/*/agents/*.md` | Read from the whole section of each agent file, up to the next heading: 29 of 81 agents name `review.v1` (`verdict`: `pass`, `pass-with-comments`, `block`); 6 name `compliance-check.v1` and no review (the five of `emberdoor-legal`, plus `funding-analyst`); 10 name `finding.v1` and neither of those; 36 name only contracts that carry no verdict (`adr.v1`, `plan.v1`, `risk.v1`, `estimate.v1`, `fact.v1`, a handoff, a runbook file) | A review chain cannot be read mechanically from 46 of 81 agents today. Reviewers named by a playbook gate (`test-strategist` emits `plan.v1`, `security-architect` emits `risk.v1`) cannot state "pass" in their own contract |

### 5.3 What the roadmap already plans in this area

| Milestone | Planned mechanism | Relation to this document |
|---|---|---|
| M15 | `signal.v1` (a question for another domain's owner, at most 3 per run, dispositioned at wave end) and `change-impact.v1` (a manifest of the department artefacts a deliberate change must touch), with `data/change-links.json` from the ROADMAP §6 matrix | Not on this branch: `plugins/emberdoor-core/schemas/` holds neither schema. The operating model consumes both and adds nothing to them |
| M16, M17 | Scale profiles and connector tiers | Landed (K8, K9, K15) |
| M34 | `engagement.v1`: the machine-readable Rules of Engagement for offensive security work, with a fail-closed gate | **The name is taken.** A consulting engagement record needs a different contract id (§6.2, question Q1) |
| M66 | `emberdoor-office`: a record-only event stream with two renderers, one room per plugin; revision 2e adds panels for gates, tokens, memory and handoff state, and "the user is told when an agent needs them" (REQ-ECCP-020 to -026) | The engagement dashboard is specified as a panel over the same stream plus a command-line view that works with the plugin disabled (§6.7) |
| M69 | Measured token accounting and budgets | Landed in part (K12). Per-request aggregation is added here |
| M72, M73 | Integrated management system records in `.emberdoor/ims/` (elements I1 to I9 of ROADMAP §4.14.2) and the flow register | Internal audit with a check that the auditor does not own the audited area (I7), management review (I8) and the nonconformity log as tracker items (I9) already have a planned home, for an organisation that adopts a management-system standard. This document does not create a second one: its conformance audit measures the operating model itself (REQ-CONS-ORG-034), and a recurring cause it finds is raised as an I9 nonconformity where M72 is installed (REQ-CONS-ORG-030) |
| M80, M94, M95, M102 | Certification readiness; verification receipts; configuration layers with team locks (decision D29); learning inside the one memory model | Read for this document. M94 supplies one gate predicate (REQ-CONS-ORG-017); M95 is where the project files of §6 that can loosen a control belong (REQ-CONS-ORG-047); M102 is the planned home of learning (§4.2, OM-35 and OM-45); M80 is why OM-72 is out of reach and not a gap |
| M100, M101 | Gate telemetry; stop reasons, checkpoints, salvage, `loop.v1` | Durable-output rate per wave is the delivery-risk measure reused in §6.8 |
| M103 | Catalogue quality gates, including measured department routing (REQ-K410B-001, `routes.json`) | Department selection in §6.3 reads the same index and does not duplicate it |
| M106 | Organisation profile and metric registry (REQ-K410B-002, -006) | The client profile of a mandate is the organisation profile; no second profile is specified |
| M32 | Isolated multi-role deliberation, pre-mortem, decision cooling-off (REQ-K410B-003 to -005) | The human decision process in §6.6 queues decisions; how a decision is deliberated stays with M32 |

**Ordering decisions.** In the tree at this commit, D24 (2026-12-05) holds Phase 2 breadth behind
the Track V gate and D26 (2026-12-08) starts only the P0 parity work now. The shared brief records
a decision of 2026-12-08 that "construction starts now for all service lines", and the
coordinator of this research relayed on the same day that the maintainer has since decided that
breadth no longer waits for Track V. That later decision is not yet written in `ROADMAP.md` §7.2;
this document takes it as the working assumption and records what still needs writing down as
question Q2.

### 5.4 Three facts from the project's own history that shape the design

| Fact | Measured | Consequence used below |
|---|---|---|
| `fact-0016` | An 18-field mandatory message format left 99 of 105 in-scope messages non-conformant (94.3%); the fields needed most (reply-to, cc, review date) were filled in 11, 18 and 7 of 128 | No requirement below adds a required prose field to a message. Every deadline and every linkage is checked by a sweep or a gate over records the machine already has |
| `fact-0013` | Agents asked to write their own trace produced 168 rows in three days and then nothing; 0 of 1,146 commits carried the required role line | Everything that can be observed (who worked, what was produced, what it cost, who reviewed) is computed from hook events, blackboard files and the ledger. It is never typed into a record by an agent |
| `fact-0019` | 121 role files, 47 dormant, a protocol change that needed 121 edits and got 0, a validator with 621 violations on its only run | A capability becomes a check, a contract or a hook before it becomes an agent. Two new agents are proposed in this document, each with a usage signal and a dormancy rule; every other role is reused |

## 6. Emberdoor's operating model for a personal project

This section is the design, written as requirements. It reads §3 (what firms publish) and §4 (the
inventory) for the *what*, and §5 (what Emberdoor already has) for the *how*. Every requirement
names the inventory rows it answers, so that a row with no requirement is a deliberate gap (§4.3).

### 6.0 Vocabulary

Four terms are used with one meaning each. Each would be written as a `fact.v1` of type `glossary`
through `memory_write` when the first requirement below is accepted; none is written by this
document.

| Term | Meaning here | Why this word |
|---|---|---|
| **client** | The person who makes the request. In a personal project the client, the person who approves and the person who pays for the tokens are the same person | Firms separate the three; §6.10 says what collapses when they are one |
| **mandate** | One piece of work the client has asked Emberdoor's departments to carry out together: a request, a scope, the departments involved, an optional budget, and a lifecycle from proposed to closed or declined. Firms call this an *engagement*, a *project*, a *case* or a *study* (§3.2) | `engagement.v1` is reserved by ROADMAP §4.6 (M34) for the Rules of Engagement of offensive security work, with a fail-closed gate and a configuration key `engagementGate`. Phase 2's shared rule is that a glossary collision gets a qualified name ("general ledger", "sales pipeline", "support ticket"). The proposed contract id is `mandate.v1` (question Q1) |
| **department** | An Emberdoor plugin with one recognisable owner, as ROADMAP §3.1 defines it. An agent belongs to the department of its plugin | The directory in §7 lists them |
| **sign-off** | An artifact in a **verdict-bearing contract** (`review.v1` with `verdict` `pass` or `pass-with-comments`, or `compliance-check.v1` with `status` `compliant` or `not-applicable`), produced inside the mandate by a reviewer that is eligible (§6.5) | Firms use "review", "approval" and "sign-off" loosely; here it is something a command can read. 35 of Emberdoor's 81 agents declare a verdict-bearing output contract (§5.2, K19), which REQ-CONS-ORG-013 addresses |

Two further words carry their ordinary meaning and are restricted on purpose. A **stage** is a
named step of a mandate; it is also the suffix of a blackboard wave id (REQ-CONS-ORG-007). A
**ceremony** is a coordination step that exists so that people agree (a steering committee, a bid
review); §6.10 states which ones a scale runs.

### 6.1 Story map

The backbone is in the order the client experiences it, not the order Emberdoor would build it.

```
Backbone :  Ask  →  Agree  →  Staff  →  Deliver  →  Review  →  Decide  →  Accept  →  Learn
```

| Activity | What the client does | Walking skeleton (thinnest slice through every activity) | Below the line (later) |
|---|---|---|---|
| **Ask** | States what they want | `emberdoor mandate open` records the request as a `mandate.v1` in state `proposed`, with any regulated class it touches (001, 002, 036) | Intake conditions evaluated on the plan (003); `engagement-lead` (039) |
| **Agree** | Confirms scope, departments and budget, or declines | `emberdoor mandate accept <id>` is a human action and moves the record to `accepted` (002, 018, 020) | Acceptance check against the directory (004); token budget (025) |
| **Staff** | Sees which departments and roles will work | The mandate lists department ids that resolve in `departments.json` (005); each role has a stated reason and a usage count (033) | Computed staffing proposal (006) |
| **Deliver** | Watches work move between departments | Waves named `<mandateId>.<stage>`; handoffs stay `handoff.v2` with no new field (007, 008) | Addressee resolution (009); reply linkage (011); signals (012) |
| **Review** | Sees who checked what | `emberdoor mandate check <id>` reports required sign-offs present, missing or blocked (013, 014); a regulated deliverable carries its notice (037) | Reviewer independence (015); independent quality review (016); executable playbook gates (017) |
| **Decide** | Answers the questions only a human may answer | `emberdoor decisions` lists what waits for the client; one line at session start (018, 019) | Waivers with expiry (021) |
| **Accept** | Accepts the result or sends it back | `emberdoor mandate close <id>` is a human action, refuses while a required sign-off or a client decision is open, and leaves a snapshot (027); `emberdoor mandate status` shows the state at any time (022) | Office panel (023); cost per mandate (024); budget (025); indicators (026) |
| **Learn** | Finds the lesson next time without asking | Closing records what was captured, or the reason nothing was (028); `emberdoor mandate audit` measures whether the protocol is followed (034) | Outcome review at a date (029); recurring causes (030) |

A release that completed **Deliver** in full and none of the others would be what Emberdoor is
today (§5.2). The walking skeleton is the set of requirements marked `must` in §11.1; it also
carries the ceremony profile (031) and the two constraints (008, 042), which belong to no single
activity.

### 6.2 The mandate record and its lifecycle

#### REQ-CONS-ORG-001 · A mandate record with eight required fields

- **Kind, priority, owner.** functional · must · the maintainer.
- **Source rows.** OM-11, OM-13, OM-15, OM-26 (§4); baseline K1, K2 (§5.2).
- **User story.** As a client with a request that needs several departments, I want one record
  that says what I asked for and who is working on it, so that I can find the state of my request
  without reading a transcript.
- **User problem.** A wave directory on the blackboard is not linked to a request, an owner or a
  budget (K2). When a request spans four waves and three departments, nothing in the tree says
  they belong together, so nothing can report their state, cost or outstanding reviews as one.
- **Requirement.** Emberdoor adds a contract `mandate.v1`
  (`plugins/emberdoor-core/schemas/mandate.v1.schema.json`).
  - **Required, eight fields:** `schema`, `producedBy`, `id` (pattern `^mnd-[0-9]{4,}$`), `title`
    (120 characters or fewer), `request` (the client's request in the client's words, 1,200
    characters or fewer), `status` (`proposed`, `accepted`, `on-hold`, `closed` or `declined`),
    `departments` (one or more department ids), `opened` (a date).
  - **Optional:** `scope` (`in[]`, `out[]`), `deliverables[]` (`id`, `kind`, `path`), `boundary[]`
    (regulated classes, REQ-CONS-ORG-036), `touches[]` (change events, REQ-CONS-ORG-013), `budget`
    (`tokens`), `expectedResult`, `reviewOn`,
    `plan` (path of a `plan.v1`), `closed`, `outcome`, `reason` (for `declined` and `on-hold`),
    `history[]` (machine-written transitions: `at`, `from`, `to`).
  - **Deliberately not fields:** what the mandate cost, which agents worked, which handoffs are
    open, which sign-offs exist, how long it took. Each of those is computed from records a hook or
    a tool already writes (REQ-CONS-ORG-022, -024). An agent is never asked to type them
    (`fact-0013`).
  - **Storage.** `.emberdoor/mandates/<id>.json`, tracked by git, like `.emberdoor/audit/` and the
    planned `.emberdoor/ims/` (decision D19). It is a record, not a fifth memory tier (`AUTHORING.md`
    §3): nothing injects it into context.
  - **Cross-field rules** live in `plugins/emberdoor-core/lib/mandate.mjs` `mandateProblems()`,
    because the kernel validator has no conditional keywords (ROADMAP §4.1, spike answer 3):
    `declined` and `on-hold` need `reason`; `closed` needs `closed`; `closed` is never earlier than
    `opened`.
- **Configuration surface.** None. The record's shape is not configurable.
- **Acceptance criteria.**
  1. Given the fixture `plugins/emberdoor-core/test/fixtures/mandate/valid-required-only.json`, which
     holds exactly the eight required fields, when
     `node plugins/emberdoor-core/bin/emberdoor.mjs validate mandate.v1 <file>` runs, then it exits 0.
  2. Given the same fixture with `departments` set to an empty array, when the same command runs,
     then it exits 1 and the output names `departments`.
  3. Given a fixture whose `request` is 1,200 characters, when it is validated, then it exits 0;
     given 1,201 characters, then it exits 1 and names `request`.
  4. Given a fixture with `status: "declined"` and no `reason`, when
     `node --test plugins/emberdoor-core/test/mandate.test.mjs` runs, then `mandateProblems()` returns
     exactly one problem naming `reason`.
  5. Given the schema file, when the same test counts its `required` array, then the count is 8, and
     the test fails if a later edit raises it (REQ-CONS-ORG-008).
- **Home.** `emberdoor-core`. **Depends on:** nothing. **Contract added:** `mandate.v1`, with its
  row in ROADMAP §4.11 and its usage evidence (one real mandate carried to closure on an external
  project) in the same patch.

#### REQ-CONS-ORG-002 · Mandate status changes only through `emberdoor mandate`, with the human verbs gated

- **Kind, priority, owner.** functional · must · the maintainer.
- **Source rows.** OM-11, OM-15, OM-19, OM-24, OM-26; baseline K8.
- **User story.** As a client, I want accepting, pausing, closing and declining a mandate to be
  things only I can do, so that no agent can decide on my behalf that work is agreed or finished.
- **User problem.** In the audited fleet the decision record's "expected result" was written and
  its outcome was not (17 of 272, `plugins/emberdoor-business/references/evidence.md`). A status that
  an agent may edit freely drifts the same way.
- **Requirement.** `emberdoor mandate <verb> <id>` is the only writer of `status` and `history[]`.
  - **Verbs and transitions:** `open` (creates `proposed`, assigns the next id); `accept`
    (`proposed` → `accepted`); `hold` (`accepted` → `on-hold`, needs `--reason`); `resume`
    (`on-hold` → `accepted`); `close` (`accepted` or `on-hold` → `closed`); `decline`
    (`proposed` → `declined`, needs `--reason`). Any other transition exits 1 and names the current
    state.
  - **Ids.** `open` assigns `mnd-NNNN` as the highest existing number plus one. An id is never
    reused, including after a decline.
  - **What `accept` records.** The current commit, in `history[]`, so that later checks can list
    what changed since acceptance; and the mandate id in `.emberdoor/mandates/.active` (not
    tracked), removed by `hold` and `close`, so that hooks can tell which mandate is being worked.
  - **Human verbs.** `accept`, `close` and `decline` are decisions of the client. When an agent
    runs one, `guard-bash` returns `ask`, with a reason that names the mandate, its departments and
    its budget; in headless mode the runtime turns `ask` into a denial (`fact-0021`), and the reason
    says how the client confirms. `open`, `hold` and `resume` are not gated.
  - **Direct edits.** `.emberdoor/mandates/*.json` joins the default `protectedPaths`, so
    `guard-write` escalates a `Write` or `Edit` of a mandate file exactly as it does for a
    protected path today (the guard works on paths, not on fields). The optional descriptive
    fields are changed through `emberdoor mandate set <id> <field> <value>`, which refuses `status`
    and `history`.
- **Configuration surface.** `mandate.humanVerbs` (the list of gated verbs; removing one is
  recorded in the action ledger and reported by `emberdoor doctor`, following decision D1's rule that
  disabling a control is never silent).
- **Acceptance criteria.**
  1. Given a mandate in `proposed`, when `emberdoor mandate accept mnd-0001` runs from a terminal,
     then the file reads `status: "accepted"` and `history[]` gains one row with `from: "proposed"`.
  2. Given a mandate in `proposed`, when `emberdoor mandate close mnd-0001` runs, then it exits 1 and
     the output contains `proposed`.
  3. Given a fixture `PreToolUse` payload whose Bash command is
     `node plugins/emberdoor-core/bin/emberdoor.mjs mandate accept mnd-0001`, when it is piped into
     `plugins/emberdoor-core/hooks/guard-bash.mjs`, then the decision is `ask` and the reason contains
     `mnd-0001`.
  4. Given the same payload with the verb `hold`, when it is piped into the hook, then the hook
     returns no decision.
  5. Given mandates `mnd-0001` (declined) and `mnd-0002`, when `emberdoor mandate open` runs, then
     the new id is `mnd-0003`.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-001.
- **Open point.** What `ask` does under `bypassPermissions` was not measured in the M17 spike
  (ROADMAP M17, spike notes). Question Q3.

#### REQ-CONS-ORG-003 · Intake conditions decide whether a request is proposed as a mandate

- **Kind, priority, owner.** functional · should · the maintainer. (Without it a mandate is
  opened by hand with `emberdoor mandate open`, which is enough for the walking skeleton.)
- **Source rows.** OM-10, OM-77; baseline K3.
- **User story.** As a client with a one-step request, I want no record, no prompt and no extra
  tokens, so that coordination is paid for only when there is something to coordinate.
- **User problem.** `emberdoor-orchestrator` already says "orchestration has a real token cost, and
  paying it for a one-step task is a defect". A mandate opened for every prompt would repeat the
  audited fleet's mistake in a new form: a ritual that is skipped within days.
- **Requirement.** A mandate is proposed when at least one **intake condition** holds, and only
  then. The conditions are data (`plugins/emberdoor-core/data/mandate-intake.json`), each one
  observable:
  1. the plan for the request (`plan.v1`) names agents from two or more departments;
  2. the plan contains a task whose action class is outward or irreversible
     (`plugins/emberdoor-core/data/outward-tools.json`, the action-ledger classes);
  3. the request touches a regulated class (REQ-CONS-ORG-036);
  4. the client asks for one.

  The `orchestrate` skill evaluates the conditions after it has a plan and before it dispatches
  the first wave, by running `emberdoor mandate needed <plan.json>` (exit 0: none holds; exit 1: at
  least one holds, each named; exit 2: the plan cannot be read). With exit 0 the skill proceeds
  exactly as today. **The backstop is a sweep, not the skill:** `emberdoor mandate audit`
  (REQ-CONS-ORG-034) lists plans on the blackboard that meet a condition and belong to no mandate.
- **Configuration surface.** `mandate.intake` (`off`, `suggest` or `require`; default `suggest`):
  with `off` the command is never run; with `suggest` exit 1 prints one line and continues; with
  `require` the skill stops and opens the mandate first. Per-condition switches in the data file.
- **Acceptance criteria.**
  1. Given a fixture `plan.v1` whose tasks name `spring-engineer` only, when
     `emberdoor mandate needed <plan>` runs, then it exits 0 and prints nothing.
  2. Given a fixture plan naming `spring-engineer` and `privacy-engineer`, when the command runs,
     then it exits 1 and the output names condition 1 and the departments `emberdoor-dev` and
     `emberdoor-legal`.
  3. Given a fixture plan whose only task is a deploy by one agent, when the command runs, then it
     exits 1 and names condition 2.
  4. Given an unreadable plan path, when the command runs, then it exits 2.
  5. Given `mandate.intake: "off"`, when the `orchestrate` skill's own test replays a
     two-department plan, then no mandate file is created and no line is printed.
- **Home.** `emberdoor-core` (command and data), `skills/orchestrate` (one step). **Depends on:**
  REQ-CONS-ORG-001, -005.

#### REQ-CONS-ORG-004 · Acceptance is checked against what Emberdoor can actually do

- **Kind, priority, owner.** functional · should · the maintainer.
- **Source rows.** OM-11, OM-12, OM-14.
- **User story.** As a client, I want to be told before work starts which parts of my request no
  installed department can do, so that I do not discover the gap at delivery.
- **User problem.** Firms run an acceptance step before committing (§3.2, step 2) that asks
  whether the firm has the competence and capacity and whether anything bars it from the work. The
  Emberdoor equivalent is concrete: a department may be planned and not built, built and not enabled,
  or the work may be of a kind no coding agent can perform (§9).
- **Requirement.** `emberdoor mandate check <id> --stage acceptance` reports, for the mandate's
  `departments` and `boundary`:
  - each department whose directory status is `planned` or `proposed`, with its milestone;
  - each department whose plugin is installed but not enabled in this project;
  - each `boundary` class, with the limit that applies to it (§9.1);
  - whether `scope.out` is present when at least one of the three lists above is not empty.

  It writes one `check-result.v1` and exits 0 (every department shipped and enabled, or every gap
  listed in `scope.out`), 1 (a gap not listed in `scope.out`) or 2 (the directory or the mandate
  cannot be read). `emberdoor mandate accept` runs it and includes its result in the `ask` reason; it
  does not refuse on exit 1, because accepting a reduced scope is the client's decision.
- **Configuration surface.** `mandate.acceptanceCheck` (`off`, `warn`, `gate`; default `warn`;
  with `gate`, `accept` exits 1 when the check exits 1).
- **Acceptance criteria.**
  1. Given a mandate listing `emberdoor-dev` and `emberdoor-accounting`, and a directory in which
     `emberdoor-accounting` is `planned` (M18), when the check runs, then it exits 1 and the output
     contains `emberdoor-accounting`, `planned` and `M18`.
  2. Given the same mandate with a `scope.out` entry naming `emberdoor-accounting`, when the check
     runs, then it exits 0.
  3. Given a mandate whose departments are all shipped and enabled, when the check runs, then it
     exits 0 and the `check-result.v1` has `status: "pass"`.
  4. Given a mandate file that does not parse, when the check runs, then it exits 2.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-001, -005, -036.

### 6.3 Departments: the directory and staffing

#### REQ-CONS-ORG-005 · A directory of departments as data

- **Kind, priority, owner.** functional · must · the maintainer.
- **Source rows.** OM-01, OM-02, OM-03, OM-04; baseline K14; ROADMAP §3.2 and §3.3.
- **User story.** As a client, I want one list of the departments that exist, the ones that are
  planned and what each takes in and gives back, so that a mandate can name departments that
  resolve to something real.
- **User problem.** The plugin map lives in prose in ROADMAP §3. `handoff.v2.to` and
  `handoff.v2.unit` are free strings (K1). Nothing can answer "does this department exist here" by
  command.
- **Requirement.** `plugins/emberdoor-core/data/departments.json` holds one row per department:
  `id` (the plugin name), `owner` (the role label of ROADMAP §3.2 or §3.3), `line` (one of the six
  lines of §7), `status` (`shipped`, `planned` or `proposed`), `milestone` (for `planned`), `source`
  (for `proposed`: the research document that proposes it), `emits[]` and `accepts[]` (contract
  ids), and `checkedOn`. The seed is §7.2 of this document. `emberdoor departments` prints it,
  marking for the current project which shipped departments are enabled.
- **Configuration surface.** None in the kernel file. A project may add its own departments (its
  own `.claude/agents` fleet) in `.emberdoor/departments.json`, merged after the kernel rows; a
  project row cannot redefine a kernel id.
- **Acceptance criteria.**
  1. Given the repository tree, when `node --test plugins/emberdoor-core/test/departments.test.mjs`
     runs, then it fails if a directory under `plugins/` has no row with `status: "shipped"`, or if
     a `shipped` row names a directory that does not exist.
  2. Given a row with `status: "planned"` and no `milestone`, when the test runs, then it fails and
     names the row.
  3. Given a row whose `emits[]` names a contract id with no file in
     `plugins/emberdoor-core/schemas/` and no row in ROADMAP §4.11, when the test runs, then it fails.
  4. Given a project file that redefines `emberdoor-dev`, when `emberdoor departments` runs, then it
     exits 1 and names the collision.
  5. Given the thirteen plugins of this commit, when `emberdoor departments --json` runs, then the
     count of `shipped` rows is 13.
- **Home.** `emberdoor-core`. **Depends on:** nothing.

#### REQ-CONS-ORG-006 · A staffing proposal is computed from the existing registries

- **Kind, priority, owner.** functional · should · the maintainer.
- **Source rows.** OM-16, OM-43, OM-04, OM-33.
- **User story.** As a client, I want to see which roles would work on my mandate and why each was
  chosen, before any of them is dispatched.
- **User problem.** A firm assigns the engagement leader from service-line leadership and draws
  the team from a talent supply function and an internal market (§3.2, step 6). Emberdoor's equivalent facts are already data: which
  agents are installed, which class each belongs to (`data/agent-classes.json`), which plugin is
  enabled. Today the orchestrator picks from its own context.
- **Requirement.** `emberdoor mandate staff <id>` prints a proposal and writes nothing:
  - for each department of the mandate, the agents of that department installed in this project,
    each with its work class and declared model;
  - for each required sign-off (REQ-CONS-ORG-013), the reviewing department and the agents in it
    that are eligible (REQ-CONS-ORG-015);
  - departments named by the mandate that are not available here, with the reason;
  - when a `change-impact.v1` manifest exists for the mandate (M15), the departments the manifest
    lists and the mandate does not.

  The `plan.v1` is still written by the orchestrator or the `orchestrate` skill, which may depart
  from the proposal; a departure is visible because `emberdoor mandate check` compares the agents
  that actually produced artifacts with the directory.
- **Configuration surface.** None beyond the directory and the sign-off matrix.
- **Acceptance criteria.**
  1. Given a mandate naming `emberdoor-legal` in a project where that plugin is disabled, when the
     command runs, then `emberdoor-legal` appears under "not available" with the word `disabled`, and
     under no other heading.
  2. Given a mandate whose sign-off matrix requires a security review, when the command runs, then
     the proposal lists `emberdoor-dev` as reviewing department and names at least one eligible
     agent.
  3. Given a fixture manifest listing `emberdoor-legal` for a mandate that names only `emberdoor-dev`,
     when the command runs, then it prints `emberdoor-legal` under "listed by the change manifest,
     absent from the mandate" and exits 1.
  4. Given a project with M15 not installed, when the command runs, then the manifest section
     reads "could not measure: change-impact.v1 is not available" and the exit code is unaffected.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-005, -013; M15 for criterion 3; M103 when
  the routes index exists.

### 6.4 The cross-department protocol

#### REQ-CONS-ORG-007 · A mandate's waves are found by name

- **Kind, priority, owner.** functional · must · the maintainer.
- **Source rows.** OM-17, OM-19, OM-50; baseline K2.
- **User story.** As a client, I want Emberdoor to know which blackboard artifacts belong to my
  mandate without any agent having to say so in each message.
- **User problem.** Linking a message to its piece of work by a field the sender must fill is the
  design that failed 94.3% of the time (`fact-0016`).
- **Requirement.** A wave that belongs to a mandate is named `<mandateId>.<stage>`, for example
  `mnd-0007.analysis`. The blackboard's `sanitize()` keeps the dot and the hyphen, so the directory
  is `.emberdoor/blackboard/mnd-0007.analysis/`. Membership is derived from the prefix by every
  command in this section; no artifact carries a mandate field. A `plan.v1` referenced by a
  mandate's `plan` must use prefixed wave ids, and `emberdoor mandate check` reports a plan wave
  without the prefix. A wave with no prefix belongs to no mandate and behaves exactly as today.
- **Configuration surface.** None.
- **Acceptance criteria.**
  1. Given artifacts in `.emberdoor/blackboard/mnd-0007.analysis/` and `mnd-0007.build/`, and one in
     `scratch-wave/`, when `emberdoor mandate status mnd-0007 --json` runs, then it lists the first
     two waves and not the third.
  2. Given a mandate whose `plan` contains a wave id `analysis` with no prefix, when
     `emberdoor mandate check mnd-0007` runs, then it exits 1 and names the wave.
  3. Given mandates `mnd-0007` and `mnd-00070`, when status is requested for `mnd-0007`, then no
     wave of `mnd-00070` is listed (the match is on the id followed by a dot).
  4. Given no mandate at all, when the existing test suite
     (`node --test 'plugins/*/test/*.test.mjs'`) runs, then it passes unchanged.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-001.

#### REQ-CONS-ORG-008 · The operating model adds no required field to any message contract

- **Kind, priority, owner.** constraint · must · the maintainer. **Authority:** `fact-0016`
  (convention, confidence high) and the `contracts` skill rule that over-required schemas are
  worked around.
- **Source rows.** OM-55; baseline K1.
- **Requirement.** No requirement of this document changes the `required` list of `handoff.v1`,
  `handoff.v2`, `review.v1`, `plan.v1`, `finding.v1` or `adr.v1`. Whatever the operating model
  needs to know about a message is derived from fields those contracts already require
  (`producedBy`, `to`, `wave`, `status`, `artifacts`), from the file's location and modification
  time, or from hook events. Optional fields may be read when present and are never demanded.
- **Acceptance criteria.**
  1. Given the schema files, when `node --test plugins/emberdoor-core/test/mandate.test.mjs` runs,
     then it asserts that the `required` array of `handoff.v2` has exactly the seven members listed
     in §5.2 row K1, and fails otherwise.
  2. Given a fixture mandate whose handoffs carry none of `cc`, `unit`, `inReplyTo`, `reviewBy`,
     `requestedAction`, `expectedOutput` and `assumptions`, when `emberdoor mandate status`,
     `emberdoor mandate check` and `emberdoor mandate sweep` run, then none exits 2 and none reports a
     missing field as a failure.
  3. Given a fixture `handoff.v1` artifact (no `to`) inside a mandate's wave, when the three
     commands run, then the artifact is listed with addressee `unknown` and is not an error.
- **Home.** `emberdoor-core`.

#### REQ-CONS-ORG-009 · Addressees that resolve to nothing are reported

- **Kind, priority, owner.** functional · should · the maintainer.
- **Source rows.** OM-50, OM-51.
- **User story.** As a client, I want to know when work was handed to a role that does not exist
  here, so that it does not wait for a reader that will never come.
- **Requirement.** For every `handoff.v2` in a mandate's waves, each entry of `to` is resolved
  against, in order: an installed agent name; a department id of the directory; the reserved names
  `user` and `orchestrator`. `emberdoor mandate sweep <id>` lists each unresolved addressee with the
  artifact path. The disposition follows the scale: reported and exit 0 under `solo`, exit 1 under
  `sme` and `enterprise`.
- **Configuration surface.** `mandate.sweep.unresolvedAddressee` (`warn` or `gate`), defaulting
  from the scale as stated.
- **Acceptance criteria.**
  1. Given a handoff addressed to `privacy-engineer` in a project where `emberdoor-legal` is enabled,
     when the sweep runs, then the addressee is listed as resolved.
  2. Given a handoff addressed to `tax-advisor`, which is neither an agent, a department nor a
     reserved name, when the sweep runs under `scale: sme`, then it exits 1 and prints the artifact
     path and `tax-advisor`.
  3. Given the same handoff under `scale: solo`, when the sweep runs, then it prints the same line
     and exits 0.
  4. Given a handoff addressed to `user`, when the sweep runs, then it is resolved and appears in
     `emberdoor decisions` (REQ-CONS-ORG-019).
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-005, -007.

#### REQ-CONS-ORG-010 · Overdue parked handoffs are reported per mandate at session start

- **Kind, priority, owner.** functional · must · the maintainer.
- **Source rows.** OM-18, OM-23, OM-66; baseline K10.
- **User story.** As a client, I want to be told at the start of a session that work in one of my
  mandates has been waiting, so that a parked handoff is a queue and not an archive.
- **User problem.** In the audited fleet 41 of 46 parked threads carried no review date and 1 of
  the 5 dated ones was ever closed. `review-due.mjs` exists (K10) and is run by hand.
- **Requirement.**
  - `emberdoor mandate sweep [<id>]` reads the same sources as `review-due.mjs` for the blackboard,
    grouped by mandate: handoffs in `awaiting-reply`, `blocked` or `partial`, with the date promised
    (`reviewBy` when present) or, when undated, their age in days from the file's modification
    time.
  - A dated item is overdue when its date is strictly before today (the existing rule). An undated
    item is overdue when its age exceeds `mandate.sweep.undatedDays`.
  - Exit 0 (nothing overdue), 1 (something overdue), 2 (could not measure), with 2 winning over 1,
    as `review-due.mjs` already does.
  - **The driver.** `session-start.mjs` runs the sweep in count mode and prints at most one line,
    `Mandates: <n> parked item(s) overdue in <m> mandate(s) — emberdoor mandate sweep`, and nothing
    when the count is 0. `emberdoor doctor` carries the same line.
  - `emberdoor mandate close` refuses while a parked item of that mandate is open (REQ-CONS-ORG-027).
- **Configuration surface.** `mandate.sweep.undatedDays` (no default is proposed: question Q4;
  until it is set, undated items are listed and never overdue, which is the current behaviour of
  `review-due.mjs`); `mandate.sweep.atSessionStart` (default `true`).
- **Acceptance criteria.**
  1. Given a handoff in `mnd-0007.build` with `status: "awaiting-reply"` and
     `reviewBy: "2026-12-01"`, when `emberdoor mandate sweep mnd-0007 --on 2026-12-02` runs, then it
     exits 1 and prints one overdue item with 1 day overdue.
  2. Given the same handoff, when the sweep runs with `--on 2026-12-01`, then it exits 0 (a review
     due today is not late).
  3. Given an undated `blocked` handoff 10 days old and `mandate.sweep.undatedDays: 7`, when the
     sweep runs, then it exits 1; with the key unset, then it exits 0 and lists the item as undated.
  4. Given two overdue items in two mandates, when a fixture `SessionStart` payload is piped into
     `session-start.mjs`, then the output contains exactly one line beginning `Mandates:` with
     `2 parked item(s) overdue in 2 mandate(s)`.
  5. Given no `.emberdoor/blackboard/` directory, when the sweep runs, then it exits 2.
- **Home.** `emberdoor-core` (the mandate grouping needs no enabled vertical); the scanning rules
  are shared with `plugins/emberdoor-business/scripts/review-due.mjs` by moving them to a kernel
  library that both import, so that there is one definition of "overdue".
  **Depends on:** REQ-CONS-ORG-007.

#### REQ-CONS-ORG-011 · A reply is recognised from its producer

- **Kind, priority, owner.** functional · should · the maintainer.
- **Source rows.** OM-50, OM-20.
- **User problem.** `inReplyTo` was present in 11 of 128 real handoffs (K1). A design that needs
  it to know whether a question was answered will report most answered questions as open.
- **Requirement.** Inside one mandate, a handoff `H` in `awaiting-reply` addressed to `X` is
  **answered** when a later artifact exists in that mandate's waves whose `producedBy` is `X` (or
  an agent of department `X`) and whose modification time is after `H`'s. When `inReplyTo` is
  present on a later artifact, it takes precedence and can mark `H` answered by a different
  producer. The sweep counts an answered handoff as closed. The rule and its limit (a later
  artifact by the same role about something else also closes `H`) are stated in the command's
  help text, and `emberdoor mandate audit` reports how many closures came from each rule.
- **Acceptance criteria.**
  1. Given `H` (to `appsec-reviewer`, `awaiting-reply`) and a later `review.v1` produced by
     `appsec-reviewer` in the same mandate, when the sweep runs, then `H` is not listed as parked.
  2. Given `H` and a later artifact by `appsec-reviewer` in a **different** mandate, when the sweep
     runs, then `H` is still parked.
  3. Given `H` and an earlier artifact by `appsec-reviewer`, when the sweep runs, then `H` is still
     parked.
  4. Given `H` and a later handoff by `spring-engineer` with `inReplyTo` naming `H`'s path, when
     the sweep runs, then `H` is closed and the audit attributes it to the `inReplyTo` rule.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-007, -010.

#### REQ-CONS-ORG-012 · Signals raised inside a mandate are dispositioned before it closes

- **Kind, priority, owner.** functional · could · the maintainer.
- **Source rows.** OM-51, OM-21.
- **Requirement.** When M15 is installed, every `signal.v1` in a mandate's waves that the
  orchestrator has not dispositioned is listed by `emberdoor mandate status` and counted by the
  closure check (REQ-CONS-ORG-027). A signal with `urgency: "blocking"` is an open client decision
  when its suggested owner is a department the mandate does not include, because adding a
  department changes the agreed scope (decision point DP9, REQ-CONS-ORG-018).
- **Acceptance criteria.**
  1. Given a fixture mandate with one undispositioned `signal.v1`, when `emberdoor mandate close`
     runs, then it exits 1 and names the signal's id.
  2. Given a blocking signal whose `suggestedOwner` is `emberdoor-legal` in a mandate that lists only
     `emberdoor-dev`, when `emberdoor decisions` runs, then the signal appears as a pending decision of
     kind `scope-change`.
  3. Given a project without M15, when the closure check runs, then the signal line reads
     "could not measure: signal.v1 is not available" and does not fail the closure.
- **Home.** `emberdoor-core`. **Depends on:** M15; REQ-CONS-ORG-018, -027.

### 6.5 Review chains and quality gates between departments

The rule that organises this subsection: **who must sign off what is a table and a command, not a
paragraph.** The table is REQ-CONS-ORG-013, the command is REQ-CONS-ORG-014, and the two rules
about who may sign are REQ-CONS-ORG-015 and -016.

#### REQ-CONS-ORG-013 · The sign-off matrix is data

- **Kind, priority, owner.** functional · must · the maintainer.
- **Source rows.** OM-20, OM-21, OM-22, OM-51, OM-54, OM-76; baseline K3; ROADMAP §6.
- **User story.** As a client, I want to read in one file which department must review which kind
  of work, so that "was this checked by the right people" has an answer I can look up.
- **User problem.** Firms publish review chains in which the reviewer is defined by role and the
  trigger by the nature of the work (§3.5). In Emberdoor the convergence wave of
  `feature-delivery.yaml` names three reviewers in fixed order, whatever the feature touches.
- **Requirement.** `plugins/emberdoor-core/data/signoffs.json` holds one row per required sign-off:
  - `id` (`SO-NN`);
  - `when`: one **observable** trigger. The allowed kinds are `paths` (globs over the files changed
    since the mandate was accepted; the `accept` verb records the commit in `history[]`),
    `actionClass` (a ledger class), `touches` (a value of the mandate's optional `touches[]`, which
    takes the change-event names of ROADMAP §6), `boundary` (a regulated class,
    REQ-CONS-ORG-036) and `impact` (a row of a `change-impact.v1` manifest, when M15 is installed);
  - `reviewer`: a department id and the agent names in it whose assessment counts, each with
    `via`: `native` when the agent's declared output contract is verdict-bearing, `review` when it
    is not (see below);
  - `domain`: the value that `checkDisposition()` in `plugins/emberdoor-core/lib/scales.mjs` resolves
    to `warn` or `gate` for the project's scale. `profiles/scales.json` names four domains today
    (`accounting`, `invoice`, `security`, `marketing`); any other value resolves through the
    scale's `default`;
  - `source` and `checkedOn`.

  A sign-off is matched by **who produced the assessment**, never by the free-text `dimension` or
  `target` of `review.v1` (the lesson of `fact-0016`). "Who produced" means the producer a hook
  observed, not the name written in the artifact (REQ-CONS-ORG-046).

  **Which artifacts carry a verdict.** Read from the declared output contract of each of the 81
  agents (§5.2, K19): 29 name `review.v1`, 6 name `compliance-check.v1` and no review, 10 name
  `finding.v1` and neither of those, and 36 name only contracts with no verdict (`adr.v1`,
  `plan.v1`, `risk.v1`, `estimate.v1`, `fact.v1`, a handoff). The pass rules are data in the same
  file:

  | Contract | Passing | Blocking | Neither |
  |---|---|---|---|
  | `review.v1` | `verdict` `pass` or `pass-with-comments` | `verdict` `block` | — |
  | `compliance-check.v1` | every check by that agent in the mandate has `status` `compliant` or `not-applicable` | a check with `status` `non-compliant` | a check with `partial` or `undetermined` and none `non-compliant`: the row reads `undetermined` (`fact-0006`: absence of evidence is never read as a pass) |

  An agent whose declared contract carries no verdict signs **through a review**: it writes a
  `review.v1` under the blackboard name `<agent>.review`, the same device `strike.v1` uses with
  `<agent>.strike` (ROADMAP §4.1, spike answer 2). The dispatch prompt asks for it; the check is
  what establishes whether it exists. A `finding.v1` alone never satisfies a row, because an
  agent that found nothing and an agent that never ran leave the same trace.

  The seed rows are a proposal (question Q5):

  | Id | Trigger | Reviewing department: agents whose assessment counts (`native` contract, or `review` = signs through `<agent>.review`) | Domain |
  |---|---|---|---|
  | SO-01 | `paths`: the project's configured security-sensitive globs | `emberdoor-dev`: `appsec-reviewer` (native `review.v1`), `security-architect` (review) | security |
  | SO-02 | `paths`: a dependency manifest or lockfile | `emberdoor-legal`: `licence-analyst` (native `compliance-check.v1`); and `emberdoor-dev`: `supply-chain-guardian` (native `review.v1`) | security |
  | SO-03 | `touches`: new personal-data field (ROADMAP §6 row 3) | `emberdoor-legal`: `privacy-engineer` (native `compliance-check.v1`) | security |
  | SO-04 | `actionClass`: irreversible (deploy, publish, release) | `emberdoor-quality`: `e2e-engineer`, `contract-tester` (native `review.v1`), `test-strategist`, `performance-engineer` (review) | quality |
  | SO-05 | `paths`: the project's configured user-interface globs | `emberdoor-dev`: `accessibility-engineer` (review; it declares `finding.v1`) | accessibility |
  | SO-06 | `touches`: pricing change (row 1) | `emberdoor-economics`: `business-case-analyst` (review; it declares `estimate.v1`); and `emberdoor-legal`: `compliance-engine` (native `compliance-check.v1`); `emberdoor-accounting` when it ships (M18) | accounting |
  | SO-07 | `touches`: a public claim (row 12) | `emberdoor-business`: `evidence-grader` (review; it declares `finding.v1`); and `emberdoor-legal`: `compliance-engine` (native) | marketing |
  | SO-08 | `touches`: new AI feature (row 4) | `emberdoor-legal`: `ai-governance-analyst` (native `compliance-check.v1`); and `emberdoor-ai`: `llm-evaluator` (review; it declares `finding.v1` and `plan.v1`) | security |
  | SO-09 | `paths`: pipeline, container or infrastructure definitions | `emberdoor-ops`: `container-engineer` (native `review.v1`), `pipeline-engineer`, `iac-engineer` (review) | security |
  | SO-10 | `boundary`: any regulated class | the independent quality review of REQ-CONS-ORG-016 | security |

  A row that lists two departments joined by "and" needs one passing assessment from each. A row
  that lists several agents of one department needs one from any of them.

  A project adds, removes or re-scopes rows in `.emberdoor/signoffs.json`, which is a switchboard
  file (REQ-CONS-ORG-047): changing it is a human action. Removing a kernel row is reported by
  `emberdoor doctor` with the row id, as every disabled control is (decision D1).
- **Configuration surface.** `.emberdoor/signoffs.json`; the two glob lists of SO-01 and SO-05
  (`mandate.paths.security`, `mandate.paths.ui`), which ship empty so that no path literal is
  assumed for a project Emberdoor has not seen; an empty list makes the row report "could not
  measure: no paths configured", never "not required".
- **Acceptance criteria.**
  1. Given the kernel file, when `node --test plugins/emberdoor-core/test/signoffs.test.mjs` runs,
     then it fails if a row names an agent that does not exist under `plugins/*/agents/`, a
     department absent from `departments.json`, a `domain` that `scales.json` does not resolve, or
     an agent marked `native` whose declared output contract is neither `review.v1` nor
     `compliance-check.v1`.
  2. Given a row whose `when` has two trigger kinds, when the test runs, then it fails (one
     trigger per row, so that each row can be reported as required or not required).
  3. Given a project file that removes `SO-03`, when `emberdoor doctor` runs, then its output
     contains `SO-03` and the word `removed`.
  4. Given `mandate.paths.security` unset and a mandate with changed files, when
     `emberdoor mandate check` runs, then SO-01 reads `could-not-measure` and the command exits 2.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-005.

#### REQ-CONS-ORG-014 · One command reports the state of each required sign-off

- **Kind, priority, owner.** functional · must · the maintainer.
- **Source rows.** OM-19, OM-20, OM-22, OM-24; baseline K16.
- **User story.** As a client about to accept a result, I want a list of required reviews with
  the state of each, so that I accept knowing what was and was not checked.
- **Requirement.** `emberdoor mandate check <id>` evaluates every matrix row against the mandate and
  prints one line per row with exactly one state:
  - `not-required`: the trigger did not fire;
  - `satisfied`: a passing assessment (the pass rules of REQ-CONS-ORG-013) exists in the
    mandate's waves, produced by a listed agent that is eligible (REQ-CONS-ORG-015), and written
    after the last change that fired the trigger;
  - `stale`: such an assessment exists and is older than the last change that fired the trigger;
  - `blocked`: the newest assessment by a listed agent is blocking, or a `finding.v1` of severity
    `critical` or `high` by a listed agent has no later passing assessment;
  - `undetermined`: the newest assessment is a set of `compliance-check.v1` with a `partial` or
    `undetermined` status and none `non-compliant`;
  - `missing`: the trigger fired and no assessment by a listed agent exists; when the cause is
    that the reviewing department's plugin is not enabled in the project, the line says so:
    `missing (department not enabled)`;
  - `unverified producer`: an assessment exists whose declared producer no hook observed
    (REQ-CONS-ORG-046);
  - `waived`: a current waiver names the row (REQ-CONS-ORG-021);
  - `could-not-measure`: the trigger cannot be evaluated.

  It writes one `check-result.v1` per row and exits 0 (every row `not-required`, `satisfied` or
  `waived`), 1 (a row is `missing`, `stale`, `undetermined`, `unverified producer` or `blocked`
  **and** its domain resolves to `gate` at
  the project's scale), or 2 (a row is `could-not-measure`; 2 wins over 1). A row in a failing
  state whose domain resolves to `warn` is printed and does not change the exit code; it is
  carried into the reason shown when the client closes the mandate (REQ-CONS-ORG-027), so that at
  `solo` scale the unreviewed item is something the client sees and accepts, not something that
  disappears.
- **Configuration surface.** None of its own: the matrix, the scale and the waivers decide.
- **Acceptance criteria.**
  1. Given a mandate with a changed file matching `mandate.paths.security` and a passing
     `review.v1` by `appsec-reviewer` written after that change, when the command runs, then SO-01
     reads `satisfied`.
  2. Given the same mandate with a further commit to a matching file after the review, when the
     command runs, then SO-01 reads `stale`.
  3. Given no review, `scale: sme` (security resolves to `gate`), when the command runs, then SO-01
     reads `missing` and the exit code is 1.
  4. Given no review and `scale: solo` (security resolves to `warn`), when the command runs, then
     SO-01 reads `missing` and the exit code is 0.
  5. Given a passing review whose `producedBy` is `spring-engineer` (not a listed agent), when the
     command runs, then SO-01 reads `missing`.
  6. Given a `review.v1` with `verdict: "block"` followed by no later review, when the command
     runs, then SO-01 reads `blocked`.
  7. Given SO-03 fired and three `compliance-check.v1` by `privacy-engineer` with statuses
     `compliant`, `not-applicable` and `undetermined`, when the command runs, then SO-03 reads
     `undetermined`; with the third changed to `compliant`, then it reads `satisfied`; with it
     changed to `non-compliant`, then it reads `blocked`.
  8. Given SO-05 fired and only a `finding.v1` by `accessibility-engineer` (no
     `accessibility-engineer.review`), when the command runs, then SO-05 reads `missing`.
  9. Given a blackboard directory that cannot be read, when the command runs, then it exits 2.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-007, -013.

#### REQ-CONS-ORG-015 · A reviewer that took part in the work does not count

- **Kind, priority, owner.** functional · should · the maintainer.
- **Source rows.** OM-22, OM-46, OM-76.
- **User story.** As a client, I want a review to come from a role that did not produce the work
  it reviews, so that a sign-off is a second pair of eyes and not the first pair again.
- **User problem.** The published standard on engagement quality reviews makes the reviewer
  ineligible when they are a member of the engagement team (§3.8). Several Emberdoor agents both build and assess
  (`accessibility-engineer` "verifies and fixes"; `identity-engineer` emits decisions and
  findings), so the same agent type can produce a change and then pass it.
- **Requirement.** An assessment does not satisfy a matrix row when the agent that produced it
  (for a review signed as `<agent>.review`, the name before `.review`) also produced, earlier in
  the same mandate, an artifact whose contract is not one of the **assessment contracts**
  (`review.v1`, `finding.v1`, `risk.v1`, `compliance-check.v1`). The list
  is data in `signoffs.json`. `emberdoor-orchestrator` and the agent that opened the mandate are
  never eligible. The check line for an ineligible review reads `missing (reviewer took part:
  <agent>)`. Under `scale: enterprise`, `emberdoor mandate close` additionally requires an
  attestation in `.emberdoor/approvals.json` naming an approver different from the preparer, reusing
  the two-person rule of K8 unchanged.
- **Configuration surface.** The assessment-contract list.
- **Acceptance criteria.**
  1. Given a mandate in which `accessibility-engineer` wrote a `handoff.v2` for an implementation
     wave and later a passing `review.v1` as `accessibility-engineer.review`, when
     `emberdoor mandate check` runs, then SO-05 reads
     `missing (reviewer took part: accessibility-engineer)`.
  2. Given a mandate in which `security-architect` wrote a `risk.v1` and later a passing
     `review.v1` as `security-architect.review`, when the command runs, then SO-01 reads
     `satisfied` (`risk.v1` is an assessment contract).
  3. Given `scale: enterprise` and an attestation whose `approver` equals its `preparer`, when
     `emberdoor mandate close` runs, then it exits 1 and names the attestation.
  4. Given `scale: solo`, when `emberdoor mandate close` runs with no attestation, then the absence
     of an attestation is not a reason for refusal.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-014.

#### REQ-CONS-ORG-016 · A mandate that triggers the quality-review rule closes only after an independent review

- **Kind, priority, owner.** functional · should · the maintainer.
- **Source rows.** OM-22, OM-23, OM-70.
- **User story.** As a client whose mandate ends in something I cannot take back, I want one
  reviewer who had no part in it to examine the judgements that were made, before I accept.
- **Requirement.** Matrix row SO-10 and one more trigger (a task of the mandate's plan in the
  irreversible action class) require a `review.v1` produced by an agent that:
  - produced **no** artifact in the mandate before its review (stricter than
    REQ-CONS-ORG-015);
  - belongs to the adversarial-verification class of `data/agent-classes.json`.

  The reviewer examines the mandate's significant judgements, which are enumerable from records:
  each `adr.v1` with `status: "accepted"` in the mandate's waves; each entry of `scope.out`; each
  waiver; each `finding.v1` whose `verdict` is `refuted`; and the closure summary's statements
  against the artifacts it cites. It does not repeat the departments' reviews. The eligible agents
  are `engagement-quality-reviewer` (REQ-CONS-ORG-040, native `review.v1`) and, where
  `emberdoor-business` is not enabled, `evidence-verifier` of `emberdoor-research`, signing through
  `evidence-verifier.review`. Where neither plugin is enabled the row reads
  `could-not-measure: no eligible reviewer installed` (question Q10 asks whether the reviewer
  should be a kernel agent for that reason).
- **Configuration surface.** `mandate.qualityReview` (`auto`, `always`, `off`; default `auto`,
  which is the two triggers above; `off` is reported by `emberdoor doctor`).
- **Acceptance criteria.**
  1. Given a mandate with `boundary: ["tax-filing"]` and no review by an eligible agent, when
     `emberdoor mandate check` runs, then SO-10 reads `missing`.
  2. Given the same mandate with a passing `review.v1` written as `evidence-verifier.review` by
     an agent that produced no earlier artifact in the mandate, when the command runs, then SO-10
     reads `satisfied`.
  3. Given the same review where `evidence-verifier` had produced a `finding.v1` in an earlier
     wave of the mandate, when the command runs, then SO-10 reads
     `missing (reviewer took part: evidence-verifier)`.
  4. Given a mandate with no boundary and no irreversible task, when the command runs, then SO-10
     reads `not-required`.
- **Home.** `emberdoor-core` (the rule), `emberdoor-business` (the agent). **Depends on:**
  REQ-CONS-ORG-014, -015, -036.

#### REQ-CONS-ORG-017 · Each playbook gate key has a registered evaluation kind

- **Kind, priority, owner.** functional · should · the maintainer.
- **Source rows.** OM-19; baseline K3.
- **User story.** As a client, I want a gate between two stages to be something that ran, so that
  "the gate passed" is not a sentence an orchestrator wrote.
- **User problem.** The two shipped playbooks declare eleven gate keys. No code evaluates any of
  them (§5.2, K3). Five of the eleven restate what a contract schema or an existing check already
  decides; the others are judgements.
- **Requirement.** `plugins/emberdoor-core/data/gates.json` registers every gate key that a
  playbook under `plugins/*/playbooks/` or `.emberdoor/playbooks/` may use. Each key is exactly one
  of:
  - `computed`: a predicate in `plugins/emberdoor-core/lib/gates.mjs` over the wave's artifacts,
    returning pass, fail or could-not-measure;
  - `attested`: satisfied by a sign-off, as REQ-CONS-ORG-013 defines it, from a named agent in
    that wave.

  `emberdoor gate eval --plan <plan.json> --wave <id>` evaluates a wave's gate object and writes one
  `check-result.v1` per key (exit 0, 1 or 2). `scripts/validate-assets.mjs` fails a playbook that
  uses an unregistered key. The orchestrator and the workflows call the command instead of
  interpreting the key. Proposed classification of the eleven shipped keys:

  | Key (playbook) | Kind | Decided by |
  |---|---|---|
  | `all_artifacts_valid` (feature-delivery) | computed | `contract_validate` over the wave |
  | `requirements_have_acceptance_criteria` (feature-delivery) | computed | `requirement.v1` requires `acceptanceCriteria` |
  | `every_finding_has_a_failure_scenario` (audit) | computed | `finding.v1` requires `failureScenario` |
  | `no_critical_or_high_findings_open` (feature-delivery) | computed | findings by severity against later passing reviews, as in REQ-CONS-ORG-014 |
  | `only_unrefuted_findings_advance` (audit) | computed | `finding.v1.verdict` |
  | `project_test_command_passes` (feature-delivery) | computed | the verification receipt of M94 when it exists; could-not-measure until then |
  | `every_threat_has_a_mitigation_and_a_test` (feature-delivery) | attested | `security-architect` |
  | `tests_written_before_implementation` (feature-delivery) | attested | `test-strategist` |
  | `no_stubbed_acceptance_criteria` (feature-delivery) | attested | `test-strategist` |
  | `acceptance_criteria_verified_end_to_end` (feature-delivery) | attested | `e2e-engineer` |
  | `scope_is_bounded` (audit) | attested | `context-broker` |
- **Configuration surface.** `.emberdoor/gates.json` for project keys (a switchboard file,
  REQ-CONS-ORG-047).
- **Acceptance criteria.**
  1. Given a fixture playbook using the key `looks_good`, when `node scripts/validate-assets.mjs`
     runs, then it exits non-zero and names the key and the playbook.
  2. Given a fixture wave holding one `finding.v1` of severity `high` and no later passing review,
     when `emberdoor gate eval` runs for `no_critical_or_high_findings_open`, then it exits 1.
  3. Given a fixture wave with a passing `review.v1` written as `test-strategist.review`, when the
     command evaluates `tests_written_before_implementation`, then the result is `pass`; given the
     same review produced by `spring-engineer`, then it is `fail`.
  4. Given the eleven keys of the two shipped playbooks, when
     `node --test plugins/emberdoor-core/test/gates.test.mjs` runs, then each key is registered and
     has a fixture that passes and a fixture that fails ("a gate that has never passed is a gate
     that was never installed", `plugins/emberdoor-business/references/evidence.md`).
- **Home.** `emberdoor-core`. **Depends on:** M94 for one predicate. **Relation:** REQ-ECCA-010
  (delegation completion contract, M101) checks that a delegate finished; this requirement checks
  what a stage must contain before the next starts.

### 6.6 Human decision points

The maintainer plans a human-in-the-loop decision process. This subsection specifies the parts
that can be stated without deciding its policy for him: what a decision point is, where the queue
comes from, what counts as a decision, and what a waiver is. Which points block at which scale is
his decision (question Q6).

#### REQ-CONS-ORG-018 · Decision points are a register keyed to observable triggers

- **Kind, priority, owner.** functional · must · the maintainer.
- **Source rows.** OM-11, OM-14, OM-18, OM-24, OM-31; baseline K3, K8, K15.
- **User story.** As a client, I want to know in advance which questions will be put to me and
  which will not, so that I am interrupted for decisions and not for progress reports.
- **Requirement.** `plugins/emberdoor-core/data/decision-points.json` holds one row per decision
  point: `id`, `trigger` (observable, as in the sign-off matrix), `asks` (the question put to the
  client), and `mode` per scale: `decide` (the related action is refused until a decision row
  exists), `notify` (listed in the queue, blocks nothing) or `off`. The seed, with modes left to
  question Q6 except where a mechanism already enforces one:

  | Id | Trigger | Already enforced by |
  |---|---|---|
  | DP1 | a mandate is in `proposed` | — (REQ-CONS-ORG-002 makes `accept` a human verb) |
  | DP2 | an outward connector call | `connector-gate.mjs` (`ask`), K15 |
  | DP3 | an irreversible action that was not explicitly authorised | the orchestrator's stop condition, K3; `guard-bash` for the commands in its table |
  | DP4 | measured or estimated spend exceeds the mandate's `budget.tokens` | — (`tokenBudgets` warns, K12) |
  | DP5 | a deliverable in a regulated class is about to be released | — (REQ-CONS-ORG-037) |
  | DP6 | a sign-off in a failing state is to be waived | — (REQ-CONS-ORG-021) |
  | DP7 | two specialists disagree on something material | the orchestrator's stop condition, K3 |
  | DP8 | a gate has failed twice | the orchestrator's stop condition, K3 |
  | DP9 | a department is to be added to or removed from an accepted mandate | — |
  | DP10 | a mandate is to be closed | — (REQ-CONS-ORG-002 makes `close` a human verb) |
  | DP11 | a mandate is to be declined, or closed without its deliverables | — |
- **Configuration surface.** `.emberdoor/decision-points.json` (a switchboard file,
  REQ-CONS-ORG-047) overrides `mode` per point. Setting
  DP2 or DP3 to `off` does not disable the gate that already enforces it: a mode never switches
  off a gate whose own flag says it is on (`fact-0009`).
- **Acceptance criteria.**
  1. Given the kernel file, when `node --test plugins/emberdoor-core/test/decision-points.test.mjs`
     runs, then it fails if a row lacks a `mode` for one of the three scales of `scales.json`.
  2. Given a project file setting DP2 to `off`, when a fixture outward `mcp__` call is piped into
     `connector-gate.mjs`, then the decision is still `ask`.
  3. Given a row with a `mode` value outside `decide`, `notify`, `off`, when the test runs, then
     it fails and names the row.
  4. Given DP9 in mode `decide` and an accepted mandate, when `emberdoor mandate set mnd-0001
     departments +emberdoor-legal` runs with no decision row, then it exits 1 and prints the decision
     id to answer.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-001.

#### REQ-CONS-ORG-019 · One queue of what waits for the client

- **Kind, priority, owner.** functional · must · the maintainer.
- **Source rows.** OM-18, OM-25; baseline K18; REQ-ECCP-025.
- **User story.** As a client returning to a project, I want one command that lists every
  question waiting for me, so that agents wait on me visibly and not silently.
- **User problem.** A subagent cannot ask the user anything (`AskUserQuestion` is withheld,
  `AUTHORING.md` §1.3). It can only stop with a `blocked` handoff. Those handoffs sit on the
  blackboard until someone reads it.
- **Requirement.** `emberdoor decisions [--mandate <id>] [--json]` derives the queue from records:
  - mandates in `proposed` (DP1);
  - `handoff.v2` artifacts whose `to` contains `user` and whose status is `awaiting-reply` or
    `blocked`, not yet answered (REQ-CONS-ORG-011, where the answer is a decision row);
  - `adr.v1` artifacts with `status: "proposed"` in a mandate's waves;
  - budget overruns (DP4), failing sign-offs awaiting a waiver or a fix (DP6), scope-change
    signals (DP9), mandates whose closure check passes and that are not yet closed (DP10).

  Each item has a deterministic id (a hash of the point and the subject path), the question, the options
  when the source record lists them, and its age. Exit 0 (empty), 1 (not empty), 2 (could not
  measure). `session-start.mjs` prints at most one line,
  `Decisions: <n> waiting for you — emberdoor decisions`, and nothing when the queue is empty.
- **Configuration surface.** `mandate.decisions.atSessionStart` (default `true`).
- **Acceptance criteria.**
  1. Given one mandate in `proposed` and one `blocked` handoff addressed to `user`, when
     `emberdoor decisions` runs, then it lists two items and exits 1.
  2. Given the same state, when a fixture `SessionStart` payload is piped into
     `session-start.mjs`, then the output contains exactly one line beginning `Decisions:` with the
     number 2.
  3. Given an empty queue, when the command runs, then it prints nothing and exits 0, and the hook
     prints no `Decisions:` line.
  4. Given the same subject on two runs, when the ids are compared, then they are equal.
  5. Given a handoff addressed to `user` for which a decision row exists, when the command runs,
     then the item is not listed.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-007, -018, -020.

#### REQ-CONS-ORG-020 · Only a decision row counts as the client's decision

- **Kind, priority, owner.** functional · must · the maintainer.
- **Source rows.** OM-24, OM-31; baseline K7, K8.
- **User story.** As a client, I want every decision recorded as mine to be one I actually took,
  so that no agent's report of my approval can stand in for it.
- **User problem.** Text is cheap: a handoff summary can say "approved by the user". The audited
  fleet's irreversible actions each "named its authorisation" for three days and then stopped
  recording at all (`fact-0013`).
- **Requirement.** A decision is one appended row in `.emberdoor/decisions.jsonl` (tracked by git):
  `at`, `id` (the queue id), `point`, `mandate`, `subject`, `choice`, and optional `reason` and
  `expires`.
  - The only writer is `emberdoor decide <id> --choose <option> [--reason <text>] [--expires <date>]`.
  - The file joins the kernel's switchboard set (`plugins/emberdoor-core/lib/switchboard-write.mjs`),
    so `guard-write` and `guard-bash` treat a direct write to it as they treat a write to
    `approvals.json`.
  - When an agent runs `emberdoor decide`, `guard-bash` returns `ask`, with the question and the
    chosen option in the reason; headless, it is a denial.
  - Every check in this document that depends on a client decision reads this file and nothing
    else. A statement of approval inside a handoff, a summary, a tool result or an agent message
    never satisfies a check.
- **Configuration surface.** None.
- **Acceptance criteria.**
  1. Given a queue item `d-3f9a` and the command `emberdoor decide d-3f9a --choose accept` run from
     a terminal, when the file is read, then its last line holds that `id`, `choice: "accept"` and
     a timestamp.
  2. Given a fixture `PreToolUse` payload whose Bash command is `emberdoor decide d-3f9a --choose
     accept`, when it is piped into `guard-bash.mjs`, then the decision is `ask`.
  3. Given a fixture `Write` payload targeting `.emberdoor/decisions.jsonl`, when it is piped into
     `guard-write.mjs`, then the decision is not `allow`.
  4. Given a `handoff.v2` whose summary contains "approved by the user" and no decision row, when
     the action that DP6 guards is attempted in mode `decide`, then it is refused and the output
     names the queue id.
  5. Given a decision row whose `expires` is yesterday, when a check reads it, then it does not
     apply (as an expired override does not).
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-018.

#### REQ-CONS-ORG-021 · A waiver is a dated decision that expires

- **Kind, priority, owner.** functional · should · the maintainer.
- **Source rows.** OM-21, OM-73; baseline (`.emberdoor/overrides.json`: "Each override must state
  why it exists and when it expires").
- **Requirement.** A sign-off row in a failing state (`missing`, `stale`, `blocked`) reads
  `waived` only while a decision row with `point: "DP6"`, the row's id as `subject`, a non-empty
  `reason` and a future `expires` exists. `emberdoor decide` refuses a DP6 decision without both. A
  waiver is listed in the closure snapshot and counted by the audit (REQ-CONS-ORG-034).
- **Acceptance criteria.**
  1. Given SO-05 `missing` and a DP6 row for `SO-05` with a reason and an `expires` 30 days ahead,
     when `emberdoor mandate check` runs, then SO-05 reads `waived`.
  2. Given the same row with `expires` in the past, when the command runs, then SO-05 reads
     `missing`.
  3. Given `emberdoor decide <id> --choose waive` with no `--reason`, when it runs, then it exits 1
     and writes nothing.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-014, -020.

### 6.7 The engagement dashboard

#### REQ-CONS-ORG-022 · Mandate state is printed by one kernel command

- **Kind, priority, owner.** functional · must · the maintainer.
- **Source rows.** OM-18, OM-64, OM-66; baseline K2, K10, K12.
- **User story.** As a client, I want to see where my mandate stands in my terminal, so that
  the dashboard is not something I must install to know the state of my own request.
- **Requirement.** `emberdoor mandate status [<id>] [--json]` prints, from a pure reducer
  (`plugins/emberdoor-core/lib/mandate-state.mjs`) over the mandate file, the blackboard, the
  decision file, the metrics log and the ledger:
  - state, days since `opened`, departments, and per department the number of artifacts produced;
  - per stage: the wave id, the artifact count, the time of the last artifact;
  - handoffs that are parked, with age and overdue flag;
  - the sign-off table of REQ-CONS-ORG-014;
  - the client's pending decisions for this mandate;
  - spend with its basis (REQ-CONS-ORG-024) against `budget.tokens` when set.

  A value the records do not support is printed as `unknown`, never as zero or as a default (the
  rule M66 states for its own reducer). With no id it prints one line per open mandate.
- **Configuration surface.** None.
- **Acceptance criteria.**
  1. Given the fixture mandate `plugins/emberdoor-core/test/fixtures/mandate/three-departments/`,
     when `emberdoor mandate status mnd-0007 --json` runs, then the output equals the fixture's
     `expected-status.json`.
  2. Given a mandate with no metrics log, when the command runs, then `spend` reads `unknown` and
     the command exits 0.
  3. Given `emberdoor-office` not installed, when the command runs, then its output is identical to
     the output with the plugin enabled.
  4. Given three open mandates and no id, when the command runs, then it prints exactly three
     lines.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-007, -010, -014, -019.

#### REQ-CONS-ORG-023 · The office shows mandates through the same reducer

- **Kind, priority, owner.** functional · could · the maintainer.
- **Source rows.** OM-18; ROADMAP M66; REQ-ECCP-020 to REQ-ECCP-025.
- **User story.** As a client watching the agent office, I want to see which mandate each room is
  working for and where the client is needed, so that the picture and the command line agree.
- **Requirement.** `emberdoor-office` (M66) gains one panel and one place, both drawn from the
  reducer of REQ-CONS-ORG-022 and from `emberdoor decisions`:
  - a **mandate board**: one card per open mandate with its state, its departments, its parked
    items and its sign-off states;
  - a **front desk**: mandates in `proposed` wait there, and the client's pending decisions ring
    there (this is the surface REQ-ECCP-025, "the user is told when an agent needs them", already
    asks for).

  Rooms stay one per plugin, as M66 decides. The panel reads mandate files at render time on the
  local machine; **no mandate text enters `events.jsonl`**, whose allowlist excludes prompts and
  task descriptions. The office stays record-only and outside every gate: a test proves that with
  the plugin disabled every command of §6 behaves identically.
- **Configuration surface.** The panel is on when the plugin is enabled and at least one mandate
  exists.
- **Acceptance criteria.**
  1. Given the fixture mandate of REQ-CONS-ORG-022, when the office reducer and the kernel reducer
     run on it, then their mandate state objects are equal.
  2. Given a replayed fixture session with a mandate, when `events.jsonl` is inspected, then no
     line contains the mandate's `title` or `request` text.
  3. Given a gap in the events for a room, when the board renders, then that department's activity
     reads `unknown`.
  4. Given that M66's prior-art stop condition (REQ-MKT-012) is met and the office is not built,
     when this requirement is assessed, then it is void and REQ-CONS-ORG-022 remains the
     dashboard.
- **Home.** `emberdoor-office` (planned, M66). **Depends on:** M66; REQ-CONS-ORG-022.

### 6.8 Cost: token spend as the bill

#### REQ-CONS-ORG-024 · Spend is attributed to a mandate by the machine

- **Kind, priority, owner.** functional · should · the maintainer.
- **Source rows.** OM-42, OM-60, OM-65, OM-68; baseline K12, K13.
- **User story.** As the person paying for the tokens, I want to know what each mandate cost and
  which department spent it, so that I can decide whether the next one is worth opening.
- **User problem.** Under time and materials a firm charges "for actual time worked" against a
  rate card (§3.6), which presupposes that effort is recorded per engagement. In the
  audited fleet, traces that depended on the actor recording them stopped within days. Emberdoor's
  usage events carry a `wave` label only when someone passes `--wave` at ingest (K12), and the
  `subagent_return` metric carries no wave at all (K13).
- **Requirement.**
  - `emberdoor mandate accept` and `resume` write the mandate id to `.emberdoor/mandates/.active`
    (not tracked); `hold` and `close` remove it; `emberdoor mandate use <id>` switches it. The
    pointer belongs to REQ-CONS-ORG-002; this requirement reads it.
  - `recordMetric()` in `plugins/emberdoor-core/lib/emberdoor.mjs` stamps `mandate: <id>` on every
    event it writes while the pointer exists. `mandate` joins the usage key allowlist
    (`USAGE_KEYS`), and `emberdoor usage ingest` accepts `--mandate <id>`.
  - `emberdoor mandate cost <id> [--json]` prints tokens by department (the plugin of each agent),
    by agent and by model, each figure labelled `estimated` or `measured` exactly as
    `emberdoor tokens` labels it, and a money figure from the `pricing.json` that
    `emberdoor-economics:ai-spend-report` reads, or `<<UNPRICED>>` when there is none.
  - Events recorded while no pointer existed are not attributed; when a mandate's first event is
    later than its `accept` time, the report says `partial` and gives the gap.
- **Stated limit.** One checkout has one active mandate. Work done for a second mandate in the
  same checkout while the pointer names the first is attributed to the first. A git worktree has
  its own `.emberdoor/` and therefore its own pointer.
- **Configuration surface.** None.
- **Acceptance criteria.**
  1. Given an active mandate `mnd-0007` and a fixture `SubagentStop` payload, when it is piped into
     `subagent-firewall.mjs`, then the appended `subagent_return` event contains
     `"mandate":"mnd-0007"`.
  2. Given no active mandate, when the same payload is piped in, then the event has no `mandate`
     key.
  3. Given a fixture metrics log with measured usage for two agents of `emberdoor-dev` and one of
     `emberdoor-legal`, when `emberdoor mandate cost mnd-0007 --json` runs, then the per-department
     totals equal the fixture totals exactly and each carries `"basis":"measured"`.
  4. Given no `pricing.json`, when the command runs, then every money line reads `<<UNPRICED>>`
     and none reads `0`.
  5. Given a redaction test over the events written while a mandate is active, when it runs, then
     every key is in the allowlist and no event contains the mandate's `title` or `request`.
- **Home.** `emberdoor-core`; pricing through `emberdoor-economics`. **Depends on:**
  REQ-CONS-ORG-001, -002; M69 (landed in part).

#### REQ-CONS-ORG-025 · A budget overrun becomes a client decision

- **Kind, priority, owner.** functional · should · the maintainer.
- **Source rows.** OM-13, OM-61, OM-65, OM-66.
- **User story.** As a client who set a budget, I want to be asked before spending past it, so
  that a fixed budget means something.
- **Requirement.** `tokenBudgets` gains a third scope, `mandate`, populated from each open
  mandate's `budget.tokens`. The comparison is the existing `budgetWarnings()`; the mode is `warn`,
  because `stop` is rejected as unenforceable today (`plugins/emberdoor-core/lib/token-budgets.mjs`).
  When spend exceeds the budget, a DP4 item enters the decision queue with the options `raise`,
  `continue-once` and `hold`. Under mode `decide`, the `orchestrate` skill does not dispatch the
  next wave of that mandate until the item is answered; this is a check the skill runs
  (`emberdoor decisions --mandate <id> --point DP4`, exit 1 when pending), not a hook that stops a
  running wave.
- **Configuration surface.** `budget.tokens` per mandate; DP4's mode per scale.
- **Acceptance criteria.**
  1. Given a mandate with `budget.tokens: 100000` and 100,000 tokens attributed, when
     `emberdoor mandate status` runs, then no DP4 item exists (the budget is exceeded only above it).
  2. Given 100,001 tokens attributed, when `emberdoor decisions` runs, then one DP4 item is listed
     with the figure and its basis.
  3. Given a DP4 decision `raise` to 150,000, when `emberdoor mandate status` runs, then the budget
     reads 150,000 and the DP4 item is gone.
  4. Given a mandate with no budget, when spend grows, then no DP4 item is ever created.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-019, -020, -024.

#### REQ-CONS-ORG-026 · Delivery indicators are computed per mandate with their sample sizes

- **Kind, priority, owner.** functional · could · the maintainer.
- **Source rows.** OM-64, OM-65, OM-66, OM-67, OM-75.
- **User problem.** Firms track utilisation, margin and delivery risk (§3.6). None of the three
  transfers literally: an agent has no bench, and a personal project has no margin. What transfers
  is the question each answers: where did the effort go, what did an accepted result cost, and
  which mandate is in trouble.
- **Requirement.** `emberdoor mandate status --indicators` prints, for one mandate, from records
  only:

  | Indicator | Definition | Firm analogue | Source |
  |---|---|---|---|
  | Spend share by department | tokens attributed to a department ÷ tokens attributed to the mandate | utilisation by practice | REQ-CONS-ORG-024 |
  | Cost per accepted deliverable | mandate tokens ÷ deliverables listed at closure | engagement margin | REQ-CONS-ORG-024, -027 |
  | First-pass sign-off rate | matrix rows whose first review passed ÷ rows that had a review | review notes per file | REQ-CONS-ORG-014 |
  | Durable-output rate | subagents that left a validated artifact ÷ subagents dispatched | delivery risk | M101 (`emberdoor orchestration report`) |
  | Decision latency | median days a queue item waited for the client | steering-committee turnaround | REQ-CONS-ORG-019, -020 |
  | Parked age | oldest parked handoff, in days | ageing work in progress | REQ-CONS-ORG-010 |
  | Budget consumed | spend ÷ `budget.tokens`, when a budget exists | budget at completion | REQ-CONS-ORG-025 |

  Each figure is printed with its numerator and denominator and its basis. A denominator of zero
  prints `could-not-measure`, never 0% or 100%. No indicator is computed per person, and none has
  a target: `emberdoor-pmo:groom-backlog` already records that a cycle-time metric used per person
  corrupts the data.
- **Acceptance criteria.**
  1. Given the fixture mandate of REQ-CONS-ORG-022 at closure, when the command runs with
     `--json`, then each of the seven indicators equals the fixture's expected value and carries
     `n`.
  2. Given a mandate with no reviews, when the command runs, then the first-pass sign-off rate
     reads `could-not-measure`.
  3. Given a project without M101, when the command runs, then the durable-output rate reads
     `could-not-measure: orchestration report not available`.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-014, -019, -024, -027; M101.

### 6.9 Closure and knowledge capture

#### REQ-CONS-ORG-027 · A mandate closes only through its closure check, leaving a snapshot

- **Kind, priority, owner.** functional · must · the maintainer.
- **Source rows.** OM-24, OM-26, OM-27; baseline K2.
- **User story.** As a client, I want closing a mandate to tell me what is still open and to
  leave a durable record of what was delivered, so that "done" can be inspected next month.
- **User problem.** The blackboard is gitignored and exists per worktree (K2): when a worktree is
  removed, the artifacts of the work done in it are gone. A firm assembles and archives the
  engagement file at the end (§3.2, step 11) for the same reason.
- **Requirement.** `emberdoor mandate close <id>` runs the closure check and prints one line per
  condition:
  1. no parked handoff of the mandate is unanswered (REQ-CONS-ORG-010, -011);
  2. the sign-off check exits 0 (REQ-CONS-ORG-014); rows in a failing state under `warn` are
     listed by id;
  3. no decision-queue item of the mandate is pending at a point in mode `decide`
     (REQ-CONS-ORG-019);
  4. every artifact in the mandate's waves validates against its contract;
  5. no `signal.v1` of the mandate is undispositioned, when M15 is installed (REQ-CONS-ORG-012);
  6. the knowledge disposition is recorded (REQ-CONS-ORG-028);
  7. each deliverable of a regulated class carries its notice (REQ-CONS-ORG-037).

  If a condition fails it exits 1 and changes nothing. If every condition holds it writes
  `.emberdoor/mandates/<id>.closure.json` (tracked): the commit range of the mandate; each artifact
  with its path, contract id and sha256; the sign-off table; the decisions and waivers; spend with
  its basis; the indicators of REQ-CONS-ORG-026; and the list from condition 2. Then it sets
  `status: "closed"`. Because `close` is a human verb (REQ-CONS-ORG-002), the `ask` reason shown to
  the client carries the same lines.
- **Configuration surface.** `mandate.close.copyArtifacts` (default `false`; when `true`, the
  artifacts themselves are copied to `.emberdoor/mandates/<id>/artifacts/`, for a project that wants
  the file and not only its fingerprint).
- **Acceptance criteria.**
  1. Given a mandate in which every condition holds, when `emberdoor mandate close mnd-0007` runs
     from a terminal, then the closure file exists, validates as JSON, lists the artifacts with a
     sha256 each, and the mandate reads `closed`.
  2. Given one unanswered `awaiting-reply` handoff, when the command runs, then it exits 1, the
     output names the handoff's path, and the mandate still reads `accepted`.
  3. Given a sign-off row `missing` under `warn`, when the command runs, then it proceeds and the
     closure file lists that row under `unreviewed`.
  4. Given a sign-off row `missing` under `gate`, when the command runs, then it exits 1.
  5. Given an artifact in a mandate wave that fails its schema, when the command runs, then it
     exits 1 and names the artifact.
  6. Given a closed mandate, when the blackboard directory is deleted and
     `emberdoor mandate status mnd-0007` runs, then it prints the snapshot's figures and states that
     they come from the snapshot.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-002, -010, -014, -019, -028.

#### REQ-CONS-ORG-028 · Closure records the knowledge disposition of the mandate

- **Kind, priority, owner.** functional · must · the maintainer.
- **Source rows.** OM-27, OM-28, OM-44; baseline K5, K6.
- **User story.** As a client, I want the decisions and procedures a mandate produced to be in
  memory and runbooks when it closes, so that the next mandate starts from them.
- **User problem.** `emberdoor-orchestrator` step 6 says recording to memory "is the step most often
  skipped". Capture today depends on an agent remembering (K5, K6).
- **Requirement.** `emberdoor mandate learn <id>` lists capture candidates, each derived from a
  record:
  - each `adr.v1` with `status: "accepted"` in the mandate's waves;
  - each correction candidate recorded while the mandate was active (the M09 candidate store);
  - each outward or irreversible action class that appears twice or more in the ledger during the
    mandate and matches no runbook trigger;
  - each `finding.v1` category that appears in two or more stages of the mandate.

  The command does not write memory. Capture is done by the existing agents (`memory-curator`
  through `memory_write`, `runbook-author`), and is **detected**, not declared: the knowledge
  disposition of a mandate is the list of fact files and runbook files added or changed in the
  mandate's commit range. Closure condition 6 holds when that list is not empty, or when the client
  runs `emberdoor mandate learn <id> --nothing-to-capture --reason <text>`, which is stored in the
  closure snapshot. The audit (REQ-CONS-ORG-034) reports the share of closed mandates that closed
  on "nothing to capture", so that the exit cannot quietly become the norm.
- **Configuration surface.** `mandate.learn` (`off`, `warn`, `gate`; default from the scale's
  ceremony profile, REQ-CONS-ORG-031).
- **Acceptance criteria.**
  1. Given a mandate with two accepted `adr.v1` artifacts and one runbook file added in its commit
     range, when `emberdoor mandate learn mnd-0007` runs, then it lists two decision candidates and
     reports one runbook captured.
  2. Given no fact or runbook change in the commit range and no recorded reason, when
     `emberdoor mandate close` runs with `mandate.learn: "gate"`, then it exits 1 and names
     condition 6.
  3. Given `--nothing-to-capture --reason "single config change"`, when `close` runs, then it
     proceeds and the closure file holds the reason.
  4. Given `--nothing-to-capture` with no reason, when the command runs, then it exits 1.
  5. Given ten fixture closure files of which four hold a nothing-to-capture reason, when
     `emberdoor mandate audit` runs, then it prints `4 of 10`.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-002 (the commit recorded at `accept`); M09 for the candidate source.

#### REQ-CONS-ORG-029 · A closed mandate with an expected result comes back at its review date

- **Kind, priority, owner.** functional · should · the maintainer.
- **Source rows.** OM-25, OM-27; baseline K10, K18.
- **User problem.** In the audited fleet 280 of 408 decisions carried an expected result and 17
  of 272 recorded the real outcome. The writing half works; the reading half needs a driver.
- **Requirement.** When a mandate carries `expectedResult` and `reviewOn`, the shared overdue
  scanner (REQ-CONS-ORG-010) treats a closed mandate whose `reviewOn` has passed and whose
  `outcome` is empty as overdue. `emberdoor mandate set <id> outcome <text>` records the outcome;
  `decision-steward` is the role that measures it, as it does for decisions today. Neither field
  is required.
- **Acceptance criteria.**
  1. Given a closed mandate with `reviewOn: "2026-12-01"` and no `outcome`, when the scanner runs
     with `--on 2026-12-02`, then it lists the mandate as overdue by 1 day and exits 1.
  2. Given the same mandate with an `outcome`, when the scanner runs, then it is not listed.
  3. Given a closed mandate with neither field, when the scanner runs, then it is not listed and
     not counted as undated.
- **Home.** `emberdoor-core` (scanner), `emberdoor-business` (`review-decisions`).
  **Depends on:** REQ-CONS-ORG-010.

#### REQ-CONS-ORG-030 · Causes that recur across mandates are listed

- **Kind, priority, owner.** functional · could · the maintainer.
- **Source rows.** OM-27, OM-71, OM-73.
- **Requirement.** `emberdoor mandate audit --causes` reads the closure snapshots and lists each
  finding category, each failed gate key and each waived sign-off row that appears in at least
  `mandate.audit.recurrence` closed mandates, with the mandate ids. Each listed cause is a capture
  candidate for the next `emberdoor mandate learn`. The command proposes; it writes no fact. Where
  the integrated management system of M72 is installed, a listed cause is raised as a
  nonconformity in that system's log (element I9, a tracker item), so that there is one
  corrective-action log and not two.
- **Configuration surface.** `mandate.audit.recurrence` (no default is proposed: question Q7;
  until it is set the command exits 2 with "could not measure: recurrence threshold not set").
- **Acceptance criteria.**
  1. Given five snapshots, three of which waive `SO-05`, and `mandate.audit.recurrence: 3`, when
     the command runs, then it lists `SO-05` with the three mandate ids.
  2. Given the same snapshots and a threshold of 4, when the command runs, then `SO-05` is not
     listed.
  3. Given the key unset, when the command runs, then it exits 2.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-027.

### 6.10 What scales down for one person

A firm's coordination steps exist because the people who sell, deliver, review, approve and pay
are different people in different units. In a personal project they are one person, plus agents.
The table states, per firm ceremony, what remains at each scale. It is the content of
REQ-CONS-ORG-031; the `solo` column is the default, because an unset scale resolves to `solo`
(`profiles/scales.json`).

| Firm ceremony (§3.2) | `enterprise` | `sme` | `solo` | Why the `solo` cell is what it is |
|---|---|---|---|---|
| Lead qualification, pursuit committee | intake `require` | intake `suggest` | intake `suggest`; a one-department, reversible, non-regulated request opens nothing | There is no sales pipeline to qualify against |
| Client acceptance and continuance | acceptance check `gate` | `warn` | `warn`, shown in the accept prompt | The client is the owner; only "can Emberdoor do this" remains |
| Independence and conflict check between clients | not specified (REQ-CONS-ORG-043) | not specified | **dropped** | One client |
| Proposal, statement of work, pricing approval | mandate with `scope`, `deliverables` and `budget` expected | `scope` expected | the eight required fields; no document | Nobody else must be persuaded |
| Bid or deal review board | acceptance check plus attestation in `approvals.json` | acceptance check | **dropped** | The person at risk is the person deciding |
| Contract, engagement letter | the accepted mandate record | the accepted mandate record | the accepted mandate record | Kept: it is one human command and it is what every later check reads |
| Staffing by a resourcing function | staffing proposal expected before the first wave | proposal on request | proposal on request | Availability and grade do not apply to agents |
| Kickoff, mobilisation plan | `plan.v1` with prefixed waves | same | same | Kept: it is how artifacts are found |
| Steering committee, status meeting | decisions in mode `decide` plus a weekly status artifact (`emberdoor-pmo:status-report`) | queue at session start | queue line at session start; `emberdoor mandate status` on demand | A meeting with oneself is a command |
| Stage gates | every gate key evaluated; `gate` | accounting, invoice and security domains `gate` | evaluated; `warn` | The existing `domainChecks` dimension already says so |
| Supervision and review by seniority | sign-off matrix `gate` everywhere | `gate` on security, accounting, invoice | matrix evaluated; failing rows listed in the close prompt | The client sees and accepts what was not reviewed |
| Independent quality review | `always` | `auto` | `auto` (regulated or irreversible work only) | Kept exactly where a mistake cannot be undone |
| Two-person rule, preparer is not approver | attestation required | off | off | `tier2Actions.distinctApprover` is already `false` below `enterprise` |
| Client acceptance of deliverables | `close` gated, attestation | `close` gated | `close` gated (one prompt) | Kept: it is the only point where the client says "done" |
| File assembly and archive | snapshot plus copied artifacts | snapshot | snapshot | Kept: the blackboard does not survive a worktree |
| Lessons learned, root-cause review | `learn` `gate`; causes audit | `learn` `warn` | `learn` `warn`; "nothing to capture" needs a reason | The lesson is for the same person, later |
| Timesheets, utilisation reporting | machine-stamped spend per mandate | same | same | Nobody fills anything in at any scale |
| Client satisfaction survey | outcome review at `reviewOn` | optional | optional | The client knows whether they are satisfied; what is worth recording is whether the expected result happened |
| Internal inspection of closed engagements | `emberdoor mandate audit` in CI on a schedule | on demand | on demand | — |

#### REQ-CONS-ORG-031 · The ceremony profile of each scale is data in `scales.json`

- **Kind, priority, owner.** functional · must · the maintainer.
- **Source rows.** OM-77; baseline K9.
- **User story.** As a solo maintainer, I want the coordination steps sized to one person by
  default, and as a team I want to tighten them with one flag.
- **Requirement.** `profiles/scales.json` gains a ninth dimension, `ceremonies`, with one value
  per scale for each row of the table above that has a mechanism: `intake`, `acceptanceCheck`,
  `staffingProposal`, `signoffDisposition` (taken from `domainChecks`, not duplicated),
  `qualityReview`, `closeAttestation`, `learn`, `copyArtifacts`. Its `status` is `resolved` until
  the consuming command ships and `enforced` afterwards, as the file's `_README` defines those
  words. A project key under `mandate.*` overrides the scale's value for that project, and
  `emberdoor doctor` prints each override next to the scale default. A scale never changes a gate's
  own flag (`fact-0009`).
- **Configuration surface.** `scale` (existing); `mandate.*` (this document).
- **Acceptance criteria.**
  1. Given `profiles/scales.json`, when `node --test plugins/emberdoor-core/test/scales.test.mjs`
     runs, then the `ceremonies` dimension has a value for each of `solo`, `sme` and `enterprise`
     for every one of its eight keys.
  2. Given the five context profiles × three scales, when the existing 15-combination test runs,
     then it still passes.
  3. Given `scale: solo` and `mandate.learn: "gate"`, when `emberdoor doctor` runs, then it prints
     the override with both values.
  4. Given an unknown scale, when the dimension is resolved, then it resolves to the `enterprise`
     values (the strictest, as the file's `_defaultWhy` states for every dimension).
- **Home.** `emberdoor-core`. **Depends on:** nothing.

#### REQ-CONS-ORG-032 · The mandate layer's session-start overhead is bounded

- **Kind, priority, owner.** non-functional · should · the maintainer.
- **Source rows.** OM-77. **Standard:** ISO/IEC 25010:2023, performance efficiency (resource
  utilisation).
- **User problem.** A coordination layer that costs more tokens than it saves is a ritual. M88
  already budgets Emberdoor's own token overhead; this requirement states what the mandate layer may
  add to it.
- **Requirement.** The text the mandate layer injects into a session's context, measured as
  estimated tokens of hook output per session start with the estimator `emberdoor tokens` uses, must
  be ≤ the value of `mandate.overhead.sessionStartTokens`, under the condition of 10 open mandates
  of which 3 have overdue items and 5 pending decisions, over each run of the test, measured by
  `node --test plugins/emberdoor-core/test/mandate-overhead.test.mjs`. The structural part needs no
  threshold and is tested as such: at most two lines (one `Mandates:` line, one `Decisions:` line),
  and zero lines when both counts are zero. No `emberdoor mandate` command adds text to context
  unless it is run.
- **Configuration surface.** `mandate.overhead.sessionStartTokens` (the value is not proposed:
  question Q8).
- **Acceptance criteria.**
  1. Given the fixture of 10 open mandates, when the `SessionStart` hook output is measured, then
     the mandate layer contributes exactly two lines.
  2. Given no mandate, when the hook runs, then the mandate layer contributes zero bytes.
  3. Given the configured threshold, when the test runs, then it fails if the two lines exceed it
     and prints the measured figure.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-010, -019; M88.

### 6.11 Keeping the protocol true: the fleet-audit risk

#### REQ-CONS-ORG-033 · Each role carries a stated reason with a measured usage signal

- **Kind, priority, owner.** functional · must · the maintainer.
- **Source rows.** OM-30, OM-33, OM-43; baseline K11, K13, K17; the shared brief, method step 6.
- **User story.** As the maintainer of a fleet that will grow by a department per service line, I
  want to see which roles are dispatched and which are not, so that a dormant role is a known
  quantity and not a discovery.
- **User problem.** 47 of 121 roles in the audited fleet were dormant, and how many of the rest
  were ever launched was unknowable because the traces stopped (`fact-0019`). Emberdoor writes a
  `subagent_return` event per subagent stop (K13) and no command reads it per role.
- **Requirement.**
  - **Reason.** `plugins/emberdoor-core/data/roles.json` holds one row per agent shipped under
    `plugins/*/agents/`: `agent`, `department`, `onlyFitFor` (one sentence naming the task for
    which this agent is the only suitable one, 200 characters or fewer) and `signal` (which event
    counts as use: by default a `subagent_return` whose `agent` is this one).
    `scripts/validate-assets.mjs` fails when an agent has no row or a row has no agent.
  - **Usage.** `emberdoor fleet usage [--days <n>] [--json]` prints, per agent, from the project's
    metrics log: dispatches in the window, the date of the last one, the number of mandates it
    served, and its spend. An agent with zero dispatches in the window is listed as `unused in
    window`; an agent that is installed but whose plugin is disabled is listed separately. With an
    empty or missing log it exits 2: no events is not evidence that nothing was used.
  - **Nothing leaves the machine.** The figures are local, as `emberdoor gates report` already is
    ("counts and ids only, nothing is transmitted").
  - **New roles.** A pull request that adds an agent adds its `roles.json` row in the same change,
    and `fleet-lint.mjs` reports two roles whose `onlyFitFor` sentences are equal after
    normalisation.
- **Configuration surface.** `--days` (no default dormancy threshold is proposed: question Q9).
- **Acceptance criteria.**
  1. Given the 81 agents of this commit, when `node scripts/validate-assets.mjs` runs after
     `roles.json` exists, then it passes with 81 rows and fails if one row is removed.
  2. Given a fixture metrics log with 3 `subagent_return` events for `appsec-reviewer` and none
     for `protocol-engineer` inside the window, when `emberdoor fleet usage --days 90 --json` runs,
     then the first reads `dispatches: 3` and the second `unused in window`.
  3. Given a metrics log with no `subagent_return` event at all, when the command runs, then it
     exits 2.
  4. Given two rows with the same `onlyFitFor` sentence, when `fleet-lint.mjs` runs on the kernel
     file, then it exits 1 and names both agents.
  5. Given an event dated one day before the window starts, when the command runs, then it is not
     counted.
- **Home.** `emberdoor-core` (data, command), `emberdoor-business` (`fleet-lint.mjs`).
  **Depends on:** nothing; M101 adds stop reasons to the same event.

#### REQ-CONS-ORG-034 · Protocol conformance is measured with sample sizes

- **Kind, priority, owner.** functional · must · the maintainer.
- **Source rows.** OM-71, OM-74, OM-75; `fact-0016`.
- **User story.** As the maintainer, I want one command that says how far real work follows this
  operating model, so that a rule nobody follows is found by a number and not by an audit four
  months later.
- **Requirement.** `emberdoor mandate audit [--json]` prints, over the project's mandates and
  blackboard, each as numerator, denominator and percentage:
  1. plans that meet an intake condition and belong to a mandate (REQ-CONS-ORG-003);
  2. handoffs in mandate waves whose addressees resolve (REQ-CONS-ORG-009);
  3. `awaiting-reply` handoffs that were answered, split by the rule that recognised the answer
     (REQ-CONS-ORG-011);
  4. required sign-off rows that were `satisfied`, `waived`, or closed over while failing
     (REQ-CONS-ORG-014, -021, -027);
  5. sign-offs rejected because the reviewer took part (REQ-CONS-ORG-015);
  6. closed mandates with a closure snapshot, and those closed on "nothing to capture"
     (REQ-CONS-ORG-027, -028);
  7. closed mandates with an `expectedResult` whose `outcome` is recorded (REQ-CONS-ORG-029);
  8. events attributed to a mandate ÷ events recorded while a mandate was open
     (REQ-CONS-ORG-024).

  A measure whose denominator is zero prints `could-not-measure`. The command exits 0 when it
  could measure and 2 when no mandate exists; it has no failing exit, because it reports and does
  not judge. It is not the internal audit programme of M72 (element I7), which audits an adopted
  standard's areas with an independent auditor; where M72 is installed, this command's output is
  one input to that programme. Each of the checks it summarises has, in the kernel test suite, one fixture that
  passes and one that fails.
- **Configuration surface.** None.
- **Acceptance criteria.**
  1. Given the fixture project `plugins/emberdoor-core/test/fixtures/mandate/audit/`, when the
     command runs with `--json`, then the eight measures equal the fixture's `expected-audit.json`.
  2. Given a project with no mandate, when the command runs, then it exits 2.
  3. Given the kernel test suite, when
     `node --test plugins/emberdoor-core/test/mandate-conformance.test.mjs` runs, then for each of
     the eight measures it finds a passing and a failing fixture and fails if either is absent.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-007, -014, -027. Measures 1, 2, 3 and 8
  read REQ-CONS-ORG-003, -009, -011 and -024 when those are installed; a measure whose mechanism is
  absent prints `could-not-measure`.

#### REQ-CONS-ORG-035 · Any protocol text an agent must read has one source

- **Kind, priority, owner.** constraint · should · the maintainer. **Authority:** `fact-0019`
  ("a protocol change needing 121 edits that got 0") and the layered design of ROADMAP §4.1.
- **Requirement.** If the operating model needs an agent to know a rule (for example: address a
  handoff to a department id or an agent name; use the reserved addressee `user` for a question to
  the client), that rule lives in one reference file,
  `plugins/emberdoor-core/references/mandate-card.md`, of 10 lines or fewer. It reaches a subagent
  through a `SubagentStart` hook that injects it only while a mandate is active, the mechanism the
  lateral card already uses (`hooks/lateral-inject.mjs`). It is never copied into agent files. No
  check in this document depends on an agent having followed the card: the card raises the share
  of well-formed handoffs, and the sweeps measure it.
- **Acceptance criteria.**
  1. Given the repository, when `grep -rl "emberdoor:mandate-card" plugins/` runs, then it returns
     the reference file and the hook, and no file under `plugins/*/agents/`.
  2. Given no active mandate, when a fixture `SubagentStart` payload is piped into the hook, then
     the output carries no card text.
  3. Given an active mandate, when the same payload is piped in, then `additionalContext` equals
     the card byte for byte.
  4. Given the card file, when its lines are counted, then the count is 10 or fewer.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-002 (the active pointer is written by `accept`; REQ-CONS-ORG-024 reads the same pointer).

#### REQ-CONS-ORG-046 · A sign-off counts only when a hook observed its producer

- **Kind, priority, owner.** functional · must · the maintainer.
- **Source rows.** OM-20, OM-46, OM-76; baseline K2, K7; `fact-0013`.
- **User story.** As a client, I want a sign-off attributed to the agent that actually wrote it,
  so that a review cannot be signed with a name the writer chose.
- **User problem.** `producedBy` is the `agent` argument that the caller passes to
  `blackboard_write` (K2). The `<agent>.review` device of REQ-CONS-ORG-013 makes the weakness
  plain: any agent can write under any name. A review chain that trusts a self-declared name
  repeats the audited fleet's identity line, which appeared in 0 of 1,146 commits.
- **Requirement.** A record-only `PostToolUse` hook on the blackboard write tool
  (`plugins/emberdoor-core/hooks/blackboard-witness.mjs`, matcher
  `mcp__plugin_emberdoor-core_emberdoor__blackboard_write`) appends one event to the metrics log:
  `kind: "artifact_written"`, `wave`, `file`, `declared` (the `agent` argument), `observed` (the
  `agent_type` of the hook input, or `main` when the call came from the main session) and the
  sha256 of the written file. It returns no decision and prints nothing, as `action-ledger.mjs`
  does. `emberdoor mandate check` counts an assessment as produced by agent X only when a witness
  event exists for that file whose `observed` agent type, with its plugin prefix removed, equals
  the declared name with `.review` removed, and whose sha256 equals the file's current hash.
  Otherwise the row reads `unverified producer`. Reviewer eligibility (REQ-CONS-ORG-015, -016)
  and the role usage count (REQ-CONS-ORG-033) use the observed identity.
- **Stated limits.** A write from the main session has no agent type and can never satisfy a row
  that names an agent. That the hook input of an MCP tool call carries `agent_type` is the
  assumption `action-ledger.mjs` already makes for its `mcp__.*` matcher; it is tested there by
  piped payloads and was not observed on a live runtime (ROADMAP M17, "Not measured"). Question
  Q19.
- **Configuration surface.** None. With the hook absent or disabled, every sign-off reads
  `unverified producer`: the check fails closed.
- **Acceptance criteria.**
  1. Given a fixture `PostToolUse` payload for the blackboard write tool with
     `agent_type: "emberdoor-dev:appsec-reviewer"` and the `agent` argument `appsec-reviewer`, when
     it is piped into the hook, then one `artifact_written` event is appended with both names and
     the hook prints nothing.
  2. Given a passing `review.v1` declared `appsec-reviewer` whose witness event has
     `observed: "emberdoor-dev:spring-engineer"`, when `emberdoor mandate check` runs, then SO-01 reads
     `unverified producer`.
  3. Given the same file with a witness event whose observed type matches, when the command runs,
     then SO-01 reads `satisfied`.
  4. Given a matching witness event and a file changed afterwards (its sha256 differs), when the
     command runs, then SO-01 reads `unverified producer`.
  5. Given a review file with no witness event, when the command runs, then SO-01 reads
     `unverified producer`.
  6. Given a payload whose artifact body contains a marker string, when the appended event is
     inspected, then every key is in the event allowlist and the marker is absent.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-014.

#### REQ-CONS-ORG-047 · The project files that can loosen the operating model are switchboard files

- **Kind, priority, owner.** constraint · must · the maintainer. **Authority:** decision D29
  ("Loosening is a human action only"); `plugins/emberdoor-core/lib/switchboard-write.mjs`.
- **Source rows.** OM-40, OM-76; baseline K8.
- **Requirement.** The files through which a project changes the rules of §6 are added to the
  kernel's switchboard set, so that `guard-write` and `guard-bash` treat an agent's write to one
  of them as they treat a write to the project configuration file: under the project's
  `.emberdoor/` directory, `signoffs.json`, `decision-points.json`, `gates.json`, `boundaries.json`,
  `departments.json`, `decisions.jsonl` and `mandates/*.json`. Without this an agent could remove
  the sign-off row that is about to fail it. When the configuration layers of M95 ship, these
  files belong to the team layer and can be locked there.
- **Acceptance criteria.**
  1. Given a fixture `Write` payload targeting the project's `signoffs.json`, when it is piped
     into `guard-write.mjs`, then the decision is not `allow`.
  2. Given a fixture Bash payload that redirects output into the project's
     `decision-points.json`, when it is piped into `guard-bash.mjs`, then the decision is not
     `allow`.
  3. Given a fixture `Write` payload targeting a blackboard artifact of a mandate wave, when it is
     piped into `guard-write.mjs`, then the result is the same as before this requirement.
  4. Given each of the seven paths, when `node --test plugins/emberdoor-core/test/switchboard.test.mjs`
     runs, then each is recognised as a switchboard path, and the test fails if one is removed.
- **Home.** `emberdoor-core`. **Depends on:** nothing; M95 for the layers.

### 6.12 Boundaries enforced at intake and at release

The boundary rules themselves are §9. These three requirements are the mechanisms.

#### REQ-CONS-ORG-036 · A mandate declares the regulated classes it touches from a data file

- **Kind, priority, owner.** regulatory · must · the maintainer. To be reviewed by `emberdoor-legal`
  before acceptance: this document records the obligation and does not rule on it.
- **Source rows.** OM-11, OM-12, OM-54; the shared brief, method step 5; `fact-0006`.
- **User story.** As a client, I want to be told at the start that part of my request is work a
  licensed professional must sign, so that I plan for that person and do not mistake a draft for
  their opinion.
- **Requirement.** `plugins/emberdoor-core/data/boundaries.json` holds one row per regulated class:
  `id`, `may[]`, `never[]`, `professional` (who must review the result) and `notice` (the line a
  deliverable of that class carries). The six seed classes and their content are §9.1. A mandate's
  optional `boundary[]` takes those ids. `emberdoor mandate check --stage acceptance` prints the row
  of each declared class, and the accept prompt carries it. Which class a request touches is
  judged by whoever opens the mandate (the `orchestrate` skill or `engagement-lead`); the backstop
  is mechanical and narrow: a mandate whose `departments` include a department that the directory
  marks `regulated: true` (`emberdoor-legal`, and `emberdoor-accounting`, `emberdoor-standards` when
  they ship) and whose `boundary[]` is empty is reported by the acceptance check.
- **Configuration surface.** `.emberdoor/boundaries.json` may add classes. A project cannot remove a
  kernel class or empty its `never[]`.
- **Acceptance criteria.**
  1. Given the kernel file, when `node --test plugins/emberdoor-core/test/boundaries.test.mjs` runs,
     then each of the six classes has a non-empty `may[]`, `never[]`, `professional` and `notice`.
  2. Given a mandate with `boundary: ["tax-filing"]`, when the acceptance check runs, then its
     output contains that class's `notice` and `professional` values.
  3. Given a mandate listing `emberdoor-legal` and no `boundary[]`, when the acceptance check runs,
     then it exits 1 with "regulated department listed, no boundary class declared".
  4. Given a project file that sets `never: []` for `legal-advice`, when `emberdoor doctor` runs,
     then it exits 1 and names the class.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-001, -005.

#### REQ-CONS-ORG-037 · A regulated deliverable carries its notice, stamped by the tool

- **Kind, priority, owner.** regulatory · must · the maintainer. To be reviewed by `emberdoor-legal`.
- **Source rows.** OM-24, OM-54; `fact-0006`; `compliance-check.v1` (its `disclaimer` is
  required).
- **Requirement.** For a mandate with a non-empty `boundary[]`, every entry of `deliverables[]`
  that has a `path` must contain the `notice` line of each declared class. `emberdoor mandate stamp
  <id>` inserts the missing notices at the top of each listed file; an agent is not asked to write
  them. Closure condition 7 (REQ-CONS-ORG-027) fails while a listed deliverable lacks a notice.
  This check has its own switch and does not follow the scale: it is the same at `solo`, `sme` and
  `enterprise`. A `compliance-check.v1` deliverable is satisfied by its own required `disclaimer`
  field.
- **Configuration surface.** `mandate.boundaryNotice` (default `true`). Setting it to `false` is
  recorded in the action ledger, reported by `emberdoor doctor` and announced at session start,
  following decision D1.
- **Acceptance criteria.**
  1. Given a mandate with `boundary: ["legal-advice"]` and a deliverable file without the notice,
     when `emberdoor mandate close` runs, then it exits 1 and names the file and the class.
  2. Given the same mandate after `emberdoor mandate stamp`, when the file is read, then its first
     lines contain the notice, and `close` no longer fails on condition 7.
  3. Given `scale: solo`, when criterion 1 is repeated, then the result is the same.
  4. Given a mandate with a regulated class and an empty `deliverables[]`, when `close` runs, then
     condition 7 reads `could-not-measure: no deliverable listed` and the command exits 1.
  5. Given `mandate.boundaryNotice: false`, when `emberdoor doctor` runs, then its output contains
     `boundary notice DISABLED`.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-027, -036.

#### REQ-CONS-ORG-038 · Statements that read as a professional opinion are flagged for a human

- **Kind, priority, owner.** regulatory · should · the maintainer. To be reviewed by
  `emberdoor-legal`.
- **Source rows.** OM-54; `fact-0006`; ROADMAP §6 row 12.
- **Requirement.** `emberdoor mandate check <id> --stage release` runs a heuristic check over the
  listed deliverables and the closure summary of a mandate with a non-empty `boundary[]`. It
  matches the assertion patterns in `boundaries.json` (`assertions[]` per class: for example a
  sentence that states the project "is compliant with", "is certified to", "passes the audit of",
  or that a filing "is correct"). Each match is one `finding.v1` with the file, the line and the
  class. Because the check is heuristic, its `check-result.v1` has `heuristic: true` and its status
  is `review` when it exits 0, never `pass` (ROADMAP §2.3). A match does not block; it is listed
  in the close prompt.
- **Configuration surface.** The pattern lists, per class.
- **Acceptance criteria.**
  1. Given a deliverable containing "the application is GDPR compliant" in a mandate with
     `boundary: ["legal-advice"]`, when the check runs, then it emits one `finding.v1` naming the
     file and line.
  2. Given a deliverable with no match, when the check runs, then its `check-result.v1` reads
     `status: "review"` and `reason: "heuristic"`.
  3. Given a mandate with an empty `boundary[]`, when the check runs, then it reads
     `not-required` and scans nothing.
- **Home.** `emberdoor-core`. **Depends on:** REQ-CONS-ORG-036.

### 6.13 The engagement office: the department this slice implies

The firm functions that every engagement touches (§3.4) are, for Emberdoor, mostly machinery that
§6.2 to §6.12 place in the kernel. What is left needs judgement. It is small, and it belongs to
the owner who already "runs the business as a system" (ROADMAP §3.2): `emberdoor-business`. No new
plugin is proposed. The coherence test of ROADMAP §3.1 is met: the person who opens
`emberdoor-business` today to review decisions is the person who would open and close mandates.

| Asset | Count proposed | Existing assets reused instead of new ones |
|---|---|---|
| Role agents | 2 (`engagement-lead`, `engagement-quality-reviewer`) | `emberdoor-orchestrator` (delivery), `decision-steward` (decisions and outcomes), `fleet-architect` (role design), `risk-manager` (risk register), `memory-curator` and `runbook-author` (capture), `ai-cost-controller` (pricing of spend), `delivery-reporter` (status prose), `evidence-verifier` (fallback reviewer) |
| Skills | 5 | `orchestrate`, `handoff`, `memory`, `runbook`, `review-decisions`, `status-report`, `ai-spend-report` |
| Hooks and gates | 2 new hook scripts, one inject-only and one record-only (the mandate card on `SubagentStart`, REQ-CONS-ORG-035; the write witness on `PostToolUse`, REQ-CONS-ORG-046); 3 existing hooks extended (`guard-bash` and `guard-write` for the human verbs and the protected files, `session-start` for the two count lines); 1 kernel library function extended (`recordMetric()`, which every metric-writing hook already calls) | `connector-gate`, `subagent-firewall`, `validate-contract`, `stop-verify` unchanged; `lateral-inject` as the pattern for the card |
| Contracts | 1 new (`mandate.v1`) | `handoff.v2`, `plan.v1`, `review.v1`, `finding.v1`, `adr.v1`, `risk.v1`, `check-result.v1`, and `signal.v1`, `change-impact.v1` when M15 lands |
| Data files | 7 (`departments.json`, `signoffs.json`, `gates.json`, `decision-points.json`, `boundaries.json`, `roles.json`, `mandate-intake.json`) and one new dimension in `profiles/scales.json` | `agent-classes.json`, `outward-tools.json`, `models.json` |

#### REQ-CONS-ORG-039 · Role agent `engagement-lead`

- **Kind, priority, owner.** functional · should · the maintainer.
- **Source rows.** OM-10, OM-13, OM-31, OM-32.
- **Reason to exist (`onlyFitFor`).** Turning a client's request into an agreed scope across
  departments: what is in, what is out and why, which departments, which regulated classes, which
  decisions will be put to the client. `emberdoor-orchestrator` states that it "does not" do this
  ("It does not review code, design architecture, write tests or assess compliance"), and starts
  from a plan; `requirements-analyst` writes requirements for one product, not the scope of a
  piece of cross-department work.
- **Requirement.** `plugins/emberdoor-business/agents/engagement-lead.md`:
  - **When to use (description).** Before orchestration, when a request meets an intake condition
    and its scope is not yet written. Not for running waves, not for writing requirements, not for
    deciding on the client's behalf.
  - **Model class.** architecture (`opus` / `high`), per `AUTHORING.md` §2 (final synthesis across
    domains). Listed in `data/agent-classes.json`.
  - **Tools.** Inherits the session's tools (so the `emberdoor` MCP tools are reachable);
    `disallowedTools: Write, Edit, NotebookEdit`. It changes the mandate only through
    `emberdoor mandate open` and `emberdoor mandate set`, which the guards see.
  - **Input contract.** The client's request as text, and the output of `emberdoor departments`.
  - **Output contract.** `handoff.v2` to `user`, `status: "awaiting-reply"`, whose artifact is the
    proposed `mandate.v1` file; `requestedAction` is "accept, amend or decline". It never runs
    `accept`.
  - **Usage signal.** `subagent_return` events for `engagement-lead` ÷ mandates opened in the
    window (REQ-CONS-ORG-033). A ratio of zero over a window in which mandates were opened means
    the main session is scoping without it, and the role is a removal candidate.
- **Acceptance criteria.**
  1. Given the agent file, when `node scripts/validate-assets.mjs` runs, then it passes (frontmatter
     keys, `model` and `effort` declared, both contracts declared, body 500 lines or fewer, no
     `permissionMode`, `mcpServers` or `hooks`).
  2. Given the agent file, when `emberdoor models audit` runs, then it reports no finding for it.
  3. Given an eval item in which the request needs `emberdoor-dev` and `emberdoor-legal`, when the
     agent runs, then a `mandate.v1` in `proposed` exists listing both and the returned handoff is
     addressed to `user`; the eval fails if the mandate reads `accepted`.
  4. Given `roles.json`, when it is read, then the row for `engagement-lead` holds the sentence
     above.
- **Home.** `emberdoor-business`. **Depends on:** REQ-CONS-ORG-001, -002, -005, -033.

#### REQ-CONS-ORG-040 · Role agent `engagement-quality-reviewer`

- **Kind, priority, owner.** functional · should · the maintainer.
- **Source rows.** OM-22, OM-23.
- **Reason to exist (`onlyFitFor`).** Reviewing the significant judgements of a whole mandate
  (accepted decisions, exclusions from scope, waivers, refuted findings, the closure summary
  against its evidence) from outside it. `evidence-verifier` verifies one claim at a time and is
  the fallback; the department reviewers each review one domain.
- **Requirement.** `plugins/emberdoor-business/agents/engagement-quality-reviewer.md`:
  - **When to use.** When matrix row SO-10 or the irreversible-task trigger requires an
    independent quality review (REQ-CONS-ORG-016). Never as a participant in the work, and never
    to repeat a department's review.
  - **Model class.** adversarial verification (`opus` / `xhigh`), so a change to its model or
    effort is a gated change (`AUTHORING.md` §2, M68).
  - **Tools.** `Read, Grep, Glob, Bash` and the `emberdoor` MCP tools named explicitly; no `Write`,
    no `Edit`.
  - **Input contract.** The mandate id; it reads `emberdoor mandate status --json` and the artifacts
    that command lists.
  - **Output contract.** `review.v1`, written with `blackboard_write` to the wave
    `<mandateId>.quality-review`, with one `finding.v1` per judgement it could not support from
    the artifacts.
  - **Usage signal.** Reviews produced ÷ mandates for which SO-10 or the irreversible trigger
    fired; and its false-alarm share, the findings later dispositioned as refuted ÷ findings
    raised.
- **Acceptance criteria.**
  1. Given the agent file, when `node scripts/validate-assets.mjs` runs, then it passes, including
     the validator's MCP-reachability check for an explicit `tools:` list.
  2. Given an eval mandate in which an accepted `adr.v1` cites a benchmark file that does not
     exist, when the agent runs, then its `review.v1` reads `verdict: "block"` and holds a finding
     naming that decision.
  3. Given an eval mandate whose judgements are each supported by an artifact, when the agent
     runs, then the verdict is `pass` or `pass-with-comments` and no finding has severity
     `critical` or `high`.
  4. Given a mandate in which this agent already produced an artifact, when
     `emberdoor mandate check` runs, then its review does not count (REQ-CONS-ORG-016).
- **Home.** `emberdoor-business`. **Depends on:** REQ-CONS-ORG-014, -016, -033.

#### REQ-CONS-ORG-041 · Five skills for the mandate lifecycle

- **Kind, priority, owner.** functional · should · the maintainer.
- **Source rows.** OM-10 to OM-28.
- **Requirement.** `emberdoor-business` gains five skills. Each is a thin procedure over the kernel
  commands; each has a script-level check so that the task catalogue
  (`plugins/emberdoor-business/references/tasks.json`) can count it as covered under ROADMAP §2.2.

  | Invocation | What it does | Returns |
  |---|---|---|
  | `/emberdoor-business:open-mandate <request text or file>` | Runs the intake conditions, dispatches `engagement-lead` when one holds, shows the proposed record and the acceptance check | the path of a `mandate.v1` in `proposed`, and the exact `accept` command for the client |
  | `/emberdoor-business:staff-mandate <id>` | Runs `emberdoor mandate staff`, compares it with the plan, lists departments not available | a staffing table; a `plan.v1` path when the orchestrator has written one |
  | `/emberdoor-business:review-mandate <id>` | Runs `emberdoor mandate check`, dispatches the missing department reviews in one wave and the independent quality review when required | the sign-off table before and after, and the `review.v1` paths |
  | `/emberdoor-business:close-mandate <id>` | Runs the closure check and `emberdoor mandate learn`, dispatches `memory-curator` and `runbook-author` on the candidates, shows what is still open | the list of open conditions, or the exact `close` command for the client |
  | `/emberdoor-business:mandate-status [<id>]` | Runs `emberdoor mandate status`, `emberdoor decisions` and, on request, `--indicators` and `emberdoor mandate cost` | the status text; no file |
- **Acceptance criteria.**
  1. Given the five `SKILL.md` files, when `node scripts/validate-assets.mjs` runs, then it passes,
     and every `references/*.md` each one cites exists.
  2. Given `tasks.json`, when `node scripts/task-coverage.mjs` runs, then the five mandate tasks
     are listed as covered, each with a test file.
  3. Given `emberdoor-business` disabled, when the kernel commands of §6.2 to §6.12 run, then each
     behaves as specified (the skills are a convenience, not the mechanism).
- **Home.** `emberdoor-business`. **Depends on:** REQ-CONS-ORG-001 to -028.

#### REQ-CONS-ORG-042 · The term "mandate" names this record, leaving "engagement" to M34

- **Kind, priority, owner.** constraint · must · the maintainer. **Authority:** ROADMAP §5.4,
  shared rule "Glossary collisions get qualified names"; ROADMAP §4.6 (M34).
- **Requirement.** In shipped assets and in documentation, `engagement` as a contract id, a
  configuration key or a command noun refers only to the security Rules of Engagement of M34. The
  record of this document is a `mandate`. Agent names may keep the firm vocabulary
  (`engagement-lead`, `engagement-quality-reviewer`), because an agent name is a role label and
  not a contract. Two glossary facts are written through `memory_write` when REQ-CONS-ORG-001 is
  accepted.
- **Acceptance criteria.**
  1. Given the tree after REQ-CONS-ORG-001 ships, when
     `grep -rn "engagement\.v1" plugins/ | grep -v -i "rules of engagement\|guard-engagement\|M34"`
     runs over files added by this document's requirements, then it prints nothing.
  2. Given `emberdoor memory search mandate`, when it runs, then it returns a glossary fact whose
     body distinguishes the two terms.
- **Home.** `emberdoor-core`. **Depends on:** the answer to question Q1.

### 6.14 Recorded as out of scope

`wont` items are recorded so that the boundary is not re-argued.

#### REQ-CONS-ORG-043 · A conflict-of-interest register between clients

- **Kind, priority, owner.** functional · wont · the maintainer.
- **Source rows.** OM-12, OM-46.
- **Reason.** Firms check that serving one client does not conflict with another (§3.2, step 3).
  A personal project has one client. What survives is the reviewer rule (REQ-CONS-ORG-015). It
  returns if Emberdoor is ever used by an agency serving several clients from one checkout; the
  trigger is the first mandate whose record needs a client name other than the owner.
- **Acceptance criteria.**
  1. Given `plugins/emberdoor-core/schemas/mandate.v1.schema.json`, when its property names are
     listed, then none is `client`, `conflicts` or `independence`.

#### REQ-CONS-ORG-044 · Utilisation targets for roles

- **Kind, priority, owner.** functional · wont · the maintainer.
- **Source rows.** OM-34, OM-64, OM-68.
- **Reason.** This covers timesheets and per-role performance ratings as well. Spend is stamped
  by the machine (REQ-CONS-ORG-024); a usage count per role exists
  to find dormant roles (REQ-CONS-ORG-033). Turning either into a target would reward dispatching
  agents, which is the opposite of the orchestrator's rule against manufacturing ceremony, and
  ROADMAP §2.2 states that a number of agents is not progress.
- **Acceptance criteria.**
  1. Given the output of `emberdoor fleet usage --json` and of
     `emberdoor mandate status --indicators --json`, when their keys are listed, then none is
     `target`, `rating` or `score`.

#### REQ-CONS-ORG-045 · Commercial pricing of a mandate

- **Kind, priority, owner.** functional · wont · the maintainer.
- **Source rows.** OM-60 to OM-63.
- **Reason.** There is no counterparty to price for. The two ideas that transfer are kept
  elsewhere: a fixed budget with a decision at the limit (REQ-CONS-ORG-025), and an expected
  result measured after closure (REQ-CONS-ORG-029). Estimating the cost of the client's own
  project stays with `emberdoor-economics` (`estimate.v1`).
- **Acceptance criteria.**
  1. Given `plugins/emberdoor-core/schemas/mandate.v1.schema.json`, when its property names are
     listed, then none is `price`, `fee` or `rate`, and `budget` has the single property
     `tokens`.

## 7. The directory of departments

This is the seed of `departments.json` (REQ-CONS-ORG-005): the full list the operating model
implies, each mapped to an existing plugin, a planned one, or a gap. It is organised by the six
lines a large firm presents to the market or runs internally (§3.1), because that is how a client
looks for a department; the plugin map of ROADMAP §3 is organised by owner, and the `id` column is
the bridge.

### 7.1 Lines

| Line | What a firm calls it (§3.1) | Emberdoor departments |
|---|---|---|
| L1 Technology and engineering | technology, engineering, cloud, data and AI, security, managed services | `emberdoor-dev`, `emberdoor-quality`, `emberdoor-ops`, `emberdoor-ai`, `emberdoor-data`; planned `emberdoor-security`, `emberdoor-infra`, `emberdoor-mobile`, `emberdoor-graph`; proposed `emberdoor-service`, `emberdoor-platforms`, `emberdoor-embedded` |
| L2 Strategy and management | strategy, operations, transformation, programme management | `emberdoor-business`, `emberdoor-pmo`, `emberdoor-research`; proposed `emberdoor-sustainability` ("or none") |
| L3 Economics, finance and compliance | finance, tax, legal, risk, assurance | `emberdoor-economics`, `emberdoor-legal`; planned `emberdoor-accounting`, `emberdoor-standards`, `emberdoor-procurement`; proposed `emberdoor-assurance`, `emberdoor-risk`, `emberdoor-deals` |
| L4 Market and customers | marketing, sales, customer, brand | `emberdoor-growth`, `emberdoor-oss`; planned `emberdoor-marketing`, `emberdoor-sales`, `emberdoor-support` |
| L5 People | human capital, talent, organisation | planned `emberdoor-people` |
| L6 Industries | industry practices that cut across the service lines | **packs, not departments**: the industries analysis proposes that every industry is an industry pack loaded by `sector.*` and `product.*` facts, with two departments beside the packs (`emberdoor-industry`, `emberdoor-robotics`). This directory follows that proposal; the choice is question Q11 |
| L0 The firm's own functions | risk and quality, legal, finance, resourcing, knowledge, learning, independence, information security | `emberdoor-core` (the machinery of §6), the engagement office inside `emberdoor-business` (§6.13), `emberdoor-office` as the viewer (planned) |

### 7.2 Departments

Status is `shipped` when the directory exists under `plugins/` at this commit, `planned` when
ROADMAP §3.3 names the plugin and a milestone, `proposed` when only one of the sibling analyses
of this research names it (each on its own branch, `research/consulting-*`, dated 2026-12-08).
"Emits" lists the output contracts its agents declare today (counted in §5.2, K19); "verdict" says
whether its reviews can be read as a sign-off without the `<agent>.review` device.

| # | Department id | Line | Owner (ROADMAP §3) | Status | Agents / skills today | Emits (declared) | Native verdict | Firm analogue (§3) |
|---|---|---|---|---|---|---|---|---|
| P01 | `emberdoor-core` | L0 | Emberdoor itself (kernel) | shipped | 4 / 8 | `handoff.v2`, `fact.v1` | no | methodology and tools group; risk and quality machinery; knowledge management |
| P02 | `emberdoor-dev` | L1 | application engineer | shipped | 19 / 17 | `adr.v1`, `review.v1`, `finding.v1`, `risk.v1`, `plan.v1`, `requirement.v1`, `fact.v1`, `handoff.v1` | yes (12 agents) | technology and engineering practices; application security |
| P03 | `emberdoor-quality` | L1 | QA / SRE | shipped | 6 / 5 | `review.v1`, `plan.v1`, `finding.v1` | yes (3 agents) | testing and quality engineering; delivery assurance |
| P04 | `emberdoor-ops` | L1 | delivery / DevOps engineer | shipped | 6 / 5 | `adr.v1`, `plan.v1`, `risk.v1`, `review.v1`, `handoff.v1` | yes (1 agent) | cloud and infrastructure delivery; managed-service transition |
| P05 | `emberdoor-ai` | L1 | AI engineer | shipped | 4 / 4 | `review.v1`, `adr.v1`, `finding.v1`, `plan.v1` | yes (2 agents) | data and AI practice |
| P06 | `emberdoor-data` | L1 | data scientist | shipped | 4 / 4 | `review.v1`, `finding.v1` | yes (4 agents) | analytics practice |
| P07 | `emberdoor-pmo` | L2 | PMO / product manager | shipped | 10 / 12 | `plan.v1`, `requirement.v1`, `risk.v1`, `review.v1`, `handoff.v1` | yes (2 agents) | programme and project management; delivery governance |
| P08 | `emberdoor-business` | L2, L0 | founder / CEO / COO | shipped | 3 / 4 | `adr.v1`, `plan.v1`, `finding.v1` | no | strategy; the engagement office (§6.13) |
| P09 | `emberdoor-research` | L2 | research / discovery | shipped | 5 / 5 | `fact.v1`, `adr.v1`, `finding.v1`, `plan.v1`, `review.v1`, `handoff.v1` | yes (2 agents) | knowledge and research centres |
| P10 | `emberdoor-economics` | L3 | CFO / FP&A / controller | shipped | 5 / 5 | `estimate.v1`, `risk.v1`, `finding.v1`, `compliance-check.v1` | partly (1 agent) | finance advisory; the firm's own finance and billing function |
| P11 | `emberdoor-legal` | L3 | legal counsel / DPO | shipped | 5 / 4 | `compliance-check.v1`, `finding.v1`, `risk.v1`, `handoff.v1` | yes (5 agents) | legal and regulatory; office of general counsel; independence and ethics |
| P12 | `emberdoor-growth` | L4 | founder / maintainer as a person or project | shipped | 6 / 6 | `plan.v1`, `adr.v1`, `review.v1` | yes (2 agents) | marketing and brand for a project with no marketing department |
| P13 | `emberdoor-oss` | L4 | OSS maintainer | shipped | 4 / 5 | `adr.v1`, `plan.v1`, `review.v1`, `handoff.v1` | yes (1 agent) | community and ecosystem (no direct firm analogue; nearest is alliances) |
| P14 | `emberdoor-accounting` | L3 | accountant, controller, tax | planned (M18 to M22) | — | — | — | tax and accounting services |
| P15 | `emberdoor-marketing` | L4 | marketing manager / CMO | planned (M25, M26) | — | — | — | marketing and customer practice |
| P16 | `emberdoor-sales` | L4 | head of sales / RevOps | planned (M24) | — | — | — | sales and pursuit function |
| P17 | `emberdoor-support` | L4 | head of support / customer success | planned (M27) | — | — | — | customer operations; managed service desk |
| P18 | `emberdoor-people` | L5 | HR / people operations | planned (M28) | — | — | — | human capital; the firm's own talent, resourcing and learning functions |
| P19 | `emberdoor-procurement` | L3 | procurement / vendor manager | planned (M29) | — | — | — | sourcing advisory; alliances and third-party risk |
| P20 | `emberdoor-security` | L1 | CISO / security team | planned (M34 to M39) | — | — | — | cyber security practice; the firm's own information security function |
| P21 | `emberdoor-infra` | L1 | sysadmin / platform / IT operations | planned (M40 to M43) | — | — | — | infrastructure services |
| P22 | `emberdoor-mobile` | L1 | mobile lead / release manager | planned (M51 to M54) | — | — | — | digital product engineering |
| P23 | `emberdoor-standards` | L3 | GRC / ISMS manager / quality manager | planned (M55 to M62, M71 to M81) | — | — | — | risk advisory and assurance readiness; the firm's own quality system |
| P24 | `emberdoor-office` | L0 | the user, while watching a session | planned (M66) | — | — | — | the engagement dashboard (§6.7) |
| P25 | `emberdoor-graph` | L1 | any developer or agent that must orient | planned (M107, M108; order not decided, ROADMAP Q107) | — | — | — | knowledge base of the client's estate |
| P26 | `emberdoor-service` | L1 | service manager (managed services) | proposed (technology analysis, department D5) | — | — | — | managed services; service management |
| P27 | `emberdoor-platforms` | L1 | enterprise-platform owner | proposed (technology analysis, D7) | — | — | — | enterprise platform practices |
| P28 | `emberdoor-embedded` | L1 | embedded engineer | proposed, "not recommended now" by its own analysis (technology analysis, D9); overlaps P34 (§7.5) | — | — | — | connected devices and embedded software |
| P29 | `emberdoor-sustainability` | L2 | not named | proposed "or none" (strategy analysis, question QS-03) | — | — | — | sustainability and climate advisory |
| P30 | `emberdoor-assurance` | L3 | internal auditor | proposed (finance analysis, D1) | — | — | — | assurance and internal audit |
| P31 | `emberdoor-risk` | L3 | risk and compliance officer | proposed (finance analysis, D6, D8, D9) | — | — | — | risk and regulatory compliance; forensic; actuarial and quantitative models |
| P32 | `emberdoor-deals` | L3 | deal lead | proposed (finance analysis, D7) | — | — | — | deals and transactions |
| P33 | `emberdoor-industry` | L6 | the person accountable for a regulated product's quality and regulatory evidence | proposed (industries analysis, §6.1); owns the industry packs | — | — | — | quality and regulatory assurance functions of engineering firms |
| P34 | `emberdoor-robotics` | L6, L1 | robotics or embedded engineer | proposed (industries analysis, §6.1); overlaps P28 (§7.5) | — | — | — | engineering of software that moves physical things |

Counted by command in §1: 13 shipped, 12 planned, 9 proposed. The market analysis proposes no new plugin; the industries analysis proposes fourteen industry packs, which are data and have no row here.

### 7.3 Where each firm function lives

The internal functions that every engagement touches (§3.4), and where the operating model puts
each. "Machinery" means a check, a contract, a hook or a data file; a function is given an agent
only where judgement remains.

| Firm function (§3.4) | Emberdoor home | Machinery (existing or required here) | Role agents |
|---|---|---|---|
| Risk and quality management | `emberdoor-core` | sign-off matrix and check (REQ-CONS-ORG-013, -014), gate registry (-017), conformance audit (-034); existing `validate-contract`, `stop-verify`, `emberdoor doctor` | `engagement-quality-reviewer` (-040); existing `risk-manager` (`emberdoor-pmo`) |
| Legal and contracts | `emberdoor-legal`; the mandate record is the contract (-001, -002) | boundary classes and notices (-036, -037, -038); existing compliance engine and packs | existing `compliance-engine`, `privacy-engineer`, `licence-analyst`, `ai-governance-analyst`, `accessibility-compliance-analyst` |
| Finance and billing | `emberdoor-core` for metering, `emberdoor-economics` for pricing | spend stamped per mandate (-024), budget and DP4 (-025), indicators (-026); existing `usage.mjs`, `token-budgets.mjs`, `ai-spend-report` | existing `ai-cost-controller`, `cost-engineer` |
| Resourcing and staffing | `emberdoor-core` | directory (-005), staffing proposal (-006), role register and usage (-033); existing `agent-classes.json`, `models.json`, `emberdoor models audit` | none; `emberdoor-orchestrator` dispatches, `fleet-architect` designs a user's own fleet |
| Knowledge management | `emberdoor-core` | capture at closure (-028), closure snapshot (-027), recurring causes (-030); existing memory, runbooks, `prompt-context.mjs` | existing `memory-curator`, `runbook-author`, `context-broker` |
| Learning and development | `emberdoor-core` | correction candidates (M09), learning inside the memory model (M102); nothing added here | none |
| Independence and ethics | `emberdoor-core` | reviewer eligibility (-015, -016), decision rows as the only consent (-020); existing `approvals.json` two-person rule | none |
| Information security and data protection | `emberdoor-core`, `emberdoor-dev`, `emberdoor-legal` | existing `guard-bash`, `guard-write`, `connector-gate`, secret scan, hook integrity manifest, `audit-agent-surface`; the events allowlist kept by -023 and -024 | existing `appsec-reviewer`, `security-architect`, `supply-chain-guardian`, `privacy-engineer` |
| Methodology and tools | `emberdoor-core` | playbooks, contracts, the mandate card (-035), `AUTHORING.md` and `validate-assets.mjs` | existing `emberdoor-orchestrator` |
| Client relationship and intake | `emberdoor-business` (engagement office) | intake conditions (-003), acceptance check (-004), decision queue (-019) | `engagement-lead` (-039); existing `decision-steward` |

### 7.4 The departments the five sibling analyses design, and their hosts

The other five analyses of this research (same date, branches `research/consulting-tech`,
`-strategy`, `-finance`, `-market`, `-industries`) each design the departments of their service
lines. They work at a finer grain than this directory: several departments share one plugin. The
table lists them as their design summaries state them; it was read from those summaries on
2026-12-08 and nothing in them was re-analysed here. In `departments.json` (REQ-CONS-ORG-005)
each becomes a `department` entry with a `host` plugin, which is also how the strategy analysis
specifies the same file (§7.5).

| Analysis | Department | Host plugin | Host status |
|---|---|---|---|
| Technology | D1 Technology office (strategy and architecture) | `emberdoor-research`, `emberdoor-dev`, `emberdoor-ops` | shipped |
| Technology | D2 Application engineering and modernisation | `emberdoor-dev` | shipped |
| Technology | D3 Cloud and platform engineering | `emberdoor-ops` | shipped |
| Technology | D4 Data and AI | `emberdoor-data`, `emberdoor-ai` | shipped |
| Technology | D5 Service management | `emberdoor-service` | proposed (P26) |
| Technology | D6 Cybersecurity | `emberdoor-dev`; `emberdoor-security` | shipped; planned |
| Technology | D7 Enterprise platforms | `emberdoor-platforms` | proposed (P27) |
| Technology | D8 Quality engineering | `emberdoor-quality` | shipped |
| Technology | D9 Connected devices and embedded software | `emberdoor-embedded` | proposed, not recommended now (P28) |
| Technology | D10 Workplace (the developer's own machine) | `emberdoor-infra` | planned |
| Strategy | Strategy | `emberdoor-business` | shipped |
| Strategy | Transformation and programme office | `emberdoor-pmo`, `emberdoor-economics` | shipped |
| Strategy | Organisation and operating model | `emberdoor-business` | shipped |
| Strategy | People and change | `emberdoor-people` | planned |
| Strategy | Operations excellence | as M33 decides; default `emberdoor-business` | shipped |
| Strategy | Supply chain and procurement | `emberdoor-procurement` | planned |
| Strategy | Sustainability and climate | open: `emberdoor-sustainability`, or none | proposed (P29) |
| Strategy | Pricing and commercial strategy | `emberdoor-sales` | planned |
| Strategy | Combination and separation | `emberdoor-business` | shipped |
| Strategy | Public-sector advisory | `emberdoor-research`, `emberdoor-economics` | shipped |
| Strategy | Research and benchmarking desk | `emberdoor-research` | shipped |
| Finance | D1 Assurance and internal audit | `emberdoor-assurance` | proposed (P30) |
| Finance | D2 Accounting and reporting | `emberdoor-accounting` | planned |
| Finance | D3 Finance: planning, cash and treasury | `emberdoor-economics` | shipped |
| Finance | D4 Tax | `emberdoor-accounting` | planned |
| Finance | D5 Legal services | `emberdoor-legal` | shipped |
| Finance | D6 Risk and regulatory compliance | `emberdoor-risk` | proposed (P31) |
| Finance | D7 Deals and transactions | `emberdoor-deals` | proposed (P32) |
| Finance | D8 Forensic and integrity | `emberdoor-risk` | proposed (P31) |
| Finance | D9 Actuarial and quantitative models | `emberdoor-risk` | proposed (P31) |
| Finance | D10 Grants and public funding | `emberdoor-economics` | shipped |
| Finance | D11 Managed compliance | `emberdoor-business` | shipped |
| Market | A Brand and marketing strategy | `emberdoor-marketing` | planned |
| Market | B Creative and content production | `emberdoor-marketing` | planned |
| Market | C Social media | `emberdoor-marketing` | planned |
| Market | D Performance marketing and media | `emberdoor-marketing` | planned |
| Market | E Search | `emberdoor-marketing` | planned |
| Market | F Marketing technology and data | `emberdoor-marketing` | planned |
| Market | G Sales and commerce | `emberdoor-sales` | planned |
| Market | H Customer experience and service design | `emberdoor-pmo` | shipped |
| Market | I Product and UX/UI design | `emberdoor-dev` | shipped |
| Market | J Customer service operations | `emberdoor-support` | planned |
| Market | K Communications and public relations | `emberdoor-marketing` | planned |
| Market | L Loyalty and retention | `emberdoor-support` | planned |
| Market | M Market research and insight | `emberdoor-research` | shipped |
| Industries | Industry packs and the assurance work they imply | `emberdoor-industry` | proposed (P33) |
| Industries | Robot and embedded software engineering | `emberdoor-robotics` | proposed (P34) |
| This document | The engagement office (§6.13) | `emberdoor-business`, with the machinery in `emberdoor-core` | shipped |

Forty-seven departments from the sibling analyses and one from this document; the count is taken
by command (§13.2). A host marked planned or proposed does not exist at this commit.

### 7.5 Where the six analyses specify the same mechanism

Written in parallel, the analyses each needed a piece of the firm layer and specified it. This
slice's subject is that layer, so the overlaps are collected here. None is resolved here: which
text becomes the requirement is question Q18.

| Mechanism | In this document | In a sibling analysis | What differs |
|---|---|---|---|
| The registry of departments | REQ-CONS-ORG-005: `plugins/emberdoor-core/data/departments.json`, one row per plugin, with `line`, `status`, `emits[]`, `accepts[]` | Strategy, REQ-CONS-STRAT-001: the same path, one entry per department with `hostPlugin`, `agents[]`, `borrows[]`, `skills[]`, `checks[]`, `hooks[]`, `handsTo[]`, `receivesFrom[]`, checked by `scripts/check-departments.mjs`; kernel or `emberdoor-business` is its question QS-04 | Grain (plugin or department) and field set. The two are one file; §7.4 shows why the department grain is needed |
| The record of one piece of work | REQ-CONS-ORG-001: `mandate.v1`, a kernel contract | Strategy, REQ-CONS-STRAT-002: an "advisory case file" in `emberdoor-business`. The technology analysis uses the roadmap's `engagement.v1` (M34) for security work only | Name, home and scope. A case file for advisory work and a mandate for any multi-department work would be two records of the same thing |
| An independent reviewer before release | REQ-CONS-ORG-016, -040: `engagement-quality-reviewer`, adversarial class, no part in the mandate | Strategy: `deliverable-reviewer` (new, `emberdoor-business`, `opus` / `xhigh`), run when a case is about to be released; and `programme-assurer` for a programme's status | Two agents for one role. The eligibility rule (no earlier artifact in the work) and the observed-producer rule (REQ-CONS-ORG-046) are stated only here |
| The professional boundary | REQ-CONS-ORG-036 to -038: six classes as data, a notice stamped by the tool, a heuristic assertion scan | Finance, its §6.1 "the professional boundary, enforced" (a cross-cutting layer of that document); the strategy analysis places a boundary gate in the kernel; the industries analysis puts "the words Emberdoor must never use" in each industry pack | The finance analysis researched the regulated classes this document could not source (§9.1). Its text is the better base for the class content; the stamping and closure mechanics are here |
| A usage signal per role | REQ-CONS-ORG-033: `emberdoor fleet usage`, counted from `subagent_return` events, with `roles.json` | Technology, REQ-CONS-TECH-090: `plugins/emberdoor-business/scripts/role-usage.mjs` over the blackboard and git history; finance, its §10: validated artifacts whose `producedBy` equals the agent; strategy: a usage check in its firm layer | The source of truth. Counts taken from `producedBy` are counts of a self-declared name (§5.2, K2); counts from hook events are observed |
| A playbook for multi-department work | the existing `orchestrate` skill plus the intake conditions (REQ-CONS-ORG-003) | Strategy: a new playbook `advisory.yaml` | A playbook per kind of work is compatible with one mandate layer; its gate keys must be registered (REQ-CONS-ORG-017) |
| A gate on changes to a running service | none | Technology: `guard-change.mjs` in the kernel and a possible `change-record.v1`, or the roadmap's `change-impact.v1` | Outside this slice; listed because it adds a kernel gate and a contract beside those of §6 |
| A department for embedded and robot software | none | Technology: `emberdoor-embedded` (not recommended now); industries: `emberdoor-robotics` | Two proposed plugins with one owner test |

## 8. Three end-to-end scenarios

Each scenario lists every handoff with its contract. Conventions:

- **Contract** is the output contract the producing agent declares today (§5.2, K19), or
  `mandate.v1` and the decision row of §6 where they are new. A dispatch from the orchestrator to
  an agent is an `Agent` call carrying a `plan.v1` task; it is shown only where it matters.
- **Status** is the `handoff.v2` state the step leaves, or the artifact's own status field.
- **Exists** is `yes` when every mechanism in the row ships at this commit, `REQ-nnn` when it
  needs a requirement of §6 (the prefix `REQ-CONS-ORG-` is omitted), `Mnn` when it waits for a
  roadmap milestone, and `out of reach` when no coding agent can do it.
- Wave names follow REQ-CONS-ORG-007. All three scenarios are written at `scale: solo`, the
  default, and say where `sme` or `enterprise` would differ.

### 8.1 Scenario A: launching a side project

**The request.** "My command-line tool is finished. Publish version 1.0 as open source and
announce it." One maintainer, one repository, no revenue.

**Intake.** The `orchestrate` skill plans the work; `emberdoor mandate needed` exits 1 on condition
1 (agents of `emberdoor-growth`, `emberdoor-legal`, `emberdoor-dev`, `emberdoor-quality`, `emberdoor-ops`,
`emberdoor-oss` and `emberdoor-research`) and condition 2 (a publish is irreversible). No regulated
class. `touches`: a public claim (ROADMAP §6 row 12).

| # | Wave | From → To | What moves | Contract | Status after | Gate, sign-off or decision | Exists |
|---|---|---|---|---|---|---|---|
| A.1 | — | client → main session | the request, as text | none | — | — | yes |
| A.2 | `plan` | `orchestrate` skill → blackboard | the plan | `plan.v1` | — | `emberdoor mandate needed` exits 1 | 003 |
| A.3 | — | main session → client | the proposed mandate `mnd-0001`: seven departments, `scope.out` empty, no budget | `mandate.v1` (`proposed`) | awaiting the client | DP1; acceptance check prints "every department shipped; `emberdoor-business` not enabled" | 001, 002, 004 |
| A.4 | — | client → Emberdoor | `emberdoor mandate accept mnd-0001` | decision row, `history[]` | `accepted` | human verb (`ask`) | 002, 020 |
| A.5 | `mnd-0001.position` | `positioning-strategist` → orchestrator | what the tool is, for whom, what it is not | `adr.v1` (`proposed`) | `awaiting-reply`, to `user` | appears in `emberdoor decisions` | 019 |
| A.6 | — | client → Emberdoor | `emberdoor decide <id> --choose accept` | decision row | answered | DP for a proposed decision | 020 |
| A.7 | `mnd-0001.readiness` | `licence-analyst` → orchestrator | dependency licence inventory against the chosen licence | `compliance-check.v1` (one per control) | `complete` | sign-off SO-02 (native) | 013, 014 |
| A.8 | `mnd-0001.readiness` | `supply-chain-guardian` → orchestrator | lockfile integrity, pinning, known vulnerabilities by reachability | `finding.v1`, `review.v1` | `complete` | sign-off SO-02 (native) | 013, 014 |
| A.9 | `mnd-0001.readiness` | `technical-writer` → orchestrator | README with a 60-second first success (`write-readme`) | `review.v1` | `complete` | — | yes |
| A.10 | `mnd-0001.readiness` | `e2e-engineer` → orchestrator | install-and-run journey on a clean machine | `review.v1` | `complete` | sign-off SO-04 (native); gate `project_test_command_passes` | 013, 014, 017; M94 |
| A.11 | `mnd-0001.readiness` | `release-engineer` → `release-communicator` | version decision under SemVer, tag plan | `handoff.v1` | `complete` | — | yes |
| A.12 | `mnd-0001.readiness` | `release-communicator` → orchestrator | changelog and release notes | `handoff.v1` | `complete` | — | yes |
| A.13 | `mnd-0001.launch` | `launch-strategist` → orchestrator | launch plan with numeric success thresholds and an abort position | `plan.v1` | `awaiting-reply`, to `user` | the client sets `expectedResult` and `reviewOn` from it | 019, 029 |
| A.14 | `mnd-0001.launch` | `evidence-grader` → orchestrator | grades of the claims in the announcement | `finding.v1`, and `review.v1` as `evidence-grader.review` | — | sign-off SO-07: `missing (department not enabled)` at `solo`, because `emberdoor-business` is off by default | 013, 014 |
| A.15 | `mnd-0001.launch` | `compliance-engine` → orchestrator | checks on the claims the announcement makes about security, licence and accessibility | `compliance-check.v1` | `complete` | sign-off SO-07 (native) | 013, 014 |
| A.16 | — | orchestrator → client | "ready to publish" | `handoff.v2` | `awaiting-reply`, to `user` | `emberdoor mandate check` prints the table: SO-02 and SO-04 `satisfied`, SO-07 `missing` under `warn` | 014, 019 |
| A.17 | — | main session → registry and forge | tag push, package publish, release creation | action-ledger rows when `emberdoor-business` is enabled | — | DP3: `guard-bash` on the publish commands; irreversible | yes (gate); ledger needs the plugin |
| A.18 | — | main session → channels | the announcement | ledger row | — | DP2 when posted through a connector (`connector-gate`, `ask`); otherwise the client posts it | yes |
| A.19 | — | Emberdoor → client | closure lines: SO-07 unreviewed; knowledge candidates: one decision, one runbook candidate ("publish a release") | closure snapshot | — | `emberdoor mandate learn`; `runbook-author` writes the runbook | 027, 028 |
| A.20 | — | client → Emberdoor | `emberdoor mandate close mnd-0001` | decision row, `mandate.v1` (`closed`), `mnd-0001.closure.json` | `closed` | DP10, human verb | 002, 027 |
| A.21 | — | sweep → client, at `reviewOn` | "mnd-0001 expected <threshold>; outcome not recorded" | — | overdue until `outcome` is set | `decision-steward` measures the thresholds of A.13 | 029 |

**What the scenario shows.** Twenty-one steps, of which the client acts in six (A.4, A.6, A.13,
A.17 and A.18 as confirmations, A.20). At `solo`, one sign-off is honestly unreviewed and the client
sees it in the close prompt. At `sme`, `emberdoor-business` is enabled by the scale itself
(`profiles/scales.json`), so A.14 produces a counted review and every outward action leaves a
mandatory ledger row.

### 8.2 Scenario B: adding a paid feature with tax and privacy implications

**The request.** "Add a paid 'Pro' plan to my web application: monthly subscription by card,
sold to consumers in the EU." One developer; the application already has accounts.

**Intake.** Conditions 1, 2 and 3 hold. `touches`: pricing change (ROADMAP §6 row 1), new
personal-data field (row 3: billing identity and payment references). `boundary`: `tax-filing`
(the tax treatment of the sale, and whatever is filed) and `legal-advice` (consumer terms,
withdrawal rights). ROADMAP §6 row 1 lists eight departments that must act on a pricing change;
four of them are not built.

| # | Wave | From → To | What moves | Contract | Status after | Gate, sign-off or decision | Exists |
|---|---|---|---|---|---|---|---|
| B.1 | `plan` | `engagement-lead` → client | proposed mandate `mnd-0002`: departments `emberdoor-pmo`, `emberdoor-economics`, `emberdoor-legal`, `emberdoor-dev`, `emberdoor-quality`, `emberdoor-ops`; `scope.out`: tax determination and filing, invoice numbering, refund macros, the pricing page copy; `boundary`: `tax-filing`, `legal-advice` | `handoff.v2` carrying `mandate.v1` (`proposed`) | `awaiting-reply`, to `user` | acceptance check lists `emberdoor-accounting` (planned, M18 to M20), `emberdoor-support` (M27), `emberdoor-marketing` (M25), `emberdoor-sales` (M24) as not built, and prints both boundary notices | 001, 004, 036, 039 |
| B.2 | — | client → Emberdoor | `emberdoor mandate accept mnd-0002`, with `budget.tokens` set | decision row | `accepted` | DP1 | 002, 020, 025 |
| B.3 | `mnd-0002.analysis` | `requirements-analyst` → orchestrator | requirements for the plan, each with acceptance criteria | `requirement.v1` | `complete` | gate `requirements_have_acceptance_criteria` (computed) | 017 |
| B.4 | `mnd-0002.analysis` | `requirements-analyst` → every listed department | the "touches" manifest: accounting price list, sales price book, marketing pages, legal terms, support macros | `change-impact.v1` | — | `check-change-impact` fails until each listed file changes or carries a dated waiver | M15, M31 |
| B.5 | `mnd-0002.analysis` | `business-case-analyst` → orchestrator | unit economics of the plan, break-even, sensitivity | `estimate.v1`, and `review.v1` as `business-case-analyst.review` | `complete` | sign-off SO-06 (through a review) | 013, 014 |
| B.6 | `mnd-0002.analysis` | `privacy-engineer` → orchestrator | where the new billing data enters, flows, is stored and deleted; lawful basis per purpose | `compliance-check.v1` | `complete`; one control `undetermined` (retention of payment references) | sign-off SO-03 reads `undetermined` | 013, 014 |
| B.7 | `mnd-0002.analysis` | `compliance-engine` → orchestrator | consumer-law controls of the EU pack that apply to a subscription sold at a distance | `compliance-check.v1`, each with its required `disclaimer` | `complete` | sign-off SO-06 (native) | 013, 014; controls: M30 |
| B.8 | `mnd-0002.analysis` | `security-architect` → orchestrator | threat model of the payment boundary | `risk.v1`, and `review.v1` as `security-architect.review` | `complete` | gate `every_threat_has_a_mitigation_and_a_test` (attested) | 017 |
| B.9 | `mnd-0002.analysis` | `integration-architect` → orchestrator | how the application talks to the payment provider: webhooks, idempotency, retries | `adr.v1` (`proposed`) | `awaiting-reply`, to `user` | proposed decision in the queue | 019 |
| B.10 | — | client → Emberdoor | decisions on B.9 and on the price itself | decision rows | answered | the price is the client's decision; no agent proposes it as settled | 020 |
| B.11 | `mnd-0002.analysis` | orchestrator → `emberdoor-accounting` | "which tax applies, at what rate, with what invoice" | `signal.v1` (`urgency: blocking`) | undispositioned: the owner is not built | DP9 does not apply (the department cannot be added); the question becomes an entry of `scope.out` and a task for the client's accountant | 012; M15, M18 |
| B.12 | `mnd-0002.build` | `fastapi-engineer` or `spring-engineer` → orchestrator | subscription endpoints, webhook consumer | `review.v1` (the engineer's own declared contract), code in a worktree | `complete` | gate `project_test_command_passes` | yes; 017 |
| B.13 | `mnd-0002.build` | `angular-engineer` → orchestrator | checkout and plan-management screens | `handoff.v1` | `complete` | — | yes |
| B.14 | `mnd-0002.build` | main session → payment provider | creation of the product and price objects | ledger row | — | DP2: outward connector call, `ask`; under `enterprise` an attestation with a distinct approver | yes |
| B.15 | `mnd-0002.review` | `appsec-reviewer` → orchestrator | review of the payment and account paths | `finding.v1`, `review.v1` | `complete`, verdict `pass-with-comments` | sign-off SO-01 (native); eligible, it built nothing | 013 to 015 |
| B.16 | `mnd-0002.review` | `licence-analyst`, `supply-chain-guardian` → orchestrator | the payment SDK added to the lockfile | `compliance-check.v1`; `review.v1` | `complete` | sign-off SO-02 | 013, 014 |
| B.17 | `mnd-0002.review` | `accessibility-engineer` → orchestrator | the checkout flow | `finding.v1`, and `review.v1` as `accessibility-engineer.review` | `complete` | sign-off SO-05; counted because this agent wrote no implementation artifact in the mandate | 013 to 015 |
| B.18 | `mnd-0002.review` | `e2e-engineer` → orchestrator | subscribe, renew, cancel and refund journeys against the provider's sandbox | `review.v1` | `complete` | sign-off SO-04 | 013, 014 |
| B.19 | `mnd-0002.quality-review` | `engagement-quality-reviewer` → orchestrator | the judgements: the accepted decision of B.9, the four exclusions of B.1, the undetermined control of B.6 | `review.v1` | verdict `pass-with-comments` | sign-off SO-10 (boundary non-empty); the reviewer produced nothing earlier in the mandate | 016, 040 |
| B.20 | — | Emberdoor → client | sign-off table: SO-01, -02, -04, -05, -06, -10 `satisfied`; SO-03 `undetermined` | `check-result.v1` per row | — | DP6: fix (decide the retention period and implement deletion) or waive with a reason and an expiry | 014, 021 |
| B.21 | — | Emberdoor → deliverables | the `tax-filing` and `legal-advice` notices on the terms draft and on the tax-evidence note | stamped files | — | DP5; closure condition 7 | 037 |
| B.22 | — | client → accountant and lawyer | the tax-evidence note and the draft terms | outside Emberdoor | — | **out of reach**: the tax determination, the filing and the legal opinion are theirs (§9.1) | out of reach |
| B.23 | `mnd-0002.release` | `pipeline-engineer` → orchestrator; main session → production | deploy behind a feature flag | `plan.v1`; ledger row | — | DP3: irreversible; DP4 if spend passed the budget of B.2 | yes; 025 |
| B.24 | — | client → Emberdoor | `emberdoor mandate close mnd-0002` | `mnd-0002.closure.json` | `closed` | DP10; the snapshot lists the four exclusions, the waiver if any, and spend by department | 027 |

**What the scenario shows.** The cross-department protocol is what exposes the gap: the signal of
B.11 has no owner to go to, and the mandate says so in `scope.out` at acceptance (B.1), not at
delivery. The legal department's assessments are `compliance-check.v1`, so SO-03 can honestly read
`undetermined` and block nothing at `solo` while still being in front of the client (B.20). Under
`sme`, security-domain rows gate: B.20 exits 1 until SO-03 is satisfied or waived.

### 8.3 Scenario C: a hardware and robotics prototype

**The request.** "I am building a small wheeled robot around a single-board computer, a motor
controller and a camera. Help me choose the parts, write the control software and the
obstacle-detection model, and tell me what it would take to sell a small batch."

**Intake.** Conditions 1 and 3 hold. `boundary`: `safety-certification`. No department for robot
software exists: `emberdoor-robotics` and the `industry/robotics` pack are proposed by the
industries analysis (§7.2, P34), `emberdoor-embedded` by the technology analysis (P28), and
`emberdoor-procurement` is planned (M29).

| # | Wave | From → To | What moves | Contract | Status after | Gate, sign-off or decision | Exists |
|---|---|---|---|---|---|---|---|
| C.1 | `plan` | `engagement-lead` → client | proposed mandate `mnd-0003`: departments `emberdoor-research`, `emberdoor-economics`, `emberdoor-dev`, `emberdoor-data`, `emberdoor-quality`, `emberdoor-legal`; `scope.out`: physical assembly, bench and field testing on the real machine, electrical and electromagnetic testing, any conformity assessment, supplier selection and ordering; `boundary`: `safety-certification` | `handoff.v2` carrying `mandate.v1` (`proposed`) | `awaiting-reply`, to `user` | acceptance check: `emberdoor-robotics` proposed and not built, `emberdoor-procurement` planned (M29); prints the `safety-certification` notice | 001, 004, 036, 039 |
| C.2 | — | client → Emberdoor | `emberdoor mandate accept mnd-0003` | decision row | `accepted` | DP1 | 002, 020 |
| C.3 | `mnd-0003.discovery` | `domain-researcher` → orchestrator | domain brief: who uses such robots, the vocabulary, the regulatory frame for selling one, documented failure modes, each claim with a source tier and two dates | `fact.v1` entries of type `domain` and `glossary` | `complete` | every rate, threshold, deadline or citation carries a dated source or is marked unverified | yes |
| C.4 | `mnd-0003.discovery` | `tech-scout` → orchestrator | compute board, middleware and vision library candidates scored on maintenance, licence, operational burden and exit cost | `adr.v1` (`proposed`) | `awaiting-reply`, to `user` | proposed decision in the queue | 019 |
| C.5 | `mnd-0003.discovery` | `evidence-verifier` → orchestrator | refutation attempt on the two load-bearing claims of C.3 and C.4 (a battery-life figure, a compatibility claim) | `finding.v1` | `complete` | a refuted claim returns to its author | yes |
| C.6 | `mnd-0003.discovery` | `cost-engineer` → orchestrator | bill of materials as a three-point estimate, with what is excluded | `estimate.v1` | `complete` | — | yes |
| C.7 | — | client → Emberdoor | decision on C.4; the client orders the parts | decision row | answered | ordering is outside Emberdoor (`scope.out`) | 020; out of reach |
| C.8 | `mnd-0003.design` | `solution-architect` → orchestrator | process boundaries on the robot: control loop, perception, telemetry | `adr.v1` | `complete` | — | yes |
| C.9 | `mnd-0003.design` | `protocol-engineer` → orchestrator | the wire protocol between the computer and the motor controller, and for telemetry | `adr.v1` | `complete` | — | yes |
| C.10 | `mnd-0003.design` | `security-architect` → orchestrator | threats at the wireless and update boundaries | `risk.v1` | `complete` | — | yes |
| C.11 | `mnd-0003.design` | `test-strategist` → orchestrator | what is tested in simulation, what only on the bench, and what is deliberately untested | `plan.v1` | `complete` | the bench column is `scope.out` | yes |
| C.12 | `mnd-0003.build` | `python-engineer` → orchestrator | control and telemetry code, with tests that run against recorded sensor traces | `review.v1` | `complete` | gate `project_test_command_passes` | yes; 017 |
| C.13 | `mnd-0003.build` | `data-analyst` → `ml-engineer` | profile of the image dataset the client recorded: quality, leakage, class balance | `review.v1` | `complete` | — | yes |
| C.14 | `mnd-0003.build` | `ml-engineer` → `model-evaluator` | obstacle-detection model with a baseline and a held-out set | `review.v1` | `complete` | — | yes |
| C.15 | `mnd-0003.build` | `model-evaluator` → orchestrator | error analysis by lighting and distance, calibration, comparison with the baseline | `review.v1` | verdict `block`: recall under the threshold the client set, in low light | the build wave does not advance | yes |
| C.16 | — | orchestrator → client | "the model fails in low light; options: more data, a different sensor, a lower speed limit" | `handoff.v2` | `blocked`, to `user` | DP8 after a second failed attempt; in the decision queue | 019 |
| C.17 | — | client ↔ the physical robot | assembly, flashing, bench test, recording of new traces and images | outside Emberdoor | — | **out of reach**: no coding agent touches the machine; the client returns with files | out of reach |
| C.18 | `mnd-0003.build.2` | `ml-engineer`, `model-evaluator` → orchestrator | retrained model on the new images; second evaluation | `review.v1` | verdict `pass-with-comments` | — | yes |
| C.19 | `mnd-0003.review` | `appsec-reviewer` → orchestrator | review of the update and remote-control paths | `finding.v1`, `review.v1` | `complete` | sign-off SO-01, if the project configured its security paths; otherwise `could-not-measure` | 013, 014 |
| C.20 | `mnd-0003.review` | `licence-analyst` → orchestrator | licences of the middleware and the model's training data, for a device that is conveyed to a buyer | `compliance-check.v1` | `complete` | sign-off SO-02 | 013, 014 |
| C.21 | `mnd-0003.review` | `compliance-engine` → orchestrator | the product-safety and radio-equipment questions | `compliance-check.v1`, status `undetermined` for each: no pack covers them | `complete` | the output states that nothing was assessed; it does not say the robot is or is not compliant (`fact-0006`) | yes (the honest `undetermined`); a pack would be new work |
| C.22 | `mnd-0003.review` | `technical-writer` → orchestrator | an outline of the technical file a test laboratory would ask for, filled with what exists: design decisions (C.8 to C.10), test plan (C.11), test results from simulation, the risk register | `review.v1`; the file itself as a deliverable | `complete` | DP5; the `safety-certification` notice is stamped | 037 |
| C.23 | `mnd-0003.quality-review` | `engagement-quality-reviewer` → orchestrator | the judgements: the five exclusions of C.1, the decisions of C.4, C.8 and C.9, the blocked and re-run evaluation of C.15 and C.18 | `review.v1` | `pass-with-comments` | sign-off SO-10 | 016, 040 |
| C.24 | — | client → test laboratory or notified body | the technical-file outline and the evidence | outside Emberdoor | — | **out of reach**: testing, the conformity decision and any marking are theirs (§9.1) | out of reach |
| C.25 | — | client → Emberdoor | `emberdoor mandate close mnd-0003`; `expectedResult`: "ten units sold"; `reviewOn` set | `mnd-0003.closure.json` | `closed` | DP10; knowledge captured: the domain facts of C.3, a runbook "record and label a sensor trace" | 027 to 029 |

**What the scenario shows.** Six departments work and none of them is the one the request is
really about. The operating model does not hide that: the exclusions are written at C.1, three
steps are marked out of reach, the legal assessment says `undetermined` instead of inventing a
verdict, and the only thing Emberdoor hands the laboratory is organised evidence with a notice on
it. The industry pack and the robotics department that the industries analysis proposes would add
what C.21 lacks (which law controls and standards apply, the records the industry expects) and
the simulation tooling; they would not move C.17 or C.24 inside Emberdoor.

### 8.4 The handoffs, counted

| | Scenario A | Scenario B | Scenario C |
|---|---|---|---|
| Steps (rows of the table) | 21 | 24 | 25 |
| Steps marked out of reach | 0 | 1 | 3 |
| Departments that work | 7 | 6 | 6 |
| Departments the request needs and that are not built | 0 | 4 (`emberdoor-accounting`, `emberdoor-support`, `emberdoor-marketing`, `emberdoor-sales`) | 2 (`emberdoor-robotics`, proposed; `emberdoor-procurement`, planned) |

The first two rows are counted by command over the tables (§13.2); the last two are read from
each scenario's intake paragraph and first step.

## 9. Boundaries

Two rules of the project apply to everything in this section. Output never asserts compliance or
a professional opinion from absence of evidence (`fact-0006`). And no rate, threshold, deadline or
legal citation is stated as fact without a dated source (repository `CLAUDE.md`; the shared
brief, method step 5). This section records obligations for `emberdoor-legal` to review; it does not
interpret law.

### 9.1 Regulated and professional work

The six classes below are the seed of `boundaries.json` (REQ-CONS-ORG-036). For each: what a firm
does (from §3), what Emberdoor may do, what it must never claim, who must review the result, and the
notice a deliverable carries (REQ-CONS-ORG-037). The "In a firm" column cites §3 where this
slice retrieved a source and says so where it did not. The "Reviewed by" column names a kind of
professional as an illustration only: who is entitled to perform each act depends on the
jurisdiction and was not researched here. Both that column and the notice wording are to be
settled by `emberdoor-legal` (question Q12).

| Class id | In a firm | Emberdoor may | Emberdoor must never | Reviewed by | Proposed notice |
|---|---|---|---|---|---|
| `statutory-audit` | An audit opinion is signed by an engagement partner inside a system of quality management, after an engagement quality review where one is required, by a firm that is registered and inspected (§3.7) | Organise evidence; reconcile exports; check that a record exists for each control; prepare schedules and a list of open items for the auditor | State or imply an audit opinion, assurance, or that accounts "give a true and fair view"; call any of its own checks an audit in the statutory sense; sign anything | for example, a registered auditor | "Prepared to support an audit. This is not an audit opinion and gives no assurance." |
| `legal-advice` | Legal services sit in a service line of their own in several networks, behind the same acceptance, conflict and independence checks as other work (§3.1, §3.2) | Map obligations from a dated pack to evidence in the repository; draft terms, policies and notices for review; list what could not be determined | State that something is lawful, compliant or enforceable; state how a court or regulator would decide; present a draft as final | for example, a lawyer qualified in the relevant jurisdiction | "Draft for review by a qualified lawyer. Not legal advice." |
| `tax-filing` | One network describes panels that review tax positions on in-flight work (§3.7); who may file was not researched in this slice | Check invoices and exports against a dated pack; compute from rates the pack carries with their source and date; prepare a note of the facts a practitioner needs | State the tax treatment of a transaction as settled; file anything; supply a rate from memory | for example, a tax practitioner or accountant entitled to act there | "Prepared for review by a tax practitioner. Not tax advice; nothing here has been filed." |
| `financial-advice` | Not covered by the sources of this slice (the finance slice of this research is the place for it) | Model the client's own project: costs, cash flow, scenarios, sensitivity, each with its assumptions | Recommend buying, selling or holding a financial product; state a valuation as a fact; name a fund, a rate or a price from memory (the rule `fundraising-strategist` already follows) | for example, an adviser authorised where such advice is regulated | "A model of your own project under stated assumptions. Not financial advice." |
| `medical-clinical` | Not covered by the sources of this slice (the industries slice is the place for it) | Build and test software; organise evidence for a quality system; evaluate a model's error by subgroup | State a diagnosis, a dose, a triage decision or that software is safe for clinical use; describe a model's output as clinical advice | for example, a licensed clinician; for the product itself, a regulatory specialist | "Engineering evidence only. Not clinical advice and not a statement of clinical safety." |
| `safety-certification` | Not covered by the sources of this slice (the industries slice is the place for it) | Organise design decisions, risk records and test results into the file such a body asks for; list what was not tested | State that a product is safe, conforms to a standard or may carry a mark; treat a simulation result as a test on the machine | for example, a test laboratory or conformity body competent for the product | "Evidence organised for a conformity assessment. No conformity or safety is claimed." |

Three further limits apply to every class:

1. **Physical and identity-bound acts are out of reach.** A coding agent cannot sign as a
   registered professional, appear before an authority, hold a client's money, operate a machine
   or attend a site. Scenario C marks three such steps. A requirement that would need one is given
   the verdict OUT OF REACH in §4.
2. **A missing pack is `undetermined`, never a pass.** Where no jurisdiction pack or standards pack
   covers a question, the compliance engine returns `undetermined` (its schema requires a
   `disclaimer` and its agents are built to do this); the sign-off row reads `undetermined`
   (REQ-CONS-ORG-014) and the client sees it.
3. **Marketing claims about assurance are themselves a regulated-class trigger.** ROADMAP §6 row
   12 records that "SOC 2" is an attestation and not a certificate, and that a hardening benchmark's
   terms forbid claiming a compliance level. A mandate that will publish such a claim sets
   `touches` to a public claim and fires SO-07.

### 9.2 What of a global firm makes sense for one person, and what does not

| Firm mechanism (§3) | Verdict for a personal project | Reason | Where it lands |
|---|---|---|---|
| One record per engagement, accepted before work starts | **Keep, reduced to eight fields** | Without it nothing can report state, cost or reviews as one | REQ-CONS-ORG-001, -002 |
| Acceptance: "can we do this, and should we" | **Keep the first half** | Capability is a real question (planned and disabled departments, work out of reach). Client integrity and commercial terms are not | -004 |
| Independence between clients, restricted-entity databases, personal holdings | **Drop** | One client, no securities | -043 (`wont`) |
| Independence of the reviewer from the work | **Keep** | It is the part of independence that concerns the quality of a judgement, and it costs nothing to compute | -015, -016 |
| Bid review board, pricing approval, fee models | **Drop** | Nobody to price for; the meter is tokens | -045 (`wont`), -025 for the fixed-budget idea |
| Matrix of service line × industry × geography | **Keep one axis as departments, two as data** | Departments are the service-line axis. Industry is an industry pack loaded by `sector.*` facts, as the industries analysis proposes (§7.1, L6). Geography is the jurisdiction packs, which already exist as data | §7 |
| Global delivery centres, onshore and offshore split | **Drop the geography, keep the rule** | The rule that survives is "the engagement team stays accountable for work done elsewhere" (§3.5): the orchestrator validates every artifact it did not produce | existing (K3) |
| Alliances with technology vendors | **Keep as connectors** | A vendor is reached through an MCP server, with tiers and a catalogue | existing (M17, M70) |
| Career ladder from analyst to partner | **Keep as four work classes, not as a hierarchy** | What a level decides and reviews (§3.3) maps to model and effort classes and to who may sign; seniority, promotion and pay do not apply to agents | existing `agent-classes.json`; -015 |
| Engagement partner accountable for the whole | **Keep: it is the client** | At `solo` the client holds the accountability a partner holds; that is why `accept` and `close` are human verbs | -002, -020 |
| Steering committee | **Replace by a queue** | A committee decides at a meeting; one person decides when asked | -018, -019 |
| Stage gates | **Keep where a gate can run** | A gate that is text was shown not to hold (§5.2, K3) | -017 |
| Engagement quality review | **Keep, triggered by irreversibility and regulated classes** | The neutral standard lets a small firm decide that no engagement needs one (§3.8); the trigger here is narrower than a firm's and never zero | -016 |
| Internal inspection of completed engagements, root-cause analysis | **Keep as two commands** | The lesson is for the same person later; the audit is the protection against the protocol decaying | -030, -034 |
| Timesheets, utilisation, realisation | **Drop the recording, keep the measurement** | Spend is stamped by the machine | -024, -026, -044 (`wont`) |
| Knowledge management function | **Keep as capture at closure** | It is the one firm function whose value grows with repetition by the same person | -028 |
| Learning hours, accreditation | **Drop** | Agents are not trained by the project; corrections become memory candidates | existing (M09) |
| Transparency reporting | **Keep as local reports** | `emberdoor mandate audit` and `emberdoor fleet usage` are the transparency report of a one-person firm, read by its only stakeholder | -033, -034 |
| Whistleblowing channel, ethics hotline | **Drop** | One person | — |
| Network governance, member firms, partner elections | **Drop** | No network | — |

## 10. The fleet-audit risk, addressed explicitly

On 2026-10-29 an audit of a real, four-month-old agent fleet measured what happens to a
coordination protocol that depends on agents filling in fields
(`plugins/emberdoor-business/references/evidence.md`; `fact-0013`, `fact-0016`, `fact-0019`). This
section maps every measured failure to the rule of this design that prevents it, the requirement
that carries the rule, and the check that would show the rule failing.

### 10.1 From each measured failure to a check

| Measured on 2026-10-29 | Design rule here | Requirement | The check that fails when the rule is broken |
|---|---|---|---|
| An 18-field mandatory handoff format; 99 of 105 in-scope messages non-conformant (94.3%) | No message contract gains a required field. A mandate has eight required fields, the same order of size as `handoff.v2`'s seven | 008, 001 | The test that pins both `required` arrays (001 criterion 5; 008 criterion 1) |
| The fields needed most (reply-to, cc, review date) were filled least: 11, 18 and 7 of 128 | Reply linkage is inferred from who wrote what and when; `inReplyTo` only overrides. A date is optional; age is computed from the file | 011, 010 | The sweep's fixtures for an undated item and for a reply with no `inReplyTo` |
| 41 of 46 parked threads had no review date; 1 of 5 dated ones was ever closed | The sweep runs at session start without being asked, and closing refuses while a parked item is open | 010, 027 | `session-start` fixture (010 criterion 4); closure fixture (027 criterion 2) |
| Deadlines unenforced | Every deadline is read by a sweep or a gate: handoff age (010), waiver expiry (021), decision expiry (020), outcome review date (029) | 010, 020, 021, 029 | One fixture per deadline with the clock injected by `--on` |
| Agents asked to record their own actions: 168 rows in 3 days, then nothing | Nothing observable is typed. Spend, participants, sign-offs and state are computed from hook events, the blackboard and the ledger | 001 ("deliberately not fields"), 022, 024 | The status fixture is computed from records only (022 criterion 1); the metric event carries the mandate id without the agent supplying it (024 criterion 1) |
| A role line required in every commit: 0 of 1,146 | Who did what is taken from the agent type a hook observed, never from the name an artifact declares: `producedBy` is supplied by the writer (§5.2, K2) | 046, 015, 033 | Declared-against-observed fixtures (046 criteria 2, 4, 5); usage from `subagent_return` (033) |
| A protocol change needed 121 hand edits and got 0 | Protocol text an agent must read has one source and is injected | 035 | `grep` finds the card in the reference file and the hook only (035 criterion 1) |
| 47 of 121 roles dormant; how many were ever launched unknowable | Each role has a stated reason and a measured dispatch count; "no events" is exit 2, not "unused" | 033 | 033 criteria 2 and 3 |
| The validator found 621 violations on its only run; "a gate that has never passed is a gate that was never installed" | Every check has a fixture that passes and one that fails, and the conformance audit is itself a command with fixtures | 017 criterion 4, 034 criterion 3 | The conformance test fails when either fixture of a measure is missing |
| Decisions carried an expected result (280 of 408) and almost never the outcome (17 of 272) | The outcome review is driven by the same sweep; `close` and `accept` are the client's acts | 029, 002 | 029 criterion 1 |
| Places where roster totals were typed by hand: at least 5; no script recomputed them | Counts in this model are printed by commands (`emberdoor departments`, `emberdoor fleet usage`, `emberdoor mandate audit`) | 005, 033, 034 | 005 criterion 5 |
| A dormant role exchanged 10 messages while marked dormant | Dormancy is read from events, not from a marker in the role file | 033 | 033 criterion 2 |

### 10.2 What can still decay, and how it would be seen

Each row is written to be convertible into a `risk.v1` by `risk-manager`. No probability or money
figure is assigned here: neither was measured.

| # | Residual risk | Detection signal (a number a command prints) | Response |
|---|---|---|---|
| R1 | Intake is skipped: multi-department work runs with no mandate | audit measure 1 (plans meeting an intake condition that belong to a mandate) | `mandate.intake: "require"`; if the measure stays low, the conditions are wrong, not the users |
| R2 | The 46 agents whose contract has no verdict do not write `<agent>.review` when asked | sign-off rows reading `missing` for agents marked `review`; audit measure 4 | Change the declared contract of those agents (question Q15) |
| R3 | "Nothing to capture" becomes the default at closure | audit measure 6 | Raise `mandate.learn` to `gate`; review the candidate rules of REQ-CONS-ORG-028 |
| R4 | Decision fatigue: the client approves every prompt unread | decision latency near zero together with a rising count of decisions per mandate (REQ-CONS-ORG-026) | Move points from `decide` to `notify` (question Q6); fewer, weightier prompts |
| R5 | Spend is attributed to the wrong mandate when two are worked in one checkout | audit measure 8 (events attributed ÷ events recorded while a mandate was open) | One worktree per mandate; a session-level pointer if the runtime exposes a session id to a command (question Q14) |
| R6 | The sign-off matrix names agents that were renamed or removed | the `signoffs` test (REQ-CONS-ORG-013 criterion 1) fails in CI | Fix the row in the same change that renames the agent |
| R7 | Freshness by file time is wrong after a copy or a restore | sign-offs reading `stale` or `satisfied` against the user's own knowledge; no command can detect this | Stated limit of REQ-CONS-ORG-014; the closure snapshot records sha256, not times |
| R8 | The mandate layer costs more context than it saves | the overhead test (REQ-CONS-ORG-032) | The two-line cap is structural; everything else is on demand |
| R9 | "Engagement" comes to mean two things | the `grep` of REQ-CONS-ORG-042 criterion 1 | The glossary facts; qualified names |
| R10 | The operating model adds surface before market validation: D24 put validation first, and the later decision to start breadth now (Q2) removes that brake | adoption measured by the conformance audit on the maintainer's own projects (REQ-CONS-ORG-034) | Build the walking skeleton of §11.1 first; it is kernel-only and changes nothing for a project with no mandate (REQ-CONS-ORG-007 criterion 4) |
| R13 | Six analyses written in parallel specify the same mechanism differently (registry, work record, reviewer, boundary, role usage) | the overlap table of §7.5 | Question Q18, before any of them is built |
| R11 | A human verb is satisfied without a human under a permissive permission mode | the spike of question Q3 | Publish the limit until measured; never claim the gate is a guarantee (the same wording the engagement gate of ROADMAP §4.6 uses: "a seatbelt, not a legal control") |
| R12 | A mandate's `request` text, committed to a public repository, discloses something private | none automatic | Question Q13: tracked or untracked; the secret scan already runs on writes |

## 11. Priorities

### 11.1 The requirement set

MoSCoW, where `must` means the first release of the operating model is not worth shipping
without it. No effort estimate exists for any requirement (estimating belongs to the
implementing team and `emberdoor-economics`), so the 60% ceiling on `must` is applied to the
**count** of requirements, as a stated proxy: 22 of 47 are `must` (47%).

| Id | Title | Kind | Priority | Home | Depends on | Criteria |
|---|---|---|---|---|---|---|
| 001 | A mandate record with eight required fields | functional | must | `emberdoor-core` | nothing | 5 |
| 002 | Mandate status changes only through `emberdoor mandate`, with the human verbs gated | functional | must | `emberdoor-core` | 001 | 5 |
| 003 | Intake conditions decide whether a request is proposed as a mandate | functional | should | `emberdoor-core` | 001, -005 | 5 |
| 004 | Acceptance is checked against what Emberdoor can actually do | functional | should | `emberdoor-core` | 001, -005, -036 | 4 |
| 005 | A directory of departments as data | functional | must | `emberdoor-core` | nothing | 5 |
| 006 | A staffing proposal is computed from the existing registries | functional | should | `emberdoor-core` | 005, -013; M15 for criterion 3; M103 when the routes index exists | 4 |
| 007 | A mandate's waves are found by name | functional | must | `emberdoor-core` | 001 | 4 |
| 008 | The operating model adds no required field to any message contract | constraint | must | `emberdoor-core` | — | 3 |
| 009 | Addressees that resolve to nothing are reported | functional | should | `emberdoor-core` | 005, -007 | 4 |
| 010 | Overdue parked handoffs are reported per mandate at session start | functional | must | `emberdoor-core` | 007 | 5 |
| 011 | A reply is recognised from its producer | functional | should | `emberdoor-core` | 007, -010 | 4 |
| 012 | Signals raised inside a mandate are dispositioned before it closes | functional | could | `emberdoor-core` | M15; 018, -027 | 3 |
| 013 | The sign-off matrix is data | functional | must | `emberdoor-core` | 005 | 4 |
| 014 | One command reports the state of each required sign-off | functional | must | `emberdoor-core` | 007, -013 | 9 |
| 015 | A reviewer that took part in the work does not count | functional | should | `emberdoor-core` | 014 | 4 |
| 016 | A mandate that triggers the quality-review rule closes only after an independent review | functional | should | `emberdoor-core` | 014, -015, -036 | 4 |
| 017 | Each playbook gate key has a registered evaluation kind | functional | should | `emberdoor-core` | M94 for one predicate | 4 |
| 018 | Decision points are a register keyed to observable triggers | functional | must | `emberdoor-core` | 001 | 4 |
| 019 | One queue of what waits for the client | functional | must | `emberdoor-core` | 007, -018, -020 | 5 |
| 020 | Only a decision row counts as the client's decision | functional | must | `emberdoor-core` | 018 | 5 |
| 021 | A waiver is a dated decision that expires | functional | should | `emberdoor-core` | 014, -020 | 3 |
| 022 | Mandate state is printed by one kernel command | functional | must | `emberdoor-core` | 007, -010, -014, -019 | 4 |
| 023 | The office shows mandates through the same reducer | functional | could | `emberdoor-office` | M66; 022 | 4 |
| 024 | Spend is attributed to a mandate by the machine | functional | should | `emberdoor-core` | 001, -002; M69 (landed in part) | 5 |
| 025 | A budget overrun becomes a client decision | functional | should | `emberdoor-core` | 019, -020, -024 | 4 |
| 026 | Delivery indicators are computed per mandate with their sample sizes | functional | could | `emberdoor-core` | 014, -019, -024, -027; M101 | 3 |
| 027 | A mandate closes only through its closure check, leaving a snapshot | functional | must | `emberdoor-core` | 002, -010, -014, -019, -028 | 6 |
| 028 | Closure records the knowledge disposition of the mandate | functional | must | `emberdoor-core` | 002 (the commit recorded at `accept`); M09 for the candidate source | 5 |
| 029 | A closed mandate with an expected result comes back at its review date | functional | should | `emberdoor-core` | 010 | 3 |
| 030 | Causes that recur across mandates are listed | functional | could | `emberdoor-core` | 027 | 3 |
| 031 | The ceremony profile of each scale is data in `scales.json` | functional | must | `emberdoor-core` | nothing | 4 |
| 032 | The mandate layer's session-start overhead is bounded | non-functional | should | `emberdoor-core` | 010, -019; M88 | 3 |
| 033 | Each role carries a stated reason with a measured usage signal | functional | must | `emberdoor-core` | nothing; M101 adds stop reasons to the same event | 5 |
| 034 | Protocol conformance is measured with sample sizes | functional | must | `emberdoor-core` | 007, -014, -027. Measures 1, 2, 3 and 8 read 003, -009, -011 and -024 when those are installed; a measure whose mechanism is absent prints `could-not-measure` | 3 |
| 035 | Any protocol text an agent must read has one source | constraint | should | `emberdoor-core` | 002 (the active pointer is written by `accept`; 024 reads the same pointer) | 4 |
| 046 | A sign-off counts only when a hook observed its producer | functional | must | `emberdoor-core` | 014 | 6 |
| 047 | The project files that can loosen the operating model are switchboard files | constraint | must | `emberdoor-core` | nothing; M95 for the layers | 4 |
| 036 | A mandate declares the regulated classes it touches from a data file | regulatory | must | `emberdoor-core` | 001, -005 | 4 |
| 037 | A regulated deliverable carries its notice, stamped by the tool | regulatory | must | `emberdoor-core` | 027, -036 | 5 |
| 038 | Statements that read as a professional opinion are flagged for a human | regulatory | should | `emberdoor-core` | 036 | 3 |
| 039 | Role agent `engagement-lead` | functional | should | `emberdoor-business` | 001, -002, -005, -033 | 4 |
| 040 | Role agent `engagement-quality-reviewer` | functional | should | `emberdoor-business` | 014, -016, -033 | 4 |
| 041 | Five skills for the mandate lifecycle | functional | should | `emberdoor-business` | 001 to -028 | 3 |
| 042 | The term "mandate" names this record, leaving "engagement" to M34 | constraint | must | `emberdoor-core` | the answer to question Q1 | 2 |
| 043 | A conflict-of-interest register between clients | functional | wont | — | — | 1 |
| 044 | Utilisation targets for roles | functional | wont | — | — | 1 |
| 045 | Commercial pricing of a mandate | functional | wont | — | — | 1 |

Counts by kind: functional 39, constraint 4, regulatory 3, non-functional 1. Counts by priority: `must` 22, `should` 18, `could` 4, `wont` 3. Acceptance criteria in total:
187. Each functional or regulatory `must` has at least one rejection path and one boundary
criterion. The three `must` constraints (008, 042, 047) are checked by negative assertions, which
are their rejection paths; 042 has no boundary case, because a name is either used or not.

### 11.2 The test applied to each `must`

"What does the project do if this ships without it?"

| Requirement | Without it |
|---|---|
| 001, 002 | There is no record and no client decision to hang anything else on. Nothing else in §6 can ship |
| 005 | A mandate names departments that nothing can resolve; the acceptance check, the matrix and the directory of §7 have no data |
| 007, 008 | Artifacts are linked to a mandate by a field agents must fill, which is the measured failure of `fact-0016` |
| 010 | Parked work stays an archive; the "deadlines unenforced" finding is unanswered |
| 013, 014 | "Who signs off what" stays a paragraph, which is what the task asked to end |
| 018, 019, 020 | The human-in-the-loop process has no queue and no definition of a decision |
| 022 | The client cannot see the state of the request without reading the blackboard |
| 027, 028 | "Done" is an agent's statement, and nothing survives the worktree |
| 031 | The model ships at one size, and that size is wrong for one person |
| 033 | Roles are added with no measure of whether they are used: the 47-of-121 finding repeats |
| 034 | The protocol's decay is found by an audit months later and not by a number |
| 046 | A sign-off can be written under any name: the review chain rests on self-declared identity |
| 047 | An agent can delete the rule that is about to fail it |
| 036, 037 | A draft in a regulated class can leave Emberdoor looking like a professional's opinion |
| 042 | Two contracts answer to "engagement" |

The two requirements moved from `must` to `should` during this analysis, with the reason:
REQ-CONS-ORG-003 (a mandate can be opened by hand) and REQ-CONS-ORG-024 (a mandate can run and
close with its cost shown as `unknown`).

### 11.3 A build order that respects the dependencies

This is an ordering constraint, not a schedule; sequencing and dates belong to `roadmap-planner`.

1. Data and contract, no behaviour: 001, 005, 008, 031, 036, 042, 047, 033 (the register).
2. Lifecycle and linkage: 002, 007, 018, 020.
3. The read side: 010, 013, 046, 014, 019, 022.
4. Closure: 028, 027, 037; then 034.
5. Everything marked `should` or `could`, each behind its own dependency.

Steps 1 to 4 change nothing for a project that has no mandate (REQ-CONS-ORG-007 criterion 4).

## 12. Ambiguity check, rejection list and open questions

### 12.1 The check

The blocked-word scan of the `write-requirements` skill was run over the requirement section
(§6) with the last command of §13.2, and every hit was read. Two hits survive, and neither is an
unquantified quality:

| Word | Where it survives | Why it is not a blocked use |
|---|---|---|
| `configurable` | "The record's shape is not configurable" (REQ-CONS-ORG-001) | It states the absence of a configuration surface; it promises nothing about flexibility |
| `around` | "over-required schemas are worked around" (REQ-CONS-ORG-008) | "Worked around" restates the `contracts` skill rule; it is not an approximation |

The analyst's own list is wider than the skill's scan and adds `all`, `any`, `every`, `support`,
`handle` and `manage`. Each use of `every`, `all` or `any` in §6 quantifies over a bounded set
that the same sentence names ("every artifact in the mandate's waves", "every matrix row"). §3
and §9 report sources and propose notices; they are not requirement text and were not scanned,
and the quotations in them ("may be simple") are the sources' words.

Structural checks: no requirement title contains "and", "or" or a semicolon after the retitling
recorded in §13.3; each `When` holds one action; no criterion names an internal table or class
(file paths and command names are the observable surface of a command-line tool and are kept).
Three criteria state two outcomes for two givens in one numbered item (REQ-CONS-ORG-001
criterion 3, -010 criterion 3, -014 criterion 7); each is a boundary pair kept together so that
the boundary is visible, and each splits mechanically into two tests.

### 12.2 Rejection list: intents that could not become requirements

Each line is an intent stated in the brief or the dispatch that carries a quality with no number.
None was quantified on the maintainer's behalf.

```
INTENT-01 — blocked on "strengthen" in "communicate with one another to develop and strengthen personal projects"
  question: Which measured outcome of a personal project must improve when its departments
            work through this model, from what baseline, measured by what command?
  awaiting: the maintainer   since: 2026-12-08

INTENT-02 — blocked on "the right" in "how the right departments are selected and staffed"
  question: Against which labelled set of requests is a selection judged right, and what
            precision and recall are required? (The same threshold is open as Q1 of
            REQ-K410B-001, routing, M103.)
  awaiting: the maintainer   since: 2026-12-08

INTENT-03 — blocked on "complete" in "a complete department per service line"
  question: Which enumerable list of tasks makes a department complete: the task catalogue of
            ROADMAP §2.2 for that plugin at coverage 100%, or a named subset?
  awaiting: the maintainer   since: 2026-12-08

INTENT-04 — blocked on an undefined term in "the maintainer plans a human-in-the-loop decision process"
  question: Which decision points block work until answered, at each scale? (Q6 lists the
            eleven candidates.)
  awaiting: the maintainer   since: 2026-12-08

REQ-CONS-ORG-010 — blocked on a missing number in "an undated item is overdue when its age exceeds ..."
  question: After how many days is an undated parked handoff overdue, at each scale? (Q4)
  awaiting: the maintainer   since: 2026-12-08

REQ-CONS-ORG-030 — blocked on a missing number in "appears in at least ... closed mandates"
  question: In how many closed mandates must a cause recur before it is listed? (Q7)
  awaiting: the maintainer   since: 2026-12-08

REQ-CONS-ORG-032 — blocked on a missing number in "must be ≤ the value of ..."
  question: How many estimated tokens may the mandate layer add to a session start under the
            stated fixture? (Q8)
  awaiting: the maintainer   since: 2026-12-08

REQ-CONS-ORG-033 — blocked on a missing number in "zero dispatches in the window"
  question: Over how many days without a dispatch is a role reported as a removal candidate? (Q9)
  awaiting: the maintainer   since: 2026-12-08
```

The four requirements in the list are accepted in every part except the number: each is written
so that its command works with the value unset (the item is listed and not judged, or the command
exits 2), and its criteria use fixture values that assert nothing about the default.

### 12.3 Open questions for the maintainer

| # | Question | What depends on it |
|---|---|---|
| Q1 | Is the record's contract id `mandate.v1`, or is M34's unpublished `engagement.v1` renamed (for example to a rules-of-engagement id) so that this record can take the firm's word? | 001, 042; every command noun in §6 |
| Q2 | The coordinator of this research relayed on 2026-12-08 that the maintainer has decided breadth no longer waits for Track V and that a complete department per service line starts now. `ROADMAP.md` §7.2 at this commit still records D24 (validation first) and D26 (only P0 parity starts now). Is the new decision recorded there as superseding D24, and does anything of Track V still gate the operating model? | the standing of every "PLANNED" verdict in §4; R10 |
| Q3 | What does a hook's `ask` do under each permission mode on the pinned Claude Code version, including `bypassPermissions`, which the M17 spike did not measure? | 002, 020; R11. A spike, recorded as a `constraint` fact |
| Q4 | After how many days is an undated parked handoff overdue, at each scale? | 010 |
| Q5 | Is the seed sign-off matrix (SO-01 to SO-10) the right set, and do the security, privacy and legal rows gate at `solo`, where `domainChecks` today resolves every domain to `warn`? | 013, 014 |
| Q6 | For each of DP1 to DP11, is the mode `decide`, `notify` or `off` at `solo`, `sme` and `enterprise`? | 018; INTENT-04; R4 |
| Q7 | In how many closed mandates must a cause recur before it is listed? | 030 |
| Q8 | How many estimated tokens may the mandate layer add to a session start? | 032 |
| Q9 | Over how many days without a dispatch is a role a removal candidate, and is the evidence the maintainer's own projects, Track E testers, or both? | 033 |
| Q10 | Should the independent quality reviewer be a kernel agent, given that `emberdoor-business` is off by default at `solo` and the review would otherwise read "no eligible reviewer installed"? | 016, 040 |
| Q11 | Is an industry a pack, as the industries analysis proposes (fourteen packs, plus `emberdoor-industry` and `emberdoor-robotics` as the only two departments), or a department? This directory follows the pack proposal: rows P33 and P34, no row per industry. And is robot and embedded software one plugin (`emberdoor-robotics`) or two (with the technology analysis's `emberdoor-embedded`)? | 005; §7.1 L6, §7.2, §7.5; scenario C |
| Q12 | The wording of the six boundary notices, and who must review each class in each jurisdiction of interest: to be settled by `emberdoor-legal` | 036, 037, 038; §9.1 |
| Q13 | Are mandate records tracked by git? Tracking keeps the trail (as `.emberdoor/audit/` does) and puts the client's request text into the history of a repository that may be public | 001; R12 |
| Q14 | Can a command or a hook learn the session id reliably, so that the active-mandate pointer is per session and not per checkout? | 024; R5. A spike |
| Q15 | Do the 46 agents whose declared contract carries no verdict sign through `<agent>.review`, or do their contracts change? The second is a contract decision of the kind M63 takes | 013; R2 |
| Q16 | Does the engagement office stay in `emberdoor-business` (this document's proposal), or does the lifecycle become a kernel skill set so that it is present at `solo` without enabling a plugin? | 039, 040, 041 |
| Q17 | The research notes behind §3 (1,263 fact lines with short verbatim quotations, in five files) are outside the repository, in a session scratch directory that a reboot can clear. Are they committed, and in what form, given the quotation limit of decision D20? | §2; Appendix A |
| Q18 | Where two analyses of this research specify the same mechanism (§7.5: department registry, work record, independent reviewer, professional boundary, role usage), which text becomes the requirement? This document proposes the kernel mechanisms of §6 as the base, with the department grain of the strategy registry and the class content of the finance boundary layer merged in | 001, 005, 016, 033, 036 to 038, 040; R13 |
| Q19 | Does the hook input of a call to an MCP tool carry the calling subagent's `agent_type` on the pinned Claude Code version? The action ledger assumes it; it was not observed live | 046. A spike, recorded as a `constraint` fact |

## 13. Traceability

### 13.1 State, measured on 2026-12-08

| Check | Command | Result |
|---|---|---|
| Existing requirement documents | `ls -1 docs/requirements/*.md` | one file, `parity-register.md`; its families are listed in its §0. No `REQ-CONS-*` id existed before this document |
| Architecture decision records | `ls -1 docs/adr/*.md \| wc -l` | 6 |
| Tests tagged with a requirement id | `grep -rEl '@REQ-\|REQ-CONS-ORG' --include='*.test.*' --include='*.spec.*' plugins scripts \| wc -l` | 0 |
| Coverage gaps (accepted requirements with no test) | same | 47 of 47: nothing in this document is implemented, so no test can exist. The target for `must` is zero gaps at the release that ships them |
| Orphan tests (tagged to a requirement that does not exist) | same | 0 |
| Tracker | `gh auth status`; `gh issue list --state all --search "mandate in:title"` | `gh` authenticated; no issue with "mandate" in its title. A search for "engagement record" returns one issue, #68 "M34 · Engagement gate", which is the security contract of Q1 and not this record |
| Contract validation | each requirement of §6 converted to `requirement.v1` and run through `node plugins/emberdoor-core/bin/emberdoor.mjs validate requirement.v1 <file>` | 47 of 47 validate (exit 0). The conversion takes id, kind, title, priority, owner, the user story where one is written, and each numbered criterion split at "when" and "then" |
| Repository checks | `node scripts/validate-assets.mjs`; `node --test 'plugins/*/test/*.test.mjs'` | "All assets conform to AUTHORING.md."; 2,461 tests, 2,461 pass, 0 fail. This document adds no asset, so both results are the baseline's. The site build (`cd site && npm run build`) was **not run**: `site/node_modules` is absent in this worktree, and `docs/research/` is not part of the site's content |
| Memory | — | Nothing written: no `fact.v1`, no glossary fact. The two glossary facts of §6.0 are to be written when REQ-CONS-ORG-001 is accepted |
| Blackboard | — | Not written. The blackboard is gitignored and belongs to a checkout; the brief confines this work to one worktree and one document. The conversion script's output was validated and discarded |

Every requirement names `the maintainer` as owner: the repository's `GOVERNANCE.md` and ROADMAP
§7.2 record one person as the decision owner, and the roadmap uses the same designation.

### 13.2 The commands behind the counts in §1

```bash
DOC=docs/research/consulting/operating-model.md
grep -c '^| OM-[0-9][0-9] |' "$DOC"                                  # inventory rows
for v in EXISTS PLANNED GAP 'OUT OF REACH' 'NOT APPLICABLE'; do      # verdict totals
  grep '^| OM-[0-9][0-9] |' "$DOC" | awk -F'|' -v v="$v" \
    '{gsub(/^ +| +$/,"",$7); if ($7==v) n++} END {print v, n+0}'
done
grep -c '^#### REQ-CONS-ORG-[0-9][0-9][0-9] ' "$DOC"                 # requirements
grep -c '^| P[0-9][0-9] |' "$DOC"                                    # directory rows
grep -cE '^\| (Technology|Strategy|Finance|Market|Industries) \|' "$DOC"  # sibling departments (§7.4)
sed -n '/^## Appendix A/,$p' "$DOC" | grep -c '^| [A-E][0-9][0-9] |' # registered sources
for s in A B C; do grep -c "^| $s\.[0-9]* |" "$DOC"; done            # scenario steps
grep -c '^| K[0-9]* |' "$DOC"                                        # baseline mechanisms
# the blocked-word scan of the write-requirements skill, over the requirement section only
sed -n '/^## 6\. /,/^## 7\. /p' "$DOC" | grep -nEi '\b(fast|quick|responsive|snappy|performant|scalable|secure|user-?friendly|intuitive|seamless|reliable|stable|robust|flexible|configurable|extensible|simple|easy|modern|best practice|industry standard|approximately|roughly|around|etc\.?|and so on|improve|optimi[sz]e|enhance|better|minimal|real-?time|as needed|if necessary|where appropriate|should be able to)\b'
```

### 13.3 Changes made during the analysis

- Twenty-three requirement titles were rewritten to state one capability each, after the
  compound-title check found "and", "or" or a semicolon in them. Ids did not change.
- The definition of a sign-off was changed from "`review.v1` with a passing verdict" to
  "a verdict-bearing contract, natively or through `<agent>.review`", after the declared output
  contract of each of the 81 agents was read (§5.2, K19). The first draft would have excluded the
  whole legal department from signing.
- Statements in §9.1 about who may perform regulated acts, written from general knowledge in a
  first draft, were removed and replaced by "not covered by the sources of this slice".
- A circular dependency between REQ-CONS-ORG-027 and -028 was removed, and the conformance audit
  (-034, `must`) was made independent of the `should` requirements whose measures it reports.
- After a review of the draft, four corrections were made. The count of verdict-bearing contracts
  was retaken over each agent file's whole output-contract section (35 of 81, not 29: the first
  extraction read three lines). `producedBy` was found to be supplied by the writer, so
  REQ-CONS-ORG-046 was added to bind a sign-off to a hook-observed producer. The project files that
  can loosen a rule were made switchboard files (REQ-CONS-ORG-047). The statement about playbook
  gate keys was retested on all eleven keys instead of two.
- The directory (§7) was reconciled with the five sibling analyses once they were finished: nine
  proposed plugins replace the single placeholder row, industries are treated as packs, and the
  overlaps are listed in §7.5.

## Appendix A. Source register

Every source the five research passes registered, with the status each pass recorded. Columns are
reproduced from the passes' notes; "retrieved" was 2026-12-08 for every row. A source marked
`not retrieved` contributed nothing to this document.

#### A. Audit-led networks

| Id | Firm or body | Title | URL | Document date | Status |
|---|---|---|---|---|---|
| A01 | KPMG (International) | Transparency Report 2025 (publication no. 140196-G) | https://assets.kpmg.com/content/dam/kpmgsites/xx/pdf/2025/12/transparency-report-fy25.pdf | Publication date December 2025; covers fiscal year ending 30 September 2025 (FY25); governance bodies stated as at 1 October 2025 | retrieved |
| A02 | Deloitte (UK member firm: Deloitte LLP and Deloitte Limited) | 2026 Transparency Report (Deloitte UK Annual Review 2026 — Audit Transparency Report) | https://www.deloitte.com/content/dam/assets-zone2/uk/en/docs/about/2026/deloitte-uk-annual-review-2026-audit-transparency-report.pdf | year ended 31 May 2026 (FY2026); governance terms of reference approved 29 July 2026 is the latest date printed | retrieved |
| A03 | EY (US member firm, Ernst & Young LLP) | EY US Transparency Report 2025 | https://www.ey.com/content/dam/ey-unified-site/ey-com/en-us/insights/audit/documents/ey-transparency-report-2025.pdf | 2025 edition; covers fiscal year ended 27 June 2025; SQM evaluation as of 30 June 2025; (c) 2025 | retrieved |
| A04 | KPMG (US member firm, KPMG LLP) | Transparency Report 2025 | https://kpmg.com/kpmg-us/content/dam/kpmg/pdf/2026/2025-transparency-report.pdf | Cover date January 2026; system-of-quality-control evaluation and board list as of September 30, 2025 (financial year ended September 30, 2025) | retrieved |
| A10 | KPMG (International) | Press release: KPMG delivers 5.1% rise in global revenue | https://kpmg.com/xx/en/media/press-releases/2025/12/kpmg-delivers-rise-in-global-revenue.html | 16 December 2025; FY25 = 1 October 2024 to 30 September 2025 | partial — prose retrieved; the two tables (revenue by function/region in US$, headcount by year) are not present in the page text, so US$ amounts per function were NOT read and are not recorded |
| A11 | KPMG (US member firm, KPMG LLP) | FY25 Audit Quality Report | https://kpmg.com/kpmg-us/content/dam/kpmg/pdf/2026/2025-audit-quality-report.pdf | Cover date January 2026; FY25 (the report does not print the fiscal year-end; A04 gives September 30, 2025) | partial — selected pages read |
| A12 | KPMG (International) | Our Impact Plan — 2026 update | https://assets.kpmg.com/content/dam/kpmgsites/xx/pdf/2026/03/kpmg-our-impact-plan-2026.pdf | Cover date January 2026 (URL path 2026/03); reports FY25 data | partial — selected pages read |
| A13 | KPMG (Ukraine member firm) | Career path (careers page) | https://kpmg.com/ua/en/careers/professional-trajectory.html | undated web page; footer copyright 2026 | retrieved |
| A14 | KPMG (KPMG Delivery Network, Hungary entity) | KPMG Global Services Hungary (service page) | https://kpmg.com/hu/en/services/kpmg-global-services-hungary.html | undated web page; footer copyright 2026 | retrieved |
| A15 | KPMG (Poland member firm) | Career in Audit (careers page) | https://kpmg.com/pl/en/careers/audit.html | undated web page; footer copyright 2026 | retrieved |
| A20 | Deloitte (Global / DTTL network) | 2026 Global Impact Report (full version) | https://www.deloitte.com/content/dam/assets-shared/docs/about/gir/global-report-full-version.pdf | 2026 edition, FY2026 figures (as printed; fiscal year-end date not read in this document) | retrieved |
| A21 | Deloitte (Global / DTTL network) | 2026 Global Impact Report — Performance metrics and reporting frameworks | https://www.deloitte.com/content/dam/assets-shared/docs/about/gir/global-performance-metrics-reporting.pdf | 2026 edition, FY2026 with FY2025 and FY2024 comparatives | partial (tables read, remainder keyword-searched) |
| A23 | Deloitte (US member firm: Deloitte & Touche LLP / Deloitte US entities) | 2026 Transparency Report — Deloitte US | https://www.deloitte.com/content/dam/assets-zone3/us/en/docs/services/audit-assurance/2026/2026-transparency-report.pdf (link found on https://www.deloitte.com/us/en/services/audit/articles/transparency-report.html) | September 2026; fiscal year ended May 30, 2026 | retrieved |
| A24 | Deloitte (Denmark geography of the then NSE member firm) | 2025 Transparency Report — Deloitte Statsautoriseret Revisionspartnerselskab | https://www.deloitte.com/content/dam/assets-zone2/dk/en/docs/generic/2025/Deloitte-transparency-report-2025.pdf | published 30 September 2025; year ended 31 May 2025 (one edition older than A02/A23) | retrieved |
| A25 | Deloitte (Global) | Alliances / Ecosystems & Alliances (web page) | https://www.deloitte.com/global/en/alliances.html | undated web page (footer copyright 2026) | retrieved (undated) |
| A26 | Deloitte (Global) | Global Principles of Business Conduct (web page) | https://www.deloitte.com/global/en/about/governance/ethics/global-principles-of-business-conduct.html | n/a | not retrieved — HTTP 404 (guessed URL) |
| A30 | EY (global organisation, EYG) | EY Value Realized 2024 (global annual report) | https://ey.com/content/dam/ey-unified-site/ey-com/en-gl/campaigns/value-realized/documents/ey-gl-value-realized-report-final-10-2024.pdf | FY24 = 1 July 2023 to 30 June 2024; file name dated 10-2024 | retrieved (NOT the latest edition: a 2026 edition exists, see A35) |
| A31 | EY (Ireland member firm) | EY Ireland transparency report landing page | https://www.ey.com/en_ie/ey-transparency-report | undated page; links FY21 to FY26 reports | retrieved (navigation only, no facts taken) |
| A32 | EY (global) | EY Global audit quality report landing page | https://www.ey.com/en_gl/insights/assurance/global-audit-quality-report | undated page; links the 10-2026 update PDF | retrieved (navigation only, no facts taken) |
| A33 | EY (Ireland member firm) | EY Ireland Transparency Report 2026, Volume 1 | https://www.ey.com/content/dam/ey-unified-site/ey-com/en-ie/campaigns/ey-transparency-report/documents/ey-ireland-transparency-report-volume-1-fy26.pdf | FY26 (financial year ended June 2026) | retrieved |
| A34 | EY (global) | EY Global audit quality update (How can a high-quality audit deliver confidence from complexity?) | https://www.ey.com/content/dam/ey-unified-site/ey-com/en-gl/services/audit/documents/ey-global-audit-quality-update-10-2026.pdf | file name dated 10-2026; (c) 2026 EYGM Limited; inspection years 2023-2026 | retrieved |
| A35 | EY (global) | EY Value Realized 2026 landing page | https://www.ey.com/en_gl/value-realized-annual-report | 2026 (page title EY Value Realized 2026) | partial: page shell only (content is script-rendered); no report PDF link in the HTML; no facts taken |
| A36 | EY (Ireland member firm) | EY Ireland Transparency Report 2026, Volume 2 | https://www.ey.com/content/dam/ey-unified-site/ey-com/en-ie/campaigns/ey-transparency-report/documents/ey-ireland-transparency-report-volume-2-fy26.pdf | FY26; fiscal year ended 30 June 2026; governance changes as of 1 July 2026 | retrieved |
| A40 | PwC (network / PwCIL) | Global Transparency Report 2024 | https://www.pwc.com/gx/en/transparency-report/pwc-transparency-report-2024.pdf | 2024 edition; FY24 = 12 months to 30 June 2024; text refers to events of September 2024. Newest global edition retrievable on 2026-12-08 (the 2025 URL returns 404; the landing page redirects to About us) | retrieved |
| A41 | PwC (UK member firm, PricewaterhouseCoopers LLP) | UK Transparency Report 2026 | https://www.pwc.co.uk/transparencyreport/assets/pdf/uk-transparency-report-2026.pdf | financial year ended 30 June 2026 (FY26); SoQM evaluation dated 18 September 2026 | partial (about 55 of 140 pages read in full; governance biographies, risk tables and Audit Firm Governance Code appendices not read) |
| A42 | PwC (network) | Global Annual Review 2026 (web page) | https://www.pwc.com/gx/en/1/about/global-annual-review.html | published 19 October 2026; FY26 = year ended 30 June 2026 | retrieved (chart values such as the revenue table and alliance logos are not in the HTML text; see A44) |
| A43 | PwC (network) | Approach to quality by line of service 2026 (companion PDF to the Global Annual Review 2026) | https://assets.pwc.com/adobe/assets/urn:aaid:aem:efb4781e-09ea-4f46-822b-626d9f99456d/original/as/approach-to-quality-by-line-of-service.pdf | 2026; snapshot data as of 30 June 2026 | retrieved |
| A44 | PwC (network) | Global Annual Review 2026 (PDF) | https://assets.pwc.com/adobe/assets/urn:aaid:aem:cf34e30d-8cd3-4590-a7fe-d277d1a6cd71/original/as/global-annual-review-2026.pdf | FY26 = year ended 30 June 2026 | retrieved (the "Key commercial alliances" block on p. 6 is images only: alliance partner names not extractable) |
| A45 | PwC (network) | How we are structured: Corporate governance (web page) | https://www.pwc.com/gx/en/about/corporate-governance/network-structure.html | undated (footer copyright 2017 - 2026) | retrieved |
| A46 | PwC (UK member firm) | Career development - Putting our people first (careers web page) | https://www.pwc.co.uk/careers/working-at-pwc/career-development.html | undated (footer copyright 2026) | retrieved |
| A47 | PwC (Strategy&) | Careers FAQs | https://www.strategyand.pwc.com/gx/en/careers/careers-faqs.html | n/a | not retrieved (HTTP 404) |
| A48 | PwC (network) | Global Transparency Report 2025 (guessed PDF URL) | https://www.pwc.com/gx/en/transparency-report/pwc-transparency-report-2025.pdf | n/a | not retrieved (403 Access Denied without Accept header; 404 with it) |
| A49 | PwC (network) | Transparency report landing page | https://www.pwc.com/gx/en/about/transparency-report.html | n/a | not retrieved as such (HTTP 200 after one redirect to https://www.pwc.com/gx/en/about.html, the generic About us page; no transparency-report link on it) |
| A50 | BDO (UK member firm, BDO LLP) | Transparency Report 2026 (annual reporting 2026, looking ahead acting now) | https://www.bdo.co.uk/getmedia/d92ff534-4637-4544-a113-7170a1ee083d/BDO-Transparency-Report-2026.pdf | financial year ended 3 July 2026 (FY26) | partial (retrieved in full, read selectively) |
| A51 | BDO (global network, BDO International Limited / Brussels Worldwide Services BV) | Global impact & insights report 2026 | https://www.bdo.global/getmedia/cd923b05-c2ac-44c6-973d-f105e144aa0e/Insights-and-Impact-Report-2026.pdf | titled 2026; financial data 1 October 2024 to 30 September 2025 | retrieved |
| A55 | Grant Thornton (GTI, global network) | Global transparency report 2025 (landing page) | https://www.grantthornton.global/en/insights/articles/global-transparency-report/ | page dated 22 Aug 2026; report covers 2025 | retrieved (no facts taken from it) |
| A56 | Grant Thornton (GTI, global network) | Global transparency report 2025 | https://www.grantthornton.com.br/globalassets/1.-member-firms/brazil/6.insights/pdf/gra.transparency-report-2025.pdf | cover dated August 2026; financial year ended 30 September 2025 | retrieved |
| A57 | Grant Thornton (UK member firm: Grant Thornton UK LLP and Grant Thornton UK Advisory and Tax LLP) | Transparency report (31 December 2025; cover also dated 30 April 2026) | https://www.grantthornton.co.uk/globalassets/1.-member-firms/united-kingdom/pdf/publication/2026/2025-transparency-report.pdf | year ended 31 December 2025 | partial (retrieved in full, read selectively) |

#### B. IT integrators, Western

| Id | Firm or body | Title | URL | Document date | Status |
|---|---|---|---|---|---|
| B01 | Accenture | Form 10-K, fiscal year ended 31 August 2026 | https://www.accenture.com/content/dam/accenture/final/accenture-com/document-fy27/q1/Accenture-2026-10K.pdf | FY2026 (year ended 2026-08-31) | retrieved |
| B02 | Capgemini | 2025 Universal Registration Document | https://investors.capgemini.com/en/file/30242?download=1 | FY2025 (year ended 2025-12-31); filing date not read in the document | retrieved |
| B03 | IBM | IBM 2025 Annual Report | https://www.ibm.com/downloads/documents/us-en/15db52348fc203a4 | FY2025 (year ended 2025-12-31) | retrieved |
| B04 | Cognizant | 2025 Annual Report (shareholder letter + Form 10-K for the year ended 31 December 2025) | https://cognizant.q4cdn.com/123993165/files/doc_financials/2025/ar/2025_Annual_Report_Final.pdf | FY2025 (year ended 2025-12-31) | retrieved |
| B05 | DXC Technology | 2026 Annual Report (letter + Form 10-K for the fiscal year ended 31 March 2026) | https://s27.q4cdn.com/120381974/files/doc_financials/2026/ar/2026-Annual-Report.pdf | FY2026 (year ended 2026-03-31) | retrieved (OCR text; quotes may carry OCR character errors; Items 1, 1A, 1C, 7, 7A and Note 1 read, the rest only keyword-searched) |
| B06 | CGI | Management's Discussion and Analysis for the years ended September 30, 2026 and 2025 | https://www.cgi.com/sites/default/files/2026-11/cgi-q4-2026-mda-2461356-en.pdf | FY2026 (year ended 2026-09-30) | retrieved |
| B07 | CGI | Annual Information Form dated December 9, 2025 | https://www.cgi.com/sites/default/files/2025-12/cgi-2025-annual-information-form.pdf | FY2025 (year ended 2025-09-30); document dated 2025-12-09 | retrieved |
| B08 | CGI | 2025 Annual Report ("Fiscal 2025 results") | https://www.cgi.com/sites/default/files/2025-12/cgi-2025-annual-report.pdf | FY2025 (year ended 2025-09-30) | partial (first 40 pages by OCR; pages 41-144 not read; superseded for figures by B06) |
| B09 | IBM | Letter to investors, 2025 (3-page extract of the annual report) | https://www.ibm.com/downloads/documents/us-en/15db1aa422b5a2d8 | FY2025 | retrieved (duplicate of the letter inside B03; no fact cites it) |
| B10 | Capgemini | Statutory auditors' special report, Combined Shareholders' Meeting of 20 May 2026 | https://investors.capgemini.com/en/file/30402?download=1 | 2026 | retrieved (wrong document for this question; no fact cites it) |
| B11 | Capgemini | Investor site, "All publications" index | https://investors.capgemini.com/en/?p=3735 (served as https://investors.capgemini.com/en/all-publications/) | undated index page | retrieved (index only) |
| B12 | Cognizant | "2025 Annual Report" landing page | https://www.cognizant.com/us/en/about-cognizant/2025-annual-report | undated landing page | retrieved (index only) |
| B13 | CGI | Investors, "Financial reports" index (and the "2025 annual report" file page https://www.cgi.com/en/pdf-file/investors/2025-annual-report) | https://www.cgi.com/en/investors/financial-reports | undated index page | retrieved (index only) |
| B14 | DXC Technology | Form 8-K, date of report 7 May 2026 (fourth-quarter results) | https://d18rn0p25nwr6d.cloudfront.net/CIK-0001688568/6bd9176e-cec4-4237-afae-bbc6c5e41485.pdf | 2026-05-07 | retrieved (it is an 8-K, not the 10-K that was sought; no fact cites it) |
| B15 | DXC Technology | Investor-site file (target: Form 10-K) | https://csc.gcs-web.com/static-files/46b6e343-e5e5-4a0d-a2b3-db76c2c492e7 | unknown | not retrieved (HTTP 403) |
| B16 | DXC Technology | Investor site, SEC filings page | https://investors.dxc.com/financials/sec-filings/default.aspx | unknown | not retrieved (HTTP 403) |
| B17 | DXC Technology | Investor site, annual reports page | https://investors.dxc.com/financials/annual-reports/default.aspx | unknown | not retrieved (HTTP 403) |

#### C. IT integrators, Indian and Japanese

| Id | Firm or body | Title | URL | Document date | Status |
|---|---|---|---|---|---|
| C01 | Wipro | Annual Report on Form 20-F, fiscal year ended March 31, 2026 | https://www.wipro.com/content/dam/nexus/en/investor/annual-reports/2025-2026/20-f-fy25-26.pdf | FY2026 (year ended 2026-03-31) | retrieved |
| C02 | HCLTech | Integrated Annual Report 2025-26 — Management Discussion and Analysis | https://www.hcltech.com/sites/default/files/en/corporate/3098/annual-report-mda-2025-26.pdf | FY2026 (year ended 2026-03-31) | retrieved |
| C03 | NTT DATA | NTT DATA Sustainability Report 2025 | https://dam.nttdata.com/api/public/content/sustainability-report-2025-ntt-data | published 2025-11; covers fiscal 2024 (2024-04-01 to 2025-03-31) | retrieved |
| C04 | TCS | Integrated Annual Report 2025-26 | https://www.ar.tcs.com/files/TCS_Annual_Report_2025-26.pdf (TCS annual-report microsite; the tcs.com copy returned 403) | FY2026 (year ended 2026-03-31) | retrieved |
| C05 | Infosys | Integrated Annual Report 2025-26 (with BRSR and AGM notice), as filed with the stock exchanges | https://nsearchives.nseindia.com/annual_reports/AR_29297_INFY_2025_2026_A_8985010_29052026200926.pdf (exchange-hosted copy of the firm's own filing; the cover letter names the company copy at https://www.infosys.com/investors/reports-filings/annual-report/annual/documents/infosys-ar-26.pdf, which was not fetched because infosys.com returned 403) | filing letter dated 2026-05-29; FY2026 (year ended 2026-03-31) | retrieved |
| C06 | HCLTech | Integrated Annual Report 2025-26 — Directors' Report | https://www.hcltech.com/sites/default/files/en/corporate/3098/annual-report-director-report-2025-26.pdf | FY2026 (year ended 2026-03-31) | retrieved |
| C07 | NTT DATA | NTT DATA Group Integrated Report 2024 (last edition; publication discontinued afterwards per C08) | https://www.nttdata.com/global/en/-/media/nttdataglobal/1_files/investors/integrated-report/fy2024_ar_b.pdf?rev=dcabd34fc33b471f91804421fcdb7f17 | 2024 edition; the figures it cites are for FY2023 (board data as of 2024-06-30) | retrieved |
| C08 | NTT DATA | Investors — Integrated Report (index page) | https://www.nttdata.com/global/en/investors/ar | undated web page | retrieved |
| C09 | Wipro | Datasheet — Results for the Quarter ended June 30, 2026 (Q1 FY26-27) | https://www.wipro.com/content/dam/nexus/en/investor/quarterly-results/2026-2027/q1fy27/datasheet-q1fy27.pdf | quarter ended 2026-06-30 | retrieved (the later Q2 FY26-27 sheet was not located) |
| C10 | NRI (Nomura Research Institute) | ESG Data Book, year ended 31 March 2026 | https://www.nri.com/en/sustainability/files/esg_databook_2026_e.pdf | year ended 2026-03-31 (labelled FY2025 in its tables) | retrieved |
| C11 | NEC | Integrated Report 2026 — section "Human Capital Management" | https://group.nec/assets/global/en/about/ir/library/annual/2026/pdf/human-capital.pdf | Integrated Report 2026 (cites fiscal 2026 figures) | partial (one section of the report; full report not located) |
| C12 | NEC | Integrated Report 2025 — section "Corporate Governance" | https://www.nec.com/en/global/ir/library/annual/2025/pdf/corporategovernance.pdf (redirects to group.nec/assets/…/annual/2025/pdf/corporategovernance.pdf) | Integrated Report 2025 (prior edition) | partial (one section, prior year) |
| C13 | NEC | Integrated Report 2025 — section "NEC's Approach to Materiality" | https://www.nec.com/en/global/ir/library/annual/2025/pdf/materiality.pdf (redirects to group.nec/assets/…/annual/2025/pdf/materiality.pdf) | Integrated Report 2025 (prior edition) | partial (one section, prior year) |
| C14 | NEC | Integrated Report 2025 — section "Value Creation Process" | https://group.nec/assets/global/en/about/ir/library/annual/2025/pdf/value-creation-process.pdf | Integrated Report 2025 (prior edition) | partial (one section, prior year) |

#### D. Strategy houses

| Id | Firm or body | Title | URL | Document date | Status |
|---|---|---|---|---|---|
| D01 | McKinsey | Our governance | https://www.mckinsey.com/about-us/overview/our-governance | n/a | not retrieved — WebFetch "No data for 30s"; curl exit 92 (HTTP/2 INTERNAL_ERROR), exit 56 (recv timeout) on HTTP/1.1; Wayback copy: curl 403, WebFetch "unable to fetch from web.archive.org" |
| D02 | McKinsey | Client selection (old path) | https://www.mckinsey.com/about-us/overview/client-selection | n/a | not retrieved — same errors as D01 (path was a guess; see the social-responsibility path below) |
| D03 | McKinsey | Careers: roles (guessed path) | https://www.mckinsey.com/careers/meet-our-people/careers-blog/roles | n/a | not retrieved — WebFetch "No data for 30s" |
| D04 | BCG | About BCG — overview | https://www.bcg.com/about/overview | undated | retrieved (wf — wording not checked against raw HTML) |
| D05 | Bain | About Bain | https://www.bain.com/about/ | undated (footer "© 1996-2026") | retrieved |
| D06 | Bain | Careers — work area: Management Consulting | https://www.bain.com/careers/work-with-us/our-work-areas/management-consulting/ | undated | retrieved |
| D07 | Bain | Careers — Integrated Teams | https://www.bain.com/careers/work-with-us/integrated-teams/ | undated | retrieved |
| D08 | Bain | Careers — Supporting Your Growth | https://www.bain.com/careers/life-at-bain/supporting-your-growth/ | undated | retrieved |
| D09 | Bain | Careers — General Consulting Titles (track) | https://www.bain.com/careers/life-at-bain/supporting-your-growth/general-consulting-track/ | undated | partial — intro text only; the title ladder itself is not in the HTML text (header image downloaded and viewed: a photo, no titles) |
| D10 | Bain | Careers — Client Delivery Expert Titles (track) | https://www.bain.com/careers/life-at-bain/supporting-your-growth/client-delivery-expert-track/ | undated | partial — intro text only, no title ladder in text |
| D11 | Bain | Careers — Functional Role Titles (track) | https://www.bain.com/careers/life-at-bain/supporting-your-growth/functional-professional-track/ | undated | partial — intro text only, no title ladder in text |
| D12 | Bain | Careers — Learning & Development | https://www.bain.com/careers/life-at-bain/supporting-your-growth/learning-development/ | undated | retrieved |
| D13 | Bain | Careers — Bain Capability Network (BCN) | https://www.bain.com/careers/work-with-us/integrated-teams/bain-capability-network-bcn/ | undated | retrieved |
| D14 | Bain | Careers — Expert Consulting | https://www.bain.com/careers/work-with-us/integrated-teams/expert-consulting/ | undated | retrieved |
| D15 | Bain | Careers — Product, Practice & Knowledge (PPK) | https://www.bain.com/careers/work-with-us/integrated-teams/product-practice-knowledge-ppk/ | undated | retrieved |
| D16 | Bain | Careers — Research & Data Services (RDS) | https://www.bain.com/careers/work-with-us/integrated-teams/research-data-services-rds/ | undated | retrieved |
| D17 | Bain | Careers — Legal (Legal/Risk) | https://www.bain.com/careers/work-with-us/integrated-teams/legal-risk/ | undated | retrieved |
| D18 | Bain | Careers — Global & Local Operations | https://www.bain.com/careers/work-with-us/integrated-teams/global-local-operations/ | undated | retrieved |
| D19 | Bain | Careers — General Consulting (team) | https://www.bain.com/careers/work-with-us/integrated-teams/general-consulting/ | undated | retrieved |
| D20 | Bain | Careers — Applied Technology & AI | https://www.bain.com/careers/work-with-us/integrated-teams/applied-technology-ai/ | undated | retrieved |
| D21 | Bain | About — What We Believe | https://www.bain.com/about/what-we-believe/ | undated | retrieved |
| D22 | Bain | About — What We Do | https://www.bain.com/about/what-we-do/ | undated | retrieved |
| D23 | Bain | Bain Alliance Ecosystem | https://www.bain.com/about/partnerships-alliance-ecosystem/ | undated | retrieved |
| D24 | Bain | Careers — Technology Solutions Group (TSG) | https://www.bain.com/careers/work-with-us/integrated-teams/technology-services-group-tsg/ | undated | retrieved |
| D25 | Bain | Careers — Talent Management; Finance | https://www.bain.com/careers/work-with-us/integrated-teams/talent-management/ and https://www.bain.com/careers/work-with-us/integrated-teams/finance/ | undated | retrieved |
| D26 | BCG | Code of Conduct (28 pp.) | https://www.bcg.com/assets/2025/code-of-conduct.pdf | cover "Copyright © 2019"; PDF metadata last modified 2023-04-28; served under /assets/2025/; opens with a CEO letter — treat as the edition served on 2026-12-08, true edition date unconfirmed | retrieved |
| D27 | BCG | 2025 Annual Sustainability Report "Unlocked Potential, Transformative Impact" (116 pp.) | https://media-publications.bcg.com/assets/2026/2025-bcg-asr-june-2026-4.pdf | reporting year 2025; file name dated June 2026 | retrieved |
| D28 | BCG | Careers — Explore Roles in Stockholm (carries the consulting, expert, BCG X and Platinion ladders) | https://careers.bcg.com/global/en/locations/sweden/explore-roles | undated (one line says "recruiting for interns for 2024"; footer © 2026) | retrieved |
| D29 | BCG | Careers — Jobs for Experienced Hires, Switzerland | https://careers.bcg.com/global/en/locations/switzerland/experienced-hires | undated (footer © 2026) | retrieved |
| D30 | BCG | Careers — Working at BCG | https://careers.bcg.com/global/en/work-at-bcg | undated (footer © 2026) | retrieved |
| D31 | BCG | Careers — Career Growth Opportunities; Experienced Professionals | https://careers.bcg.com/global/en/career-growth-opportunities ; https://careers.bcg.com/global/en/experienced-professionals | undated (footer © 2026) | retrieved (no ladder on either page) |
| D32 | BCG | BCG X | https://www.bcg.com/x | undated | retrieved (wf) |
| D33 | BCG | BCG Henderson Institute URL — page now presents "BCG Institute" | https://www.bcg.com/bcg-henderson-institute | undated | retrieved (wf) |
| D34 | BCG | Consulting roles; Leadership; 2024 Code of Conduct copy; UK LLP accounts | https://www.bcg.com/careers/roles/consulting ; https://www.bcg.com/about/people/leadership ; https://media-publications.bcg.com/BCG-Code-of-Conduct-2024.pdf ; https://web-assets.bcg.com/fa/15/c93e7a6d48aea27849fd25e99d85/bcg-uk-llp-annual-report-and-financial-statements.pdf | n/a | not retrieved — HTTP 404 (first three); HTTP 403 (UK LLP accounts); https://www.bcg.com/en-be/careers/roles/consulting/careers-paths.aspx curl 403 |
| D35 | McKinsey | WebSearch result for client selection; pointer pages "Client Service Policies" and the 2025 disclosure report | https://www.mckinsey.com/about-us/social-responsibility/client-selection ; https://www.mckinsey.com/~/media/McKinsey/About%20Us/Social%20responsibility/2025%20ESG%20Report/McKinsey_2025_Disclosure_Report | page undated; report year 2025 | partial — snippet only |
| D36 | McKinsey | WebSearch result for governance; pointer pages "Shareholders Council", "Our Leadership", election press releases, 2024 report | https://www.mckinsey.com/about-us/overview/our-leadership/shareholders-council ; https://www.mckinsey.com/about-us/overview/our-leadership | undated pages; press release 2021; report 2024 | partial — snippet only |
| D37 | McKinsey | WebSearch result for roles; pointer page "Consulting Roles" | https://www.mckinsey.com/careers/our-roles/consulting-roles | undated | partial — snippet only |
| D38 | McKinsey | WebSearch result on the 2025 Sustainable and inclusive growth disclosure report | https://www.mckinsey.com/~/media/McKinsey/About%20Us/Social%20responsibility/2025%20ESG%20Report/McKinsey_2025_Disclosure_Report ; https://www.mckinsey.com/~/media/McKinsey/About%20Us/Social%20responsibility/2025%20ESG%20Report/SIG25-Section-2-final | report year 2025 | partial — snippet only |
| D39 | McKinsey | WebSearch result for "how we help clients" practice pages (Build by McKinsey — Our Approach; Implementation; IoT; Growth, Marketing & Sales) | https://www.mckinsey.com/capabilities/mckinsey-digital/how-we-help-clients/build-by-mckinsey/our-approach ; https://www.mckinsey.com/capabilities/implementation/how-we-help-clients | undated; search tool reports page ages of roughly 2 to 13 years | partial — snippet only, old pages |
| D40 | McKinsey | WebSearch result for the Code of Conduct and a firm statement on conflicts | https://www.mckinsey.com/about-us/overview/our-governance/code-of-conduct ; https://www.mckinsey.com/~/media/mckinsey/about%20us/code%20of%20conduct/mckinsey-our-code-of-conduct-december-2023.pdf ; https://www.mckinsey.com/~/media/mckinsey/about%20us/media%20center/statement.pdf | Code editions December 2023 / January 2024; statement about 2023 | partial — snippet only |
| D41 | McKinsey | WebSearch result for Shareholders Council committees in the 2025 disclosure report | same report URLs as D38 | report year 2025 | partial — snippet only |
| D42 | McKinsey | WebSearch result for McKinsey Global Institute front matter in MGI reports | e.g. https://www.mckinsey.com/~/media/McKinsey/Featured%20Insights/Innovation/Ten%20highlights%20from%20our%202019%20research/MGI-in-2019-A-compendium-of-our-research-this-year-vF.pdf | 2017–2019 | partial — snippet only, 7+ years old |
| D43 | McKinsey | WebSearch result for apprenticeship, mentorship and learning articles | https://www.mckinsey.com/featured-insights/people-in-progress/embracing-apprenticeship-as-a-way-of-life-a-new-definition-for-an-old-idea ; https://www.mckinsey.com/careers/meet-our-people/careers-blog/mentorship | 2019–2023 | partial — snippet only |
| D44 | McKinsey | WebSearch result for QuantumBlack role pages and job postings | https://www.mckinsey.com/capabilities/quantumblack/careers-and-community/data-scientist ; https://www.mckinsey.com/capabilities/quantumblack/careers-and-community/data-engineer | undated | partial — snippet only |
| D45 | McKinsey | WebSearch for the firm's own fee model and expert/technical career tracks | (no first-party page on the firm's own fees returned) | n/a | not retrieved — dry angle: results were research articles about other industries' pricing |
| D46 | McKinsey | Regional sites and Code of Conduct PDF | https://www.mckinsey.de/ ; https://www.mckinsey.it/ ; https://www.mckinsey.com/~/media/mckinsey/about%20us/code%20of%20conduct/mckinsey-our-code-of-conduct-january-2024.pdf | n/a | not retrieved — curl exit code 000 (no response) on all three |
| D47 | Booz Allen Hamilton | Form 10-K for the fiscal year ended March 31, 2026 | https://www.sec.gov/Archives/edgar/data/0001443646/000162828026037521/bah-20260331.htm | fiscal year 2026 (ended 2026-03-31) | partial — last 18,612 characters (end of financial notes/exhibits) unread; quotes flagged (wf) |
| D48 | Booz Allen Hamilton | Form 10-K PDF on the investor site | https://investors.boozallen.com/static-files/90143111-4f61-4429-b1af-ec2001abc3fd ; https://boozallen.gcs-web.com/static-files/90143111-4f61-4429-b1af-ec2001abc3fd | fiscal year 2026 | not retrieved — HTTP 403 on both hosts with curl and with WebFetch |
| D49 | Booz Allen Hamilton | Careers — Professional Development | https://www.boozallen.com/careers/life-at-booz/professional-development.html | undated | retrieved |
| D50 | Booz Allen Hamilton | About; Ethics policies; Roles and missions; Careers | https://www.boozallen.com/about.html ; https://www.boozallen.com/about/our-values-and-ethics/ethics/policies.html ; https://www.boozallen.com/careers/roles-and-missions.html ; https://www.boozallen.com/careers.html | undated | retrieved (thin: marketing copy, no ladder, policy texts sit behind links not followed) |
| D51 | Marsh (Marsh McLennan) — Oliver Wyman | 2025 Annual Report incl. Form 10-K (158 pp.) | https://www.corporate.marsh.com/content/dam/mmc-web/files-for-download/investors/2026/pdf-2025-marsh-investors-annual-report.pdf | fiscal year 2025 (ended 2025-12-31) | retrieved |
| D52 | Oliver Wyman | About us | https://www.oliverwyman.com/en/about-us/ | undated | retrieved |
| D53 | Oliver Wyman | Our values and culture | https://www.oliverwyman.com/en/about-us/our-values-culture/ | undated | retrieved |
| D54 | Oliver Wyman | Careers | https://www.oliverwyman.com/en/careers/ | undated | retrieved |
| D55 | L.E.K. Consulting | Careers — Roles at L.E.K. | https://www.lek.com/careers/the-lek-career/roles-at-lek | undated | retrieved |
| D56 | L.E.K. Consulting | Careers — Professional development | https://www.lek.com/careers/the-lek-career/professional-development | undated | retrieved |
| D57 | L.E.K. Consulting | About L.E.K. | https://www.lek.com/about-lek | undated | retrieved |
| D58 | L.E.K. Consulting | Careers — The L.E.K. difference | https://www.lek.com/careers/lek-difference | undated | retrieved |
| D59 | Kearney | About | https://www.kearney.com/about | undated | retrieved (thin) |
| D60 | Kearney | Careers — Opportunities | https://www.kearney.com/careers/opportunities | undated | retrieved (thin; role detail loads client-side) |
| D61 | Kearney | Alliance ecosystem | https://www.kearney.com/about/strategic-partnerships/alliance-ecosystem | undated | retrieved |
| D62 | Roland Berger | Join us overview; Career starter; Who we are; Compliance; About overview | https://www.rolandberger.com/en/join/join-us/overview ; https://www.rolandberger.com/en/join/join-us/career-starter ; https://www.rolandberger.com/en/about/who-we-are ; https://www.rolandberger.com/en/about/compliance ; https://www.rolandberger.com/en/about/overview | undated | partial — static HTML carries navigation and teasers only; body content loads client-side |
| D63 | Arthur D. Little | Careers — Your career; About | https://www.adlittle.com/en/careers/working-us/your-career ; https://www.adlittle.com/en/about | undated | partial — only the opening of "Your career" read; https://www.adlittle.com/en/careers/working-us/learning-and-development not retrieved (curl exit 28, timeout after 40 s) |
| D64 | Simon-Kucher; Strategy& (PwC); EY-Parthenon | Careers / about landing pages | https://www.simon-kucher.com/en/careers ; https://www.simon-kucher.com/en/who-we-are/about-us ; https://www.strategyand.pwc.com/gx/en/join-us.html ; https://www.ey.com/en_gl/services/strategy/parthenon | undated | partial — downloaded but not read within the turn budget; no fact taken from them |
| D65 | Bain | Bain 2024 GRI Index (GRI index and WEF report, 80 pp.) | https://www.bain.com/contentassets/6b37083d53dc4e9aa676993fa0c4c7dc/bain-and-company-gri-index-and-wef-report-2024.pdf (linked from https://www.bain.com/about/further/our-sustainability/sustainability-reports/) | reporting period 2024-01-01 to 2024-12-31 | retrieved |
| D66 | Bain | Careers — other work-area pages (Analytics, Data & Research; Technology & Engineering; Business Operations; Design; Product Management & Innovation; Talent & Human Resources) | https://www.bain.com/careers/work-with-us/our-work-areas/analytics-data-research/ and five sibling paths | undated | retrieved — checked for a role ladder: none present (only the Management Consulting page carries one) |

#### E. Neutral references

| Id | Firm or body | Title | URL | Document date | Status |
|---|---|---|---|---|---|
| E01 | IAASB (hosted by IFAC) | International Standard on Quality Management 1 (Previously ISQC 1), Quality Management for Firms that Perform Audits or Reviews of Financial Statements, or Other Assurance or Related Services Engagements — "Final Pronouncement December 2020", 73 pp. | https://www.ifac.org/_flysystem/azure-private/publications/files/IAASB-Quality-Management-ISQM-1-Quality-Management-for-Firms.pdf (landing page: https://www.iaasb.org/publications/international-standard-quality-management-isqm-1-quality-management-firms-perform-audits-or-reviews) | Cover: "Final Pronouncement December 2020"; p.3: "(Effective as of December 15, 2022)"; landing page dated "Dec 17, 2020" | retrieved (requirements 1–60 read in full; application material read selectively) |
| E02 | IAASB (hosted by IFAC) | International Standard on Quality Management 2, Engagement Quality Reviews — "Final Pronouncement December 2020", 21 pp. | https://www.ifac.org/_flysystem/azure-private/publications/files/IAASB-Quality-Management-ISQM-2-Engagement-Quality-Reviews.pdf | Cover: "Final Pronouncement December 2020"; p.3: "(Effective for audits and reviews of financial statements for periods beginning on or after December 15, 2022;" and "effective for other assurance and related services engagements beginning on or after December 15, 2022)" | retrieved (requirements 1–30 read in full; application material selectively) |
| E03 | IAASB (hosted by IFAC) | International Standard on Auditing 220 (Revised), Quality Management for an Audit of Financial Statements — "Final Pronouncement December 2020", 42 pp. | https://www.ifac.org/_flysystem/azure-private/publications/files/IAASB-International-Standard-Auditing-220-Revised.pdf | Cover: "Final Pronouncement December 2020"; p.3: "(Effective for audits of financial statements for periods beginning on or after December 15, 2022)" | retrieved (requirements 1–41 read in full; application material selectively) |
| E04 | IESBA (text © IFAC; copy hosted by ACCA inside its rulebook) | Handbook of the International Code of Ethics for Professional Accountants, Including International Independence Standards — "2025 EDITION, Volume 1", as reproduced in "The Chartered Certified Accountants' Code of Ethics and Conduct — IESBA Handbook (2025 Edition) Volume 1", 508 pp. | https://www.accaglobal.com/content/dam/ACCA_Global/Members/Doc/rule/ethics/1-Jan-26/CEC-2025-IESBA-Handbook-Vol-1-1-Jan-2026.pdf | ACCA cover: "1 JANUARY 2026"; "Copyright © September 2025 by the International Federation of Accountants (IFAC)". No single effective date printed on the pages read. | retrieved from a member-body host, not the standard setter (official download at ethicsboard.org is behind a login); only Sections 110, 120, 310, 325, 400, 410, 540, 600 read, selectively. An ACCA rulebook copy may carry ACCA-specific additions; none were noticed in the paragraphs quoted, but this was not checked systematically. |
| E05 | IESBA | Landing page "2025 Handbook of the International Code of Ethics for Professional Accountants" | https://www.ethicsboard.org/publications/2025-handbook-international-code-ethics-professional-accountants | Page dated "Oct 7, 2025"; ISBN 978-1-60815-606-1 | partial (landing page only; Volume 1 and Volume 2 downloads lead to /publications/login/…) |
| E06 | US General Services Administration / FAR Council (acquisition.gov) | Federal Acquisition Regulation, Part 16 — Types of Contracts | https://www.acquisition.gov/far/part-16 | Page banner: "FAC Number: 2026-01", "Effective Date: 03/13/2026" | retrieved (Subparts 16.1–16.4 and 16.6 read; 16.5 and 16.7 only skimmed) |
| E07 | SFIA Foundation | SFIA 9 — Levels of responsibility (overview page), Level 5 page, and "SFIA 9 generic attributes - directory" | https://sfia-online.org/en/sfia-9/responsibilities ; https://sfia-online.org/en/sfia-9/responsibilities/level-5 ; https://sfia-online.org/en/sfia-9/responsibilities/generic-attributes-business-skills-behaviours | No publication date visible on the pages read; site navigation labels it "SFIA 9 - the current version" (undated → confidence capped low for dating purposes) | retrieved (overview and directory in full; full attribute text read for Level 5 only, Levels 1–4 and 6–7 only as the one-line "essence") |
| E08 | The Institute of Internal Auditors (IIA) | "The IIA's Three Lines Model — An Update of the Three Lines of Defense", Position Paper, 14 pp. | https://www.theiia.org/globalassets/documents/resources/the-iias-three-lines-model-an-update-of-the-three-lines-of-defense-july-2020/three-lines-model-updated-english.pdf | Last page: "Copyright © 2020 The Institute of Internal Auditors, Inc." and "Updated September 2024" (the URL path says july-2020; the text read is the September 2024 update and cites the Global Internal Audit Standards) | retrieved (read in full) |
| E09 | UK Government — Government Project Delivery and Cabinet Office (gov.uk) | Landing page "Government Functional Standard GovS 002: Project Delivery" | https://www.gov.uk/government/publications/project-delivery-functional-standard | "Published: 10 October 2018"; "Last updated: 17 September 2025"; update note: "Version 2.1 of the standard and framework published" | retrieved (landing page and change log only; the standard itself is hosted elsewhere, see E10) |
| E10 | UK Government Project Delivery (projectdelivery.gov.uk) | Government Functional Standard GovS 002: Project delivery — online full text (version 2.1 per E09 and per the library summary page) | https://projectdelivery.gov.uk/library-products/government-functional-standard-govs-002-project-delivery/ (summary page: https://projectdelivery.gov.uk/library-product/government-functional-standard-govs-002-project-delivery/) | Summary page: version "2.1", "Published: 01 September 2025"; full-text page: "Published: 01 September 2025", "Last modified: 29 March 2026" | partial — only the first 100,000 of 125,383 characters were read, through a model that returned short excerpts; clause numbers and wording are as relayed by the tool and were NOT byte-checked. Treat every E10 quote as lower assurance. Known inconsistency in the relayed text: role headings were numbered 4.4.5 (portfolio director), 4.4.7 (sponsoring body), 4.4.8 (senior responsible owner), 4.4.9 (programme/project manager), yet relayed cross-references read "see 4.4.7" for the portfolio director and "see 4.4.9" for the sponsoring body; sub-clause numbers under 4.4 are therefore cited as unverified. |
| E11 | UK Government — National Infrastructure and Service Transformation Authority, NISTA (gov.uk) | Collection page "NISTA assurance review toolkit" (successor to the Infrastructure and Projects Authority assurance review toolkit) | https://www.gov.uk/government/collections/infrastructure-and-projects-authority-assurance-review-toolkit | "Published: 20 August 2026" | retrieved |
| E12 | UK Government — Infrastructure and Projects Authority (hosted on gov.uk, now under NISTA) | "Gate 0 Review: Strategic Assessment" workbook, 13 pp., plus the six gov.uk pages "Gate Review 0" to "Gate Review 5" (titles and dates only) | https://assets.publishing.service.gov.uk/media/60f01860e90e0764cb10bd8a/1174-APS-0-CCS0521656666-001_IPA_Gateway_Web.pdf ; https://www.gov.uk/government/publications/gate-review-0-strategic-assessment (and gate-review-1-business-justification, gate-review-2-delivery-strategy, gate-review-3-investment-decision, gate-review-4-readiness-for-service, gate-review-5-operations-review-and-benefit-realisation) | Workbook: "© Crown copyright 2021"; each gov.uk page: "Published: 15 July 2021", "Last updated: 20 August 2026" | partial — Gate 0 workbook read; Gate 1–5 workbooks (41–53 pp. each) not downloaded, only their titles read |
| E13 | UK Government — Government Project Delivery (gov.uk) | Landing page "Role of the senior responsible owner" | https://www.gov.uk/government/publications/the-role-of-the-senior-responsible-owner | "Published: 18 July 2019"; "Last updated: 23 February 2026" | partial (landing page only; the guidance text at projectdelivery.gov.uk was not fetched) |
| E14 | PRINCE2.com (a training provider; footer: "PRINCE2® is a registered trademark of the PeopleCert group. Used under licence from PeopleCert.") — NOT the publisher | Web page "PRINCE2® methodology" | https://www.prince2.com/uk/prince2-methodology | No date on page; training products labelled "(Version 7)" | partial and not neutral — licensed reseller page, tier S6; roles described, but principles, practices and processes are not listed on the page. Publisher pages failed (see Not retrieved). |
| E15 | Ken Schwaber and Jeff Sutherland (scrumguides.org) | The 2020 Scrum Guide (HTML) | https://scrumguides.org/scrum-guide.html | Page: "a direct port of the November 2020 version available as a PDF" | retrieved (Scrum Team, accountabilities and Definition of Done sections read) |
| E16 | UK Government — Government Commercial Function / Government Commercial Agency (gov.uk) | The Consultancy Playbook, Version 2.0 (HTML), with "Annex 1: definitions of extended workforce services" and "Knowledge and skills generation, transfer and sharing guidance note" | https://www.gov.uk/government/publications/the-consultancy-playbook/the-consultancy-playbook-html ; https://www.gov.uk/government/publications/the-consultancy-playbook/annex-1-definitions-of-extended-workforce-services-html ; https://www.gov.uk/government/publications/the-consultancy-playbook/knowledge-and-skills-generation-transfer-and-sharing-guidance-note-html | "Updated 6 November 2026"; "© Crown copyright 2026"; text refers to "Version 2.0 of the Consultancy Playbook" | retrieved (pricing, scope and definitions sections read; remainder skimmed by keyword) |
| E17 | ICMCI / CMC-Global | ICMCI Code of Conduct, 14 pp. | https://www.cmc-global.org//sites/default/files/public/icmci_code_of_conduct_0.pdf | Cover: "JANUARY 2021" | retrieved (sections 3–5 skimmed) — note: this is the code for ICMCI's own volunteers, directors, delegates and staff, not a code of professional conduct for consultants toward clients |
| E18 | CMMI Institute / ISACA | Web page "CMMI Levels of Capability and Performance" (appraisal levels page) | https://cmmiinstitute.com/learning/appraisals/levels | Only date relayed: "© 2025 ISACA"; no model version shown on page | partial — level names and one-line descriptions as relayed by the tool; not byte-checked |
