# Consulting-firm services as Emberdoor requirements: economics, finance and compliance

## 1. Header

| Field | Value |
|---|---|
| Slice | Economics, finance and compliance services of professional-services firms worldwide: audit and assurance, accounting advisory and finance transformation, tax, legal services offered by professional-services networks, risk advisory, deals and transactions, forensic and investigations, actuarial, grants and public funding, managed compliance services |
| Request | The maintainer's request of 2026-12-08: research the services of the large business and IT consulting firms and reproduce their services and departments through hooks, agents, skills and contracts; one complete department per service line |
| Sources | 37 firms attempted, 31 covered from their own sites; 16 standards bodies and regulators attempted, 13 retrieved; every source is listed in §2 with its URL and retrieval time |
| Retrieval date | 2026-12-08 (UTC), all sources |
| Offerings inventoried | 78 normalised offerings in 10 service lines (§3.2) |
| Verdicts | EXISTS 10, PLANNED 22, GAP 35, OUT OF REACH 11; 42 offerings have a reserved professional core (§4) |
| Requirements raised | 46, `REQ-CONS-FIN-001` to `REQ-CONS-FIN-046` (§6) |
| Departments designed | 11, hosted in 4 existing or planned plugins (`emberdoor-accounting`, `emberdoor-economics`, `emberdoor-legal`, `emberdoor-business`) and 3 proposed new plugins (§6.0) |
| Emberdoor baseline | worktree branch `research/consulting-finance` at `0c23f71`; `ROADMAP.md`, `AUTHORING.md` and `.foundry/runbooks/author-new-plugin.md` of that commit |
| Author role | `requirements-analyst` (emberdoor-pmo) |
| Status | proposed, not decided. ROADMAP §9 defers Phase 2 to Phase 5 until the Track V gate passes (D24); the maintainer's decision of 2026-12-08 to start construction for every service line is recorded in the brief and conflicts with that row (question Q1) |

**What this document is.** A research document with proposed requirements. It is not a set of
`requirement.v1` artifacts: the identifiers follow the convention of the research documents under
`docs/research/` (`REQ-<PREFIX>-NNN`), and nothing here was written to the blackboard or to
`docs/requirements/`.

**What was not done.** No firm fact in this document comes from recall. Where a page could not be
retrieved the document says "not retrieved" and makes no claim. Crowe, Alvarez & Marsal and WTW
were named in the task and could not be read today (§2.5; eight attempts on Crowe, two each on the others), so no service of theirs is stated.

**How to read the numbers.** The counts in this header are produced by the commands in §13 over
this file. A count that the commands do not reproduce is a defect of this document.

**Step 0 of `write-requirements`, as run.** `docs/requirements/` holds one file and no
`REQ-CONS-*` identifier exists in the tree (`grep -rhoE 'REQ-[A-Z0-9]+-[0-9]{3}' docs ROADMAP.md`
lists twelve other prefixes). No blackboard file of `requirements-analyst` exists. Five ADRs exist
(`docs/adr/0001` to `0004`, `0006`). No test is tagged with a requirement identifier
(`grep -rEo '@REQ-[A-Z0-9-]+' --include='*.test.*' --include='*.spec.*' plugins scripts` returns
nothing). `gh` is authenticated; the live backlog was not searched, so this document does not
state whether any item is already tracked.

---

## 2. Sources

### 2.1 Method

Every page was fetched on 2026-12-08 with `curl` and a generic client name
(`research-client/1.0`), by one script that stored the raw bytes, extracted the text and appended
one row per attempt to a log: identifier, URL, final URL, HTTP status, byte count, UTC time and a
SHA-256 prefix of the body. The tables in §2.4 and §2.5 are generated from that log.

- **Firm sources** are the firms' own service catalogues, "what we do" pages, careers pages and
  transparency reports. Identifiers starting with `M-` were read by the author; `A-`, `B-` and
  `C-` were read by three `emberdoor-research:domain-researcher` agents working from a written
  brief with the same script, each returning notes in which every claim carries a source
  identifier and a verbatim quotation.
- **Neutral references** are the standards bodies' and regulators' own pages (§2.3). They are used
  for structure and for the boundary section, never for a rate or a deadline.
- **Six PDF sources** (four transparency reports, the OECD guidelines and one PCAOB rule file)
  could not be parsed by the script, because the machine has no PDF text extractor in the
  standard toolchain. They were read through the harness's page-fetch tool instead; §2.4 marks
  them `pdf-unparsed` or lists them in the hand-recorded table.
- **A service named only in a navigation menu** counts as offered by that firm. The menu is the
  firm's own catalogue; the document does not infer what the service contains beyond the
  published name.
- **Two pages returned HTTP 200 with no usable body** (`B-PITCHER-01`, a page-not-found body, and
  `B-TAIYO-01`, an empty body). They stay in the log and no claim cites them.
- **Navigation text and client-side templates** are noise in the extracted text; nothing was taken
  from them except service names.
- **No person's name is recorded.** Practice-leader names appear on many pages and are left out.

### 2.2 Firms

| # | Firm | Reach, as read on its own site | Sources retrieved / attempted | Status |
|---|---|---|---|---|
| F01 | PwC | Global network; Greek and UK member-firm pages for controls and grades | 15 / 17 | covered |
| F02 | Deloitte | Global network; US and Australian pages for controls and levels | 16 / 21 | covered |
| F03 | EY | Global network; US and Swiss pages for controls and levels | 21 / 22 | covered |
| F04 | KPMG | Global network; KPMG International, Polish and US pages for controls and levels | 21 / 26 | covered |
| F05 | BDO | Global network | 11 / 11 | covered |
| F06 | Grant Thornton | Global network; UK careers page | 13 / 13 | covered |
| F07 | RSM | Global network; US careers page | 15 / 15 | covered |
| F08 | Baker Tilly | Global network | 8 / 9 | covered |
| F09 | Forvis Mazars | Global network (group site) | 13 / 13 | covered |
| F10 | Crowe | Global network | 0 / 8 | not retrieved |
| F11 | Kroll | Global; valuation, risk and restructuring administration | 1 / 3 | covered |
| F12 | Alvarez & Marsal | Global; restructuring and performance improvement | 0 / 2 | not retrieved |
| F13 | FTI Consulting | Global; disputes, investigations, restructuring, valuation | 5 / 5 | covered |
| F14 | Protiviti | Global; internal audit, risk and compliance | 8 / 8 | covered |
| F15 | Marsh group (Marsh, Mercer, Oliver Wyman, Marsh Re; the brief's "Marsh McLennan") | Global; risk, insurance, pensions, actuarial | 12 / 12 | covered |
| F16 | WTW | Global; actuarial and risk | 0 / 2 | not retrieved |
| F17 | Aon | Global; risk, pensions, actuarial | 4 / 4 | covered |
| F18 | Milliman | Global; actuarial | 4 / 5 | covered |
| F19 | Andersen | Global tax and legal (US member firm and Andersen Global) | 2 / 2 | covered |
| F20 | Nexia | Global network | 2 / 2 | covered |
| F21 | PKF Global | Global network | 2 / 2 | covered |
| F22 | Moore Global | Global network | 1 / 1 | covered |
| F23 | HLB International | Global network | 0 / 2 | not retrieved |
| F24 | Kreston Global | Global network | 0 / 2 | not retrieved |
| F25 | Grant Thornton Bharat | India | 3 / 3 | covered |
| F26 | Nangia & Co | India | 3 / 3 | covered |
| F27 | Dhruva Advisors | India, Middle East, Singapore | 3 / 3 | covered |
| F28 | BDO India | India | 2 / 2 | covered |
| F29 | Grant Thornton Japan (Taiyo) | Japan | 3 / 3 | covered |
| F30 | Deloitte Tohmatsu Group | Japan (menu level only) | 1 / 1 | covered |
| F31 | Yamada Consulting Group | Japan | 0 / 2 | not retrieved |
| F32 | ShineWing / SW International | China and Asia | 2 / 4 | covered |
| F33 | Talal Abu-Ghazaleh & Co. International (TAG-Audit) | Middle East | 3 / 3 | covered |
| F34 | SNG Grant Thornton | South Africa | 3 / 4 | covered |
| F35 | Pitcher Partners | Australia | 2 / 2 | covered |
| F36 | William Buck | Australia | 2 / 3 | covered |
| F37 | Chevez | Mexico | 1 / 1 | covered |

37 firms were attempted and 31 are covered. Six returned no readable page from any attempted URL:
Crowe (HTTP 403 on seven `crowe.com` paths including the root, 404 on `crowe.co.uk/services`),
Alvarez & Marsal (403), WTW (429), HLB International (403), Kreston Global (403) and Yamada
Consulting Group (403). The brief's "Marsh McLennan" is read as the Marsh group: the group's
pages retrieved today use the name "Marsh" for the group and present Mercer and Guy Carpenter
under the Marsh name (`A-MERCER-02`, `A-GC-02`); this document keeps the names the pages use.

### 2.3 Neutral references for structure

| Body | What was read | Source ids | Used for |
|---|---|---|---|
| IAASB | The 2026 handbook structure (five volumes), the quality-management standards, the agreed-upon procedures standard, the sustainability assurance standard | `C-IAASB-01` to `C-IAASB-05` | §3.6 engagement families; §8 |
| IESBA | The Code: five fundamental principles, the threats framework, the non-assurance services provisions | `C-IESBA-01`, `C-IESBA-02` | §3.5, §8, `REQ-CONS-FIN-007` |
| The IIA | Global Internal Audit Standards: five domains, fifteen principles | `C-IIA-01` | §3.6, `REQ-CONS-FIN-014` |
| AICPA & CIMA | The SOC suite and who may issue a SOC report | `C-AICPA-01` to `C-AICPA-03` | §8 |
| COSO | Internal Control: Integrated Framework; Enterprise Risk Management framework | `C-COSO-01`, `C-COSO-02` | §3.6 |
| IVSC | International Valuation Standards: general and asset standards | `C-IVSC-01` | §3.6, §8 |
| OECD | Transfer Pricing Guidelines, January 2022 edition (PDF) | `C-OECD-03` | §3.6 |
| IFRS Foundation | The two boards and the two families of standards | `C-IFRS-01` | §3.6 |
| International Actuarial Association | International Standards of Actuarial Practice | `C-IAA-02` | §3.6, §8 |
| UNCITRAL | Model Law on Cross-Border Insolvency | `C-UNCITRAL-01` | §8 |
| UK Insolvency Service (GOV.UK) | Reserved insolvency appointments | `C-UK-01` | §8 |
| US Internal Revenue Service | Circular 230: practice before the IRS | `C-IRS-01` | §8 |
| US PCAOB | Registration rule for public accounting firms (PDF, currency of the copy not established) | `C-PCAOB-02` | §8 |

**Not retrieved, so not used:** the FATF Recommendations (403), the OECD transfer-pricing and
Pillar Two pages (403), every ISO standard page attempted (403), the EU Audit Directive on
EUR-Lex (empty body) and the PCAOB registration page (403). IFAC, INSOL International and the UK
FRC and ICAEW pages were not attempted. Where this document needs an ISO standard it cites the
roadmap milestone that plans it and states no title, edition or status of its own.

### 2.4 Sources retrieved

| Source | Publisher (site) | URL as retrieved | HTTP | Retrieved (UTC) | Kind |
|---|---|---|---|---|---|
| `A-AON-01` | aon.com | <https://www.aon.com/en/capabilities> | 200 | 2026-12-08T12:21:41Z | html |
| `A-AON-02` | aon.com | <https://www.aon.com/en/capabilities/pensions-and-retirement> | 200 | 2026-12-08T12:23:23Z | html |
| `A-AON-03` | aon.com | <https://www.aon.com/en/capabilities/risk-retention> | 200 | 2026-12-08T12:24:21Z | html |
| `A-AON-04` | aon.com | <https://www.aon.com/en/capabilities/risk-management> | 200 | 2026-12-08T12:24:56Z | html |
| `A-FTI-01` | fticonsulting.com | <https://www.fticonsulting.com/services> | 200 | 2026-12-08T12:21:42Z | html |
| `A-FTI-02` | fticonsulting.com | <https://www.fticonsulting.com/services/turnaround-and-restructuring> | 200 | 2026-12-08T12:23:23Z | html |
| `A-FTI-03` | fticonsulting.com | <https://www.fticonsulting.com/services/valuation-and-damages> | 200 | 2026-12-08T12:24:22Z | html |
| `A-FTI-04` | fticonsulting.com | <https://www.fticonsulting.com/services/investigations-and-monitorships> | 200 | 2026-12-08T12:24:56Z | html |
| `A-FTI-05` | fticonsulting.com | <https://www.fticonsulting.com/careers> | 200 | 2026-12-08T12:24:59Z | html |
| `A-GC-01` | guycarp.com | <https://www.guycarp.com/> | 200 | 2026-12-08T12:23:23Z | html |
| `A-GC-02` | guycarp.com | <https://www.guycarp.com/solutions/capabilities/strategic-advisory.html> | 200 | 2026-12-08T12:24:21Z | html |
| `A-KROLL-01` | kroll.com | <https://www.kroll.com/en/services> | 200 | 2026-12-08T12:21:41Z | html |
| `A-MARSH-01` | marsh.com | <https://www.marsh.com/it-it/risk-home.html> | 200 | 2026-12-08T12:23:23Z | html |
| `A-MARSH-02` | marsh.com | <https://www.marsh.com/en/services/risk-consulting.html> | 200 | 2026-12-08T12:24:24Z | html |
| `A-MERCER-01` | mercer.com | <https://www.mercer.com/it-it/> | 200 | 2026-12-08T12:21:41Z | html |
| `A-MERCER-02` | mercer.com | <https://www.mercer.com/en-gb/> | 200 | 2026-12-08T12:24:21Z | html |
| `A-MERCER-03` | mercer.com | <https://www.mercer.com/en-gb/solutions/pensions/defined-benefit-pension-schemes/> | 200 | 2026-12-08T12:24:57Z | html |
| `A-MILL-02` | it.milliman.com | <https://it.milliman.com/it-it/> | 200 | 2026-12-08T12:23:23Z | html |
| `A-MILL-03` | milliman.com | <https://www.milliman.com/en/> | 200 | 2026-12-08T12:24:22Z | html |
| `A-MILL-04` | milliman.com | <https://www.milliman.com/en/insurance> | 200 | 2026-12-08T12:24:56Z | html |
| `A-MILL-05` | milliman.com | <https://www.milliman.com/en/Insurance/Insurance-services> | 200 | 2026-12-08T12:25:30Z | html |
| `A-MMC-01` | marsh.com | <https://www.marsh.com/en/corp/about.html> | 200 | 2026-12-08T12:21:42Z | html |
| `A-OW-01` | oliverwyman.com | <https://www.oliverwyman.com/en/insights/> | 200 | 2026-12-08T12:21:47Z | html |
| `A-OW-02` | oliverwyman.com | <https://www.oliverwyman.com/en/industries/insurance-asset-management/actuarial/> | 200 | 2026-12-08T12:23:26Z | html |
| `A-OW-03` | oliverwyman.com | <https://www.oliverwyman.com/en/capabilities/finance-risk-turnaround-restructuring/> | 200 | 2026-12-08T12:24:21Z | html |
| `A-OW-04` | oliverwyman.com | <https://www.oliverwyman.com/en/careers/> | 200 | 2026-12-08T12:24:55Z | html |
| `A-PROT-01` | protiviti.com | <https://www.protiviti.com/us-en/solutions> | 200 | 2026-12-08T12:21:41Z | html |
| `A-PROT-02` | protiviti.com | <https://www.protiviti.com/us-en/internal-audit-services> | 200 | 2026-12-08T12:23:23Z | html |
| `A-PROT-03` | protiviti.com | <https://www.protiviti.com/us-en/sarbanes-oxley-compliance> | 200 | 2026-12-08T12:24:21Z | html |
| `A-PROT-04` | protiviti.com | <https://www.protiviti.com/us-en/risk-management-consulting> | 200 | 2026-12-08T12:24:23Z | html |
| `A-PROT-05` | protiviti.com | <https://www.protiviti.com/us-en/regulatory-compliance> | 200 | 2026-12-08T12:24:55Z | html |
| `A-PROT-06` | protiviti.com | <https://www.protiviti.com/us-en/transaction-services> | 200 | 2026-12-08T12:24:58Z | html |
| `A-PROT-07` | protiviti.com | <https://www.protiviti.com/us-en/managed-solutions> | 200 | 2026-12-08T12:25:00Z | html |
| `A-PROT-08` | protiviti.com | <https://www.protiviti.com/us-en/careers> | 200 | 2026-12-08T12:25:02Z | html |
| `B-ANDERSEN-01` | andersen.com | <https://andersen.com/services> | 200 | 2026-12-08T12:23:09Z | html |
| `B-ANDERSEN-02` | global.andersen.com | <https://global.andersen.com/> | 200 | 2026-12-08T12:25:10Z | html |
| `B-BDOIN-01` | bdo.in | <https://www.bdo.in/en-gb/services> | 200 | 2026-12-08T12:23:08Z | html |
| `B-BDOIN-02` | bdo.in | <https://www.bdo.in/en-gb/services/tax/goods-and-services-tax-(gst)> | 200 | 2026-12-08T12:25:11Z | html |
| `B-CHEVEZ-01` | chevez.com | <https://chevez.com/> | 200 | 2026-12-08T12:23:07Z | html |
| `B-DHRUVA-01` | dhruvaadvisors.com | <https://www.dhruvaadvisors.com/> | 200 | 2026-12-08T12:23:09Z | html |
| `B-DHRUVA-02` | dhruvaadvisors.com | <https://www.dhruvaadvisors.com/expertise/goods-and-service-tax-gst/> | 200 | 2026-12-08T12:25:11Z | html |
| `B-DHRUVA-03` | dhruvaadvisors.com | <https://www.dhruvaadvisors.com/about/> | 200 | 2026-12-08T12:25:11Z | html |
| `B-DTT-01` | deloitte.com | <https://www.deloitte.com/jp/ja.html> | 200 | 2026-12-08T12:25:09Z | html |
| `B-GTBHARAT-01` | grantthornton.in | <https://www.grantthornton.in/services/> | 200 | 2026-12-08T12:23:07Z | html |
| `B-GTBHARAT-02` | grantthornton.in | <https://www.grantthornton.in/en/services/tax-regulatory-finance-consulting/indirect-tax/> | 200 | 2026-12-08T12:25:10Z | html |
| `B-GTBHARAT-03` | grantthornton.in | <https://www.grantthornton.in/en/services/tax-regulatory-finance-consulting/compliance-and-secretarial-services/> | 200 | 2026-12-08T12:25:09Z | html |
| `B-MOORE-01` | moore-global.com | <https://www.moore-global.com/services/> | 200 | 2026-12-08T12:23:07Z | html |
| `B-NANGIA-01` | nangia.com | <https://nangia.com/> | 200 | 2026-12-08T12:23:08Z | html |
| `B-NANGIA-02` | nangia.com | <https://nangia.com/taxation/> | 200 | 2026-12-08T12:25:10Z | html |
| `B-NANGIA-03` | nangia.com | <https://nangia.com/careers/> | 200 | 2026-12-08T12:25:43Z | html |
| `B-NEXIA-01` | nexia.com | <https://nexia.com/services/> | 200 | 2026-12-08T12:23:07Z | html |
| `B-NEXIA-02` | nexia.com | <https://nexia.com/about/> | 200 | 2026-12-08T12:25:09Z | html |
| `B-PITCHER-01` | pitcher.com.au | <https://www.pitcher.com.au/services/> | 200 | 2026-12-08T12:23:09Z | html |
| `B-PITCHER-02` | pitcher.com.au | <https://www.pitcher.com.au/> | 200 | 2026-12-08T12:24:22Z | html |
| `B-PKF-01` | pkf.com | <https://www.pkf.com/services/> | 200 | 2026-12-08T12:23:07Z | html |
| `B-PKF-02` | pkf.com | <https://www.pkf.com/services/business-solutions/> | 200 | 2026-12-08T12:25:09Z | html |
| `B-SHINEWING-03` | shinewing.com | <https://www.shinewing.com/> | 200 | 2026-12-08T12:25:10Z | html |
| `B-SHINEWING-04` | en.shinewing.com | <https://en.shinewing.com/> | 200 | 2026-12-08T12:25:44Z | html |
| `B-SNG-02` | grantthornton.co.za | <https://www.grantthornton.co.za/> | 200 | 2026-12-08T12:24:22Z | html |
| `B-SNG-03` | grantthornton.co.za | <https://www.grantthornton.co.za/about-us/> | 200 | 2026-12-08T12:25:09Z | html |
| `B-SNG-04` | grantthornton.co.za | <https://www.grantthornton.co.za/service/advisory-services/> | 200 | 2026-12-08T12:25:09Z | html |
| `B-TAG-01` | tagi.com | <https://www.tagi.com/?lang=ar> | 200 | 2026-12-08T12:23:10Z | html |
| `B-TAG-02` | tagi.com | <https://www.tagi.com/?lang=en> | 200 | 2026-12-08T12:24:23Z | html |
| `B-TAG-03` | tagi.com | <https://www.tagi.com/page.aspx?page_key=Zakat%20and%20Tax%20Services&lang=en> | 200 | 2026-12-08T12:25:43Z | html |
| `B-TAIYO-01` | grantthornton.jp | <https://www.grantthornton.jp/en/services/> | 200 | 2026-12-08T12:23:07Z | html |
| `B-TAIYO-02` | grantthornton.jp | <https://www.grantthornton.jp/en/> | 200 | 2026-12-08T12:24:23Z | html |
| `B-TAIYO-03` | grantthornton.jp | <https://www.grantthornton.jp/en/services/advisory/> | 200 | 2026-12-08T12:25:09Z | html |
| `B-WBUCK-02` | williambuck.com | <https://williambuck.com/services/> | 200 | 2026-12-08T12:24:24Z | html |
| `B-WBUCK-03` | williambuck.com | <https://williambuck.com/careers/experienced-professionals/> | 200 | 2026-12-08T12:25:44Z | html |
| `C-AICPA-01` | aicpa-cima.com | <https://www.aicpa-cima.com/resources/landing/system-and-organization-controls-soc-suite-of-services> | 200 | 2026-12-08T12:23:11Z | html |
| `C-AICPA-02` | aicpa-cima.com | <https://www.aicpa-cima.com/resources/download/soc-for-service-organizations-engagements-overview> | 200 | 2026-12-08T12:24:03Z | html |
| `C-AICPA-03` | aicpa-cima.com | <https://www.aicpa-cima.com/resources/article/soc-logo-registration-form-for-cpas> | 200 | 2026-12-08T12:24:04Z | html |
| `C-BDO-01` | bdo.global | <https://www.bdo.global/getmedia/07646777-825c-48a8-8a9e-09e02d1378bd/Transparency-Report_2024_FINAL.pdf> | 200 | 2026-12-08T12:25:14Z | pdf-unparsed |
| `C-CAR-DEL-01` | deloitte.com | <https://www.deloitte.com/au/en/careers/deloitte-life/blogs/career-progression-at-deloitte.html> | 200 | 2026-12-08T12:26:48Z | html |
| `C-CAR-EY-01` | ey.com | <https://www.ey.com/en_ch/careers/personalized-career-development> | 200 | 2026-12-08T12:26:47Z | html |
| `C-CAR-GT-01` | grantthornton.co.uk | <https://www.grantthornton.co.uk/careers/> | 200 | 2026-12-08T12:26:48Z | html |
| `C-CAR-KPMG-01` | kpmg.com | <https://kpmg.com/pl/en/careers/audit.html> | 200 | 2026-12-08T12:26:43Z | html |
| `C-CAR-KPMG-02` | kpmguscareers.com | <https://www.kpmguscareers.com/executive/> | 200 | 2026-12-08T12:26:45Z | html |
| `C-CAR-PWC-01` | pwc.co.uk | <https://www.pwc.co.uk/careers/working-at-pwc/career-development.html> | 200 | 2026-12-08T12:26:43Z | html |
| `C-CAR-RSM-01` | rsmus.com | <https://www.rsmus.com/careers/experienced> | 200 | 2026-12-08T12:26:49Z | html |
| `C-COSO-01` | coso.org | <https://www.coso.org/guidance-on-ic> | 200 | 2026-12-08T12:23:12Z | html |
| `C-COSO-02` | coso.org | <https://www.coso.org/guidance-erm> | 200 | 2026-12-08T12:23:12Z | html |
| `C-DEL-01` | deloitte.com | <https://www.deloitte.com/us/en/services/audit-assurance/articles/transparency-report.html> | 200 | 2026-12-08T12:25:12Z | html |
| `C-DEL-02` | deloitte.com | <https://www.deloitte.com/uk/en/about/governance/annual-review/audit-transparency-report.html> | 200 | 2026-12-08T12:25:12Z | html |
| `C-DEL-03` | deloitte.com | <https://www.deloitte.com/content/dam/assets-zone3/us/en/docs/services/audit-assurance/2026/2026-transparency-report.pdf> | 200 | 2026-12-08T12:26:25Z | pdf-unparsed |
| `C-EY-01` | ey.com | <https://www.ey.com/content/dam/ey-unified-site/ey-com/en-us/insights/audit/documents/ey-transparency-report-2026.pdf> | 200 | 2026-12-08T12:25:11Z | pdf-unparsed |
| `C-GT-01` | grantthornton.global | <https://www.grantthornton.global/en/insights/articles/global-transparency-report/> | 200 | 2026-12-08T12:25:15Z | html |
| `C-GT-02` | grantthornton.global | <https://www.grantthornton.global/globalassets/1.-member-firms/global/global-assets/pdf/gra.transparency-report-2025.pdf> | 200 | 2026-12-08T12:26:06Z | pdf-unparsed |
| `C-IAA-02` | actuaries.org | <https://actuaries.org/publications/international-standards-of-actuarial-practices/> | 200 | 2026-12-08T12:24:01Z | html |
| `C-IAASB-01` | iaasb.org | <https://www.iaasb.org/standards-pronouncements> | 200 | 2026-12-08T12:23:09Z | html |
| `C-IAASB-02` | iaasb.org | <https://www.iaasb.org/focus-areas/quality-management> | 200 | 2026-12-08T12:23:09Z | html |
| `C-IAASB-03` | iaasb.org | <https://www.iaasb.org/publications/international-standard-related-services-isrs-4400-revised> | 200 | 2026-12-08T12:24:02Z | html |
| `C-IAASB-04` | iaasb.org | <https://www.iaasb.org/focus-areas/understanding-international-standard-sustainability-assurance-5000> | 200 | 2026-12-08T12:24:02Z | html |
| `C-IAASB-05` | iaasb.org | <https://www.iaasb.org/publications/2026-handbook-international-quality-management-auditing-review-sustainability-and-other-assurance> | 200 | 2026-12-08T12:26:52Z | html |
| `C-IESBA-01` | ethicsboard.org | <https://www.ethicsboard.org/iesba-code> | 200 | 2026-12-08T12:23:10Z | html |
| `C-IESBA-02` | ethicsboard.org | <https://www.ethicsboard.org/publications/final-pronouncement-revisions-non-assurance-service-provisions-code> | 200 | 2026-12-08T12:24:02Z | html |
| `C-IFRS-01` | ifrs.org | <https://www.ifrs.org/about-us/who-we-are/> | 200 | 2026-12-08T12:23:14Z | html |
| `C-IIA-01` | theiia.org | <https://www.theiia.org/en/standards/2024-standards/global-internal-audit-standards/> | 200 | 2026-12-08T12:23:10Z | html |
| `C-IRS-01` | irs.gov | <https://www.irs.gov/tax-professionals/frequently-asked-questions> | 200 | 2026-12-08T12:26:51Z | html |
| `C-IVSC-01` | ivsc.org | <https://ivsc.org/standards/> | 200 | 2026-12-08T12:23:13Z | html |
| `C-KPMG-01` | kpmg.com | <https://kpmg.com/xx/en/about/transparency-report.html> | 200 | 2026-12-08T12:25:11Z | html |
| `C-KPMG-02` | assets.kpmg.com | <https://assets.kpmg.com/content/dam/kpmgsites/xx/pdf/2025/12/transparency-report-fy25.pdf> | 200 | 2026-12-08T12:26:06Z | pdf-unparsed |
| `C-PWC-01` | pwc.com | <https://www.pwc.com/gr/en/Transparency-Report-2026_EN.pdf> | 200 | 2026-12-08T12:25:10Z | pdf-unparsed |
| `C-UK-01` | regulated-professions.service.gov.uk | <https://www.regulated-professions.service.gov.uk/professions/insolvency-practitioner> | 200 | 2026-12-08T12:26:50Z | html |
| `C-UNCITRAL-01` | uncitral.un.org | <https://uncitral.un.org/en/texts/insolvency/modellaw/cross-border_insolvency> | 200 | 2026-12-08T12:26:52Z | html |
| `M-BDO-01` | BDO | <https://www.bdo.global/en-gb/services> | 200 | 2026-12-08T12:21:37Z | html |
| `M-BDO-02` | BDO | <https://www.bdo.global/en-gb/services/audit-assurance> | 200 | 2026-12-08T12:22:18Z | html |
| `M-BDO-03` | BDO | <https://www.bdo.global/en-gb/services/tax> | 200 | 2026-12-08T12:22:18Z | html |
| `M-BDO-04` | BDO | <https://www.bdo.global/en-gb/services/advisory> | 200 | 2026-12-08T12:22:23Z | html |
| `M-BDO-05` | BDO | <https://www.bdo.global/en-gb/services/business-services-outsourcing> | 200 | 2026-12-08T12:22:18Z | html |
| `M-BDO-06` | BDO | <https://www.bdo.global/en-gb/home> | 200 | 2026-12-08T12:22:23Z | html |
| `M-BDO-07` | BDO | <https://www.bdo.global/en-gb/services/advisory/deal-advisory> | 200 | 2026-12-08T12:28:14Z | html |
| `M-BDO-08` | BDO | <https://www.bdo.global/en-gb/services/advisory/global-forensics> | 200 | 2026-12-08T12:28:14Z | html |
| `M-BDO-09` | BDO | <https://www.bdo.global/en-gb/services/advisory/risk-advisory-services> | 200 | 2026-12-08T12:28:14Z | html |
| `M-BDO-10` | BDO | <https://www.bdo.global/en-gb/services/tax/global-r-d-tax-credits-and-incentives> | 200 | 2026-12-08T12:28:14Z | html |
| `M-BT-01` | Baker Tilly | <https://www.bakertilly.global/services> | 200 | 2026-12-08T12:21:37Z | html |
| `M-BT-03` | Baker Tilly | <https://www.bakertilly.global/services/tax> | 200 | 2026-12-08T12:22:18Z | html |
| `M-BT-04` | Baker Tilly | <https://www.bakertilly.global/services/advisory> | 200 | 2026-12-08T12:22:18Z | html |
| `M-BT-05` | Baker Tilly | <https://www.bakertilly.global/services/advisory/transactions> | 200 | 2026-12-08T12:23:03Z | html |
| `M-BT-06` | Baker Tilly | <https://www.bakertilly.global/services/advisory/risk-advisory-esg> | 200 | 2026-12-08T12:23:03Z | html |
| `M-BT-07` | Baker Tilly | <https://www.bakertilly.global/services/legal/data-protection-and-ip-law> | 200 | 2026-12-08T12:23:03Z | html |
| `M-BT-08` | Baker Tilly | <https://www.bakertilly.global/services/legal/recovery-and-restructuring> | 200 | 2026-12-08T12:23:03Z | html |
| `M-BT-09` | Baker Tilly | <https://www.bakertilly.global/services/audit-assurance> | 200 | 2026-12-08T12:23:03Z | html |
| `M-DEL-01` | Deloitte | <https://www.deloitte.com/global/en/services.html> | 200 | 2026-12-08T12:21:33Z | html |
| `M-DEL-02` | Deloitte | <https://www.deloitte.com/global/en/services/audit/services/audit.html> | 200 | 2026-12-08T12:21:34Z | html |
| `M-DEL-03` | Deloitte | <https://www.deloitte.com/global/en/services/tax.html> | 200 | 2026-12-08T12:21:33Z | html |
| `M-DEL-04` | Deloitte | <https://www.deloitte.com/global/en/services/legal.html> | 200 | 2026-12-08T12:21:33Z | html |
| `M-DEL-05` | Deloitte | <https://www.deloitte.com/global/en/services.html> | 200 | 2026-12-08T12:21:33Z | html |
| `M-DEL-06` | Deloitte | <https://www.deloitte.com/global/en/services/audit-assurance-overview/services/assurance.html> | 200 | 2026-12-08T12:22:39Z | html |
| `M-DEL-07` | Deloitte | <https://www.deloitte.com/global/en/services/consulting/services/risk-regulatory-forensic.html> | 200 | 2026-12-08T12:22:39Z | html |
| `M-DEL-08` | Deloitte | <https://www.deloitte.com/global/en/services/consulting/services/strategy-transactions.html> | 200 | 2026-12-08T12:22:40Z | html |
| `M-DEL-09` | Deloitte | <https://www.deloitte.com/global/en/services/consulting/services/finance-transformation.html> | 200 | 2026-12-08T12:22:15Z | html |
| `M-DEL-10` | Deloitte | <https://www.deloitte.com/global/en/services/tax/services/business-process-solutions.html> | 200 | 2026-12-08T12:22:15Z | html |
| `M-DEL-12` | Deloitte | <https://www.deloitte.com/global/en/services/deloitte-private.html> | 200 | 2026-12-08T12:22:15Z | html |
| `M-DEL-14` | Deloitte | <https://www.deloitte.com/global/en/services/tax/services/global-employer-services.html> | 200 | 2026-12-08T12:22:40Z | html |
| `M-EY-01` | EY | <https://www.ey.com/en_gl/services> | 200 | 2026-12-08T12:21:35Z | html |
| `M-EY-02` | EY | <https://www.ey.com/en_gl/services/assurance> | 200 | 2026-12-08T12:21:37Z | html |
| `M-EY-03` | EY | <https://www.ey.com/en_gl/services/tax> | 200 | 2026-12-08T12:21:35Z | html |
| `M-EY-04` | EY | <https://www.ey.com/en_gl/services/law> | 200 | 2026-12-08T12:21:33Z | html |
| `M-EY-05` | EY | <https://www.ey.com/en_gl/services/strategy-transactions> | 200 | 2026-12-08T12:21:33Z | html |
| `M-EY-06` | EY | <https://www.ey.com/en_gl/services/consulting> | 200 | 2026-12-08T12:22:18Z | html |
| `M-EY-07` | EY | <https://www.ey.com/en_gl/services/forensic-integrity-services> | 200 | 2026-12-08T12:22:15Z | html |
| `M-EY-08` | EY | <https://www.ey.com/en_gl/services/managed-services> | 200 | 2026-12-08T12:22:15Z | html |
| `M-EY-09` | EY | <https://www.ey.com/en_gl/services/sustainability> | 200 | 2026-12-08T12:22:15Z | html |
| `M-EY-10` | EY | <https://www.ey.com/en_gl/services/financial-accounting-advisory-services> | 200 | 2026-12-08T12:22:42Z | html |
| `M-EY-11` | EY | <https://www.ey.com/en_gl/services/risk> | 200 | 2026-12-08T12:22:18Z | html |
| `M-EY-12` | EY | <https://www.ey.com/en_gl/services/audit> | 200 | 2026-12-08T12:22:41Z | html |
| `M-EY-13` | EY | <https://www.ey.com/en_gl/services/tax-compliance> | 200 | 2026-12-08T12:22:39Z | html |
| `M-EY-14` | EY | <https://www.ey.com/en_gl/services/strategy-transactions/valuation-modeling-economics> | 200 | 2026-12-08T12:22:41Z | html |
| `M-EY-15` | EY | <https://www.ey.com/en_gl/services/strategy/restructuring-turnaround-strategy> | 200 | 2026-12-08T12:22:39Z | html |
| `M-EY-16` | EY | <https://www.ey.com/en_gl/services/strategy-transactions/mergers-acquisitions-due-diligence> | 200 | 2026-12-08T12:22:40Z | html |
| `M-EY-17` | EY | <https://www.ey.com/en_gl/services/climate-change-sustainability-services> | 200 | 2026-12-08T12:22:39Z | html |
| `M-EY-18` | EY | <https://www.ey.com/en_gl/services/tax-controversy-policy> | 200 | 2026-12-08T12:22:42Z | html |
| `M-EY-19` | EY | <https://www.ey.com/en_gl/services/law/managed-services> | 200 | 2026-12-08T12:22:39Z | html |
| `M-FM-01` | Forvis Mazars | <https://www.forvismazars.com/group/en/services> | 200 | 2026-12-08T12:21:37Z | html |
| `M-FM-02` | Forvis Mazars | <https://www.forvismazars.com/group/en/services/audit-assurance> | 200 | 2026-12-08T12:22:18Z | html |
| `M-FM-03` | Forvis Mazars | <https://www.forvismazars.com/group/en/services/tax> | 200 | 2026-12-08T12:22:18Z | html |
| `M-FM-04` | Forvis Mazars | <https://www.forvismazars.com/group/en/services/legal> | 200 | 2026-12-08T12:22:18Z | html |
| `M-FM-05` | Forvis Mazars | <https://www.forvismazars.com/group/en/services/financial-advisory> | 200 | 2026-12-08T12:22:18Z | html |
| `M-FM-06` | Forvis Mazars | <https://www.forvismazars.com/group/en/services/outsourcing> | 200 | 2026-12-08T12:22:18Z | html |
| `M-FM-07` | Forvis Mazars | <https://www.forvismazars.com/group/en/services/audit-assurance/independent-assurance-reviews> | 200 | 2026-12-08T12:23:03Z | html |
| `M-FM-08` | Forvis Mazars | <https://www.forvismazars.com/group/en/services/consulting/risk-consulting> | 200 | 2026-12-08T12:23:03Z | html |
| `M-FM-09` | Forvis Mazars | <https://www.forvismazars.com/group/en/services/financial-advisory/crisis-disputes> | 200 | 2026-12-08T12:23:03Z | html |
| `M-FM-10` | Forvis Mazars | <https://www.forvismazars.com/group/en/services/outsourcing/global-compliance-reporting> | 200 | 2026-12-08T12:23:03Z | html |
| `M-FM-11` | Forvis Mazars | <https://www.forvismazars.com/group/en/services/tax/global-tax-credits-incentives> | 200 | 2026-12-08T12:23:04Z | html |
| `M-FM-12` | Forvis Mazars | <https://www.forvismazars.com/group/en/services/tax/tax-disputes-governance> | 200 | 2026-12-08T12:23:03Z | html |
| `M-FM-13` | Forvis Mazars | <https://www.forvismazars.com/group/en/services/legal/legal-compliance> | 200 | 2026-12-08T12:23:03Z | html |
| `M-GT-01` | Grant Thornton | <https://www.grantthornton.global/en/> | 200 | 2026-12-08T12:21:37Z | html |
| `M-GT-02` | Grant Thornton | <https://www.grantthornton.global/en/service/assurance/> | 200 | 2026-12-08T12:22:18Z | html |
| `M-GT-03` | Grant Thornton | <https://www.grantthornton.global/en/service/tax/> | 200 | 2026-12-08T12:22:18Z | html |
| `M-GT-04` | Grant Thornton | <https://www.grantthornton.global/en/service/advisory/> | 200 | 2026-12-08T12:22:18Z | html |
| `M-GT-05` | Grant Thornton | <https://www.grantthornton.global/en/service/advisory/business-risk-services/> | 200 | 2026-12-08T12:23:02Z | html |
| `M-GT-06` | Grant Thornton | <https://www.grantthornton.global/en/service/advisory/forensic-services/> | 200 | 2026-12-08T12:23:02Z | html |
| `M-GT-07` | Grant Thornton | <https://www.grantthornton.global/en/service/advisory/recovery-and-reorganisation/> | 200 | 2026-12-08T12:23:02Z | html |
| `M-GT-08` | Grant Thornton | <https://www.grantthornton.global/en/service/advisory/valuations/> | 200 | 2026-12-08T12:23:02Z | html |
| `M-GT-09` | Grant Thornton | <https://www.grantthornton.global/en/service/advisory/business-process-solutions/> | 200 | 2026-12-08T12:23:02Z | html |
| `M-GT-10` | Grant Thornton | <https://www.grantthornton.global/en/service/advisory/transaction-advisory-services/> | 200 | 2026-12-08T12:23:02Z | html |
| `M-KPMG-01` | KPMG | <https://kpmg.com/xx/en/what-we-do/services.html> | 200 | 2026-12-08T12:21:33Z | html |
| `M-KPMG-02` | KPMG | <https://kpmg.com/xx/en/what-we-do/services/audit.html> | 200 | 2026-12-08T12:21:33Z | html |
| `M-KPMG-03` | KPMG | <https://kpmg.com/xx/en/what-we-do/services/tax.html> | 200 | 2026-12-08T12:21:33Z | html |
| `M-KPMG-04` | KPMG | <https://kpmg.com/xx/en/what-we-do/services/advisory.html> | 200 | 2026-12-08T12:21:33Z | html |
| `M-KPMG-06` | KPMG | <https://kpmg.com/xx/en/what-we-do/services/law.html> | 200 | 2026-12-08T12:22:15Z | html |
| `M-KPMG-07` | KPMG | <https://kpmg.com/xx/en/what-we-do/services/advisory/consulting.html> | 200 | 2026-12-08T12:22:39Z | html |
| `M-KPMG-08` | KPMG | <https://kpmg.com/xx/en/what-we-do/services/advisory/deal-advisory.html> | 200 | 2026-12-08T12:22:40Z | html |
| `M-KPMG-11` | KPMG | <https://kpmg.com/xx/en/what-we-do/services/sustainability.html> | 200 | 2026-12-08T12:22:39Z | html |
| `M-KPMG-12` | KPMG | <https://kpmg.com/xx/en/what-we-do/services/advisory/risk-consulting/internal-audit-risk.html> | 200 | 2026-12-08T12:23:03Z | html |
| `M-KPMG-13` | KPMG | <https://kpmg.com/xx/en/what-we-do/services/advisory/risk-consulting/forensic.html> | 200 | 2026-12-08T12:23:03Z | html |
| `M-KPMG-14` | KPMG | <https://kpmg.com/xx/en/what-we-do/services/advisory/risk-consulting/regulatory-and-risk-advisory.html> | 200 | 2026-12-08T12:23:03Z | html |
| `M-KPMG-15` | KPMG | <https://kpmg.com/xx/en/what-we-do/services/advisory/deal-advisory/our-capabilities/valuation.html> | 200 | 2026-12-08T12:23:02Z | html |
| `M-KPMG-16` | KPMG | <https://kpmg.com/xx/en/what-we-do/services/advisory/deal-advisory/our-capabilities/restructuring.html> | 200 | 2026-12-08T12:23:02Z | html |
| `M-KPMG-17` | KPMG | <https://kpmg.com/xx/en/what-we-do/services/advisory/deal-advisory/our-capabilities/transaction-services.html> | 200 | 2026-12-08T12:23:03Z | html |
| `M-KPMG-18` | KPMG | <https://kpmg.com/xx/en/what-we-do/services/tax/compliance-transformation/global-compliance-management-services.html> | 200 | 2026-12-08T12:23:02Z | html |
| `M-KPMG-19` | KPMG | <https://kpmg.com/xx/en/what-we-do/services/tax/business-tax/global-r-and-d-incentives.html> | 200 | 2026-12-08T12:23:03Z | html |
| `M-KPMG-20` | KPMG | <https://kpmg.com/xx/en/what-we-do/services/advisory/consulting/kpmg-managed-services.html> | 200 | 2026-12-08T12:23:03Z | html |
| `M-PWC-01` | PwC | <https://www.pwc.com/gx/en/services.html> | 200 | 2026-12-08T12:21:33Z | html |
| `M-PWC-02` | PwC | <https://www.pwc.com/gx/en/services/audit-assurance.html> | 200 | 2026-12-08T12:21:33Z | html |
| `M-PWC-03` | PwC | <https://www.pwc.com/gx/en/services/tax.html> | 200 | 2026-12-08T12:21:34Z | html |
| `M-PWC-04` | PwC | <https://www.pwc.com/gx/en/services/legal-business-solutions.html> | 200 | 2026-12-08T12:21:33Z | html |
| `M-PWC-05` | PwC | <https://www.pwc.com/gx/en/services/deals.html> | 200 | 2026-12-08T12:21:33Z | html |
| `M-PWC-06` | PwC | <https://www.pwc.com/gx/en/services/forensics.html> | 200 | 2026-12-08T12:21:34Z | html |
| `M-PWC-07` | PwC | <https://www.pwc.com/gx/en/services/risk.html> | 200 | 2026-12-08T12:21:34Z | html |
| `M-PWC-08` | PwC | <https://www.pwc.com/gx/en/services/audit-assurance/internal-audit.html> | 200 | 2026-12-08T12:23:04Z | html |
| `M-PWC-09` | PwC | <https://www.pwc.com/gx/en/services/audit-assurance/accounting-advisory.html> | 200 | 2026-12-08T12:23:03Z | html |
| `M-PWC-11` | PwC | <https://www.pwc.com/gx/en/services/managed-services.html> | 200 | 2026-12-08T12:23:04Z | html |
| `M-PWC-13` | PwC | <https://www.pwc.com/gx/en/services/tax/tax-controversy-dispute-resolution.html> | 200 | 2026-12-08T12:23:03Z | html |
| `M-PWC-14` | PwC | <https://www.pwc.com/gx/en/services/legal-business-solutions/entity-governance-compliance.html> | 200 | 2026-12-08T12:23:03Z | html |
| `M-PWC-15` | PwC | <https://www.pwc.com/gx/en/services/audit-assurance/financial.html> | 200 | 2026-12-08T12:23:04Z | html |
| `M-RSM-01` | RSM | <https://www.rsm.global/> | 200 | 2026-12-08T12:21:37Z | html |
| `M-RSM-02` | RSM | <https://www.rsm.global/service/audit-and-assurance> | 200 | 2026-12-08T12:22:18Z | html |
| `M-RSM-03` | RSM | <https://www.rsm.global/service/tax> | 200 | 2026-12-08T12:22:18Z | html |
| `M-RSM-04` | RSM | <https://www.rsm.global/service/consulting> | 200 | 2026-12-08T12:22:18Z | html |
| `M-RSM-05` | RSM | <https://www.rsm.global/service/risk-advisory> | 200 | 2026-12-08T12:22:18Z | html |
| `M-RSM-06` | RSM | <https://www.rsm.global/service/audit-and-assurance/local-statutory-audits> | 200 | 2026-12-08T12:23:02Z | html |
| `M-RSM-07` | RSM | <https://www.rsm.global/service/audit-and-assurance/other-assurance> | 200 | 2026-12-08T12:23:02Z | html |
| `M-RSM-08` | RSM | <https://www.rsm.global/service/risk-advisory/anti-money-laundering-aml-services> | 200 | 2026-12-08T12:23:02Z | html |
| `M-RSM-09` | RSM | <https://www.rsm.global/service/risk-advisory/internal-audit> | 200 | 2026-12-08T12:23:02Z | html |
| `M-RSM-10` | RSM | <https://www.rsm.global/service/restructuring> | 200 | 2026-12-08T12:23:02Z | html |
| `M-RSM-11` | RSM | <https://www.rsm.global/service/financial-due-diligence> | 200 | 2026-12-08T12:23:02Z | html |
| `M-RSM-12` | RSM | <https://www.rsm.global/service/outsourcing-services> | 200 | 2026-12-08T12:23:02Z | html |
| `M-RSM-13` | RSM | <https://www.rsm.global/service/legal-services> | 200 | 2026-12-08T12:23:02Z | html |
| `M-RSM-14` | RSM | <https://www.rsm.global/service/tax/global-rd-incentives-and-credits> | 200 | 2026-12-08T12:23:02Z | html |

Two sources were read only through the page-fetch tool and have no row in the script's log:

| Source | Publisher (site) | URL | Retrieved (UTC) | Kind |
|---|---|---|---|---|
| `C-OECD-03` | oecd.org | <https://www.oecd.org/content/dam/oecd/en/publications/reports/2022/01/oecd-transfer-pricing-guidelines-for-multinational-enterprises-and-tax-administrations-2022_57104b3a/0e655865-en.pdf> | 2026-12-08 | pdf, read through the page-fetch tool |
| `C-PCAOB-02` | pcaobus.org | <https://pcaobus.org/Rules/Documents/Section_2.pdf> | 2026-12-08 | pdf, read through the page-fetch tool |

### 2.5 Attempts that returned no usable page

| Attempt | Publisher (site) | URL requested | HTTP | Attempted (UTC) |
|---|---|---|---|---|
| `A-AM-01` | alvarezandmarsal.com | <https://www.alvarezandmarsal.com/expertise> | 403 | 2026-12-08T12:21:41Z |
| `A-AM-02` | alvarezandmarsal.com | <https://www.alvarezandmarsal.com/> | 403 | 2026-12-08T12:23:23Z |
| `A-KROLL-02` | kroll.com | <https://www.kroll.com/en/services/valuation-services> | 403 | 2026-12-08T12:23:23Z |
| `A-KROLL-03` | kroll.com | <https://www.kroll.com/en/services/transaction-opinions> | 403 | 2026-12-08T12:24:21Z |
| `A-MILL-01` | milliman.com | <https://www.milliman.com/en/services> | 404 | 2026-12-08T12:21:42Z |
| `A-WTW-01` | wtwco.com | <https://www.wtwco.com/en-us/solutions> | 429 | 2026-12-08T12:21:41Z |
| `A-WTW-02` | wtwco.com | <https://www.wtwco.com/en-gb/solutions> | 429 | 2026-12-08T12:23:23Z |
| `B-HLB-01` | hlb.global | <https://www.hlb.global/services/> | 403 | 2026-12-08T12:23:07Z |
| `B-HLB-02` | hlb.global | <https://www.hlb.global/> | 403 | 2026-12-08T12:24:22Z |
| `B-KRESTON-01` | kreston.com | <https://www.kreston.com/services/> | 403 | 2026-12-08T12:23:07Z |
| `B-KRESTON-02` | kreston.com | <https://www.kreston.com/> | 403 | 2026-12-08T12:24:22Z |
| `B-SHINEWING-01` | shinewinginternational.com | <https://www.shinewinginternational.com/> | no response | 2026-12-08T12:23:47Z |
| `B-SHINEWING-02` | shinewing.com | <https://www.shinewing.com/en/> | 404 | 2026-12-08T12:24:23Z |
| `B-SNG-01` | sng-grantthornton.co.za | <https://www.sng-grantthornton.co.za/services/> | 404 | 2026-12-08T12:23:07Z |
| `B-WBUCK-01` | williambuck.com | <https://williambuck.com/au/services/> | 404 | 2026-12-08T12:23:10Z |
| `B-YAMADA-01` | yamada-cg.co.jp | <https://www.yamada-cg.co.jp/en/> | 403 | 2026-12-08T12:23:07Z |
| `B-YAMADA-02` | yamada-cg.co.jp | <https://www.yamada-cg.co.jp/> | 403 | 2026-12-08T12:24:22Z |
| `C-EU-01` | eur-lex.europa.eu | <https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX%3A02006L0043-20260318> | 202 | 2026-12-08T12:26:50Z |
| `C-FATF-01` | fatf-gafi.org | <https://www.fatf-gafi.org/en/topics/fatf-recommendations.html> | 403 | 2026-12-08T12:23:13Z |
| `C-FATF-02` | fatf-gafi.org | <https://www.fatf-gafi.org/en/publications/Fatfrecommendations/Fatf-recommendations.html> | 403 | 2026-12-08T12:24:05Z |
| `C-IAA-01` | actuaries.org | <https://actuaries.org/publications/isaps/> | 404 | 2026-12-08T12:23:15Z |
| `C-ISO-01` | the ISO site | ISO catalogue, page 65694 | 403 | 2026-12-08T12:24:00Z |
| `C-ISO-02` | the ISO site | ISO catalogue, page 22301 | 403 | 2026-12-08T12:24:00Z |
| `C-ISO-03` | the ISO site | ISO catalogue, page 75080 | 403 | 2026-12-08T12:24:01Z |
| `C-ISO-04` | the ISO site | ISO catalogue, page 85816 | 403 | 2026-12-08T12:24:01Z |
| `C-OECD-01` | oecd.org | <https://www.oecd.org/en/topics/sub-issues/transfer-pricing.html> | 403 | 2026-12-08T12:23:13Z |
| `C-OECD-02` | oecd.org | <https://www.oecd.org/en/publications/oecd-transfer-pricing-guidelines-for-multinational-enterprises-and-tax-administrations-2022_0e655865-en.html> | 403 | 2026-12-08T12:24:05Z |
| `C-PCAOB-01` | pcaobus.org | <https://pcaobus.org/oversight/registration> | 403 | 2026-12-08T12:26:50Z |
| `M-BT-02` | Baker Tilly | <https://www.bakertilly.global/services/assurance> | 404 | 2026-12-08T12:22:19Z |
| `M-CROWE-01` | Crowe | <https://www.crowe.com/global/services> | 403 | 2026-12-08T12:21:37Z |
| `M-CROWE-02` | Crowe | <https://www.crowe.com/global> | 403 | 2026-12-08T12:22:18Z |
| `M-CROWE-03` | Crowe | <https://www.crowe.com/services> | 403 | 2026-12-08T12:22:18Z |
| `M-CROWE-04` | Crowe | <https://www.crowe.com/uk/services> | 403 | 2026-12-08T12:22:18Z |
| `M-CROWE-05` | Crowe | <https://www.crowe.co.uk/services> | 404 | 2026-12-08T12:28:13Z |
| `M-CROWE-06` | Crowe | <https://www.crowe.ie/services/> | 403 | 2026-12-08T12:28:13Z |
| `M-CROWE-07` | Crowe | <https://www.crowe.co.uk/> | 403 | 2026-12-08T12:52:40Z |
| `M-CROWE-08` | Crowe | <https://www.crowe.com/> | 403 | 2026-12-08T12:52:40Z |
| `M-DEL-06` | Deloitte | <https://www.deloitte.com/global/en/services/audit-assurance/services/assurance.html> | 404 | 2026-12-08T12:22:15Z |
| `M-DEL-07` | Deloitte | <https://www.deloitte.com/global/en/services/consulting-risk/services/risk-regulatory-forensic.html> | 404 | 2026-12-08T12:22:15Z |
| `M-DEL-08` | Deloitte | <https://www.deloitte.com/global/en/services/consulting-financial/services/strategy-transactions.html> | 404 | 2026-12-08T12:22:15Z |
| `M-DEL-11` | Deloitte | <https://www.deloitte.com/global/en/services/operate.html> | 404 | 2026-12-08T12:22:15Z |
| `M-DEL-13` | Deloitte | <https://www.deloitte.com/global/en/services/sustainability.html> | 404 | 2026-12-08T12:22:15Z |
| `M-EY-10` | EY | <https://www.ey.com/en_gl/services/assurance/financial-accounting-advisory-services> | 404 | 2026-12-08T12:22:15Z |
| `M-KPMG-05` | KPMG | <https://kpmg.com/xx/en/what-we-do/services/kpmg-law.html> | 404 | 2026-12-08T12:21:33Z |
| `M-KPMG-07` | KPMG | <https://kpmg.com/xx/en/what-we-do/services/advisory/risk-and-regulatory.html> | 404 | 2026-12-08T12:22:15Z |
| `M-KPMG-08` | KPMG | <https://kpmg.com/xx/en/what-we-do/services/advisory/deals.html> | 404 | 2026-12-08T12:22:15Z |
| `M-KPMG-09` | KPMG | <https://kpmg.com/xx/en/what-we-do/services/advisory/forensic.html> | 404 | 2026-12-08T12:22:15Z |
| `M-KPMG-10` | KPMG | <https://kpmg.com/xx/en/what-we-do/services/audit/assurance.html> | 404 | 2026-12-08T12:22:15Z |
| `M-PWC-10` | PwC | <https://www.pwc.com/gx/en/services/audit-assurance/actuarial.html> | 404 | 2026-12-08T12:23:03Z |
| `M-PWC-12` | PwC | <https://www.pwc.com/gx/en/services/audit-assurance/sustainability-assurance.html> | 404 | 2026-12-08T12:23:03Z |

---

## 3. Inventory

### 3.1 How the firms organise this slice

The ten networks read at catalogue level publish the same few top-level lines under different
names. The table records the names as published; a blank cell means the name was not on the pages
read, not that the firm lacks the service.

| Firm | Top-level lines, as published | Source |
|---|---|---|
| PwC | Audit and assurance; Tax; Legal business solutions; Deals; Forensics; Risk services; Managed services; Consulting; Sustainability; Workforce | `M-PWC-01` |
| Deloitte | Audit; Assurance; Tax; Legal; Risk, Regulatory & Forensic; Strategy & Transactions; Finance Transformation; Business Process Solutions; Global Employer Services; Operate | `M-DEL-01` |
| EY | Assurance (Audit, Climate Change and Sustainability Services, Financial Accounting Advisory Services, Forensic & Integrity Services, Technology Risk); Tax; Law; Strategy and Transactions; Consulting; Managed Services | `M-EY-01`, `M-EY-02` |
| KPMG | Audit and Assurance; Tax; Law; Advisory (Deal advisory, Strategy, Consulting, Risk consulting); Sustainability | `M-KPMG-01`, `M-KPMG-04`, `M-KPMG-07` |
| BDO | Audit & Assurance; Tax; Advisory (Deal Advisory, Global forensics, Risk Advisory Services); Business Services & Outsourcing | `M-BDO-02` to `M-BDO-05` |
| Grant Thornton | Assurance; Tax; Advisory (Business risk services, Forensic services, Recovery and reorganisation, Valuations, Business process solutions, Mergers and acquisitions, Transaction advisory services) | `M-GT-02` to `M-GT-04` |
| RSM | Audit and assurance; Tax; Consulting; Risk advisory; Restructuring; Financial due diligence; Legal services; Outsourcing services; ESG and sustainability services | `M-RSM-01` |
| Baker Tilly | Audit and assurance; Tax; Legal; Advisory (Consulting, Transactions, Digital, Risk advisory and ESG) | `M-BT-01` |
| Forvis Mazars | Audit & assurance; Tax; Legal; Financial advisory; Consulting; Outsourcing; Sustainability; Private client services | `M-FM-01` |
| Nexia | Audit; Tax; Advisory; Business Services | `B-NEXIA-01` |

Four observations follow from the pages, and each shapes the department design in §6.

1. **The same offering sits under different lines in different firms.** Forensic work is under
   Assurance at EY (`M-EY-02`), under Risk consulting at KPMG (`M-KPMG-07`), under Risk,
   Regulatory & Forensic at Deloitte (`M-DEL-07`), under Financial advisory at Forvis Mazars
   (`M-FM-05`), and is its own line at PwC (`M-PWC-01`). Internal audit is under Assurance at
   Deloitte (`M-DEL-06`) and under Risk at KPMG, BDO and RSM. A department boundary is therefore a
   design choice, not a fact of the market; §6.0 makes that choice by owner.
2. **Every network sells a recurring-operations line next to its advisory lines**: "Managed
   services" (PwC, KPMG, EY), "Operate" and "Business Process Solutions" (Deloitte), "Business
   Services & Outsourcing" (BDO), "Outsourcing" (Forvis Mazars, RSM, Moore Global), "Business
   Services" (Nexia), "Business solutions" (PKF).
3. **Networks state that the network itself serves no client.** PKF: "PKF International Limited
   coordinates activities of PKF Global but provides no services to clients" (`B-PKF-01`).
   Andersen: "Andersen Global does not provide any services" (`B-ANDERSEN-01`). The licensed
   entity is always local, and in Japan and China each line is a separate legal entity
   (`B-TAIYO-02`, `B-SHINEWING-03`).
4. **Specialist firms state what they are not.** FTI Consulting: "is a consulting firm and is not
   a certified public accounting firm or a law firm" (`A-FTI-01`). Oliver Wyman's actuarial
   practice works "Without audit responsibilities" (`A-OW-02`). Andersen is "unaffiliated with any
   financial institution or audit practice" (`B-ANDERSEN-01`). The firms themselves publish their
   boundaries; §8 does the same for Emberdoor.

Regional catalogues add offerings that no global page lists: Goods and Services Tax compliance
and annual returns in India (`B-GTBHARAT-02`, `B-DHRUVA-02`, `B-BDOIN-02`), "Zakat and Tax
Services" in the Middle East (`B-TAG-02`, `B-TAG-03`), internal-control build support including
J-SOX in Japan (`B-TAIYO-03`; Protiviti also lists "J-SOX", `A-PROT-03`), "Tax and BAS Agent
Services" in Australia (`B-PITCHER-02`), a "Production Linked Incentive Scheme" line in India
(`B-GTBHARAT-01`) and regulator empanelments published as credentials (`B-NANGIA-01`). They are
normalised as row FIN-C13 and are the reason for `REQ-CONS-FIN-009`.

### 3.2 Offerings, normalised (78 rows)

One row per distinct offering. "What the client receives" quotes or paraphrases the published
page and names nothing the page does not name. A firm is listed when the offering appears on a
page retrieved today, with the source identifier.

#### 3.2.1 Audit and assurance (8 offerings)

| Row | Offering (normalised) | What the client receives, as the firms publish it | Firms offering it, with source ids |
|---|---|---|---|
| FIN-A01 | Financial statement audit (statutory, external, listed-company and local statutory audits) | An audit opinion on the financial statements (Deloitte: "to attest or to express an opinion as to whether the financial statements give a true and fair view") | PwC `M-PWC-01`,`M-PWC-15`; Deloitte `M-DEL-02`; EY `M-EY-02`,`M-EY-12`; KPMG `M-KPMG-01`,`M-KPMG-02`; BDO `M-BDO-02`; Grant Thornton `M-GT-02`; RSM `M-RSM-02`,`M-RSM-06`; Baker Tilly `M-BT-09`; Forvis Mazars `M-FM-02`; Nexia `B-NEXIA-01`; Grant Thornton Japan `B-TAIYO-02`; TAG-Audit `B-TAG-02`; SNG Grant Thornton `B-SNG-02`; Pitcher Partners `B-PITCHER-02` |
| FIN-A02 | Financial statement review and compilation engagements | A review or compilation report under the related-services standards | Grant Thornton `M-GT-02`; RSM `M-RSM-07` |
| FIN-A03 | Controls reports on service organisations (SOC 1, SOC 2, ISAE 3402; third-party attestation) | An attestation report on controls at a service organisation | Grant Thornton `M-GT-02`; RSM `M-RSM-07`; Forvis Mazars `M-FM-07`; BDO `M-BDO-09`; Deloitte `M-DEL-06`; EY `M-EY-02` |
| FIN-A04 | Sustainability and non-financial assurance (climate, ESG disclosures, third-party verification) | An assurance report on sustainability or other non-financial information | PwC `M-PWC-01`; Deloitte `M-DEL-06`; EY `M-EY-02`,`M-EY-17`; KPMG `M-KPMG-11`; Forvis Mazars `M-FM-01`,`M-FM-07`; RSM `M-RSM-01`; Baker Tilly `M-BT-09`; Nexia `B-NEXIA-01`; Pitcher Partners `B-PITCHER-02` |
| FIN-A05 | Internal audit (outsourcing, co-sourcing, strategic sourcing, quality assessment of an internal audit function) | An internal audit plan, internal audit reports, a quality assessment against the IIA standards (Deloitte M-DEL-06; PwC M-PWC-08) | PwC `M-PWC-08`; Deloitte `M-DEL-06`; KPMG `M-KPMG-12`; BDO `M-BDO-09`; RSM `M-RSM-09`; Baker Tilly `M-BT-06`; Forvis Mazars `M-FM-08`; Protiviti `A-PROT-02`; TAG-Audit `B-TAG-02`; SNG Grant Thornton `B-SNG-02`,`B-SNG-04`; Pitcher Partners `B-PITCHER-02` |
| FIN-A06 | Other assurance and independent assurance reviews (review engagements, assurance engagements other than audits, related services) | An assurance or factual-findings report under ISRE, ISAE or ISRS (RSM M-RSM-07) | RSM `M-RSM-07`; Forvis Mazars `M-FM-07`; TAG-Audit `B-TAG-02` |
| FIN-A07 | Accounting advisory, IFRS and corporate reporting (conversions, technical guidance, helpdesk) | Technical accounting advice, a conversion plan, reporting guidance | PwC `M-PWC-01`,`M-PWC-09`; Deloitte `M-DEL-06`; EY `M-EY-10`; KPMG `M-KPMG-02`; BDO `M-BDO-02`; Grant Thornton `M-GT-02`; RSM `M-RSM-02`; Baker Tilly `M-BT-06`; Forvis Mazars `M-FM-02`; PKF `B-PKF-02`; Grant Thornton Bharat `B-GTBHARAT-01`; Grant Thornton Japan `B-TAIYO-02` |
| FIN-A08 | Capital markets and IPO readiness | IPO readiness support, offering-related reporting | PwC `M-PWC-01`,`M-PWC-02`; BDO `M-BDO-07`; Forvis Mazars `M-FM-05`; Grant Thornton Bharat `B-GTBHARAT-01`; Nangia `B-NANGIA-01`; Grant Thornton Japan `B-TAIYO-02`; Pitcher Partners `B-PITCHER-02` |

#### 3.2.2 Accounting operations and finance (8 offerings)

| Row | Offering (normalised) | What the client receives, as the firms publish it | Firms offering it, with source ids |
|---|---|---|---|
| FIN-B01 | Outsourced accounting and bookkeeping | Books kept, periodic accounts (RSM: "Bookkeeping") | BDO `M-BDO-05`; Deloitte `M-DEL-10`; RSM `M-RSM-12`; Forvis Mazars `M-FM-06`; Grant Thornton `M-GT-09`; KPMG `M-KPMG-18`; Nexia `B-NEXIA-01`; PKF `B-PKF-02`; TAG-Audit `B-TAG-02`; Andersen `B-ANDERSEN-01`; Grant Thornton Japan `B-TAIYO-02`; BDO India `B-BDOIN-01` |
| FIN-B02 | Budgets, management accounts, periodic financial analysis, FP&A | Budgets, management accounts and periodic financial analyses (RSM M-RSM-12) | RSM `M-RSM-12`; Deloitte `M-DEL-09`,`M-DEL-10`; Andersen `B-ANDERSEN-01`; PKF `B-PKF-02` |
| FIN-B03 | Statutory financial reporting and global compliance and reporting | Local statutory financial statements, local filings through one point of contact (Grant Thornton M-GT-09) | Grant Thornton `M-GT-09`; Forvis Mazars `M-FM-10`; KPMG `M-KPMG-18`; BDO `M-BDO-05`; Deloitte `M-DEL-10`; Moore Global `B-MOORE-01`; Nexia `B-NEXIA-01`; PKF `B-PKF-02` |
| FIN-B04 | Payroll services | Payroll administration and payroll compliance | BDO `M-BDO-05`; RSM `M-RSM-12`; Forvis Mazars `M-FM-06`,`M-FM-10`; Deloitte `M-DEL-10`; Grant Thornton `M-GT-09`; KPMG `M-KPMG-18`; Nexia `B-NEXIA-01`; PKF `B-PKF-02`; Moore Global `B-MOORE-01`; BDO India `B-BDOIN-01` |
| FIN-B05 | Finance function transformation (operating model, controllership, global business services, finance technology) | A target operating model, close and reporting redesign, finance technology delivery | PwC `M-PWC-01`; Deloitte `M-DEL-09`; KPMG `M-KPMG-07`; BDO `M-BDO-05`; EY `M-EY-02` |
| FIN-B06 | Treasury and cash management | Treasury transformation, cash management solutions (Deloitte M-DEL-09; RSM M-RSM-10) | Deloitte `M-DEL-09`; RSM `M-RSM-10`; Andersen `B-ANDERSEN-01`; Oliver Wyman `A-OW-03` |
| FIN-B07 | Accounting systems design and accounting manuals | An accounting system design, an accounting manual (RSM M-RSM-12) | RSM `M-RSM-12` |
| FIN-B08 | Secondment and temporary accounting staff | People placed in the client's finance team | Forvis Mazars `M-FM-06`; RSM `M-RSM-12`; Moore Global `B-MOORE-01`; Andersen `B-ANDERSEN-01` |

#### 3.2.3 Tax (13 offerings)

| Row | Offering (normalised) | What the client receives, as the firms publish it | Firms offering it, with source ids |
|---|---|---|---|
| FIN-C01 | Corporate and business tax compliance and planning | Tax returns prepared and filed, planning advice (EY: "prepare, manage and execute on tax filings") | Deloitte `M-DEL-03`; EY `M-EY-03`,`M-EY-13`; KPMG `M-KPMG-18`; BDO `M-BDO-03`; Grant Thornton `M-GT-03`; RSM `M-RSM-01`; Baker Tilly `M-BT-03`; Forvis Mazars `M-FM-03`; PwC `M-PWC-03`; Andersen `B-ANDERSEN-01`; Nexia `B-NEXIA-01`; Dhruva `B-DHRUVA-01`; Nangia `B-NANGIA-02`; TAG-Audit `B-TAG-03`; SNG Grant Thornton `B-SNG-02`; Pitcher Partners `B-PITCHER-02` |
| FIN-C02 | Indirect tax: VAT, GST, sales tax, trade and customs | Indirect tax compliance, technical guidance, process and technology support | Deloitte `M-DEL-03`; KPMG `M-KPMG-03`; BDO `M-BDO-03`; Grant Thornton `M-GT-03`; RSM `M-RSM-01`; Baker Tilly `M-BT-03`; Forvis Mazars `M-FM-03`; PwC `M-PWC-01`; Andersen `B-ANDERSEN-02`; Nexia `B-NEXIA-01`; Moore Global `B-MOORE-01`; Grant Thornton Bharat `B-GTBHARAT-02`; Dhruva `B-DHRUVA-02`; BDO India `B-BDOIN-02`; TAG-Audit `B-TAG-02`; SNG Grant Thornton `B-SNG-02`; Kroll `A-KROLL-01` |
| FIN-C03 | International tax (inbound and outbound structuring, global minimum tax) | Structuring advice, impact calculations | Deloitte `M-DEL-03`; KPMG `M-KPMG-03`; BDO `M-BDO-03`; Grant Thornton `M-GT-03`; RSM `M-RSM-01`; Baker Tilly `M-BT-03`; Forvis Mazars `M-FM-03`; PwC `M-PWC-01`,`M-PWC-03`; EY `M-EY-03`; Andersen `B-ANDERSEN-01`; SNG Grant Thornton `B-SNG-02`; Pitcher Partners `B-PITCHER-02`; BDO India `B-BDOIN-01` |
| FIN-C04 | Transfer pricing | Transfer pricing policies, documentation, advance agreements with authorities | Deloitte `M-DEL-03`; KPMG `M-KPMG-03`; BDO `M-BDO-03`; Grant Thornton `M-GT-03`; RSM `M-RSM-01`; Baker Tilly `M-BT-03`; Forvis Mazars `M-FM-03`; PwC `M-PWC-01`; Andersen `B-ANDERSEN-02`; Nexia `B-NEXIA-01`; Grant Thornton Bharat `B-GTBHARAT-01`; Nangia `B-NANGIA-02`; Kroll `A-KROLL-01`; Pitcher Partners `B-PITCHER-02`; SNG Grant Thornton `B-SNG-02` |
| FIN-C05 | M&A and transaction tax | Tax due diligence, deal structuring advice | Deloitte `M-DEL-03`; KPMG `M-KPMG-03`; BDO `M-BDO-03`; RSM `M-RSM-01`; Forvis Mazars `M-FM-03`; EY `M-EY-01`; Grant Thornton `M-GT-10`; PwC `M-PWC-01`; Dhruva `B-DHRUVA-01`; Grant Thornton Bharat `B-GTBHARAT-01` |
| FIN-C06 | Tax controversy, disputes and governance | A defence file, audit management, dispute resolution including mutual agreement procedures (PwC M-PWC-13; Forvis Mazars M-FM-12) | PwC `M-PWC-13`; EY `M-EY-18`; KPMG `M-KPMG-03`; Forvis Mazars `M-FM-12`; Andersen `B-ANDERSEN-01`; Dhruva `B-DHRUVA-01`; SNG Grant Thornton `B-SNG-02`; TAG-Audit `B-TAG-03`; BDO India `B-BDOIN-02`; Pitcher Partners `B-PITCHER-02` |
| FIN-C07 | Tax technology and tax function transformation | Tax technology platforms, data and process redesign | PwC `M-PWC-03`; Deloitte `M-DEL-03`; KPMG `M-KPMG-03`; EY `M-EY-01`; Forvis Mazars `M-FM-03` |
| FIN-C08 | Research and development tax credits and incentives | An R&D claim prepared for the revenue authority, with its supporting documentation (RSM M-RSM-14) | KPMG `M-KPMG-19`; RSM `M-RSM-14`; BDO `M-BDO-03`,`M-BDO-10`; Forvis Mazars `M-FM-11`; Andersen `B-ANDERSEN-01`; Pitcher Partners `B-PITCHER-02` |
| FIN-C09 | Private client and personal tax | Personal tax compliance and planning | BDO `M-BDO-03`; RSM `M-RSM-01`; Baker Tilly `M-BT-03`; Forvis Mazars `M-FM-03`; Grant Thornton `M-GT-03`; EY `M-EY-01`; KPMG `M-KPMG-03`; Andersen `B-ANDERSEN-01`; Nexia `B-NEXIA-01`; Nangia `B-NANGIA-01`; Pitcher Partners `B-PITCHER-02` |
| FIN-C10 | Global employer services, mobility and employment tax | Mobility, reward and employment-tax compliance | Deloitte `M-DEL-14`; BDO `M-BDO-03`; RSM `M-RSM-01`; KPMG `M-KPMG-03`; Forvis Mazars `M-FM-03`; Grant Thornton `M-GT-03`; Baker Tilly `M-BT-03`; PwC `M-PWC-01`; Andersen `B-ANDERSEN-01`; Nexia `B-NEXIA-01`; SNG Grant Thornton `B-SNG-02` |
| FIN-C11 | Tax assurance, tax risk management and tax governance | A tax control framework, risk-based prevention of disputes | BDO `M-BDO-03`; Forvis Mazars `M-FM-12`; PwC `M-PWC-13` |
| FIN-C12 | Tax accounting and tax provision | Provision calculations for the financial statements | EY `M-EY-03`; KPMG `M-KPMG-18`; Forvis Mazars `M-FM-10` |
| FIN-C13 | Jurisdiction-specific levies and filings outside the first-wave packs (GST in India, Zakat, Australian agent services) | Registrations, periodic and annual returns, refunds, assessments (Dhruva: "Filing of annual return GSTR-9 and 9C"; TAG-Audit: "preparation and submission of tax and zakat returns") | Grant Thornton Bharat `B-GTBHARAT-02`; Dhruva `B-DHRUVA-02`; BDO India `B-BDOIN-02`; TAG-Audit `B-TAG-03`; Pitcher Partners `B-PITCHER-02` |

#### 3.2.4 Legal services (10 offerings)

| Row | Offering (normalised) | What the client receives, as the firms publish it | Firms offering it, with source ids |
|---|---|---|---|
| FIN-D01 | Contracts and commercial law | Contract drafting, negotiation support, contract lifecycle management | Deloitte `M-DEL-04`; Baker Tilly `M-BT-01`; Forvis Mazars `M-FM-04` |
| FIN-D02 | Corporate law, M&A law and reorganisations | Legal due diligence, transaction documents, reorganisation steps | Deloitte `M-DEL-04`; EY `M-EY-04`; PwC `M-PWC-01`; Baker Tilly `M-BT-01`; Forvis Mazars `M-FM-04`; Andersen `B-ANDERSEN-02` |
| FIN-D03 | Employment and people law | Employment law advice in restructurings, transfers and day-to-day matters | Deloitte `M-DEL-04`; EY `M-EY-04`; PwC `M-PWC-01`; Baker Tilly `M-BT-01`; Forvis Mazars `M-FM-04`; Andersen `B-ANDERSEN-02` |
| FIN-D04 | Data protection, privacy, intellectual property and technology law | Privacy gap analysis, records of processing, impact assessments, IP agreements and filings (Baker Tilly M-BT-07) | Deloitte `M-DEL-04`; EY `M-EY-04`; Baker Tilly `M-BT-07`; Andersen `B-ANDERSEN-02` |
| FIN-D05 | Entity governance, corporate secretarial and legal compliance of subsidiaries | Entity records, minutes, annual returns, yearly legal-requirement follow-up (Forvis Mazars M-FM-13; RSM M-RSM-12) | PwC `M-PWC-14`; Forvis Mazars `M-FM-04`,`M-FM-13`; BDO `M-BDO-05`; RSM `M-RSM-12`; Nexia `B-NEXIA-01`; PKF `B-PKF-02`; Moore Global `B-MOORE-01`; Grant Thornton Bharat `B-GTBHARAT-03`; BDO India `B-BDOIN-01` |
| FIN-D06 | Legal function transformation, legal managed services and legal technology | Operating-model and technology change for a legal department | Deloitte `M-DEL-04`; EY `M-EY-04`,`M-EY-19`; PwC `M-PWC-01`,`M-PWC-04` |
| FIN-D07 | Litigation and dispute resolution | Representation in disputes | Baker Tilly `M-BT-01`; Forvis Mazars `M-FM-04`; Andersen `B-ANDERSEN-02` |
| FIN-D08 | Legal and regulatory advisory, including sustainability law | Advice on the regulatory landscape | Deloitte `M-DEL-04`; PwC `M-PWC-01`; EY `M-EY-01` |
| FIN-D09 | Real estate law | Property transactions and advice | Baker Tilly `M-BT-01` |
| FIN-D10 | Director appointments, non-executive directorships and fiduciary services | A person holding an office for the client (PKF: "Director appointments"; RSM: "Non-executive directorships") | PKF `B-PKF-02`; RSM `M-RSM-12` |

#### 3.2.5 Risk advisory (12 offerings)

| Row | Offering (normalised) | What the client receives, as the firms publish it | Firms offering it, with source ids |
|---|---|---|---|
| FIN-E01 | Enterprise risk management | A risk framework, risk assessments, risk reporting | KPMG `M-KPMG-12`; RSM `M-RSM-05`; Forvis Mazars `M-FM-08`; Baker Tilly `M-BT-06`; Deloitte `M-DEL-07`; PwC `M-PWC-07`; EY `M-EY-11`; BDO `M-BDO-09`; Grant Thornton `M-GT-05`; Aon `A-AON-04`; Marsh `A-MARSH-02`; Oliver Wyman `A-OW-03`; Nexia `B-NEXIA-01`; PKF `B-PKF-01`; Moore Global `B-MOORE-01`; SNG Grant Thornton `B-SNG-02` |
| FIN-E02 | Internal control design and testing, SOX attestation support | A control framework, control testing results | Forvis Mazars `M-FM-08`; PwC `M-PWC-07`; BDO `M-BDO-09`; RSM `M-RSM-09`; Deloitte `M-DEL-06`; Protiviti `A-PROT-03`; Grant Thornton Japan `B-TAIYO-03` |
| FIN-E03 | Regulatory compliance and compliance management | A compliance programme, regulatory change assessment | KPMG `M-KPMG-12`,`M-KPMG-14`; RSM `M-RSM-05`; Baker Tilly `M-BT-06`; Forvis Mazars `M-FM-08`; PwC `M-PWC-07`; Deloitte `M-DEL-07`; BDO `M-BDO-09`; Protiviti `A-PROT-05`; Kroll `A-KROLL-01`; FTI Consulting `A-FTI-01`; Dhruva `B-DHRUVA-01`; Nangia `B-NANGIA-01` |
| FIN-E04 | Financial risk: credit, market and liquidity risk, risk and data modelling | Risk models, model validation, regulatory risk reporting | KPMG `M-KPMG-14`; PwC `M-PWC-07`; Deloitte `M-DEL-07` |
| FIN-E05 | Financial crime: anti-money laundering, sanctions, enhanced due diligence | Risk-rating methodology, independent testing, look-back projects, training (RSM M-RSM-08) | RSM `M-RSM-08`; KPMG `M-KPMG-13`; Deloitte `M-DEL-07`; PwC `M-PWC-06`; BDO `M-BDO-08`; Oliver Wyman `A-OW-03` |
| FIN-E06 | Third-party risk and third-party due diligence | Due diligence on counterparties (Forvis Mazars: "who you are doing business with") | Forvis Mazars `M-FM-05`,`M-FM-09`; BDO `M-BDO-08`; Protiviti `A-PROT-04` |
| FIN-E07 | Business continuity, crisis and resilience | A continuity plan, a crisis response plan | Baker Tilly `M-BT-06`; PwC `M-PWC-01`,`M-PWC-07`; Aon `A-AON-04` |
| FIN-E08 | Technology risk, IT audit and information systems assurance | IT audit reports, information-systems controls assurance | KPMG `M-KPMG-07`; RSM `M-RSM-05`,`M-RSM-07`; EY `M-EY-01`; BDO `M-BDO-09`; Forvis Mazars `M-FM-08` |
| FIN-E09 | Contract compliance and major project advisory | Contract compliance reviews | KPMG `M-KPMG-12` |
| FIN-E10 | Sustainability, climate and ESG risk advisory | ESG strategy, climate risk assessment, reporting readiness | PwC `M-PWC-07`; KPMG `M-KPMG-12`; Baker Tilly `M-BT-06`; Forvis Mazars `M-FM-01`; RSM `M-RSM-01`; Grant Thornton `M-GT-04`; BDO `M-BDO-09`; Aon `A-AON-04`; Oliver Wyman `A-OW-03`; PKF `B-PKF-01`; Nexia `B-NEXIA-01` |
| FIN-E11 | Governance: board and audit committee | Governance protocols, board support | Baker Tilly `M-BT-06`; Forvis Mazars `M-FM-08`,`M-FM-13` |
| FIN-E12 | Insurance broking, risk transfer, captives and claims advocacy | Insurance placed, captive solutions, claims advocacy (Marsh: "consulting, brokerage, and claims advocacy services") | Marsh `A-MARSH-02`; Aon `A-AON-03` |

#### 3.2.6 Deals and transactions (16 offerings)

| Row | Offering (normalised) | What the client receives, as the firms publish it | Firms offering it, with source ids |
|---|---|---|---|
| FIN-F01 | M&A lead advisory and corporate finance | Deal origination, structuring, negotiation and execution | PwC `M-PWC-05`; KPMG `M-KPMG-08`; Deloitte `M-DEL-08`; EY `M-EY-05`; Baker Tilly `M-BT-05`; Forvis Mazars `M-FM-05`; Grant Thornton `M-GT-04`; BDO `M-BDO-07`; Kroll `A-KROLL-01`; Andersen `B-ANDERSEN-01`; Nexia `B-NEXIA-01`; Moore Global `B-MOORE-01`; PKF `B-PKF-01`; SNG Grant Thornton `B-SNG-04` |
| FIN-F02 | Financial due diligence (buy side), including working capital and completion mechanisms | A due diligence report: quality of earnings, quality of assets, working capital and net debt, debt-like items, unrecorded liabilities (RSM M-RSM-11) | EY `M-EY-16`; Grant Thornton `M-GT-10`; RSM `M-RSM-11`; Baker Tilly `M-BT-05`; KPMG `M-KPMG-17`; Forvis Mazars `M-FM-05`; BDO `M-BDO-07`; Andersen `B-ANDERSEN-01`; Grant Thornton Bharat `B-GTBHARAT-01`; SNG Grant Thornton `B-SNG-04`; TAG-Audit `B-TAG-02`; BDO India `B-BDOIN-01`; Pitcher Partners `B-PITCHER-02`; Protiviti `A-PROT-06`; Nexia `B-NEXIA-01` |
| FIN-F03 | Vendor due diligence, vendor assist and exit readiness | A vendor due diligence report for the purchaser and funders (Grant Thornton M-GT-10) | Grant Thornton `M-GT-10`; RSM `M-RSM-11` |
| FIN-F04 | Commercial, operational, IT, cyber, AI, human resources and ESG due diligence | Diligence reports by workstream (EY M-EY-16) | EY `M-EY-16`; Grant Thornton `M-GT-10`; RSM `M-RSM-11`,`M-RSM-01`; Baker Tilly `M-BT-05`; BDO `M-BDO-07` |
| FIN-F05 | Valuation (transactions, financial reporting, tax, share schemes, disputes) | A valuation report or opinion (KPMG: "independent valuation opinions") | KPMG `M-KPMG-15`; Grant Thornton `M-GT-08`; EY `M-EY-14`; Forvis Mazars `M-FM-05`; Baker Tilly `M-BT-05`; BDO `M-BDO-07`; Kroll `A-KROLL-01`; FTI Consulting `A-FTI-03`; Andersen `B-ANDERSEN-01`; Nexia `B-NEXIA-01`; TAG-Audit `B-TAG-02`; SNG Grant Thornton `B-SNG-04`; Grant Thornton Bharat `B-GTBHARAT-01`; Nangia `B-NANGIA-01`; Pitcher Partners `B-PITCHER-02` |
| FIN-F06 | Fairness opinions and independent board advice | An independent fairness opinion to a board (EY M-EY-14) | EY `M-EY-05`,`M-EY-14`; KPMG `M-KPMG-15`; Kroll `A-KROLL-01`; FTI Consulting `A-FTI-03` |
| FIN-F07 | Financial and business modelling | A financial model, a business plan model | Grant Thornton `M-GT-10`; EY `M-EY-14`; BDO `M-BDO-07`; SNG Grant Thornton `B-SNG-04`; Pitcher Partners `B-PITCHER-02` |
| FIN-F08 | Separation, integration and carve-out | Separation and integration plans | Grant Thornton `M-GT-10`; EY `M-EY-01`; Forvis Mazars `M-FM-05`; PwC `M-PWC-05`; Deloitte `M-DEL-08` |
| FIN-F09 | Restructuring, turnaround and performance improvement | A turnaround strategy, cash management, creditor negotiation, viability reports (RSM M-RSM-10) | KPMG `M-KPMG-16`; Grant Thornton `M-GT-07`; RSM `M-RSM-10`; EY `M-EY-15`; Deloitte `M-DEL-08`; PwC `M-PWC-05`; Baker Tilly `M-BT-05`,`M-BT-08`; Forvis Mazars `M-FM-09`; BDO `M-BDO-07`; FTI Consulting `A-FTI-02`; Oliver Wyman `A-OW-03`; Kroll `A-KROLL-01`; Nexia `B-NEXIA-01`; BDO India `B-BDOIN-01`; Grant Thornton Japan `B-TAIYO-03` |
| FIN-F10 | Formal insolvency appointments and procedures | An office-holder acting in a formal insolvency (RSM: "Formal insolvency and bankruptcy") | Grant Thornton `M-GT-07`; RSM `M-RSM-10`; Baker Tilly `M-BT-05`; KPMG `M-KPMG-16`; Forvis Mazars `M-FM-09`; Nexia `B-NEXIA-01`; TAG-Audit `B-TAG-02`; SNG Grant Thornton `B-SNG-04`; Pitcher Partners `B-PITCHER-02`; Kroll `A-KROLL-01` |
| FIN-F11 | Debt advisory, fundraising and financing | Funding options, lender or investor process support | Grant Thornton `M-GT-07`; RSM `M-RSM-10`; Forvis Mazars `M-FM-05`; BDO `M-BDO-07`; FTI Consulting `A-FTI-02` |
| FIN-F12 | Independent business reviews and viability reports | An independent review of a business for its lenders or stakeholders | RSM `M-RSM-10`; Forvis Mazars `M-FM-05`,`M-FM-09`; KPMG `M-KPMG-15` |
| FIN-F13 | Asset tracing and recovery | Recovered assets | Grant Thornton `M-GT-07`; RSM `M-RSM-10`; Baker Tilly `M-BT-08` |
| FIN-F14 | Sale and purchase agreement advice, completion accounts and locked box | Advice on deal mechanisms, a completion accounts review (RSM M-RSM-11) | RSM `M-RSM-11` |
| FIN-F15 | Infrastructure, real estate and project finance advisory | Project finance and real estate advice | Deloitte `M-DEL-08`; EY `M-EY-01`; Forvis Mazars `M-FM-05`; Baker Tilly `M-BT-05` |
| FIN-F16 | Agency, trustee, issuer, restructuring-administration and settlement-administration services | Administration of claims, notices and distributions for a transaction or proceeding | Kroll `A-KROLL-01` |

#### 3.2.7 Forensic and investigations (6 offerings)

| Row | Offering (normalised) | What the client receives, as the firms publish it | Firms offering it, with source ids |
|---|---|---|---|
| FIN-G01 | Fraud, corruption, financial-reporting and regulatory investigations | Investigation findings for management, counsel or a regulator | Grant Thornton `M-GT-06`; KPMG `M-KPMG-13`; PwC `M-PWC-06`; EY `M-EY-07`; RSM `M-RSM-05`,`M-RSM-07`; Forvis Mazars `M-FM-09`; Deloitte `M-DEL-07`; BDO `M-BDO-08`; FTI Consulting `A-FTI-01`; Kroll `A-KROLL-01`; PKF `B-PKF-01`; Moore Global `B-MOORE-01`; Grant Thornton Bharat `B-GTBHARAT-01`; Nangia `B-NANGIA-01`; SNG Grant Thornton `B-SNG-02`; Grant Thornton Japan `B-TAIYO-03` |
| FIN-G02 | Digital forensics, forensic technology and discovery | Preserved and analysed digital evidence | Grant Thornton `M-GT-06`; KPMG `M-KPMG-13`; PwC `M-PWC-06`; BDO `M-BDO-08`; FTI Consulting `A-FTI-01`; Grant Thornton Bharat `B-GTBHARAT-01` |
| FIN-G03 | Dispute advisory, expert witness and damages quantification | Expert evidence before a court or tribunal (KPMG M-KPMG-15) | Grant Thornton `M-GT-06`,`M-GT-08`; KPMG `M-KPMG-13`,`M-KPMG-15`; RSM `M-RSM-10`; Forvis Mazars `M-FM-09`; PwC `M-PWC-06`; BDO `M-BDO-08`; FTI Consulting `A-FTI-01`,`A-FTI-03`; Kroll `A-KROLL-01`; Moore Global `B-MOORE-01`; Andersen `B-ANDERSEN-01`; Oliver Wyman `A-OW-02` |
| FIN-G04 | Ethics and compliance programmes, anti-bribery and corruption, monitorships | A compliance programme design, programme assessments | KPMG `M-KPMG-13`; PwC `M-PWC-06`; EY `M-EY-07`; Forvis Mazars `M-FM-07`; BDO `M-BDO-08` |
| FIN-G05 | Fraud risk management and prevention | A fraud risk assessment, preventive controls | RSM `M-RSM-05`; PwC `M-PWC-06`; BDO `M-BDO-08` |
| FIN-G06 | Insurance claims and forensic accounting for claims | Claim quantification | Grant Thornton `M-GT-06`; Aon `A-AON-04`; Marsh `A-MARSH-02` |

#### 3.2.8 Actuarial (2 offerings)

| Row | Offering (normalised) | What the client receives, as the firms publish it | Firms offering it, with source ids |
|---|---|---|---|
| FIN-H01 | Actuarial services for insurers and corporates (reserving, pricing, capital modelling, model review, actuarial support to audits) | Actuarial analysis and advice; Oliver Wyman lists "reserving, pricing, capital modeling, reinsurance, captives, transactions, and expert testimony" | PwC `M-PWC-02`; KPMG `M-KPMG-14`; Oliver Wyman `A-OW-02`; Aon `A-AON-04`; Milliman `A-MILL-05`; SNG Grant Thornton `B-SNG-04` |
| FIN-H02 | Pensions: scheme solvency, covenant strength, retirement benefits | Pension scheme advice | PwC `M-PWC-01`; Grant Thornton `M-GT-07`; RSM `M-RSM-10`; Aon `A-AON-02`; Mercer `A-MERCER-02`,`A-MERCER-03` |

#### 3.2.9 Grants and public funding (1 offerings)

| Row | Offering (normalised) | What the client receives, as the firms publish it | Firms offering it, with source ids |
|---|---|---|---|
| FIN-I01 | Grants, credits and incentives: identification, application and follow-up | Applications, project descriptions and financial data summaries drafted; follow-up with authorities (Forvis Mazars M-FM-11) | Forvis Mazars `M-FM-11`; KPMG `M-KPMG-19`; RSM `M-RSM-14`; BDO `M-BDO-10`; Andersen `B-ANDERSEN-02`; Grant Thornton Bharat `B-GTBHARAT-01`; Dhruva `B-DHRUVA-01`; BDO India `B-BDOIN-01` |

#### 3.2.10 Managed compliance services (2 offerings)

| Row | Offering (normalised) | What the client receives, as the firms publish it | Firms offering it, with source ids |
|---|---|---|---|
| FIN-J01 | Managed services for risk, regulatory, finance, tax and legal operations | A recurring operation run by the firm (PwC: "We manage risk and regulatory operations end to end") | PwC `M-PWC-07`,`M-PWC-11`; KPMG `M-KPMG-20`; EY `M-EY-08`,`M-EY-19`; Deloitte `M-DEL-10`; BDO India `B-BDOIN-01`; Grant Thornton Bharat `B-GTBHARAT-03`; Nangia `B-NANGIA-01` |
| FIN-J02 | ESG outsourcing and sustainability managed services | An outsourced sustainability reporting operation | RSM `M-RSM-01`; KPMG `M-KPMG-07` |
### 3.3 Who does the work: roles and seniority

**Career levels as each firm publishes them.** No two published ladders are identical, and three
firms publish none on the pages read.

| Firm (entity whose page was read) | Levels, in the page's own order | Source |
|---|---|---|
| PwC UK | Associate, Senior Associate, Manager, Senior Manager, Director (the page calls them grades; Partner appears only as a recruitment link) | `C-CAR-PWC-01` |
| KPMG Poland, audit | Intern; Associate (I, II, III); Senior Associate (I, II, III); Assistant Manager; Manager (I, II, III); Senior Manager (I, II, III); Director; Partner | `C-CAR-KPMG-01` |
| KPMG US | Managing Director; Principal ("equity owners"); Partner ("equity owners and licensed CPAs") | `C-CAR-KPMG-02` |
| EY Switzerland | Trainee, Assistant, Consultant or Associate; Senior; Manager; Senior Manager; Director; Associate Partner; Partner ("co-owner") | `C-CAR-EY-01` |
| Deloitte Australia | Analyst / Consultant; Senior Analyst / Consultant; Manager; Senior Manager; Director / Managing Director; Partner | `C-CAR-DEL-01` |
| Grant Thornton UK | no ladder; the vacancy filter lists Assistant Manager, Associate Director, Director, Executive and others | `C-CAR-GT-01` |
| Dhruva Advisors | Partners, Senior Advisors, Associate Partners, Principals | `B-DHRUVA-03` |
| FTI Consulting, Protiviti, Milliman | titles seen on service pages only: Senior Managing Director, Managing Director, Principal | `A-FTI-03`, `A-PROT-03`, `A-MILL-02` |
| RSM US, Oliver Wyman, BDO | no ladder on the pages read | `C-CAR-RSM-01`, `A-OW-04` |

**Roles that carry a professional responsibility.** These are the roles a department design must
never imitate, because each is tied to a licence or to independence:

| Role, as worded in the source | What the source says | Source |
|---|---|---|
| Engagement partner | "the partner (or for some engagements, managing director) responsible for the overall quality of each audit engagement" | `C-DEL-03` |
| Engagement quality reviewer | "is independent of the engagement team and objectively evaluates the significant judgments made by the engagement team and the conclusions reached" | `C-EY-01` |
| Quality Review Partner | assigned to "audits of high profile clients, public interest entities and engagements identified as high risk" | `C-PWC-01` |
| Lead audit partner, key audit partners | subject to rotation; the firm's own description of the applicable rule is in the source and is not restated here | `C-EY-01` |
| Partner (US firm) | "equity owners and licensed CPAs" | `C-CAR-KPMG-02` |
| Licensed insolvency practitioner | "Only a licensed Insolvency Practitioner can be appointed as:", followed by a list that begins "trustee in bankruptcy or, in Scotland, sequestration" (UK register page) | `C-UK-01` |
| Credentialed actuary | "300+ credentialed actuaries" | `A-OW-02` |
| Company secretary, law graduate, chartered accountant | the professions staffing a secretarial team in India | `B-GTBHARAT-03` |
| Chief audit executive | works "closely with the board to establish the internal audit function, position it independently, and oversee its performance" | `C-IIA-01` |

The design consequence: the pyramid of a firm (many preparers, fewer reviewers, one signatory
who holds the licence) maps to Emberdoor as **preparer agent, independent reviewer agent, and a
human professional who is outside Emberdoor**. `REQ-CONS-FIN-004` and `REQ-CONS-FIN-007` encode it.

### 3.4 Engagement steps and client inputs, as published

Firm service pages are written to sell, and most do not publish steps. The steps below are every
sequence found on the pages retrieved; no other page read lists steps, and no page read lists the
inputs a client must supply except the one noted.

| Offering | Steps, in the page's order | Source |
|---|---|---|
| SOX compliance (FIN-E02) | Risk Assessment, Scoping & Project Management; Walkthrough & Control Design Assessment; Testing of Operating Effectiveness; Aggregation & Evaluation of Deficiencies; Monitoring and Validation of Remediation Activities; Reporting of Results to Management; External Auditor Liaison | `A-PROT-03` |
| Tax controversy (FIN-C06) | Pre-audit prevention; Audit management; Post-audit settlement and resolution | `M-PWC-13` |
| Forensics (FIN-G01) | Prepare; Respond; Emerge stronger | `M-PWC-06` |
| Internal audit (FIN-A05) | plan engagements; conduct the engagement work to develop findings and conclusions; work with management on recommendations or action plans (the standards body's description of the cycle) | `C-IIA-01` |
| Financial statement audit (FIN-A01) | a "top-down, risk-based audit starts with obtaining an understanding of the entity and its environment, including its system of internal control" | `C-PWC-01` |
| Financial due diligence (FIN-F02) | agree a formal feedback plan; consistent scoping across jurisdictions; a common methodology; "clear and concise reports" | `M-RSM-11` |
| Grants and incentives (FIN-I01) | claim planning; drafting applications, project descriptions and financial data summaries; follow-up with local authorities | `M-FM-11` |
| Restructuring (FIN-F09) | turnaround (value creation); restructuring (value stabilisation); insolvency (value preservation) | `M-KPMG-16` |

**Client inputs.** The only published list of inputs found is RSM's list of documentation that
supports an R&D claim: project planning documents, records of resources allocated, design of
experiments, project records, notebooks, "Design, system architecture and source code", records
of trial runs, progress reports and minutes, test protocols and test data, photographs and
samples (`M-RSM-14`). It matters for this project: most of that list already lives in a software
repository.

**Financial due diligence content.** RSM publishes the checklist headings: quality of earnings,
quality of assets, working capital and net debt, debt-like items, unrecorded liabilities
(`M-RSM-11`). EY lists the workstreams: financial, tax, commercial, operational, human resources,
AI, IT, product and technology, sustainability, cyber (`M-EY-16`).

### 3.5 Quality and risk controls the firms say they apply

Read from the transparency reports of one member firm per network and from the networks' pages.
A named system is quoted as the firm names it; the document does not claim the control operates
as described.

| Control | PwC (Greek member firm, `C-PWC-01`) | EY (US firm, `C-EY-01`) | Others |
|---|---|---|---|
| Client and engagement acceptance and continuance | a network decision-support system named "Acceptance", weighing "whether the risks related to an existing client or a potential client are manageable" | "The EY global policy on client and engagement acceptance and continuance" | — |
| Independence | Central Entity Service; Independence Checkpoint (pre-clearance of personal securities); Authorisation for Services; Joint Business Relationships | dedicated "Professional Practice and Independence" resources | BDO: "Ethical standards", "Independent reviews" (`M-BDO-02`) |
| Rotation | "A rotation tracking system" covering lead engagement partners, key audit partners and quality reviewers | rotation of the lead audit partner and the engagement quality reviewer, as the firm describes the applicable rule | — |
| Engagement quality review | Quality Review Partners | "eligibility criteria for engagement quality reviewers" | Deloitte US: EQR (`C-DEL-03`); KPMG International: EQC reviewers (`C-KPMG-02`) |
| Consultation | "the circumstances under which consultation on accounting, auditing and risk management matters is mandatory" | "a culture of consultation on difficult or contentious matters" | — |
| Methodology and platform | "the PwC Audit"; Aura; Maestro (`M-PWC-15`) | EY Global Audit Methodology; EY Canvas | BDO: "Global methodology" (`M-BDO-02`); Grant Thornton: "A global audit approach" (`M-GT-02`) |
| Monitoring | Engagement Compliance Reviews; Real-Time Assurance while audits are in progress | Audit Quality Review programme; inspectors "independent of the engagements and teams they are inspecting" | — |
| Root-cause analysis | "Root cause analysis informs a Quality Improvement Plan" | "Identified deficiencies require root cause analysis, an assessment of severity and pervasiveness, and remedial actions" | — |
| Training | — | a stated yearly minimum of continuing professional education hours for audit professionals, with a technical share | BDO: "Continuous training and development programmes" (`M-BDO-02`) |
| Speak-up channel | "a network-wide confidential ethics helpline", open to third parties | "The EY Ethics Hotline" | SNG Grant Thornton: "24-hour Fraud Hotline" (`B-SNG-02`) |
| Limits of tooling | — | "These tools support, but do not replace, the work of EY professionals or their responsibility to exercise judgment" | — |

The standard behind these systems is the IAASB's quality-management family: firms are directed
"to improve the robustness of their monitoring and remediation", by "A risk-based approach
focused on achieving quality objectives" (`C-IAASB-02`). The ethics side is the IESBA Code: five
fundamental principles and "a conceptual framework to help professionals identify, evaluate and
address threats"; the self-review threat "occurs when a professional evaluates or relies on work
previously performed by themselves or their firm" (`C-IESBA-01`).

**What Emberdoor takes from this.** Six of these controls have a mechanical counterpart, and §6.1
turns each into a requirement: acceptance becomes an engagement scope record
(`REQ-CONS-FIN-005`); independence and self-review become a preparer-reviewer separation check
(`REQ-CONS-FIN-007`); engagement quality review becomes the professional-review block of the
work product (`REQ-CONS-FIN-004`); consultation becomes a mandatory question list when a
reserved act is touched (`REQ-CONS-FIN-001`); monitoring becomes the usage and outcome ledger
(`REQ-CONS-FIN-008`); the statement that tools do not replace judgement becomes the claims gate
(`REQ-CONS-FIN-002`).

### 3.6 Neutral structure: the families of professional work

| Family | What the body says | Source | Rows of §3.2 it governs |
|---|---|---|---|
| Audits, reviews, other assurance, related services | The IAASB handbook separates auditing standards, an auditing standard for less complex entities, a sustainability assurance standard, and one volume for assurance engagements, review engagements and related services | `C-IAASB-05` | FIN-A01 to FIN-A06 |
| Agreed-upon procedures | "A broad range of stakeholders, such as regulators, funding bodies and creditors, use agreed-upon procedures reports" | `C-IAASB-03` | FIN-A06, FIN-I01 |
| Sustainability assurance | "designed for use by both professional accountants and non-accountant assurance practitioners" | `C-IAASB-04` | FIN-A04 |
| Internal audit | Five domains: Purpose of Internal Auditing; Ethics and Professionalism; Governing the Internal Audit Function; Managing the Internal Audit Function; Performing Internal Audit Services | `C-IIA-01` | FIN-A05 |
| Service-organisation controls reporting | "a suite of service offerings CPAs may provide" | `C-AICPA-01` | FIN-A03 |
| Internal control and enterprise risk | A framework for objectives "related to operations, reporting, and compliance"; a separate enterprise risk management framework | `C-COSO-01`, `C-COSO-02` | FIN-E01, FIN-E02 |
| Valuation | Seven general standards (framework, scope of work, bases of value, approaches, data and inputs, models, documentation and reporting) and eight asset standards | `C-IVSC-01` | FIN-F05 |
| Transfer pricing | Guidelines built on the arm's length principle, which they call "the international consensus on the valuation of cross‑border transactions between associated enterprises" | `C-OECD-03` | FIN-C04 |
| Financial and sustainability reporting | Two boards under one foundation, one for accounting standards and one for sustainability disclosure standards | `C-IFRS-01` | FIN-A07, FIN-A04 |
| Actuarial practice | "model standards of actuarial practice and, as such, are not binding on any actuary"; they work through national associations | `C-IAA-02` | FIN-H01, FIN-H02 |
| Cross-border insolvency | A model law for States; it does not unify substantive insolvency law | `C-UNCITRAL-01` | FIN-F10 |

Three of these bodies say outright that their text binds only through a national adopter: the
IESBA Code ("The degree and type of enforcement depend on each jurisdiction's legal and
regulatory framework", `C-IESBA-01`), the actuarial standards (`C-IAA-02`) and the insolvency
model law (`C-UNCITRAL-01`). That is the reason every department in §6 refuses to work without a
stated jurisdiction (`REQ-CONS-FIN-005`, `REQ-CONS-FIN-009`).

---

## 4. Mapping to Emberdoor

### 4.1 Rules for the verdicts

**What was read before deciding**, on the worktree at `0c23f71`:

- `ROADMAP.md` §2.3, §2.5, §2.6, §3 (the whole plugin map), §4.11, §4.14.2 to §4.14.4 (the
  integrated management system, evidence by construction, and the register of 41 flows) and §9;
- the full text of milestones M18 to M23, M28 to M30, M32, M33, M39, M43, M56 to M62, M72, M76 and
  M78 to M80;
- for M24 to M27, M31, M34 to M38, M40 to M42, M55, M63 to M65, M71, M73 to M75, M77 and M81: the
  heading and, where a flow row of §4.14.4 names them, that row. Their full text was **not**
  read, and no verdict cites them;
- the description of every shipped agent, the frontmatter and section headings of
  `funding-analyst` and `compliance-engine`, the opening of the `emberdoor-economics`,
  `emberdoor-legal` and `emberdoor-business` READMEs with their "Not for" lists, the skill directories
  of `emberdoor-economics`, `emberdoor-legal`, `emberdoor-business`, `emberdoor-growth` and `emberdoor-pmo`,
  the data-room steps of `prepare-fundraise`, and the header of
  `emberdoor-growth/hooks/guard-claims.mjs`;
- every control identifier of the five pack files under `plugins/emberdoor-legal/packs/` (40, 39,
  16, 26 and 26 controls). No pack holds a control on money laundering, sanctions, whistleblowing,
  bribery, tax or bookkeeping; `north-america.json` holds `na-sox-itgc`, `na-sox-records-retention`
  and `na-glba-safeguards`, `eu.json` holds `eu-dora-third-party`, and `it.json` holds
  `it-digital-preservation`;
- the schema directory: 15 schemas, with no `signal.v1` and no `engagement.v1` yet (M15, M34).

1. **One verdict per offering, and it judges the client-side counterpart.** A firm sells a
   professional act; a person running a project is on the other side of that act. The verdict
   answers: can Emberdoor do the work that the client side must do to obtain, use or stand in for
   the offering at the scale of one person or a small team?
   - `EXISTS`: a shipped asset does that job today; the path is cited.
   - `PLANNED`: the scope or exit criteria of a roadmap milestone cover it; the milestone is cited.
   - `GAP`: neither; a requirement of §6 is cited. A GAP row that is excluded on purpose cites
     `REQ-CONS-FIN-010`, the recorded-exclusions requirement, so the exclusion is a decision and
     not a silence.
   - `OUT OF REACH`: no client-side counterpart can be done by a coding agent at all, because the
     offering is a personal office, an act of representation, an independent opinion, or a
     placement of people.
2. **A second column records the reserved core.** "Reserved core: yes" means that the offering,
   as the firms sell it, ends in an act that the sources of §2.3 or the firms themselves tie to a
   licensed or independent person. It is recorded for every row whatever the verdict, and it is
   the input of the boundary register (`REQ-CONS-FIN-001`). It is this document's classification
   for design purposes, not a statement of any jurisdiction's law.
3. **`PLANNED` is not `EXISTS`.** Every planned milestone cited here is deferred by ROADMAP §9
   until the Track V gate passes. Twenty-two rows therefore rest on work that has not started.
4. **A partly covered offering takes the verdict of its primary job**, and the note names what is
   left over.

### 4.2 Totals

| Service line | Offerings | EXISTS | PLANNED | GAP | OUT OF REACH | Reserved core |
|---|---|---|---|---|---|---|
| Audit and assurance | 8 | 0 | 4 | 4 | 0 | 6 |
| Accounting operations and finance | 8 | 1 | 3 | 3 | 1 | 2 |
| Tax | 13 | 1 | 2 | 10 | 0 | 10 |
| Legal services | 10 | 2 | 2 | 4 | 2 | 9 |
| Risk advisory | 12 | 1 | 8 | 2 | 1 | 2 |
| Deals and transactions | 16 | 4 | 0 | 6 | 6 | 10 |
| Forensic and investigations | 6 | 0 | 3 | 2 | 1 | 1 |
| Actuarial | 2 | 0 | 0 | 2 | 0 | 2 |
| Grants and public funding | 1 | 1 | 0 | 0 | 0 | 0 |
| Managed compliance services | 2 | 0 | 0 | 2 | 0 | 0 |
| **Total** | **78** | **10** | **22** | **35** | **11** | **42** |

Where the 22 `PLANNED` rows land: M18 to M23 (accounting and finance) carry 6 rows; M28 to M32
(people, procurement, legal, strategy) carry 5; M39 and M43 (security and recovery evidence) carry
2; M57 to M61 (standards packs) carry 6; M76 to M80 (flows and readiness) carry 3. Rows that cite two
milestones are counted under the first. No row is planned by a milestone that has shipped.

What the 35 `GAP` rows ask for: 10 cite `REQ-CONS-FIN-010` and are recorded exclusions; 1 cites
`REQ-CONS-FIN-009` (honest non-coverage of a jurisdiction); the other 24 are spread over the
department requirements of §6.3 to §6.13. No GAP row asks Emberdoor to perform a reserved act.

### 4.3 Verdict per offering

| Row | Offering | Reserved core | Verdict | Asset, milestone or requirement | Note |
|---|---|---|---|---|---|
| FIN-A01 | Financial statement audit | yes | GAP | REQ-CONS-FIN-014 | The opinion is reserved. The client-side counterpart (an audit file the auditor can open) is the gap. |
| FIN-A02 | Financial statement review and compilation engagements | yes | GAP | REQ-CONS-FIN-014 | Same client-side file as A01; the report itself is a practitioner's. |
| FIN-A03 | Controls reports on service organisations | yes | PLANNED | M57, M80 | Readiness evidence is planned; the attestation is never Emberdoor's. |
| FIN-A04 | Sustainability and non-financial assurance | yes | PLANNED | M61, M79 | Planned controls are repoObservable none and report undetermined; no assurance is produced. |
| FIN-A05 | Internal audit | no | GAP | REQ-CONS-FIN-014, REQ-CONS-FIN-015 | M72 plans one audit programme file for adopted management-system standards (element I7), with the auditor distinct from the area owner; examining any process or another department's work product is not planned. |
| FIN-A06 | Other assurance and independent assurance reviews | yes | PLANNED | M80 | The planned evidence pack is the counterpart; the report is a practitioner's. |
| FIN-A07 | Accounting advisory, IFRS and corporate reporting | no | PLANNED | M18, M76 | Planned as policy pointers only: no accounting standard is encoded as a rule. |
| FIN-A08 | Capital markets and IPO readiness | yes | GAP | REQ-CONS-FIN-010 | Recorded exclusion at personal-project scale. |
| FIN-B01 | Outsourced accounting and bookkeeping | no | PLANNED | M18 | Checks on exports before close; Emberdoor does not keep the books of record. |
| FIN-B02 | Budgets, management accounts, periodic financial analysis, FP&A | no | EXISTS | `plugins/emberdoor-economics/skills/budget-tracking/SKILL.md` | Accruals and ledger-to-budget reconciliation are planned in M23. |
| FIN-B03 | Statutory financial reporting and global compliance and reporting | yes | GAP | REQ-CONS-FIN-017, REQ-CONS-FIN-018 | M18 to M22 check invoices and bookkeeping exports; a statements draft pack for an accountant is not planned. |
| FIN-B04 | Payroll services | yes | GAP | REQ-CONS-FIN-010 | ROADMAP section 9 defers payroll computation; recorded exclusion. |
| FIN-B05 | Finance function transformation | no | PLANNED | M76 | Only the period-close flow (F22) is planned; enterprise operating-model work is out of scale. |
| FIN-B06 | Treasury and cash management | no | GAP | REQ-CONS-FIN-020 | M23 plans a cash-flow statement template and lists treasury practice as not yet researched. |
| FIN-B07 | Accounting systems design and accounting manuals | no | PLANNED | M18 | Chart-of-accounts and period-lock checks are planned; the policy manual is added by REQ-CONS-FIN-017. |
| FIN-B08 | Secondment and temporary accounting staff | no | OUT OF REACH | — | A placement of people; no software counterpart. |
| FIN-C01 | Corporate and business tax compliance and planning | yes | GAP | REQ-CONS-FIN-023, REQ-CONS-FIN-024 | M76 plans the tax calendar flow (F26); direct-tax workpapers are not planned. |
| FIN-C02 | Indirect tax: VAT, GST, sales tax, trade and customs | yes | PLANNED | M19, M20, M21, M22 | Tax packs with no rate shipped; customs is not planned. |
| FIN-C03 | International tax | yes | GAP | REQ-CONS-FIN-025 | A cross-border facts register and a question list for an adviser; structuring advice is reserved. |
| FIN-C04 | Transfer pricing | yes | GAP | REQ-CONS-FIN-025 | An intercompany transaction register; only relevant when the project has related entities. |
| FIN-C05 | M&A and transaction tax | yes | GAP | REQ-CONS-FIN-032 | Folded into the diligence request list of the deals department. |
| FIN-C06 | Tax controversy, disputes and governance | yes | GAP | REQ-CONS-FIN-025 | The position file with dated evidence is the counterpart; representation is reserved. |
| FIN-C07 | Tax technology and tax function transformation | no | PLANNED | M19, M20, M21 | E-invoicing intent files, schema windows and digital-link chains are the planned software side. |
| FIN-C08 | Research and development tax credits and incentives | yes | EXISTS | `plugins/emberdoor-economics/agents/funding-analyst.md` | General principles and evidence only; no scheme rate or threshold. |
| FIN-C09 | Private client and personal tax | yes | GAP | REQ-CONS-FIN-024 | A personal tax records pack for a sole trader or founder; the return stays with the taxpayer or adviser. |
| FIN-C10 | Global employer services, mobility and employment tax | yes | GAP | REQ-CONS-FIN-010 | Recorded exclusion at personal-project scale. |
| FIN-C11 | Tax assurance, tax risk management and tax governance | no | GAP | REQ-CONS-FIN-023 | The tax calendar and position register carry the control. |
| FIN-C12 | Tax accounting and tax provision | no | GAP | REQ-CONS-FIN-024 | Workpapers only. |
| FIN-C13 | Jurisdiction-specific levies and filings outside the first-wave packs | yes | GAP | REQ-CONS-FIN-009 | ROADMAP section 9 defers packs beyond IT, EU, UK and US; the requirement is an explicit not-covered result, never a guess. |
| FIN-D01 | Contracts and commercial law | yes | PLANNED | M30 | Contract and obligation registers are planned; clause review against a playbook is added by REQ-CONS-FIN-027. |
| FIN-D02 | Corporate law, M&A law and reorganisations | yes | GAP | REQ-CONS-FIN-032 | The legal section of the diligence request list. |
| FIN-D03 | Employment and people law | yes | PLANNED | M28, M30 | People checks and the pay-transparency control are planned. |
| FIN-D04 | Data protection, privacy, intellectual property and technology law | yes | EXISTS | `plugins/emberdoor-legal/agents/privacy-engineer.md` | Also skills/privacy-review and agents/licence-analyst.md; findings, never legal advice. |
| FIN-D05 | Entity governance, corporate secretarial and legal compliance of subsidiaries | yes | GAP | REQ-CONS-FIN-026 | An entity register and a statutory calendar; filings stay with the officer. |
| FIN-D06 | Legal function transformation, legal managed services and legal technology | no | GAP | REQ-CONS-FIN-010 | Recorded exclusion: there is no legal department at this scale. |
| FIN-D07 | Litigation and dispute resolution | yes | OUT OF REACH | — | Representation before a court or tribunal. |
| FIN-D08 | Legal and regulatory advisory, including sustainability law | yes | EXISTS | `plugins/emberdoor-legal/agents/compliance-engine.md` | An evidence-based assessment per control; it never rules on a legal threshold. |
| FIN-D09 | Real estate law | yes | GAP | REQ-CONS-FIN-010 | Recorded exclusion. |
| FIN-D10 | Director appointments, non-executive directorships and fiduciary services | yes | OUT OF REACH | — | A personal office with legal duties. |
| FIN-E01 | Enterprise risk management | no | PLANNED | M59 | plugins/emberdoor-pmo/agents/risk-manager.md already keeps a project risk register; the enterprise lint is planned. |
| FIN-E02 | Internal control design and testing, SOX attestation support | no | PLANNED | M76 | Control matrix flow F24; the pack controls na-sox-itgc and na-sox-records-retention exist in plugins/emberdoor-legal/packs/north-america.json. |
| FIN-E03 | Regulatory compliance and compliance management | no | PLANNED | M61, M78 | Obligations register flow F35; plugins/emberdoor-legal/agents/compliance-engine.md assesses product law today. |
| FIN-E04 | Financial risk: credit, market and liquidity risk, risk and data modelling | no | GAP | REQ-CONS-FIN-038 | The model-review counterpart; institution-scale risk functions are excluded. |
| FIN-E05 | Financial crime: anti-money laundering, sanctions, enhanced due diligence | yes | GAP | REQ-CONS-FIN-029, REQ-CONS-FIN-030 | Programme file for a project that is itself an obliged entity; reporting to an authority is reserved to the named officer. |
| FIN-E06 | Third-party risk and third-party due diligence | no | PLANNED | M29, M76 | Vendor register and flow F25; the pack control eu-dora-third-party exists today. |
| FIN-E07 | Business continuity, crisis and resilience | no | PLANNED | M43, M59 | Restore-drill evidence (M43) and the continuity standards pack (M59). |
| FIN-E08 | Technology risk, IT audit and information systems assurance | no | EXISTS | `plugins/emberdoor-dev/skills/security-review/SKILL.md` | Also skills/threat-model; cyber services are named only, they belong to another slice. |
| FIN-E09 | Contract compliance and major project advisory | no | PLANNED | M30 | Obligation register with a renewal sweep. |
| FIN-E10 | Sustainability, climate and ESG risk advisory | no | PLANNED | M61 | Reported undetermined without site facts. |
| FIN-E11 | Governance: board and audit committee | no | PLANNED | M32 | Board pack; plugins/emberdoor-business/agents/decision-steward.md keeps decisions today. |
| FIN-E12 | Insurance broking, risk transfer, captives and claims advocacy | yes | OUT OF REACH | — | Arranging insurance is an intermediary activity; the risk register can only inform the conversation with a broker. |
| FIN-F01 | M&A lead advisory and corporate finance | yes | OUT OF REACH | — | Negotiating and arranging a transaction for a principal; no software counterpart. |
| FIN-F02 | Financial due diligence | no | GAP | REQ-CONS-FIN-032, REQ-CONS-FIN-033 | A red-flag review of a small target's exports; not a report for a funder to rely on. |
| FIN-F03 | Vendor due diligence, vendor assist and exit readiness | yes | EXISTS | `plugins/emberdoor-growth/skills/prepare-fundraise/SKILL.md` | The data room and diligence rehearsal exist for a fundraise; a report a purchaser relies on is reserved to an independent firm. |
| FIN-F04 | Commercial, operational, IT, cyber, AI, human resources and ESG due diligence | no | EXISTS | `plugins/emberdoor-legal/skills/licence-audit/SKILL.md` | IT and licence diligence of a repository exist (also the emberdoor-audit-sweep playbook); the other workstreams join the request list of REQ-CONS-FIN-032. |
| FIN-F05 | Valuation | yes | GAP | REQ-CONS-FIN-032, REQ-CONS-FIN-034 | An indicative workbook for the owner's own decision, with a non-reliance statement. |
| FIN-F06 | Fairness opinions and independent board advice | yes | OUT OF REACH | — | An independent opinion to a board; independence cannot be supplied by the company's own tooling. |
| FIN-F07 | Financial and business modelling | no | EXISTS | `plugins/emberdoor-economics/skills/business-plan/SKILL.md` | P&L, cash flow, scenarios and sensitivity. |
| FIN-F08 | Separation, integration and carve-out | no | GAP | REQ-CONS-FIN-010 | Recorded exclusion at personal-project scale. |
| FIN-F09 | Restructuring, turnaround and performance improvement | no | GAP | REQ-CONS-FIN-020, REQ-CONS-FIN-021 | A short-horizon cash forecast and a creditor register for a project running out of runway. |
| FIN-F10 | Formal insolvency appointments and procedures | yes | OUT OF REACH | — | An appointment held by a person the law authorises. |
| FIN-F11 | Debt advisory, fundraising and financing | yes | EXISTS | `plugins/emberdoor-growth/agents/fundraising-strategist.md` | Readiness and funder matching; arranging finance is not done. |
| FIN-F12 | Independent business reviews and viability reports | yes | OUT OF REACH | — | The reviewer must be independent of the reviewed business. |
| FIN-F13 | Asset tracing and recovery | yes | OUT OF REACH | — | Investigative and legal action against third parties. |
| FIN-F14 | Sale and purchase agreement advice, completion accounts and locked box | yes | GAP | REQ-CONS-FIN-032 | An arithmetic check of a completion statement against the agreed definitions; the advice is reserved. |
| FIN-F15 | Infrastructure, real estate and project finance advisory | no | GAP | REQ-CONS-FIN-010 | Recorded exclusion. |
| FIN-F16 | Agency, trustee, issuer, restructuring-administration and settlement-administration services | yes | OUT OF REACH | — | Appointed administration roles. |
| FIN-G01 | Fraud, corruption, financial-reporting and regulatory investigations | no | GAP | REQ-CONS-FIN-035, REQ-CONS-FIN-036 | An internal fact-finding file with an evidence log; conclusions on liability belong to counsel. |
| FIN-G02 | Digital forensics, forensic technology and discovery | no | PLANNED | M39 | M39 plans an evidence-preservation preflight on incident runbooks and a clock calculator; forensic analysis itself is not planned. |
| FIN-G03 | Dispute advisory, expert witness and damages quantification | yes | OUT OF REACH | — | Testimony by a named independent expert. |
| FIN-G04 | Ethics and compliance programmes, anti-bribery and corruption, monitorships | no | PLANNED | M61, M78 | Anti-bribery and compliance-management packs; speak-up flow F36. |
| FIN-G05 | Fraud risk management and prevention | no | PLANNED | M18, M76 | Preparer-approver separation and the control matrix; the fraud risk assessment is added by REQ-CONS-FIN-036. |
| FIN-G06 | Insurance claims and forensic accounting for claims | no | GAP | REQ-CONS-FIN-010 | Recorded exclusion. |
| FIN-H01 | Actuarial services for insurers and corporates | yes | GAP | REQ-CONS-FIN-038, REQ-CONS-FIN-039 | Independent review of a model's implementation; an actuarial opinion is reserved. |
| FIN-H02 | Pensions: scheme solvency, covenant strength, retirement benefits | yes | GAP | REQ-CONS-FIN-010 | Recorded exclusion. |
| FIN-I01 | Grants, credits and incentives: identification, application and follow-up | no | EXISTS | `plugins/emberdoor-economics/agents/funding-analyst.md` | Call screening and periodic cost statements are added by REQ-CONS-FIN-041 and REQ-CONS-FIN-042. |
| FIN-J01 | Managed services for risk, regulatory, finance, tax and legal operations | no | GAP | REQ-CONS-FIN-044, REQ-CONS-FIN-045 | One obligations calendar and a period evidence pack; unattended operation is deferred by ROADMAP section 9. |
| FIN-J02 | ESG outsourcing and sustainability managed services | no | GAP | REQ-CONS-FIN-010 | Recorded exclusion. |

### 4.4 What the mapping shows

1. **The reserved acts are a minority of the work and all of the liability.** 42 of 78 offerings
   end in a reserved act, yet only 11 are out of reach, because behind almost every signature
   there is a file that the client prepares: the audit file, the tax workpapers, the data room,
   the control matrix, the evidence log. Firms call the client's share "prepared by client"
   material; it is the natural territory of a coding agent, and it is where the 24 department
   gaps sit.
2. **Emberdoor's existing finance and legal assets are advisory and model-shaped, and say so.**
   `emberdoor-economics` builds estimates, business cases and TCO models, and its README lists
   under "Not for": "Accounting or tax advice. These are engineering estimates, not audited
   financial statements." `emberdoor-legal` assesses a codebase against packs and is not for "Legal
   counsel. It produces evidence and gaps, not opinions of law." Neither keeps a period, a ledger, a calendar of obligations or a file
   for a third party. The planned `emberdoor-accounting` (M18) is the first asset that will.
3. **Risk advisory is the best-planned line and deals the least.** Eight of twelve risk rows are
   planned through the standards work. No deals row is planned by any milestone; four exist only
   because a fundraise and an acquisition ask for the same data room.
4. **Tax is the largest gap by count (10 of 13 rows)** and the line where an error costs the user
   most. The roadmap plans indirect tax and invoicing (M19 to M22) and no direct tax, personal
   tax, cross-border facts or position file.
5. **Nothing in the tree prevents a department output from sounding like a professional
   opinion.** `emberdoor-growth/hooks/guard-claims.mjs` guards outbound marketing copy and M80
   plans a lexical tripwire for certification wording inside `emberdoor-standards`. No gate covers a
   tax, audit, valuation or legal work product. `REQ-CONS-FIN-002` is the most valuable single
   requirement in this document for that reason.

---

## 5. Story map

The backbone is the order in which one person running a project meets these services, not the
order in which they would be built.

```
Backbone :  Set up        ->  Operate          ->  Report and file     ->  Be examined       ->  Change or exit
            (entity,          (books, cash,        (statements, tax,       (audit, diligence,    (raise, sell, buy,
             obligations)      contracts, risk)     grant claims)           inspection)           restructure, close)

Walking skeleton (thinnest slice through every activity):
  Set up          : engagement scope record with a stated jurisdiction     REQ-CONS-FIN-005
  Operate         : one obligations calendar, swept                        REQ-CONS-FIN-044
  Report and file : a work product that carries its sources and its
                    professional-review state                              REQ-CONS-FIN-004
  Be examined     : an evidence pack with a hash per file                  REQ-CONS-FIN-006
  Change or exit  : a data-room index checked for completeness             REQ-CONS-FIN-032
  Under all five  : the boundary register and the claims gate              REQ-CONS-FIN-001, -002

Below the line (later): period close and statements draft, tax workpapers, contract review against
a playbook, enterprise risk register, financial-crime programme file, diligence review, indicative
valuation, investigation file, model review, grant cost statements.

Deliberately empty cells: every row of the mapping that cites REQ-CONS-FIN-010, and every OUT OF
REACH row. They are the scope boundary and are listed in that requirement.
```

A release that built only the accounting department would let a user close a period and do
nothing with the result. The walking skeleton is therefore the cross-cutting layer of §6.1 plus
one check per activity, and it is what the `must` priority protects (§11).

---

## 6. Department design

### 6.0 Conventions, hosts and index

**Department and plugin are different things.** A department is a service line with its own role
agents, skills, checks, gates and contracts. A plugin is an owner (ROADMAP §3.1: "One plugin per
recognisable department or owner"). At the scale of a firm the two coincide; at the scale of one
person several service lines have the same owner. This design keeps the maintainer's decision of
one complete department per service line, and applies the roadmap's owner test to decide where
each department lives.

| # | Department | Host plugin | Host status at `0c23f71` | Owner (the person who opens the plugin) | Why this host |
|---|---|---|---|---|---|
| D1 | Assurance and internal audit | `emberdoor-assurance` | **new, proposed** | the person who checks work they did not do: internal auditor, audit-readiness lead | The checker must be separate from the control owner (`emberdoor-standards`, planned) and from the bookkeeper (`emberdoor-accounting`, planned); see `REQ-CONS-FIN-007` and Q2 |
| D2 | Accounting and reporting | `emberdoor-accounting` | planned (M18) | accountant, controller or *commercialista* | ROADMAP §3.3 already gives this owner the books |
| D3 | Finance: planning, cash and treasury | `emberdoor-economics` | exists | CFO, FP&A, controller | ROADMAP §3.2: finance and controlling extend this plugin (M23) |
| D4 | Tax | `emberdoor-accounting` | planned (M18 to M22) | accountant or tax adviser's client-side counterpart | ROADMAP §3.3 puts tax and its pack family here; the size risk of two departments in one plugin is Q3 |
| D5 | Legal services | `emberdoor-legal` | exists | legal counsel, DPO | ROADMAP §3.2: contract and obligation registers extend this plugin (M30) |
| D6 | Risk and regulatory compliance | `emberdoor-risk` | **new, proposed** | risk and compliance officer | `risk-manager` (emberdoor-pmo) owns delivery risk of a project; `emberdoor-standards` owns adopted standards; nobody owns enterprise risk, the financial-crime programme or continuity (Q4) |
| D7 | Deals and transactions | `emberdoor-deals` | **new, proposed** | the founder or owner during a transaction | `emberdoor-growth` prepares a fundraise; buying, selling, valuing and closing a transaction have no owner (Q5) |
| D8 | Forensic and integrity | `emberdoor-risk` | new, proposed | risk and compliance officer | Same owner as D6 at this scale; digital forensics stays in `emberdoor-security` (M39) |
| D9 | Actuarial and quantitative models | `emberdoor-risk` | new, proposed | whoever answers for a model's numbers | Model risk is a risk function; the modelling skills are reused from `emberdoor-data` |
| D10 | Grants and public funding | `emberdoor-economics` | exists | CFO, project lead of a funded project | `funding-analyst` already lives here |
| D11 | Managed compliance | `emberdoor-business` | exists | founder or COO, who runs the business as a system | `scripts/review-due.mjs` is the sweep shape; the calendar reads every other department's register |

**Constraints on the three proposed plugins**, from `.foundry/runbooks/author-new-plugin.md` and
`AUTHORING.md` §1.1: each starts `incubating` with `defaultEnabled: false` and a marketplace
description that begins `[incubating]`; `name` equals the directory name; the dependency on
`emberdoor-core` pins the kernel's current minor; the manifest and the marketplace entry are written
before any asset; a build specification with disjoint write perimeters exists before any asset is
dispatched; every cited `references/*.md` file is written in the same lot; the plugin count is
updated in every place the runbook lists; `profiles/full.json` lists the plugin; and the gates are
`validate-assets` clean, the full test glob, `emberdoor doctor`, `claude plugin validate` and the
site build in both languages. Gates that enforce a boundary live in `emberdoor-core`, "because a
gate must not disappear when a vertical is disabled" (ROADMAP §3.3).

**Two dependencies on unshipped kernel work.** `signal.v1` is planned by M15 and is not in
`plugins/emberdoor-core/schemas/` at this commit; every signal path in §6 and §7 depends on M15.
The connector tiers and the action ledger rows for Tier 2 actions depend on M17.

**The freeze.** `emberdoor-economics`, `emberdoor-legal` and `emberdoor-business` are `stable`, and
ROADMAP §2.5 says a stable plugin may not rename or remove an asset in a patch. A role agent
added to one of them enters that rule at once, which makes the removal of an unused agent
(`REQ-CONS-FIN-008`) slower there than in an incubating plugin. D3, D5, D10 and D11 add five
agents to stable plugins; Q13 asks whether they should incubate elsewhere first.

**Order of construction inside a department** follows ROADMAP §2.3: checks first, then the
contract or gate, then the agents. Each department below therefore has three requirements: the
deterministic layer, the agents and skills, and the gates with the communication paths.

**Model classes** follow `AUTHORING.md` §2: extraction, indexing and lint triage are
`haiku`/`low`; preparation, review and documentation are `sonnet`/`medium`; legal analysis,
economic modelling and final synthesis are `opus`/`high`; adversarial verification of a
high-stakes finding is `opus`/`xhigh`. An agent that needs the `emberdoor` MCP tools omits `tools:`
and inherits them; a reviewer agent declares `disallowedTools: Write, Edit, NotebookEdit`. No
agent sets `permissionMode`, `mcpServers` or `hooks`.

**Fields of a requirement.** Kind (`functional`, `non-functional`, `constraint`); priority
(MoSCoW, §11); host; what it extends; owner. The owner of every requirement is the maintainer,
who decides whether it is satisfied; the practitioner named in `REQ-CONS-FIN-013` reviews, and
does not decide. Acceptance criteria are Given / When / Then, each ending in a command and an
exit code. Script paths under a proposed plugin are part of the requirement, not existing files.

**Index.**

| Id | Title | Kind | Priority | Host |
|---|---|---|---|---|
| REQ-CONS-FIN-001 | Reserved-acts register as dated data | constraint | must | emberdoor-core |
| REQ-CONS-FIN-002 | Professional-claims gate on department output | functional | must | emberdoor-core |
| REQ-CONS-FIN-003 | Dated source for every rate, threshold, deadline and citation | functional | must | emberdoor-core |
| REQ-CONS-FIN-004 | `workpaper.v1` contract with a professional-review state | functional | must | emberdoor-core |
| REQ-CONS-FIN-005 | Mandate record with jurisdiction and intended users | functional | must | emberdoor-core |
| REQ-CONS-FIN-006 | Evidence pack with a hash per file, for any department | functional | must | emberdoor-core |
| REQ-CONS-FIN-007 | Separation of preparer and reviewer | constraint | must | emberdoor-core |
| REQ-CONS-FIN-008 | Usage signal and stated reason for every role agent | functional | must | emberdoor-business |
| REQ-CONS-FIN-009 | Explicit not-covered result for a jurisdiction without a pack | functional | must | emberdoor-core |
| REQ-CONS-FIN-010 | Recorded exclusions | constraint | wont | emberdoor-core |
| REQ-CONS-FIN-011 | Cross-department protocol | functional | should | emberdoor-core |
| REQ-CONS-FIN-012 | Configuration surface `finance.*` | functional | should | emberdoor-core |
| REQ-CONS-FIN-013 | Practitioner review before a department leaves incubating | constraint | should | every host |
| REQ-CONS-FIN-014 | Assurance: audit file, control tests and audit plan checks | functional | must | emberdoor-assurance |
| REQ-CONS-FIN-015 | Assurance: role agents and skills | functional | should | emberdoor-assurance |
| REQ-CONS-FIN-016 | Assurance: gates and communication | functional | should | emberdoor-assurance |
| REQ-CONS-FIN-017 | Accounting: close file and statements-draft checks | functional | must | emberdoor-accounting |
| REQ-CONS-FIN-018 | Accounting: role agents and skills | functional | should | emberdoor-accounting |
| REQ-CONS-FIN-019 | Accounting: gates and communication | functional | should | emberdoor-accounting |
| REQ-CONS-FIN-020 | Finance: cash forecast and creditor register checks | functional | should | emberdoor-economics |
| REQ-CONS-FIN-021 | Finance: role agent and skills | functional | should | emberdoor-economics |
| REQ-CONS-FIN-022 | Finance: gates and communication | functional | could | emberdoor-economics |
| REQ-CONS-FIN-023 | Tax: calendar and position register checks | functional | must | emberdoor-accounting |
| REQ-CONS-FIN-024 | Tax: workpaper checks, role agents and skills | functional | should | emberdoor-accounting |
| REQ-CONS-FIN-025 | Tax: cross-border facts, position files, gates and communication | functional | should | emberdoor-accounting |
| REQ-CONS-FIN-026 | Legal: entity register and statutory calendar checks | functional | must | emberdoor-legal |
| REQ-CONS-FIN-027 | Legal: role agents and skills | functional | should | emberdoor-legal |
| REQ-CONS-FIN-028 | Legal: gates and communication | functional | should | emberdoor-legal |
| REQ-CONS-FIN-029 | Risk: register, obligations map and programme-file checks | functional | must | emberdoor-risk |
| REQ-CONS-FIN-030 | Risk: role agents and skills | functional | should | emberdoor-risk |
| REQ-CONS-FIN-031 | Risk: gates and communication | functional | could | emberdoor-risk |
| REQ-CONS-FIN-032 | Deals: data room, diligence and completion checks | functional | should | emberdoor-deals |
| REQ-CONS-FIN-033 | Deals: role agents and skills | functional | should | emberdoor-deals |
| REQ-CONS-FIN-034 | Deals: valuation boundary, gates and communication | functional | should | emberdoor-deals |
| REQ-CONS-FIN-035 | Forensic: evidence log and investigation file checks | functional | could | emberdoor-risk |
| REQ-CONS-FIN-036 | Forensic: role agent and skills | functional | could | emberdoor-risk |
| REQ-CONS-FIN-037 | Forensic: gates and communication | functional | could | emberdoor-risk |
| REQ-CONS-FIN-038 | Models: assumptions register and reproducibility checks | functional | could | emberdoor-risk |
| REQ-CONS-FIN-039 | Models: role agent and skills | functional | could | emberdoor-risk |
| REQ-CONS-FIN-040 | Models: gates and communication | functional | could | emberdoor-risk |
| REQ-CONS-FIN-041 | Grants: call screening and cost-statement checks | functional | must | emberdoor-economics |
| REQ-CONS-FIN-042 | Grants: role agent and skills | functional | should | emberdoor-economics |
| REQ-CONS-FIN-043 | Grants: gates and communication | functional | could | emberdoor-economics |
| REQ-CONS-FIN-044 | Managed compliance: one obligations calendar, swept | functional | must | emberdoor-business |
| REQ-CONS-FIN-045 | Managed compliance: role agent and skills | functional | should | emberdoor-business |
| REQ-CONS-FIN-046 | Managed compliance: gates and communication | functional | could | emberdoor-business |

### 6.1 Cross-cutting layer: the professional boundary, enforced

These thirteen requirements are shared by every department. They live in `emberdoor-core` unless
stated, so that disabling a department cannot remove a boundary.

#### REQ-CONS-FIN-001 · Reserved-acts register as dated data

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| constraint | must | `emberdoor-core` (`data/reserved-acts.json`) | ROADMAP §2.6 rule 5; `fact-0006` | maintainer |

The kernel ships one data file that lists the professional acts Emberdoor never performs. Each
entry carries: `id`; `act`; `mayPrepare[]` (the client-side work that is allowed);
`mustNeverClaim[]` (phrases, consumed by `REQ-CONS-FIN-002`); `reviewerRole` (the profession whose
member reviews the prepared work); `jurisdiction` (`null` for a design classification, a country
code for a statement about one legal system); and `sources[]`, each with `publisher`, `url`,
`quoted`, `retrieved` and `expires`. The first edition has sixteen acts: `audit-opinion`,
`assurance-report`, `review-or-compilation-report`, `tax-return-filing`, `tax-representation`,
`legal-advice`, `legal-representation`, `valuation-for-reliance`, `fairness-opinion`,
`insolvency-appointment`, `actuarial-opinion`, `suspicious-activity-report`, `expert-testimony`,
`insurance-intermediation`, `officer-filing` and `personal-office`. §8.1 gives the content. The
file also lists `protectedTitles[]`: words that no agent name may contain, so that no role agent
is mistaken for a member of a profession.

1. **Given** the shipped register, **when** `node plugins/emberdoor-core/scripts/reserved-acts-check.mjs` runs, **then** it exits 0 and prints sixteen act identifiers.
2. **Given** a fixture register in which one entry with a non-null `jurisdiction` has an empty `sources[]`, **when** the check runs, **then** it exits 1 and names the entry.
3. **Given** a fixture in which a source's `expires` is earlier than the run date, **when** the check runs, **then** it exits 1 with status `fail` (boundary: a source that expires on the run date is still valid).
4. **Given** no register file, **when** the check runs, **then** it exits 2 ("could not measure"), never 0.
5. **Given** the inventory of §4.3, **when** `grep -c '| yes |'` counts reserved rows and each is looked up in the register's `rows[]` cross-reference, **then** all 42 resolve to an act.
6. **Given** an agent file whose `name` contains a word of the register's `protectedTitles[]` (the first edition lists `auditor`, `accountant`, `lawyer`, `attorney`, `solicitor`, `notary`, `actuary`, `secretary`, `officer`, `valuer`, `trustee`, `liquidator`), **when** `node scripts/validate-assets.mjs` runs, **then** it fails and names the agent.

Traces to: §3.3, §3.5, §8; `C-UK-01`, `C-IRS-01`, `C-AICPA-01`, `C-AICPA-03`, `C-IESBA-01`.

#### REQ-CONS-FIN-002 · Professional-claims gate on department output

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | must | `emberdoor-core` (`hooks/guard-professional-claims.mjs`, `scripts/claims-lint.mjs`) | the shape of `plugins/emberdoor-growth/hooks/guard-claims.mjs`; the tripwire M80 plans inside `emberdoor-standards` | maintainer |

Two mechanisms read the same phrase list, which is `mustNeverClaim[]` of the register:

- a `PreToolUse` hook on `Write|Edit` for files under the configured output paths
  (`finance.outputPaths`). A hit returns `ask` with the matched phrase and the act it belongs to.
  It never denies for what the text says; it denies (exit 2) only a payload it cannot read, after
  the off-switches, as `guard-claims.mjs` does;
- a check over finished work products, for pipelines and for `emberdoor doctor`. Here a hit is a
  violation, because nobody is present to answer `ask`.

A phrase is allowed in exactly one place: inside `professionalReview.reviewerStatement` of a
`workpaper.v1` whose review status is `reviewed` and which names the reviewer. Text there is the
professional's, quoted, and Emberdoor did not write it.

1. **Given** a work product containing "In our opinion the financial statements give a true and fair view", **when** `node plugins/emberdoor-core/scripts/claims-lint.mjs <file>` runs, **then** it exits 1 and reports act `audit-opinion`.
2. **Given** the same sentence inside `reviewerStatement` of a workpaper with `status: "reviewed"`, a reviewer name and a date, **when** the lint runs, **then** it exits 0.
3. **Given** the same sentence inside `reviewerStatement` of a workpaper with `status: "requested"`, **when** the lint runs, **then** it exits 1 (boundary: a review that was asked for is not a review).
4. **Given** an empty or unparseable hook payload and an initialised project, **when** the hook runs, **then** it exits 2 with the reason on stderr.
5. **Given** a phrase added to the register's data file and no code change, **when** the lint runs on a fixture containing it, **then** it exits 1.
6. **Given** a file outside `finance.outputPaths`, source code or a test fixture, **when** the hook runs, **then** it exits 0 without output.

Traces to: `C-EY-01` ("support, but do not replace"), ROADMAP M80 exit criteria, §8.2.

#### REQ-CONS-FIN-003 · Dated source for every rate, threshold, deadline and citation

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | must | `emberdoor-core` (`scripts/dated-values-check.mjs`) | ROADMAP §2.3 (constants in code) and §2.6 rule 1, extended from scripts to prose output | maintainer |

A department work product may state a tax rate, a monetary threshold, a statutory deadline, a
retention period or a legal citation only next to a reference of the form `[src:<id>]` that
resolves to an entry of the work product's `sources[]` with `publisher`, `url`, `retrieved` and
`expires`. The check finds candidate values by pattern (a number followed by a percent sign, a
currency amount, a date, or an article, section or paragraph reference). Pattern matching is a
heuristic, so its clean result is reported as `review`, never as `pass` (ROADMAP §2.3).

1. **Given** a work product with the sentence "The rate is 22%" and no reference, **when** the check runs, **then** it exits 1 and prints the line.
2. **Given** the same sentence followed by `[src:s1]` where `s1` has all four fields and has not expired, **when** the check runs, **then** it exits 0 with result `review`.
3. **Given** `[src:s1]` where `s1.expires` is before the run date, **when** the check runs, **then** it exits 1 and names `s1`.
4. **Given** a percentage inside a table computed from the user's own ledger and marked `[computed]` with the input file's hash, **when** the check runs, **then** it exits 0 (a computed figure is not a statutory value).
5. **Given** a binary or unreadable file, **when** the check runs, **then** it exits 2.

Traces to: `funding-analyst` ("never the current rates, thresholds or deadlines of any specific programme"), ROADMAP M18 exit criterion on rate literals.

#### REQ-CONS-FIN-004 · `workpaper.v1` contract with a professional-review state

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | must | `emberdoor-core` (`schemas/workpaper.v1.schema.json`, cross-field rules in `lib/`) | a new contract, no existing schema is edited (ROADMAP §4.11); the review block follows the human-attestation record of ROADMAP §4.14.3 | maintainer |

Every department emits prepared work as a `workpaper.v1`. Fields: `schema`, `producedBy`,
`mandate` (identifier, `REQ-CONS-FIN-005`), `department`, `title`, `period`, `inputs[]` (path and
SHA-256), `sources[]`, `body` (path of the document), `computed[]` (figure, formula, input hash),
`limitations[]`, `reservedAct` (an identifier of the register, or `null`), `reliance` (one of
`internal-use-only`, `prepared-for-professional-review`, `reviewed-by-named-professional`) and
`professionalReview` (`required`, `reviewerRole`, `status` in `not-requested`, `requested`,
`reviewed`, `rejected`; `reviewer`, `date`, `reviewerStatement`). The reviewer is a human named by
the user. As with the attestation record of ROADMAP §4.14.3, Emberdoor records who said it and
when, and never verifies or produces it. A workpaper is evidence, so after validation it is kept
in `.emberdoor/workpapers/`, a directory tracked in git like `.emberdoor/ims/` (decision D19), and
not only on the blackboard, which is not tracked.

1. **Given** a workpaper with `reservedAct: "tax-return-filing"` and `professionalReview.required: false`, **when** it is written through `blackboard_write`, **then** the write is refused and nothing reaches the blackboard.
2. **Given** `status: "reviewed"` with no `reviewer` or no `date`, **when** it is written, **then** the write is refused.
3. **Given** `reliance: "reviewed-by-named-professional"` and `status: "requested"`, **when** it is written, **then** the write is refused.
4. **Given** an input file changed after the workpaper was written, **when** `node plugins/emberdoor-core/scripts/workpaper-verify.mjs <workpaper>` runs, **then** it exits 1 and names the file whose hash differs.
5. **Given** `reservedAct: null` and `reliance: "internal-use-only"`, **when** it is written with every required field, **then** it validates (boundary: the smallest valid workpaper).
6. **Given** a workpaper with zero `inputs[]`, **when** it is written, **then** the write is refused: a work product with no stated input cannot be re-performed.
7. **Given** a freshly initialised project, **when** `git check-ignore .emberdoor/workpapers/x.json` runs, **then** it exits 1 (the path is not ignored).

Traces to: §3.3 (preparer, reviewer, signatory), `C-PWC-01` (Quality Review Partners), `C-EY-01` (engagement quality reviewer).

#### REQ-CONS-FIN-005 · Mandate record with jurisdiction and intended users

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | must | `emberdoor-core` (`.emberdoor/mandates/<id>.json`, `scripts/mandate-check.mjs`) | the acceptance step of §3.5; distinct from `engagement.v1` (M34), which authorises security testing | maintainer |

No department skill starts without a mandate record: `id`, `requester`, `purpose`, `entity`,
`jurisdictions[]`, `period`, `department`, `intendedUsers` (one or more of `self`,
`professional-adviser`, `counterparty`, `authority`, `public`) and `reservedActs[]`. When
`intendedUsers` contains `counterparty`, `authority` or `public`, every workpaper under the
mandate has `professionalReview.required: true`.

1. **Given** no mandate for the current department, **when** a department skill's first check runs, **then** it exits 2 and the skill stops with the list of missing fields.
   - *Amendment, 2026-12-31, by the coordinating agent, not yet confirmed by the maintainer.* The criterion speaks of a
     department that works under an engagement. In two cases there is no engagement to have a mandate for, so the check
     exits 0 and the skill goes on, and says in one line that the work is not tied to one: (a) `emberdoor-business`, which
     opens engagements, is not enabled; (b) the project does not ask for them (`intake: off`). Reason: the plugins of the
     departments depend on `emberdoor-core` alone, and without this whoever installs one of them could not use its skills.
2. **Given** a mandate with an empty `jurisdictions[]`, **when** `mandate-check.mjs` runs, **then** it exits 1.
3. **Given** a mandate with `intendedUsers: ["authority"]` and a workpaper under it with `professionalReview.required: false`, **when** the workpaper is written, **then** the write is refused.
4. **Given** a mandate with `intendedUsers: ["self"]` and no reserved act, **when** a workpaper is written with `reliance: "internal-use-only"`, **then** it validates (boundary: the user's own decision needs no reviewer).

Traces to: `C-PWC-01` ("Acceptance"), `C-EY-01` (acceptance and continuance), `C-IVSC-01` (scope of work).

#### REQ-CONS-FIN-006 · Evidence pack with a hash per file, for any department

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | must | `emberdoor-core` (`scripts/evidence-pack.mjs`) | M80 plans this script inside `emberdoor-standards`; this requirement moves the generic part into the kernel | maintainer |

One command builds, for a mandate and a period, a directory with read-only copies of the cited
records, an index, and a SHA-256 per file (`node:crypto`). A second mode verifies a pack.

1. **Given** a mandate with three workpapers, **when** `node plugins/emberdoor-core/scripts/evidence-pack.mjs --mandate <id> --out <dir>` runs, **then** it exits 0 and the index lists every input of every workpaper with its hash.
2. **Given** a pack in which one file was modified, **when** the script runs with `--verify <dir>`, **then** it exits 1 and names the file.
3. **Given** a workpaper that cites a missing input, **when** the pack is built, **then** it exits 2 and builds nothing.
4. **Given** an empty mandate (no workpaper), **when** the pack is built, **then** it exits 2 (boundary: an empty pack is not a clean pack).

Traces to: ROADMAP M80; FIN-A01, FIN-A03, FIN-A06, FIN-I01, FIN-J01.

#### REQ-CONS-FIN-007 · Separation of preparer and reviewer

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| constraint | must | `emberdoor-core` (`scripts/separation-check.mjs`; a rule in `scripts/validate-assets.mjs`) | M18's preparer-approver check, applied to agents | maintainer |

Source of authority: the IESBA Code names the self-review threat (`C-IESBA-01`), the IIA
standards require the internal audit function to be positioned independently (`C-IIA-01`), and
the firms' inspectors are "independent of the engagements and teams they are inspecting"
(`C-EY-01`). Two rules follow. A `review.v1` whose subject is a workpaper must not be produced by
the agent that produced the workpaper. An agent registered as a reviewer in the role register
(`REQ-CONS-FIN-008`) declares `disallowedTools: Write, Edit, NotebookEdit`.

1. **Given** a workpaper produced by `ledger-preparer` and a `review.v1` of it produced by `ledger-preparer`, **when** the check runs, **then** it exits 1.
2. **Given** the same workpaper reviewed by `internal-audit-analyst`, **when** the check runs, **then** it exits 0.
3. **Given** an agent file registered as reviewer without the three disallowed tools, **when** `node scripts/validate-assets.mjs` runs, **then** it fails and names the agent.
4. **Given** a review whose subject has no `producedBy`, **when** the check runs, **then** it exits 2.

#### REQ-CONS-FIN-008 · Usage signal and stated reason for every role agent

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | must | `emberdoor-business` (`references/role-register.json`, `scripts/fleet-usage.mjs`) | `scripts/fleet-lint.mjs` and the `audit-agent-fleet` skill | maintainer |

The brief records that an audit of a real fleet found 47 of 121 role files never used. Every role
agent proposed in this document therefore ships with a register row: `agent`, `department`,
`host`, `reasonToExist` (the one task for which no other agent is a fit), `signal` (the contract
it emits, counted as validated blackboard artifacts whose `producedBy` equals the agent's name),
`role` (`preparer` or `reviewer`) and `overlapsWith[]`. The window and the retirement rule are
configuration (`fleet.usageWindowDays`, `fleet.retireAfterWindows`); no default is shipped,
because the number is the maintainer's decision (Q6). §10 is the first edition of the register.

1. **Given** an agent file in a department host with no register row, **when** `node plugins/emberdoor-business/scripts/fleet-usage.mjs --check` runs, **then** it exits 1 and names the agent.
2. **Given** a register row whose `reasonToExist` equals another row's, **when** the check runs, **then** it exits 1 and names both.
3. **Given** a blackboard with artifacts and a configured window, **when** the script runs with `--report`, **then** it prints one count per agent and exits 1 if any agent has zero artifacts for the configured number of windows.
4. **Given** no configured window, **when** the script runs with `--report`, **then** it exits 2.
5. **Given** an empty blackboard, **when** the script runs with `--report`, **then** it exits 2 (absence of data is not zero usage).

#### REQ-CONS-FIN-009 · Explicit not-covered result for a jurisdiction without a pack

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | must | `emberdoor-core` (pack loader, M12) | ROADMAP §9 ("Jurisdiction packs beyond IT, EU, UK and US"; "US state sales-tax packs") | maintainer |

When a mandate names a jurisdiction for which no pack of the needed kind is installed, every
check that needs the pack exits 2 and names the missing pack; no check falls back to another
jurisdiction's pack; the agent writes the gap into `limitations[]` and produces a question list
for a local adviser instead of an analysis.

1. **Given** a mandate with jurisdiction `IN` and no tax pack for it, **when** a tax check runs, **then** it exits 2 with the text "no tax pack for IN".
2. **Given** a mandate with jurisdictions `IT` and `IN`, **when** the check runs, **then** it reports a result for `IT` and "could not measure" for `IN`, and the overall exit code is 2.
3. **Given** a pack whose `expires` has passed, **when** a check loads it, **then** the status is `fail`, the exit code is 1 and the message names the expired pack.

Traces to: FIN-C13; `B-GTBHARAT-02`, `B-DHRUVA-02`, `B-TAG-03`, `B-PITCHER-02`.

#### REQ-CONS-FIN-010 · Recorded exclusions

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| constraint | wont | `emberdoor-core` (`data/reserved-acts.json`, key `excluded[]`) | ROADMAP §9; the limits page of M89 | maintainer |

Twenty-one offerings of §4.3 are outside the scope by decision or by nature, and are recorded so
that they are not re-argued: the ten rows that cite this requirement (FIN-A08, FIN-B04, FIN-C10,
FIN-D06, FIN-D09, FIN-F08, FIN-F15, FIN-G06, FIN-H02, FIN-J02) and the eleven `OUT OF REACH`
rows (FIN-B08, FIN-D07, FIN-D10, FIN-E12, FIN-F01, FIN-F06, FIN-F10, FIN-F12, FIN-F13, FIN-F16,
FIN-G03). Each entry carries the row, the reason category of ROADMAP §9 and the condition under
which it is revisited.

1. **Given** the shipped data file, **when** `node -e` counts `excluded[]`, **then** the count is 21 and every entry has `row`, `reason` and `revisitWhen`.
2. **Given** an entry without `revisitWhen`, **when** `reserved-acts-check.mjs` runs, **then** it exits 1.

#### REQ-CONS-FIN-011 · Cross-department protocol

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | should | `emberdoor-core` | `handoff.v2` (shipped); `signal.v1` (planned by M15, not in the schema directory at `0c23f71`; this requirement depends on it) | maintainer |

Departments communicate in three ways and no others. **A request for work** is a `handoff.v2`
with an addressee and `awaiting-reply`. **An observation that concerns another department** is a
`signal.v1`: a stated fact with its evidence, never a ruling (ROADMAP §2.6 rule 5). **Shared
evidence** is a `workpaper.v1` referenced by path and hash. A department never writes into another
department's register; it sends a signal and the owning department decides. §7 draws the flows.

1. **Given** a handoff between departments without an addressee, **when** it is written through `blackboard_write`, **then** the write is refused.
2. **Given** a signal addressed to a department whose host plugin is disabled, **when** the orchestrator closes the wave, **then** the signal is listed as undelivered and the wave gate is not reported clean.
3. **Given** a script of department A that opens a register file of department B for writing, **when** the department's test suite runs, **then** the path-ownership test fails.

#### REQ-CONS-FIN-012 · Configuration surface `finance.*`

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | should | `emberdoor-core` (`.emberdoor/config.json`) | `docs/adr/0006-configuration-layers.md`; `emberdoor config` (M95) | maintainer |

Keys: `finance.entity`; `finance.jurisdictions[]`; `finance.fiscalYearStart`;
`finance.outputPaths[]`; `finance.claimGuard` (boolean; turning it off needs a dated override, as
for other gates); `finance.professionals` (role to the name the user supplies);
`finance.departments.<name>.enabled`; `finance.tolerances` (every rounding and matching
tolerance, so that none is a constant in code); `fleet.usageWindowDays`;
`fleet.retireAfterWindows`. The scale profile of M16 selects which departments' checks are
advisory and which block.

1. **Given** an unknown key under `finance`, **when** the configuration is validated, **then** validation fails and names the key.
2. **Given** `finance.claimGuard: false` with no override record, **when** `emberdoor doctor` runs, **then** it reports the gate as switched off without a record and exits 1.
3. **Given** no `finance.tolerances` and a reconciliation check that needs one, **when** the check runs, **then** it exits 2.

#### REQ-CONS-FIN-013 · Practitioner review before a department leaves incubating

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| constraint | should | every host | ROADMAP §2.6 rule 7 and Track E | maintainer |

Each department records one Track E row naming the profession that reviews its fixtures and
workpaper templates: an auditor for D1; an accountant or *commercialista* for D2, D3 and D4; a
lawyer for D5; a compliance officer for D6 and D8; a corporate-finance adviser for D7; an actuary
for D9; a grant auditor for D10. No department's assets sit in a `stable` plugin without the
review record: for a new plugin that blocks promotion, and for D3, D5, D10 and D11, whose hosts
are `stable` today, it blocks the release that adds them. The review is of Emberdoor's assets, and is not a review of any user's work.

1. **Given** a host plugin with `metadata.emberdoor.status: "stable"` and a department with no review record, **when** `node scripts/validate-assets.mjs` runs, **then** it fails and names the department.
2. **Given** a review record without the reviewer's profession and the date, **when** the validator runs, **then** it fails.

### 6.2 How a department section is laid out

Each of §6.3 to §6.13 gives: the charter; the role agents (name, when to use, model and effort,
tools, role); the skills (exact invocation and the artifact returned); the checks, which exit 0,
1 or 2 as ROADMAP §2.3 requires; and three requirements. Results follow ROADMAP §4.14.4: the `status` enum of
`check-result.v1` is closed (`pass`, `review`, `fail`, `could-not-measure`); `undetermined` and
`not-applicable` are report labels that travel with status `review` and exit 0; a missing or
unreadable input is `could-not-measure` and exit 2. An agent's reason to exist and its usage
signal are in the register of §10. "Reused" agents exist in the tree today and gain no new file.

### 6.3 D1 · Assurance and internal audit (`emberdoor-assurance`, new)

**Charter.** Examine work that somebody else produced, against a stated criterion, and prepare the
file that an external auditor, an assurance provider or a grant auditor asks for. It never issues
assurance: the acts `audit-opinion`, `assurance-report` and `review-or-compilation-report` stay
with a practitioner. Covers rows FIN-A01, FIN-A02, FIN-A05 and, through planned milestones,
FIN-A03, FIN-A04 and FIN-A06.

| Agent | When to use | Model / effort | Tools | Role |
|---|---|---|---|---|
| `internal-audit-analyst` | A process, a control set or another department's workpaper needs an independent examination against a named criterion | `opus` / `high` | inherits; `disallowedTools: Write, Edit, NotebookEdit` | reviewer |
| `controls-tester` | A row of the control matrix needs its design and its operating evidence tested for a period, with the sample recorded | `sonnet` / `medium` | inherits; `disallowedTools: Write, Edit, NotebookEdit` | reviewer |
| `audit-file-preparer` | A third party has sent a request list and the file must be assembled, indexed and hashed | `sonnet` / `medium` | inherits | preparer |

Reused: `compliance-engine` (emberdoor-legal) for readiness against packs; `evidence-grader`
(emberdoor-business) for the strength of each piece of evidence.

| Skill | Returns |
|---|---|
| `/emberdoor-assurance:plan-internal-audit` | `plan.v1`: the audit universe, a risk rating per unit, the engagements for the period |
| `/emberdoor-assurance:test-controls` | `review.v1` with one `finding.v1` per exception, and the test records |
| `/emberdoor-assurance:prepare-audit-file` | `workpaper.v1` plus an evidence pack index (`REQ-CONS-FIN-006`) |
| `/emberdoor-assurance:assurance-readiness` | the `compliance-check.v1` records of the engine and the M80 gap list, passed through; it adds no conclusion of its own |

| Check | Exits 1 when | Exits 2 when |
|---|---|---|
| `scripts/request-list-check.mjs` | an item of `audit/request-list.csv` has neither a file with a hash nor "not applicable" with a reason | the list is missing or unparseable |
| `scripts/control-test-check.mjs` | a test record lacks control id, period, population, sample, selection method or result; the tester equals the control owner; the sample exceeds the population | no test record exists |
| `scripts/audit-plan-check.mjs` | an auditable unit has no risk rating or no last-examined date; the examiner of a unit is its owner. It reads `.emberdoor/ims/audit-programme.json` of M72 when that file exists, so that no second audit programme is kept | the audit universe file is missing |

#### REQ-CONS-FIN-014 · Assurance: audit file, control tests and audit plan checks

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | must | `emberdoor-assurance` | M72 (element I7: one audit programme file, auditor distinct from the area owner); M76 (control matrix, F24); M80 (evidence pack) | maintainer |

As a person whose project is about to be examined, I want the requested file assembled and
checked for completeness before the examiner opens it, so that the examination is spent on the
substance and not on missing documents.

1. **Given** a request list of ten items and nine files, **when** `node plugins/emberdoor-assurance/scripts/request-list-check.mjs` runs, **then** it exits 1 and names the item without a file.
2. **Given** an item marked "not applicable" with an empty reason, **when** the check runs, **then** it exits 1.
3. **Given** a control test record whose tester is the control's owner, **when** `control-test-check.mjs` runs, **then** it exits 1.
4. **Given** a test record whose sample is larger than its population, **when** the check runs, **then** it exits 1; with a sample equal to the population it exits 0 (boundary).
5. **Given** an audit universe in which one unit has no risk rating, **when** `audit-plan-check.mjs` runs, **then** it exits 1.
6. **Given** no request list, **when** the request-list check runs, **then** it exits 2.

Traces to: FIN-A01, FIN-A02, FIN-A05; `A-PROT-03` (walkthrough, design assessment, operating-effectiveness testing); `C-IIA-01`.

#### REQ-CONS-FIN-015 · Assurance: role agents and skills

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | should | `emberdoor-assurance` | — | maintainer |

The three agents and four skills of the tables above, each conforming to `AUTHORING.md` §1.3,
§1.4, §2 and §4.

1. **Given** the plugin, **when** `node scripts/validate-assets.mjs` runs, **then** it ends with "All assets conform to AUTHORING.md." and the tally has grown by 3 agents and 4 skills.
2. **Given** the fixture project `test/fixtures/audit-ready`, **when** `/emberdoor-assurance:prepare-audit-file` completes, **then** the workpaper validates as `workpaper.v1` and `evidence-pack.mjs --verify` exits 0.
3. **Given** a fixture with an empty audit universe, **when** `/emberdoor-assurance:plan-internal-audit` runs its first check, **then** the check exits 2 and no `plan.v1` is written.
4. **Given** the fixture `test/fixtures/control-exceptions` with two failing samples, **when** `/emberdoor-assurance:test-controls` completes, **then** the `review.v1` validates and holds exactly two findings.

#### REQ-CONS-FIN-016 · Assurance: gates and communication

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | should | `emberdoor-assurance`; gates in `emberdoor-core` | `REQ-CONS-FIN-002`, `-007`, `-011` | maintainer |

Receives: workpapers from every department, by path and hash. Hands over: findings to the
producing department as `handoff.v2`; management-review inputs to `emberdoor-standards` (M72) as
`signal.v1`; the evidence pack to the user's external examiner, who is a person outside Emberdoor.
Configuration: `finance.assurance.escalateAt` (the finding severity from which a handoff is
mandatory), `finance.assurance.requestListPath`.

1. **Given** a `review.v1` holding a finding at or above `finance.assurance.escalateAt`, **when** the wave closes, **then** a `handoff.v2` addressed to the agent that produced the reviewed workpaper exists, or the wave gate fails.
2. **Given** a readiness narrative containing "is compliant" as Emberdoor's own conclusion, **when** `claims-lint.mjs` runs, **then** it exits 1.
3. **Given** `emberdoor-assurance` disabled and a workpaper written by another department, **when** the claims gate runs, **then** it still evaluates the file (the gate lives in the kernel).

### 6.4 D2 · Accounting and reporting (`emberdoor-accounting`, planned by M18)

**Charter.** Keep the period honest: reconcile, close, and draft the statements pack that an
accountant reviews. M18 already plans the bookkeeping checks (balanced entries, trial balance,
chart of accounts, preparer distinct from approver, period lock, dated reconciliations). This
department adds the close as a sequence, the statements draft and the policy pointers. It never
keeps the books of record and never posts to them without confirmation. Covers FIN-B01, FIN-B03,
FIN-B07 and FIN-A07.

| Agent | When to use | Model / effort | Tools | Role |
|---|---|---|---|---|
| `ledger-preparer` | A bank, sales or payment export must become proposed entries and a reconciliation | `sonnet` / `medium` | inherits | preparer |
| `close-controller` | A period is to be closed and the checks must run in their order, stopping at the first failure | `sonnet` / `medium` | inherits | preparer |
| `statements-preparer` | A closed trial balance must be mapped to a statements layout under a declared reporting framework, for an accountant's review | `opus` / `high` | inherits | preparer |

| Skill | Returns |
|---|---|
| `/emberdoor-accounting:reconcile-account` | `workpaper.v1`: the reconciliation, with unmatched items listed |
| `/emberdoor-accounting:close-period` | one `check-result.v1` per check and a `workpaper.v1` close file |
| `/emberdoor-accounting:draft-statements` | `workpaper.v1` with `reliance: "prepared-for-professional-review"` |
| `/emberdoor-accounting:record-accounting-policy` | `adr.v1`: the policy chosen, the framework paragraph it points at, the alternatives rejected |

| Check | Exits 1 when | Exits 2 when |
|---|---|---|
| `scripts/close-checklist-check.mjs` | a step has no owner or no evidence path; a later step is done while an earlier one is open | the checklist file is missing |
| `scripts/statements-tie-check.mjs` | an account maps to no statement line; a total differs from the trial balance by more than `finance.tolerances.statements` | the trial balance or the tolerance is missing |
| `scripts/policy-pointer-check.mjs` | a policy has no framework identifier and paragraph pointer with a dated source; a policy reproduces standard text beyond the quotation limit of ROADMAP §2.6 rule 2 | no policy file exists |

#### REQ-CONS-FIN-017 · Accounting: close file and statements-draft checks

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | must | `emberdoor-accounting` | M18 (its checks are the first steps of the close); M76 (flow F22) | maintainer |

As an accountant's client, I want every figure of the statements draft tied to the closed trial
balance, so that the accountant reviews judgements and not arithmetic.

1. **Given** a close checklist in which step 4 is done and step 3 is open, **when** `node plugins/emberdoor-accounting/scripts/close-checklist-check.mjs` runs, **then** it exits 1 and names step 3.
2. **Given** a statements draft in which one account is unmapped, **when** `statements-tie-check.mjs` runs, **then** it exits 1 and names the account.
3. **Given** a draft whose total differs from the trial balance by exactly the configured tolerance, **when** the check runs, **then** it exits 0; one unit above the tolerance, it exits 1 (boundary).
4. **Given** no configured tolerance, **when** the check runs, **then** it exits 2.
5. **Given** a policy file containing a paragraph of standard text longer than the quotation limit, **when** `policy-pointer-check.mjs` runs, **then** it exits 1.

Traces to: FIN-B03, FIN-B07, FIN-A07; `M-GT-09`, `M-FM-10`, `M-RSM-12`; `C-IFRS-01`.

#### REQ-CONS-FIN-018 · Accounting: role agents and skills

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | should | `emberdoor-accounting` | M18 names no agent of its own; these are the first | maintainer |

1. **Given** the plugin, **when** `node scripts/validate-assets.mjs` runs, **then** it passes and the tally has grown by 3 agents and 4 skills.
2. **Given** the fixture `test/fixtures/month-end` (a bank export of 40 lines, 38 of which match ledger entries), **when** `/emberdoor-accounting:reconcile-account` completes, **then** the workpaper validates and lists exactly 2 unmatched items.
3. **Given** a fixture whose trial balance does not tie, **when** `/emberdoor-accounting:close-period` runs, **then** it stops at the trial-balance check with exit 1 and writes no close file.
4. **Given** a period whose close file is absent, **when** `/emberdoor-accounting:draft-statements` runs its first check, **then** the check exits 2.

#### REQ-CONS-FIN-019 · Accounting: gates and communication

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | should | `emberdoor-accounting`; connector gate in `emberdoor-core` | M17 (connector tiers); `REQ-CONS-FIN-011` | maintainer |

Receives: invoice intents from sales (M24), cost data requests from D10. Hands over: the closed
trial balance, by path and hash, to D4 (tax workpapers), D3 (budget reconciliation, M23), D1
(audit file) and D7 (the financial section of a data room). Configuration:
`finance.accounting.chartPath`, `finance.accounting.closeChecklistPath`,
`finance.accounting.framework` (a pointer, never text).

1. **Given** a connector call that posts an entry to the system of record, **when** the connector gate evaluates it, **then** it asks for confirmation and a row is added to the action ledger (Tier 2).
2. **Given** a trial balance changed after the close file was written, **when** `workpaper-verify.mjs` runs on the close file, **then** it exits 1, and every downstream workpaper that cites the old hash is reported stale.
3. **Given** an entry dated inside a closed period, **when** the M18 period-lock check runs, **then** it exits 1.

### 6.5 D3 · Finance: planning, cash and treasury (`emberdoor-economics`, exists)

**Charter.** Know the cash position week by week and say early when the runway ends. The plugin
already estimates, budgets and builds business cases; M23 adds accruals and ledger-to-budget
reconciliation. This department adds the weekly cash basis and the creditor register. It never
states that an entity is solvent or insolvent, and it never ranks creditors: both are questions
for an insolvency professional. Covers FIN-B06 and FIN-F09; FIN-B02, FIN-F07 and FIN-F11 exist.

| Agent | When to use | Model / effort | Tools | Role |
|---|---|---|---|---|
| `treasury-analyst` | A weekly cash forecast, a runway figure or a creditor register is needed from bank and ledger exports | `opus` / `high` | inherits | preparer |

Reused: `business-case-analyst`, `cost-engineer`, `finops-analyst`.

| Skill | Returns |
|---|---|
| `/emberdoor-economics:cash-forecast` | `workpaper.v1`: weekly receipts and payments, each line with its driver, and the runway |
| `/emberdoor-economics:variance-report` | `workpaper.v1`: actual against budget by line, from the M23 reconciliation |

| Check | Exits 1 when | Exits 2 when |
|---|---|---|
| `scripts/cash-forecast-check.mjs` | weeks are not contiguous; a week's opening balance differs from the previous closing balance; week one does not open at the bank export balance within tolerance; a line has no driver | the bank export is missing |
| `scripts/creditor-register-check.mjs` | a creditor row lacks amount, due date or source document; a row carries a priority class with no dated source | the register is missing |

#### REQ-CONS-FIN-020 · Finance: cash forecast and creditor register checks

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | should | `emberdoor-economics` | M23 (cash-flow statement template) | maintainer |

1. **Given** a forecast in which week 5 opens at a balance different from week 4's closing balance, **when** `node plugins/emberdoor-economics/scripts/cash-forecast-check.mjs` runs, **then** it exits 1 and names week 5.
2. **Given** a forecast line with no driver, **when** the check runs, **then** it exits 1.
3. **Given** a forecast whose closing balance falls below zero in a week inside the horizon, **when** the check runs, **then** it exits 0 and its `check-result.v1` carries a signal naming that week (a negative balance is a fact to report, not a format violation).
4. **Given** a creditor row with a priority class and no source, **when** `creditor-register-check.mjs` runs, **then** it exits 1.
5. **Given** no bank export, **when** the forecast check runs, **then** it exits 2.

Traces to: FIN-B06, FIN-F09; `M-RSM-10` ("Cash management solutions", "Prepare trading and cashflow forecasts"), `A-FTI-02` ("liquidity support").

#### REQ-CONS-FIN-021 · Finance: role agent and skills

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | should | `emberdoor-economics` | the five existing agents and five existing skills | maintainer |

1. **Given** the plugin, **when** `node scripts/validate-assets.mjs` runs, **then** it passes and the tally has grown by 1 agent and 2 skills.
2. **Given** the fixture `test/fixtures/thirteen-weeks`, **when** `/emberdoor-economics:cash-forecast` completes, **then** the workpaper validates and `cash-forecast-check.mjs` exits 0 on its output.
3. **Given** a fixture with no budget file, **when** `/emberdoor-economics:variance-report` runs its first check, **then** the check exits 2.

#### REQ-CONS-FIN-022 · Finance: gates and communication

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | could | `emberdoor-economics` | `REQ-CONS-FIN-011` | maintainer |

Receives: the closed trial balance from D2; funding calendars from D10. Hands over: a
`signal.v1` to D7 and to `decision-steward` (emberdoor-business) when the forecast shows a negative
week inside `finance.treasury.horizonWeeks`; a question list for an insolvency professional, as a
workpaper with `reservedAct: "insolvency-appointment"`.

1. **Given** a forecast check result that carries a negative-week signal, **when** the wave closes, **then** a `signal.v1` addressed to D7 exists, or the wave gate fails.
2. **Given** a workpaper containing "the company is insolvent" as Emberdoor's statement, **when** `claims-lint.mjs` runs, **then** it exits 1 with act `insolvency-appointment`.

### 6.6 D4 · Tax (`emberdoor-accounting`, planned by M18 to M22)

**Charter.** Never miss an obligation, and hand the adviser a file instead of a shoebox. The
roadmap plans indirect tax and invoicing through tax packs that ship no rate (M19 to M22). This
department adds the tax calendar, the workpapers from a closed trial balance, the position
register, the cross-border facts register and the personal records pack. `tax-return-filing` and
`tax-representation` are reserved acts in the register; the department prepares for them. Covers
FIN-C01, FIN-C03, FIN-C04, FIN-C06, FIN-C09, FIN-C11 and FIN-C12; FIN-C02 and FIN-C07 are planned.

| Agent | When to use | Model / effort | Tools | Role |
|---|---|---|---|---|
| `tax-compliance-preparer` | The tax calendar must be built or swept, or return workpapers prepared from a closed period under an installed tax pack | `sonnet` / `medium` | inherits | preparer |
| `tax-position-analyst` | A cross-border fact pattern, a related-party transaction, an incentive or an uncertain treatment needs a position memo and a question list for the adviser | `opus` / `high` | inherits | preparer |

Reused: `compliance-engine` (emberdoor-legal) evaluates the controls of a tax pack, as M19 already
assigns; `funding-analyst` for incentive principles.

| Skill | Returns |
|---|---|
| `/emberdoor-accounting:tax-calendar` | `check-result.v1` and one `tracker-item.v1` per obligation falling due inside the warning window |
| `/emberdoor-accounting:prepare-tax-workpapers` | `workpaper.v1` with `reservedAct: "tax-return-filing"` and review required |
| `/emberdoor-accounting:tax-position-memo` | `workpaper.v1` and one `risk.v1` per uncertain position |
| `/emberdoor-accounting:personal-tax-pack` | `workpaper.v1`: an index of a person's income, deduction and payment records for a tax year |

| Check | Exits 1 when | Exits 2 when |
|---|---|---|
| `scripts/tax-calendar-check.mjs` | an obligation lacks jurisdiction, tax type, period, owner or a due-date rule with a dated source; an obligation is past due with no filing evidence | the calendar is missing, or no pack exists for a listed jurisdiction |
| `scripts/tax-workpaper-check.mjs` | a figure does not tie to the trial balance hash it cites; an adjustment has no basis reference | a rate cell is empty and no rate table is configured (as M19 requires) |
| `scripts/position-register-check.mjs` | a position lacks facts, an authority pointer with a dated source, an uncertainty level or an adviser question | the register is missing |
| `scripts/crossborder-facts-check.mjs` | a declared fact contradicts another register (an entity listed here and absent from the entity register of D5) | the facts register is missing. An unanswered fact is not a failure: it is reported `undetermined` with an `ask:` (status `review`, exit 0) |

#### REQ-CONS-FIN-023 · Tax: calendar and position register checks

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | must | `emberdoor-accounting` | M76 (flow F26, the tax calendar); M19 to M22 (pack data) | maintainer |

As a taxpayer, I want every obligation of my jurisdictions on one calendar with the source of its
due date, so that nothing falls due unseen and no date rests on memory.

1. **Given** an obligation whose due date is written as a literal with no source, **when** `node plugins/emberdoor-accounting/scripts/tax-calendar-check.mjs` runs, **then** it exits 1 and names the row.
2. **Given** an obligation past its due date with no filing evidence, **when** the check runs, **then** it exits 1.
3. **Given** an obligation due exactly `finance.tax.warnDays` days ahead, **when** the check runs, **then** it is reported in the window; one day further, it is not (boundary).
4. **Given** a calendar row for a jurisdiction with no tax pack, **when** the check runs, **then** it exits 2 and names the jurisdiction.
5. **Given** a position with no adviser question, **when** `position-register-check.mjs` runs, **then** it exits 1.

Traces to: FIN-C01, FIN-C11; `M-PWC-13` (pre-audit prevention), `M-FM-12`, `M-BDO-03`.

#### REQ-CONS-FIN-024 · Tax: workpaper checks, role agents and skills

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | should | `emberdoor-accounting` | M18 (the journal format) | maintainer |

1. **Given** the plugin, **when** `node scripts/validate-assets.mjs` runs, **then** it passes and the tally has grown by 2 agents and 4 skills for this department.
   - *Amendment, 2026-12-31, by the coordinating agent, not yet confirmed by the maintainer.* Three skills are right, not four:
     `prepare-tax-questions` does the work of two, the tax calendar and the memo of the positions, because both end in the same
     questions for the adviser. The other two are `prepare-tax-workpapers` and `personal-tax-pack`. No fourth skill is written to
     reach the number.
2. **Given** a workpaper figure that cites a trial-balance hash different from the closed one, **when** `tax-workpaper-check.mjs` runs, **then** it exits 1.
3. **Given** a workpaper with an empty rate cell and no configured rate table, **when** the check runs, **then** it exits 2, never 0.
4. **Given** the output of `/emberdoor-accounting:prepare-tax-workpapers` on any fixture, **when** it is validated, **then** `professionalReview.required` is `true` and `reliance` is `prepared-for-professional-review`.
5. **Given** the fixture `test/fixtures/sole-trader-year`, **when** `/emberdoor-accounting:personal-tax-pack` completes, **then** the index lists every record file with a hash and the workpaper states no amount of tax due.

Traces to: FIN-C09, FIN-C12; `M-EY-13`, `M-KPMG-18`.

#### REQ-CONS-FIN-025 · Tax: cross-border facts, position files, gates and communication

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | should | `emberdoor-accounting`; connector gate in `emberdoor-core` | M17; `REQ-CONS-FIN-009`, `-011` | maintainer |

Receives: the closed trial balance from D2; entity and contract facts from D5; incentive facts
from D10; deal structure questions from D7. Hands over: the tax section of a data room to D7;
obligations to the calendar of D11; a `signal.v1` to D5 when a cross-border fact changes (a
first customer, employee or server in a new country). Configuration: `finance.tax.warnDays`,
`finance.tax.calendarPath`, `finance.tax.rateTables`.

1. **Given** a cross-border facts register in which the question "where are staff located" is unanswered, **when** `crossborder-facts-check.mjs` runs, **then** that fact is reported `undetermined` with an `ask:`, the status is `review` and the exit code is 0; with the register file absent the exit code is 2.
2. **Given** a new country added to the facts register, **when** the wave closes, **then** a `signal.v1` addressed to D5 exists.
3. **Given** a connector call that submits a return or a payment to a tax authority, **when** the connector gate evaluates it, **then** it asks for confirmation, states the review status of the related workpaper, and adds a ledger row.
4. **Given** a position memo that states a rate with no `[src:]` reference, **when** `dated-values-check.mjs` runs, **then** it exits 1.

Traces to: FIN-C03, FIN-C04, FIN-C06; `C-OECD-03`, `M-PWC-13` ("ensuring documentary evidence supports the purpose and steps of the transaction").

### 6.7 D5 · Legal services (`emberdoor-legal`, exists)

**Charter.** Know what was signed, what each entity owes its registry, and where a draft departs
from the positions the user already decided. The plugin assesses a codebase against packs today;
M30 plans the contract and obligation registers. This department adds the entity register, the
statutory calendar and contract review against the user's own playbook. `legal-advice` and
`legal-representation` are reserved: a review states where a clause differs from the playbook and
never whether a clause is valid, enforceable or sufficient. Covers FIN-D05 and extends FIN-D01;
FIN-D04 and FIN-D08 exist.

| Agent | When to use | Model / effort | Tools | Role |
|---|---|---|---|---|
| `contract-analyst` | A draft or signed contract must be compared with the playbook, or its dates and obligations extracted into the register | `opus` / `high` | inherits; `disallowedTools: Write, Edit, NotebookEdit` (as the five existing agents of this plugin) | reviewer |
| `entity-records-preparer` | The entity register or the statutory calendar must be built or swept, or minutes and resolutions drafted for an officer to sign | `sonnet` / `medium` | inherits | preparer |

Reused: `compliance-engine`, `privacy-engineer`, `licence-analyst`, `ai-governance-analyst`,
`accessibility-compliance-analyst`.

| Skill | Returns |
|---|---|
| `/emberdoor-legal:contract-register` | `check-result.v1` of the M30 register check and one `tracker-item.v1` per notice date inside the window |
| `/emberdoor-legal:review-contract` | `review.v1`: one `finding.v1` per deviation, with the clause location and the playbook position it differs from |
| `/emberdoor-legal:entity-register` | `check-result.v1` and a `workpaper.v1` statutory calendar |

| Check | Exits 1 when | Exits 2 when |
|---|---|---|
| `scripts/entity-register-check.mjs` | an entity lacks legal form, jurisdiction, registration identifier, officers, registered address or year end; a statutory obligation has no due-date rule with a dated source | the register is missing |
| `scripts/playbook-check.mjs` | a playbook topic lacks a preferred position, a fallback, a walk-away point or a named approver | no playbook exists (the review skill then stops) |

#### REQ-CONS-FIN-026 · Legal: entity register and statutory calendar checks

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | must | `emberdoor-legal` | M30 (contract and obligation registers, renewal sweep) | maintainer |

As the officer of a small company, I want each entity's registry obligations on a calendar with
their sources, so that an annual filing is never missed because nobody was told it existed.

1. **Given** an entity with no registration identifier, **when** `node plugins/emberdoor-legal/scripts/entity-register-check.mjs` runs, **then** it exits 1 and names the entity.
2. **Given** a statutory obligation whose due date has no source, **when** the check runs, **then** it exits 1.
3. **Given** an entity in a jurisdiction with no installed pack, **when** the check runs, **then** that entity's obligations are reported "could not measure" and the exit code is 2 (`REQ-CONS-FIN-009`).
4. **Given** a register with one entity and every field present, **when** the check runs, **then** it exits 0 (boundary: the smallest register).
5. **Given** a playbook topic with no walk-away point, **when** `playbook-check.mjs` runs, **then** it exits 1.

Traces to: FIN-D05; `M-FM-13` ("Legal sanity checks and yearly follow-up of legal requirements for all your subsidiaries"), `M-RSM-12`, `B-PKF-02`, `B-GTBHARAT-03`.

#### REQ-CONS-FIN-027 · Legal: role agents and skills

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | should | `emberdoor-legal` | the five existing agents and four existing skills | maintainer |

1. **Given** the plugin, **when** `node scripts/validate-assets.mjs` runs, **then** it passes and the tally has grown by 2 agents and 3 skills.
2. **Given** the fixture `test/fixtures/supplier-agreement` and a playbook with a liability position, **when** `/emberdoor-legal:review-contract` completes, **then** the `review.v1` validates and every finding carries a clause location and a playbook topic.
3. **Given** the same fixture and no playbook, **when** the skill runs its first check, **then** the check exits 2 and no review is written.
4. **Given** the output of the skill, **when** `claims-lint.mjs` runs on it, **then** it exits 0: the output holds no statement on validity or enforceability.

#### REQ-CONS-FIN-028 · Legal: gates and communication

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | should | `emberdoor-legal`; gates in `emberdoor-core` | M17; `REQ-CONS-FIN-002`, `-011` | maintainer |

Receives: a `signal.v1` from D4 when a new country appears; document requests from D7; vendor and
processor facts from procurement (M29). Hands over: obligations to the calendar of D11; contract
facts (term, renewal, payment terms) to D2 and D3; the legal section of a data room to D7.
Configuration: `finance.legal.playbookPath`, `finance.legal.entityRegisterPath`,
`finance.legal.noticeWindowDays`.

1. **Given** a review finding that contains "this clause is unenforceable", **when** `claims-lint.mjs` runs, **then** it exits 1 with act `legal-advice`.
2. **Given** a connector call that sends a document for signature or submits a registry filing, **when** the connector gate evaluates it, **then** it asks for confirmation and adds a ledger row.
3. **Given** a contract whose notice date falls inside `finance.legal.noticeWindowDays` with no recorded decision, **when** the M30 check runs, **then** it exits 1.

### 6.8 D6 · Risk and regulatory compliance (`emberdoor-risk`, new)

**Charter.** Keep the enterprise view of risk, the map from each obligation to a control and its
evidence, the programme file of a project that is itself an obliged entity for financial-crime
rules, and the continuity plan. The roadmap plans the standards side (M59 for continuity and risk
standards, M61 and M78 for the obligations register); this department is the function that uses
them. It never decides whether a report to an authority must be made
(`suspicious-activity-report`): that decision belongs to the officer the user names. Covers
FIN-E05 and, through planned milestones, FIN-E01, FIN-E03, FIN-E07.

| Agent | When to use | Model / effort | Tools | Role |
|---|---|---|---|---|
| `obligations-analyst` | Obligations must be mapped to controls, owners and evidence, or a regulatory change assessed against the map | `opus` / `high` | inherits | preparer |
| `financial-crime-analyst` | A product that moves or holds customers' money needs its programme file: business risk assessment, customer risk-rating method, and a test for every screening and monitoring rule in the code | `opus` / `high` | inherits | preparer |
| `resilience-planner` | Critical activities, their dependencies and recovery objectives must be recorded, or an exercise planned and logged | `sonnet` / `medium` | inherits | preparer |

Reused: `risk-manager` (emberdoor-pmo) for the mechanics of the register; `compliance-engine` for
pack controls; `sre-planner` (emberdoor-quality) for technical recovery.

| Skill | Returns |
|---|---|
| `/emberdoor-risk:enterprise-risk-register` | one `risk.v1` per risk, with enterprise categories instead of delivery categories |
| `/emberdoor-risk:map-obligations` | `workpaper.v1` (the map) and the engine's `compliance-check.v1` records where a pack control exists |
| `/emberdoor-risk:financial-crime-file` | `workpaper.v1` with the programme file and the rule-test inventory |
| `/emberdoor-risk:plan-continuity` | `plan.v1`: activities, dependencies, recovery steps, the next exercise |

| Check | Exits 1 when | Exits 2 when |
|---|---|---|
| `scripts/risk-register-check.mjs` | a risk has no owner, no treatment, or a review date in the past | the register is missing |
| `scripts/obligations-map-check.mjs` | an obligation maps to no control (the M78 exit criterion); an obligation has no dated source or no owner | the map is missing |
| `scripts/fincrime-file-check.mjs` | a required section is absent; a rating factor has no documented rationale; a screening or monitoring rule in the inventory has no test; no responsible officer is named | the profile fact `org.aml-obliged` is unset (when it is `false` the check exits 0 with "not applicable") |
| `scripts/continuity-check.mjs` | a critical activity has no recovery objective, no dependency list, or a last exercise older than `finance.risk.exerciseIntervalDays` | the interval is not configured |

#### REQ-CONS-FIN-029 · Risk: register, obligations map and programme-file checks

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | must | `emberdoor-risk` | M59 (risk-register lint shared with `risk.v1`); M78 (flow F35) | maintainer |

As the person answerable for a regulated product, I want each rule in my screening and monitoring
code tied to a test and to the obligation it serves, so that an examiner can follow the line from
the obligation to the running control.

1. **Given** a rule inventory with twelve rules and eleven tests, **when** `node plugins/emberdoor-risk/scripts/fincrime-file-check.mjs` runs, **then** it exits 1 and names the untested rule.
2. **Given** a profile in which `org.aml-obliged` is unset, **when** the check runs, **then** it exits 2 and names the missing fact; with the fact `false` it exits 0 and reports "not applicable".
3. **Given** an obligation that maps to no control, **when** `obligations-map-check.mjs` runs, **then** it exits 1.
4. **Given** a risk whose review date is the run date, **when** `risk-register-check.mjs` runs, **then** it exits 0; one day earlier it exits 1 (boundary).
5. **Given** a critical activity with no recovery objective, **when** `continuity-check.mjs` runs, **then** it exits 1.

Traces to: FIN-E01, FIN-E03, FIN-E05, FIN-E07; `M-RSM-08` (risk rating methodology, independent testing, look-back projects), `A-OW-03`, `A-PROT-05`, `C-COSO-02`.

#### REQ-CONS-FIN-030 · Risk: role agents and skills

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | should | `emberdoor-risk` | `plugins/emberdoor-pmo/agents/risk-manager.md` (reused, not copied) | maintainer |

1. **Given** the plugin, **when** `node scripts/validate-assets.mjs` runs, **then** it passes and the tally has grown by 3 agents and 4 skills for this department.
2. **Given** the fixture `test/fixtures/payments-app`, **when** `/emberdoor-risk:financial-crime-file` completes, **then** the workpaper validates and `fincrime-file-check.mjs` exits 0 on it.
3. **Given** the output of `/emberdoor-risk:enterprise-risk-register`, **when** each record is validated, **then** each is a valid `risk.v1` with an owner and a review date.
4. **Given** a fixture with no critical activity declared, **when** `/emberdoor-risk:plan-continuity` runs its first check, **then** the check exits 2 and no plan is written.

#### REQ-CONS-FIN-031 · Risk: gates and communication

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | could | `emberdoor-risk`; gates in `emberdoor-core` | `REQ-CONS-FIN-002`, `-011` | maintainer |

Receives: findings from D1; vendor facts from procurement (M29); a `signal.v1` from any department
that meets a new obligation. Hands over: control gaps to the owning department as `handoff.v2`;
the obligations with dates to D11; the top risks to `decision-steward` for the board pack (M32).
Configuration: `finance.risk.exerciseIntervalDays`, `finance.risk.registerPath`, the profile fact
`org.aml-obliged`.

1. **Given** a programme-file workpaper containing "no report to the authority is required", **when** `claims-lint.mjs` runs, **then** it exits 1 with act `suspicious-activity-report`.
2. **Given** an obligation added to the map with a due date, **when** the wave closes, **then** the calendar of D11 holds the item, or a `signal.v1` to D11 is listed as undelivered.

### 6.9 D7 · Deals and transactions (`emberdoor-deals`, new)

**Charter.** Prepare a project to be bought, sold or funded, and look hard at a small target
before buying it. `emberdoor-growth` already prepares a fundraise and its data room. This
department owns the data room as a checked artifact, the diligence review of a target's exports,
an indicative valuation for the owner's own decision, and the arithmetic of a completion
statement. It arranges and negotiates nothing, and it issues no valuation that anyone else may
rely on (`valuation-for-reliance`, `fairness-opinion`). Covers FIN-F02, FIN-F05, FIN-F14,
FIN-C05 and FIN-D02; FIN-F03, FIN-F04, FIN-F07 and FIN-F11 exist.

| Agent | When to use | Model / effort | Tools | Role |
|---|---|---|---|---|
| `diligence-analyst` | A request list must be run against a data room or a target's exports, and each red flag tied to a document | `opus` / `high` | inherits; `disallowedTools: Write, Edit, NotebookEdit` | reviewer |
| `valuation-modeler` | The owner needs a value range for a decision of their own, with every assumption sourced or signed as their judgement | `opus` / `high` | inherits | preparer |
| `transaction-coordinator` | The data room index, the question-and-answer log or a completion statement must be built and kept consistent | `sonnet` / `medium` | inherits | preparer |

Reused: `fundraising-strategist` (emberdoor-growth); `licence-analyst` and `contract-analyst`
(emberdoor-legal); `appsec-reviewer` (emberdoor-dev) for the technical workstream;
`tax-position-analyst` (D4); `treasury-analyst` (D3).

| Skill | Returns |
|---|---|
| `/emberdoor-deals:build-data-room` | `workpaper.v1` index and an evidence pack |
| `/emberdoor-deals:run-diligence` | `review.v1` with findings per workstream, and one `handoff.v2` per workstream delegated to another department |
| `/emberdoor-deals:indicative-valuation` | `workpaper.v1` with `reliance: "internal-use-only"` |
| `/emberdoor-deals:check-completion-statement` | `check-result.v1` |

| Check | Exits 1 when | Exits 2 when |
|---|---|---|
| `scripts/data-room-check.mjs` | a request-list item has neither a document with a hash nor "none exists" with the name of who confirmed it; an indexed document's hash differs from the file | the request list is missing |
| `scripts/valuation-workbook-check.mjs` | an assumption has neither a dated source nor a named owner's judgement; one method is used with no stated reason; a key assumption has no sensitivity row; the result is a single figure instead of a range; the non-reliance statement is absent | the workbook is unparseable |
| `scripts/completion-statement-check.mjs` | a line does not follow from the definitions file; an adjustment cites no definition | the definitions file is missing |

#### REQ-CONS-FIN-032 · Deals: data room, diligence and completion checks

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | should | `emberdoor-deals` | `plugins/emberdoor-growth/skills/prepare-fundraise/SKILL.md` (data room and cut list) | maintainer |

As a founder entering a transaction, I want every item a counterparty will ask for either in the
room with a hash or explicitly recorded as not existing, so that diligence finds no surprise that
I could have found first.

1. **Given** a request list of thirty items with twenty-nine answered, **when** `node plugins/emberdoor-deals/scripts/data-room-check.mjs` runs, **then** it exits 1 and names the open item.
2. **Given** an item answered "none exists" with no name, **when** the check runs, **then** it exits 1.
3. **Given** a document changed after indexing, **when** the check runs, **then** it exits 1 and names the document.
4. **Given** a completion statement whose net debt line includes an item absent from the definitions file, **when** `completion-statement-check.mjs` runs, **then** it exits 1.
5. **Given** a request list with zero items, **when** the data-room check runs, **then** it exits 2 (boundary: an empty list is not a complete room).

The request list has one section per workstream: financial (the headings of `M-RSM-11`), tax
(FIN-C05), legal (FIN-D02), technology and licences, people, data protection.

Traces to: FIN-F02, FIN-F03, FIN-F14, FIN-C05, FIN-D02; `M-RSM-11`, `M-EY-16`, `M-GT-10`.

#### REQ-CONS-FIN-033 · Deals: role agents and skills

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | should | `emberdoor-deals` | — | maintainer |

1. **Given** the plugin, **when** `node scripts/validate-assets.mjs` runs, **then** it passes and the tally has grown by 3 agents and 4 skills.
2. **Given** the fixture `test/fixtures/small-target` (ledger, contracts and repository exports with three seeded defects), **when** `/emberdoor-deals:run-diligence` completes, **then** the `review.v1` validates and each of the three defects appears as a finding with a document reference.
3. **Given** the same fixture, **when** the skill completes, **then** a `handoff.v2` addressed to `licence-analyst` exists for the licence workstream.
4. **Given** a fixture with no request list, **when** `/emberdoor-deals:build-data-room` runs its first check, **then** the check exits 2.

#### REQ-CONS-FIN-034 · Deals: valuation boundary, gates and communication

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | should | `emberdoor-deals`; gates in `emberdoor-core` | `REQ-CONS-FIN-002`, `-004`, `-005` | maintainer |

Source of authority for the boundary: the valuation standards treat the scope of work, the bases
of value and reporting as requirements of every assignment (`C-IVSC-01`), and firms sell
"independent valuation opinions" and fairness opinions as distinct deliverables (`M-KPMG-15`,
`M-EY-14`, `A-KROLL-01`, `A-FTI-03`). Receives: the closed trial balance and forecasts from D2
and D3; tax and legal sections from D4 and D5. Hands over: findings to the owning departments;
the valuation range to `business-case-analyst` and `decision-steward`. Configuration:
`finance.deals.requestListPath`, `finance.deals.definitionsPath`.

1. **Given** a valuation workbook under a mandate whose `intendedUsers` is `["self"]`, **when** the workpaper is written with `reliance: "internal-use-only"`, **then** it validates.
2. **Given** the same workbook under a mandate whose `intendedUsers` includes `counterparty`, **when** the workpaper is written without a required professional review, **then** the write is refused.
3. **Given** a workbook whose result is one figure, **when** `valuation-workbook-check.mjs` runs, **then** it exits 1; with a low and a high value it exits 0 (boundary).
4. **Given** a workbook text containing "fair value of the company is", **when** `claims-lint.mjs` runs, **then** it exits 1 with act `valuation-for-reliance`.

### 6.10 D8 · Forensic and integrity (`emberdoor-risk`, new)

**Charter.** When something may have gone wrong with money or records, keep what was alleged,
what was collected and what was found apart, and keep the evidence intact. Digital forensics on
systems belongs to `emberdoor-security` (M39); speak-up handling and anti-bribery controls are
planned by M61 and M78. This department owns the investigation file and the fraud risk
assessment. Conclusions on liability, and any `expert-testimony`, belong to counsel and to a
named expert. Covers FIN-G01; FIN-G02, FIN-G04 and FIN-G05 are planned.

| Agent | When to use | Model / effort | Tools | Role |
|---|---|---|---|---|
| `investigation-analyst` | An allegation or an anomaly needs a fact-finding file, and each finding must survive an attempt to refute it before it is recorded | `opus` / `xhigh` | inherits; `disallowedTools: Write, Edit, NotebookEdit` | reviewer |

Reused: `evidence-grader` (emberdoor-business), `evidence-verifier` (emberdoor-research),
`privacy-engineer` (emberdoor-legal) because an investigation processes personal data.

| Skill | Returns |
|---|---|
| `/emberdoor-risk:open-investigation-file` | `workpaper.v1`: the allegation as stated, the scope, the custodians, the preservation list |
| `/emberdoor-risk:assess-fraud-risk` | one `risk.v1` per scheme, each tied to the control that would prevent or detect it |

| Check | Exits 1 when | Exits 2 when |
|---|---|---|
| `scripts/evidence-log-check.mjs` | a log line lacks sequence, time, collector, source or SHA-256; a line's link to the previous line is broken; an evidence file's hash differs from the log | the log is missing |
| `scripts/investigation-file-check.mjs` | a finding cites no evidence identifier; the conclusions section names no human role as its author | the file is missing |

#### REQ-CONS-FIN-035 · Forensic: evidence log and investigation file checks

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | could | `emberdoor-risk` | new; M39 plans an evidence-preservation preflight on incident runbooks and defines no evidence log | maintainer |

1. **Given** an evidence log in which line 7's link does not match line 6, **when** `node plugins/emberdoor-risk/scripts/evidence-log-check.mjs` runs, **then** it exits 1 and names line 7.
2. **Given** an evidence file modified after collection, **when** the check runs, **then** it exits 1 and names the file.
3. **Given** a finding with no evidence identifier, **when** `investigation-file-check.mjs` runs, **then** it exits 1.
4. **Given** a log with one line and a matching file, **when** the check runs, **then** it exits 0 (boundary).

Traces to: FIN-G01; `M-PWC-06` ("Determine facts quickly and accurately"), `M-GT-06`, `M-KPMG-13`.

#### REQ-CONS-FIN-036 · Forensic: role agent and skills

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | could | `emberdoor-risk` | — | maintainer |

1. **Given** the plugin, **when** `node scripts/validate-assets.mjs` runs, **then** it passes and the tally has grown by 1 agent and 2 skills for this department.
2. **Given** the fixture `test/fixtures/duplicate-payments` (a ledger with two seeded duplicate payments and one look-alike that is legitimate), **when** `investigation-analyst` completes, **then** its `review.v1` holds two findings and records the look-alike as examined and refuted.
3. **Given** the output of `/emberdoor-risk:assess-fraud-risk`, **when** each record is validated, **then** each `risk.v1` names a control or states that none exists.

#### REQ-CONS-FIN-037 · Forensic: gates and communication

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | could | `emberdoor-risk`; gates in `emberdoor-core` | the protected-path gate (`hooks/guard-write.mjs`) | maintainer |

Receives: anomalies from D2 (unmatched items), D1 (control exceptions) and the speak-up flow
(M78). Hands over: control weaknesses to D6; system evidence requests to `emberdoor-security`;
a `signal.v1` to `privacy-engineer` when the file holds personal data. Configuration:
`finance.forensic.filePath`.

1. **Given** a write to a file under `finance.forensic.filePath` by an agent other than the one named in the mandate, **when** the protected-path gate evaluates it, **then** it asks.
2. **Given** an investigation workpaper containing "committed fraud" as Emberdoor's statement about a named person, **when** `claims-lint.mjs` runs, **then** it exits 1.
3. **Given** an investigation file opened with personal data in scope, **when** the wave closes, **then** a `signal.v1` addressed to `privacy-engineer` exists.

### 6.11 D9 · Actuarial and quantitative models (`emberdoor-risk`, new)

**Charter.** A model that prices, reserves, scores or values is code, and its numbers are only as
good as its assumptions and its reproducibility. This department reviews a model's
implementation independently of whoever built it. It gives no `actuarial-opinion`: the standards
body itself calls its standards "model standards" that bind through national associations
(`C-IAA-02`), and firms count their "credentialed actuaries" (`A-OW-02`). Covers FIN-H01 and
FIN-E04.

| Agent | When to use | Model / effort | Tools | Role |
|---|---|---|---|---|
| `quantitative-model-reviewer` | A pricing, reserving, credit, capital or valuation model must be re-performed and challenged by someone who did not build it | `opus` / `xhigh` | inherits; `disallowedTools: Write, Edit, NotebookEdit` | reviewer |

Reused: `model-evaluator` and `data-analyst` (emberdoor-data); `business-case-analyst`.

| Skill | Returns |
|---|---|
| `/emberdoor-risk:review-quant-model` | `review.v1`: reproduction result, challenged assumptions, sensitivity, stated limits |
| `/emberdoor-risk:register-assumptions` | `check-result.v1` and a `workpaper.v1` assumptions register |

| Check | Exits 1 when | Exits 2 when |
|---|---|---|
| `scripts/assumptions-register-check.mjs` | an assumption lacks value, unit, date set, review date, or either a dated source or a named owner's judgement; a table-based assumption names no publisher and edition | the register is missing |
| `scripts/model-repro-check.mjs` | two runs with the recorded seed and input hashes give different output hashes | no seed or no input hash is recorded |

#### REQ-CONS-FIN-038 · Models: assumptions register and reproducibility checks

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | could | `emberdoor-risk` | `emberdoor-data` reproducibility practice | maintainer |

1. **Given** an assumption with a value and no source or owner, **when** `node plugins/emberdoor-risk/scripts/assumptions-register-check.mjs` runs, **then** it exits 1.
2. **Given** a model run twice with the recorded seed and inputs, **when** `model-repro-check.mjs` compares the outputs, **then** it exits 0 if the hashes are equal and 1 if they differ.
3. **Given** a model with no recorded seed, **when** the check runs, **then** it exits 2.
4. **Given** an assumption whose review date is the run date, **when** the register check runs, **then** it exits 0; one day earlier it exits 1 (boundary).

Traces to: FIN-H01, FIN-E04; `A-MILL-05` ("Model review and adjustment", "Regulatory assistance and model reviews"), `A-OW-02` ("actuarial assumption reviews"), `C-IAA-02` ("ISAP 1A – Governance of Models").

#### REQ-CONS-FIN-039 · Models: role agent and skills

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | could | `emberdoor-risk` | — | maintainer |

1. **Given** the plugin, **when** `node scripts/validate-assets.mjs` runs, **then** it passes and the tally has grown by 1 agent and 2 skills for this department.
2. **Given** the fixture `test/fixtures/reserving-model` with one seeded formula error, **when** `/emberdoor-risk:review-quant-model` completes, **then** the `review.v1` validates and holds a finding that locates the error.
3. **Given** a review of a workpaper produced by the same agent, **when** `separation-check.mjs` runs, **then** it exits 1.

#### REQ-CONS-FIN-040 · Models: gates and communication

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | could | `emberdoor-risk`; gates in `emberdoor-core` | `REQ-CONS-FIN-002`, `-011` | maintainer |

Receives: models from `emberdoor-data`, from D7 (valuation workbooks) and from D3. Hands over:
findings to the model's author as `handoff.v2`; a model's limits to D6 as risks.

1. **Given** a model review containing "the reserves are adequate", **when** `claims-lint.mjs` runs, **then** it exits 1 with act `actuarial-opinion`.
2. **Given** a `review.v1` with a finding at or above `finance.assurance.escalateAt`, **when** the wave closes, **then** a `handoff.v2` to the model's author exists.

### 6.12 D10 · Grants and public funding (`emberdoor-economics`, exists)

**Charter.** Decide with evidence whether a call fits, and claim only costs that the call's own
rules and the project's own records support. `funding-analyst` already states the principles and
never a programme's current rates. This department adds the call's rules as a dated data file,
the screening record and the periodic cost statement. Covers FIN-I01 and FIN-C08.

| Agent | When to use | Model / effort | Tools | Role |
|---|---|---|---|---|
| `grant-reporting-preparer` | A reporting period has ended and the cost statement must be built from timesheets and ledger entries under the call's rules file | `sonnet` / `medium` | inherits | preparer |

Reused: `funding-analyst` (existing, `opus` / `high`); `audit-file-preparer` (D1) when a grant
auditor sends a request list.

| Skill | Returns |
|---|---|
| `/emberdoor-economics:screen-funding-call` | `workpaper.v1`: each eligibility criterion quoted with its source, the project fact, and `met`, `not-met` or `undetermined`; no overall conclusion |
| `/emberdoor-economics:grant-cost-statement` | `workpaper.v1` and an evidence pack for the period |

| Check | Exits 1 when | Exits 2 when |
|---|---|---|
| `scripts/call-rules-check.mjs` | a rule has no quoted text, source, retrieval date or expiry; a rate or ceiling has no source | the rules file is missing |
| `scripts/timesheet-check.mjs` | hours for a person on a day exceed `finance.grants.dailyCapacityHours`; hours fall on a day recorded as absence; a timesheet lacks its approver and approval date; the approver is the person | no timesheet exists for the period |
| `scripts/cost-statement-check.mjs` | a cost line ties to no ledger entry and document; a category is absent from the rules file or marked ineligible there; a category total exceeds its budget with no amendment reference | the ledger export is missing |

#### REQ-CONS-FIN-041 · Grants: call screening and cost-statement checks

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | must | `emberdoor-economics` | `plugins/emberdoor-economics/agents/funding-analyst.md` | maintainer |

As the lead of a funded project, I want every claimed cost tied to a ledger entry, a document and
a rule of the call, so that a grant audit finds nothing I did not already check.

1. **Given** a rules file in which a ceiling has no source, **when** `node plugins/emberdoor-economics/scripts/call-rules-check.mjs` runs, **then** it exits 1.
2. **Given** a timesheet with more hours on a day than the configured capacity, **when** `timesheet-check.mjs` runs, **then** it exits 1; with hours equal to the capacity it exits 0 (boundary).
3. **Given** a timesheet approved by the person it belongs to, **when** the check runs, **then** it exits 1.
4. **Given** a cost line in a category the rules file marks ineligible, **when** `cost-statement-check.mjs` runs, **then** it exits 1 and names the line.
5. **Given** no rules file, **when** any of the three checks runs, **then** it exits 2: without the call's rules nothing can be judged.

Traces to: FIN-I01, FIN-C08; `M-FM-11`, `M-RSM-14` (documentation list), `B-ANDERSEN-02`, `C-IAASB-03` (funding bodies use agreed-upon procedures reports).

#### REQ-CONS-FIN-042 · Grants: role agent and skills

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | should | `emberdoor-economics` | — | maintainer |

1. **Given** the plugin, **when** `node scripts/validate-assets.mjs` runs, **then** it passes and the tally has grown by 1 agent and 2 skills for this department.
2. **Given** the fixture `test/fixtures/funded-project-q1`, **when** `/emberdoor-economics:grant-cost-statement` completes, **then** the workpaper validates and all three checks exit 0 on its inputs.
3. **Given** the output of `/emberdoor-economics:screen-funding-call`, **when** `claims-lint.mjs` and `dated-values-check.mjs` run on it, **then** both exit 0: it holds no statement that the project is eligible and no unsourced value.

#### REQ-CONS-FIN-043 · Grants: gates and communication

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | could | `emberdoor-economics`; connector gate in `emberdoor-core` | M17; `REQ-CONS-FIN-011` | maintainer |

Receives: ledger entries from D2; the repository's own history as activity evidence. Hands over:
reporting dates to D11; the incentive facts to D4; the request list of a grant audit to D1.
Configuration: `finance.grants.rulesPath`, `finance.grants.dailyCapacityHours`,
`finance.grants.timesheetPath`.

1. **Given** a connector call that submits a claim or a report to a funder's portal, **when** the connector gate evaluates it, **then** it asks for confirmation and adds a ledger row.
2. **Given** a rules file whose `expires` has passed, **when** a cost-statement check loads it, **then** the status is `fail` and the exit code is 1.

### 6.13 D11 · Managed compliance (`emberdoor-business`, exists)

**Charter.** A firm's managed service is somebody else running the recurring work. For one
person it is one calendar that every department feeds and one pack per period that shows what
was due, what was evidenced and what is open. It states no conclusion on compliance. Covers
FIN-J01.

| Agent | When to use | Model / effort | Tools | Role |
|---|---|---|---|---|
| `compliance-calendar-operator` | The departments' calendars must be merged and swept, and due items turned into tracker items | `haiku` / `low` | inherits | preparer |

Reused: `decision-steward` and `evidence-grader` (emberdoor-business); `tracker-operator`
(emberdoor-pmo).

| Skill | Returns |
|---|---|
| `/emberdoor-business:sweep-obligations` | `check-result.v1` and one `tracker-item.v1` per item due inside the window |
| `/emberdoor-business:period-compliance-pack` | an evidence pack and a `workpaper.v1` summary: due, evidenced, open |

| Check | Exits 1 when | Exits 2 when |
|---|---|---|
| `scripts/obligations-calendar-check.mjs` | an item has no owner, no due-date rule with a dated source, or is past due with no evidence path; the same obligation appears from two departments with different dates | a department that is enabled has no readable calendar |

#### REQ-CONS-FIN-044 · Managed compliance: one obligations calendar, swept

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | must | `emberdoor-business` | `scripts/review-due.mjs` (the sweep shape); M29, M30 and M76 sweeps | maintainer |

As a person running a project alone, I want one list of everything that falls due, from tax to
registry to contract notices to grant reports, so that no obligation depends on my remembering
which department owns it.

1. **Given** calendars from D4, D5 and D10 and the vendor renewals of M29, **when** `node plugins/emberdoor-business/scripts/obligations-calendar-check.mjs` runs, **then** it prints one merged list ordered by due date and exits 0 when nothing is overdue.
2. **Given** an item past due with no evidence path, **when** the check runs, **then** it exits 1 and names the item and its department.
3. **Given** the same obligation listed by two departments with different dates, **when** the check runs, **then** it exits 1 and names both rows.
4. **Given** an enabled department whose calendar file is missing, **when** the check runs, **then** it exits 2 and never reports that department as clean.
5. **Given** an item due exactly on the last day of the window, **when** the check runs, **then** the item is inside the window (boundary).

Traces to: FIN-J01; `M-PWC-11`, `M-KPMG-20`, `M-EY-08`, `B-GTBHARAT-03` (a compliance management tool), `M-FM-10`.

#### REQ-CONS-FIN-045 · Managed compliance: role agent and skills

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | should | `emberdoor-business` | the three existing agents and four existing skills | maintainer |

1. **Given** the plugin, **when** `node scripts/validate-assets.mjs` runs, **then** it passes and the tally has grown by 1 agent and 2 skills.
2. **Given** a fixture with three items inside the window, **when** `/emberdoor-business:sweep-obligations` completes, **then** exactly three `tracker-item.v1` records validate.
3. **Given** the summary written by `/emberdoor-business:period-compliance-pack`, **when** `claims-lint.mjs` runs on it, **then** it exits 0.

#### REQ-CONS-FIN-046 · Managed compliance: gates and communication

| Kind | Priority | Host | Extends | Owner |
|---|---|---|---|---|
| functional | could | `emberdoor-business` (`hooks/hooks.json`, a `SessionStart` reminder) | ROADMAP §9 defers unattended scheduling (Q7) | maintainer |

Receives: dated obligations from every department, read from their registers and never written
by this department. Hands over: tracker items to `tracker-operator`; overdue items to
`decision-steward`. A `SessionStart` hook prints the count of items due inside the window; it is
advisory, reads files only and blocks nothing. Nothing runs when no session is open.

1. **Given** two items due inside the window, **when** a session starts in an initialised project, **then** the hook's output names the count 2 and the hook exits 0.
2. **Given** an unreadable calendar, **when** the hook runs, **then** it reports "could not read" and exits 0 (an advisory hook never blocks a session).
3. **Given** the plugin disabled, **when** a session starts, **then** no reminder is printed and the kernel gates of §6.1 still run.

---

## 7. How the departments communicate

Three contracts carry every exchange (`REQ-CONS-FIN-011`): `handoff.v2` for a request,
`signal.v1` for an observation, `workpaper.v1` (referenced by path and hash) for shared evidence.
A person outside Emberdoor (the adviser, the examiner, the counterparty) appears in each flow at
the point where a reserved act begins; the flow stops there and records the hand-over.

### 7.1 Scenario A: a solo founder's SaaS gets its first paying customers in another country

```
 sales export / invoice intents
          |
          v
 [D2 ledger-preparer] --workpaper(reconciliation)--> [D2 close-controller] --check-result x N-->
          |                                                   |
          |                                    close file (workpaper, hash H1)
          |                                                   |
          |                 +---------------------------------+----------------------------+
          |                 v                                 v                            v
          |      [D4 tax-compliance-preparer]        [D3 treasury-analyst]      [D2 statements-preparer]
          |        tax calendar (check-result)        cash forecast                statements draft
          |        tax workpapers (reservedAct:       (workpaper)                  (workpaper, prepared
          |        tax-return-filing, review                                        for professional review)
          |        required)
          |                 |
          |   signal.v1: "first customer in country X" 
          |                 +----------------> [D5 contract-analyst, privacy-engineer]
          |                 |                    entity / contract / transfer questions
          |                 v
          |        [D11 compliance-calendar-operator] <--- dated obligations from D4, D5
          |                 |
          v                 v
   HUMAN: tax adviser reviews the workpapers and files, or the taxpayer files; the connector gate
   asks before any submission and records it (Tier 2). Emberdoor records the reviewer's name and
   statement; it files nothing on its own.
```

Gates on this path: mandate present with jurisdictions (`-005`); no pack for country X means
"could not measure", not a guess (`-009`); every rate in a workpaper carries a dated source
(`-003`); the statements draft cannot claim an opinion (`-002`).

### 7.2 Scenario B: applying for, then reporting on, a public R&D grant

```
 call text (user saves a dated copy)
          |
          v
 [D10 funding-analyst] --/screen-funding-call--> workpaper: criterion | quoted rule | fact | met / not-met / undetermined
          |                                         (no "eligible" conclusion)
          |-- handoff.v2 --> [business-case-analyst, cost-engineer]  budget and estimate (estimate.v1)
          |-- handoff.v2 --> [research: domain-researcher]           state-of-the-art evidence for the proposal
          v
   HUMAN: the applicant signs and submits (connector gate asks, Tier 2)
          .
          .   project runs; the repository's history, issues and test records accumulate
          v
 timesheets + ledger export (from D2, by hash)
          |
          v
 [D10 grant-reporting-preparer] --/grant-cost-statement--> workpaper + evidence pack
          |                                   |
          |                                   +--> signal.v1 to [D4 tax-position-analyst]: incentive facts
          |                                   +--> dates to [D11 compliance-calendar-operator]
          v
 request list from the grant auditor
          |
          v
 [D1 audit-file-preparer] --/prepare-audit-file--> pack with a hash per file
          |
          v
 [D1 internal-audit-analyst] reviews the pack it did not prepare (review.v1; separation check)
          |
          v
   HUMAN: the grant auditor performs the audit or the agreed-upon procedures and reports
```

Gates on this path: the call's rules are a dated data file and no rule without a source
(`-041`); timesheet approver differs from the person (`-041`); the cost statement ties to ledger
entries (`-041`); the reviewer did not prepare the pack (`-007`).

### 7.3 Scenario C: an offer arrives to buy the project, or the owner buys a small tool

```
 sell side                                               buy side
 ---------                                               --------
 mandate: intendedUsers includes "counterparty"          mandate: intendedUsers = ["self"]
          |                                                        |
          v                                                        v
 [D7 transaction-coordinator] request list              target's exports (ledger, contracts, repository)
          |-- handoff.v2 --> D2  financial section                 |
          |-- handoff.v2 --> D4  tax section                       v
          |-- handoff.v2 --> D5  contracts, entity, IP   [D7 diligence-analyst] --/run-diligence-->
          |-- handoff.v2 --> licence-analyst, appsec-reviewer      review.v1: red flags with document references
          v                                                        |-- handoff.v2 per workstream (as on the left)
 data room index (workpaper) + evidence pack                       v
          |                                              [D7 valuation-modeler] --/indicative-valuation-->
          v                                                workpaper: a range, sources or signed judgement,
 [D1 internal-audit-analyst] reviews the room             reliance "internal-use-only"
 before it opens (review.v1)                                       |
          |                                                        v
          v                                              [decision-steward] records the decision and its review date
   HUMAN: adviser and counsel run the transaction;       HUMAN: the owner decides; counsel drafts the agreement
   any valuation or report the buyer relies on is
   theirs, with professionalReview.required = true
```

Gates on this path: the room is complete or says "none exists" by name (`-032`); a value stated
as a single figure fails (`-034`); with a counterparty among the intended users a workpaper
without a required review cannot be written (`-005`, `-004`). Personal data in the room ought to
reach `privacy-engineer`; no mechanism does that yet (rule B12 of §8.2, Q8).

### 7.4 Scenario D: the cash forecast shows the runway ending

`treasury-analyst` builds the weekly forecast; the check reports the first negative week as a
signal, not as a failure. The signal goes to `decision-steward` and to D7. `treasury-analyst`
prepares the creditor register (no ranking without a source) and a question list for an
insolvency professional, as a workpaper with `reservedAct: "insolvency-appointment"`. Emberdoor
states the dates and the amounts. It does not state whether the entity is insolvent, which
creditor ranks first, or what the directors must do.

### 7.5 The department graph

| From | To | Contract | What travels |
|---|---|---|---|
| D2 Accounting | D4 Tax, D3 Finance, D1 Assurance, D7 Deals, D10 Grants | `workpaper.v1` by hash | the closed trial balance and the close file |
| D4 Tax | D5 Legal | `signal.v1` | a new country, a new related entity |
| D4, D5, D6, D10, D1 | D11 Managed compliance | register read by D11 | dated obligations |
| every department | D1 Assurance | `workpaper.v1` by hash | work to be examined |
| D1 Assurance | the producing department | `handoff.v2` | findings |
| D1 Assurance | `emberdoor-standards` (M72) | `signal.v1` | management-review inputs |
| D3 Finance | D7 Deals, `decision-steward` | `signal.v1` | the first negative week |
| D7 Deals | D2, D4, D5, `licence-analyst`, `appsec-reviewer` | `handoff.v2` | one workstream of a request list |
| D8 Forensic | D6 Risk, `emberdoor-security`, `privacy-engineer` | `handoff.v2`, `signal.v1` | control weaknesses, system evidence requests, personal data in scope |
| D9 Models | the model's author, D6 Risk | `handoff.v2`, `risk.v1` | findings, model limits |
| D10 Grants | D4 Tax, D1 Assurance | `signal.v1`, `handoff.v2` | incentive facts, a grant auditor's request list |
| D6 Risk | `decision-steward` (M32 board pack) | `risk.v1` | the top risks |
| D11 Managed compliance | `tracker-operator` | `tracker-item.v1` | items due |

---

## 8. Boundaries

This slice is the most regulated of the consulting research. The section states what Emberdoor may
prepare, what it must never claim, where each statement comes from, and which mechanism enforces
it. A rule with no mechanism is listed as such.

### 8.1 The reserved acts (first edition of the register, `REQ-CONS-FIN-001`)

"Evidence read today" quotes the firms and bodies of §2; it shows that the act is treated as a
professional's, and it is not a statement of the law of any country unless the row names one.
Every entry with `jurisdiction: null` is a design classification.

| Act | Evidence read today | Emberdoor may prepare | Emberdoor must never claim (examples of gated phrases) | Reviewer the user names |
|---|---|---|---|---|
| `audit-opinion` | Deloitte: the objective is "to attest or to express an opinion as to whether the financial statements give a true and fair view" (`M-DEL-02`). KPMG US: partners are "licensed CPAs" (`C-CAR-KPMG-02`). In Japan the audit entity is a separate firm from tax and advisory (`B-TAIYO-02`). | the request-list file, tie-outs, reconciliations, an evidence pack with hashes | "in our opinion"; "true and fair view"; "present fairly"; "audited"; "we have audited" | the auditor appointed by the entity |
| `assurance-report` | AICPA: SOC is "a suite of service offerings CPAs may provide"; a report is "issued by a licensed, independent CPA" (`C-AICPA-01`, `C-AICPA-03`). IAASB: the sustainability assurance standard is "designed for use by both professional accountants and non-accountant assurance practitioners" (`C-IAASB-04`), so who may assure differs by subject and country. | readiness evidence, a gap list per control, the system description draft | "reasonable assurance"; "limited assurance"; "SOC 2 compliant"; "certified"; "attested" | the assurance practitioner |
| `review-or-compilation-report` | The IAASB keeps review engagements and related services as standard families of their own (`C-IAASB-05`); firms sell "financial statement compilations" and "financial statement reviews" (`M-GT-02`). | a statements draft tied to the trial balance | "we have reviewed"; "nothing has come to our attention"; "compiled in accordance with" | the practitioner engaged |
| `tax-return-filing` | EY: its professionals "prepare, manage and execute on tax filings" (`M-EY-13`). TAG-Audit: "preparation and submission of tax and zakat returns" (`B-TAG-03`). | the calendar, workpapers tied to the closed period, a records pack, a question list | "the tax due is" without a computed marker and a reviewed workpaper; "no tax is payable"; "this is deductible" | the taxpayer's adviser, or the taxpayer |
| `tax-representation` | United States: practice before the IRS "means all matters involving a presentation to the IRS, or any of its officers or employees, relating to a taxpayer’s rights, privileges, or liabilities", and includes "giving oral or written tax advice; and representing a client at conferences, hearings and meetings with the IRS" (`C-IRS-01`, an FAQ answer marked updated March 5, 2025; jurisdiction `US`). | the position file and its dated evidence | any text addressed to a tax authority as if from a representative; "we represent" | a person entitled to practise before that authority |
| `legal-advice` | FTI Consulting: "is not a certified public accounting firm or a law firm" (`A-FTI-01`). Andersen Global's legal services are "Provided by the member firms" (`B-ANDERSEN-02`). No bar or law-society source was read. | registers, calendars, a list of deviations from the user's own playbook, question lists | "this clause is enforceable / unenforceable / valid / void"; "you are entitled to"; "you are legally required to" without a dated source and the words of the source | a lawyer admitted where the question arises |
| `legal-representation` | Firms list "Litigation and dispute resolution" as a legal service (`M-BT-01`, `M-FM-04`, `B-ANDERSEN-02`). | a chronology and a document index | any filing or correspondence in a dispute presented as from counsel | counsel |
| `valuation-for-reliance` | IVSC: the general standards "set requirements for the conduct of all valuation assignments, including establishing the terms of a valuation engagement, bases of value, valuation approaches and methods, and reporting" (`C-IVSC-01`). KPMG sells "independent valuation opinions" (`M-KPMG-15`); a vendor due diligence report is "a robust and independent report to be used by the purchaser and their funders" (`M-GT-10`). | an indicative range for the owner's own decision, with every assumption sourced or signed | "the fair value is"; "the market value is"; "valuation report"; a single figure | a valuer engaged for the purpose |
| `fairness-opinion` | EY: "An independent fairness opinion can help the board mitigate risk" (`M-EY-14`). FTI: "we issue fairness opinions" (`A-FTI-03`). Kroll counts the fairness opinions it has rendered (`A-KROLL-01`). | nothing; the inputs come from the valuation workbook | "the transaction is fair"; "fair from a financial point of view" | an independent adviser to the board |
| `insolvency-appointment` | United Kingdom: "Only a licensed Insolvency Practitioner can be appointed as:", followed by a list that includes "trustee in bankruptcy or, in Scotland, sequestration" and "liquidator, provisional liquidator, administrator or administrative receiver in relation to a company" (`C-UK-01`; jurisdiction `GB`). UNCITRAL's model law coordinates national laws and does not unify them (`C-UNCITRAL-01`). | the weekly cash forecast, the creditor register without ranking, a question list | "the company is insolvent / solvent"; "wrongful trading"; "creditor X ranks ahead of"; "the directors must" | an insolvency professional authorised where the entity is |
| `actuarial-opinion` | IAA: its standards are "model standards of actuarial practice and, as such, are not binding on any actuary", applied through member associations (`C-IAA-02`). The US tax regulator lists "enrolled actuaries" among those enrolled to practise (`C-IRS-01`). Oliver Wyman counts "credentialed actuaries" (`A-OW-02`). | the assumptions register, a reproduction of the model's results, a list of challenged assumptions | "the reserves are adequate"; "actuarially sound"; "the scheme is fully funded" | an actuary credentialed where the opinion is used |
| `suspicious-activity-report` | RSM sells "Independent testing and audit" and "Look-back projects" for anti-money-laundering programmes (`M-RSM-08`). **No neutral source was retrieved** (the FATF pages returned 403), so this entry rests on design caution alone. | the programme file, the rule inventory with a test per rule, alert statistics | "no report is required"; "this activity is not suspicious"; "this customer is cleared" | the responsible officer the user names |
| `expert-testimony` | KPMG: expert evidence "as a party-appointed, jointly engaged or court/tribunal-appointed independent expert witness" (`M-KPMG-15`). FTI: "valuation opinions, expert testimony and damages calculations" (`A-FTI-03`). | calculations and their inputs, for the expert | "expert report"; "in my expert opinion" | the expert instructed |
| `insurance-intermediation` | Marsh: "consulting, brokerage, and claims advocacy services" (`A-MARSH-02`). Aon: "A captive is a licensed insurance or reinsurance company" (`A-AON-03`). | the risk register and the loss history as an input for the user's broker | "you should buy this policy"; "this cover is sufficient" | the user's insurance intermediary |
| `officer-filing` | RSM: "Preparing and submitting annual returns" (`M-RSM-12`). PKF: "Corporate secretarial – Ensure compliance with statutory obligations" (`B-PKF-02`). In India the team comprises "company secretaries, law graduates, and chartered accountants" (`B-GTBHARAT-03`). | the entity register, the statutory calendar, drafts of minutes and resolutions | "filed"; "submitted to the registry" unless a ledger row of a confirmed action exists | the entity's officer |
| `personal-office` | PKF: "Director appointments" and "Fiduciary services" (`B-PKF-02`). RSM: "Non-executive directorships" (`M-RSM-12`). Kroll: "Agency and Trustee Services" (`A-KROLL-01`). | nothing | acting as, or signing for, a director, trustee, agent or office-holder | not applicable: the office is a person's |

### 8.2 The rules

| # | Rule | Mechanism | Requirement |
|---|---|---|---|
| B1 | A department output never asserts compliance, correctness or a professional opinion as Emberdoor's own conclusion. It states what was checked, against what, with which evidence, and what was not checked. | the claims hook and the claims lint, reading the register's phrase list | `REQ-CONS-FIN-002` |
| B2 | Absence of evidence is reported as "could not measure" or `undetermined`, never as clean. | three exit codes on every check; exit 2 is never folded into 0 | ROADMAP §2.3; every check table of §6 |
| B3 | No rate, threshold, deadline, retention period or legal citation appears without a dated source that has not expired. | the dated-values check; rate cells that stay empty without a configured table | `REQ-CONS-FIN-003` |
| B4 | A work product that touches a reserved act, or that anyone other than the user will read, carries `professionalReview.required: true`. | cross-field validation of `workpaper.v1` before it reaches the blackboard | `REQ-CONS-FIN-004`, `-005` |
| B5 | A professional's words appear only as a quotation in `reviewerStatement`, with the reviewer's name and the date, supplied by the user. Emberdoor never generates them and never infers that a review took place. | validation of the review block; the claims lint's single allowed location | `REQ-CONS-FIN-002`, `-004` |
| B6 | No work without a stated jurisdiction, and no fallback to another jurisdiction's rules. | the mandate check; the pack loader's not-covered result | `REQ-CONS-FIN-005`, `-009` |
| B7 | Nothing is filed, submitted, sent for signature, paid or posted to a system of record without the user's confirmation, and each such action leaves a ledger row. | the connector gate, Tier 2 (M17) | `REQ-CONS-FIN-019`, `-025`, `-028`, `-043` |
| B8 | The agent that examines a work product did not prepare it and cannot edit it. | the separation check; `disallowedTools` on reviewer agents | `REQ-CONS-FIN-007` |
| B9 | No role agent is named after a profession. | a rule in `validate-assets` over `protectedTitles[]` | `REQ-CONS-FIN-001` criterion 6 |
| B10 | Accounting, auditing, valuation and other standards are cited by identifier and paraphrased; their text is not reproduced beyond the quotation limit. | the policy-pointer check; ROADMAP §2.6 rule 2 | `REQ-CONS-FIN-017` |
| B11 | A figure computed from the user's records is marked computed, with the hash of its input, so that it is never mistaken for a statutory value. | the `[computed]` marker read by the dated-values check | `REQ-CONS-FIN-003` criterion 4 |
| B12 | Records of an investigation, a payroll, a timesheet or a customer file hold personal data; the department that opens them tells `privacy-engineer`. | `signal.v1` at wave close | `REQ-CONS-FIN-037` criterion 3; **no mechanism yet** for D2, D10 and D7 (Q8) |
| B13 | Emberdoor does not decide whether the user needs a professional. It states which act a work product approaches and who performs that act. | the `reservedAct` field and the reviewer role of the register | `REQ-CONS-FIN-001`, `-004` |

### 8.3 What a reliance statement says

`reliance` has three values, and the text shown at the top of a rendered work product is fixed
per value in the register's data, not written by an agent.

| Value | When it is allowed | What the header must convey |
|---|---|---|
| `internal-use-only` | intended users are `self` only, and no reserved act is touched | prepared by software from the listed inputs for the owner's own decision; nobody else may rely on it |
| `prepared-for-professional-review` | a reserved act is touched or a third party will read it, and no review is recorded yet | a draft for the named kind of professional; it is not advice, not an opinion and not a filing |
| `reviewed-by-named-professional` | `professionalReview.status` is `reviewed`, with name and date | prepared by software and reviewed by the named person on the stated date; the review statement below is theirs |

### 8.4 What this document does not establish

1. **No statute or regulation of any country was read except through the four pages quoted in
   §8.1**: the UK register page on insolvency appointments, the US tax regulator's FAQ on
   practice, the AICPA's statements on SOC reports, and a copy of a PCAOB registration rule whose
   currency is not established and which is therefore not quoted as a rule. Whether a given act
   is reserved in Italy, in another EU member state or anywhere else is not stated here.
2. **The EU Audit Directive, the FATF Recommendations and every ISO page were not retrieved.**
   The entries for `audit-opinion` and `suspicious-activity-report` therefore carry
   `jurisdiction: null`, and `suspicious-activity-report` has no neutral source at all.
3. **No bar, law-society, tax-adviser or accountancy-body rule on who may advise was read.** The
   legal and tax entries rest on firms' own statements and on one US page.
4. **Italy.** The documentation site is bilingual English and Italian, and M20 already opens a Track E
   row for a *commercialista*. Nothing about the Italian reserved professions was retrieved
   today. Before any Italian entry enters the register, `evidence-verifier` reads the primary
   source (Q9).
5. **The firms' controls of §3.5 are the firms' descriptions.** One member firm per network was
   read; a control named there may not exist in another member firm.

### 8.5 Personal data, secrets and custody

Ledgers, bank exports, timesheets, payroll summaries, customer files and investigation files are
the most sensitive records a project holds. Three existing rules apply unchanged: nothing leaves
the machine (Tier 0 is repository files and deterministic checks, ROADMAP §2.6 rule 4); a live
read of a system of record is Tier 1 and needs a connector the user configured; credentials for
banks, tax portals and registries are never written to the repository
(`plugins/emberdoor-dev/skills/secret-hygiene/SKILL.md`). No department of §6 stores a credential,
and no check of §6 uses the network.

---

## 9. Personal-project scale

What a global firm sells is sized for groups with many entities, listed securities and regulated
balance sheets. The table sorts each service line by what one person or a small team can use.

| Service line | Makes sense at this scale | Does not, and why | Where recorded |
|---|---|---|---|
| Audit and assurance | Being ready to be examined: a complete, hashed file; an independent second look at one's own controls and close | An internal audit function with a charter and a board line; listed-company audit support; IPO readiness | D1; FIN-A08 excluded |
| Accounting and reporting | Reconciliations, an ordered close, a statements draft for the accountant | Group consolidation, shared service centres, finance operating-model redesign, payroll computation | D2; FIN-B04 excluded; FIN-B05 planned only for the close flow |
| Finance | Weekly cash, runway, variance to budget, a creditor register | Treasury centres, hedging, bank relationship management | D3 |
| Tax | One calendar; workpapers and a records pack for the adviser; a facts register that shows when a border is crossed | Global minimum tax work (PwC's own page addresses it to "multinationals with consolidated revenues over €750m", `M-PWC-03`, a statement of that page on 2026-12-08); global mobility; transfer pricing beyond a register, unless related entities exist | D4; FIN-C10 excluded |
| Legal | Contract and entity registers, a playbook, deviations found before signing, privacy and licence hygiene | A legal department's operating model, litigation, real estate | D5; FIN-D06, FIN-D07, FIN-D09 |
| Risk | A short enterprise risk register, an obligations map, a continuity plan with one exercise; a programme file only when the product itself is regulated | Credit, market and liquidity risk functions; insurance placement | D6; FIN-E12 out of reach |
| Deals | A checked data room; a red-flag look at a small target; an indicative range for one's own decision | Lead advisory, fairness opinions, carve-outs, project finance | D7; FIN-F01, FIN-F06, FIN-F08, FIN-F15 |
| Forensic | An evidence log that stays intact; a fraud risk assessment sized to who can move money | Monitorships, expert testimony, asset tracing | D8; FIN-G03, FIN-F13 |
| Actuarial and models | An assumptions register and a reproducible run for any model whose numbers matter | Reserving and pricing opinions, pension scheme advice | D9; FIN-H02 excluded |
| Grants | The whole line: screening, budget, timesheets, cost statement, audit file | Lobbying, programme design | D10 |
| Managed compliance | One calendar, one pack per period | A staffed operations centre; unattended runs (ROADMAP §9) | D11; FIN-J02 excluded |

Two consequences for sizing. First, the `solo` scale profile (M16) should enable the kernel
layer of §6.1 and the checks of D2, D4, D5, D10 and D11, and leave D6 to D9 off until a fact of
the project turns them on (`org.aml-obliged`, a transaction mandate, a model in production).
Second, 21 new role agents are many for one person; §10 exists so that the ones nobody uses are
found and removed.

---

## 10. Role register: a reason and a usage signal for every agent

The brief records the lesson of 2026-10-29: 47 of 121 role files in a real fleet were never
used. The maintainer chose complete departments anyway, so each of the 21 new role agents below
states the one task for which no existing agent fits, and a signal that a command can count.

**The signal.** For every agent: the number of validated artifacts on the blackboard whose
`producedBy` equals the agent's name and whose `schema` is the contract in the table, inside the
configured window, on the blackboard and under `.emberdoor/workpapers/`. `review.v1`, `risk.v1`,
`plan.v1` and `tracker-item.v1` carry `producedBy` today (`grep -c '"producedBy"'` on each
schema returns 2); `workpaper.v1` is specified with it (`REQ-CONS-FIN-004`). The count is produced by
`node plugins/emberdoor-business/scripts/fleet-usage.mjs --report` (`REQ-CONS-FIN-008`), and until
that script exists by `grep -l '"producedBy": "<agent>"' .emberdoor/blackboard/*/*.json | wc -l`.
An agent with zero artifacts for the configured number of windows is a candidate for removal or
for merging into the agent in the last column; the maintainer decides (Q6).

| # | Agent | Dept | Host | Role | The task it is the only fit for | Contract counted | Nearest existing agent, and why it does not cover the task |
|---|---|---|---|---|---|---|---|
| R01 | `internal-audit-analyst` | D1 | emberdoor-assurance | reviewer | Examining another department's work against a named criterion without having produced it | `review.v1` | `compliance-engine` assesses a codebase against pack controls, not a process or a workpaper |
| R02 | `controls-tester` | D1 | emberdoor-assurance | reviewer | Re-performing one control for a period and recording the sample | `review.v1` | `evidence-grader` grades a piece of evidence; it draws no sample |
| R03 | `audit-file-preparer` | D1 | emberdoor-assurance | preparer | Turning a third party's request list into a hashed, indexed file | `workpaper.v1` | none works from an external request list |
| R04 | `ledger-preparer` | D2 | emberdoor-accounting | preparer | Turning a bank or sales export into proposed entries and a reconciliation | `workpaper.v1` | `cost-engineer` tracks budget consumption, not ledger entries |
| R05 | `close-controller` | D2 | emberdoor-accounting | preparer | Running the close in order and stopping at the first failed check | `workpaper.v1` | none owns the order of a period close |
| R06 | `statements-preparer` | D2 | emberdoor-accounting | preparer | Mapping a closed trial balance to a statements layout | `workpaper.v1` | `business-case-analyst` projects a P&L; it does not report an actual period |
| R07 | `treasury-analyst` | D3 | emberdoor-economics | preparer | The weekly cash basis: position, forecast, runway, creditors | `workpaper.v1` | `business-case-analyst` works on multi-year cash flow, `finops-analyst` on cloud spend |
| R08 | `tax-compliance-preparer` | D4 | emberdoor-accounting | preparer | The tax calendar and return workpapers under an installed pack | `workpaper.v1` | `compliance-engine` evaluates pack controls and is read-only |
| R09 | `tax-position-analyst` | D4 | emberdoor-accounting | preparer | A position memo with facts, a sourced authority pointer, uncertainty and the adviser's questions | `workpaper.v1` | `funding-analyst` covers incentive principles only |
| R10 | `contract-analyst` | D5 | emberdoor-legal | reviewer | Comparing a contract with the user's playbook and extracting its dates | `review.v1` | `licence-analyst` reads software licences; `privacy-engineer` reads data flows |
| R11 | `entity-records-preparer` | D5 | emberdoor-legal | preparer | The entity register, the statutory calendar and drafts of minutes | `workpaper.v1` | none keeps entity records |
| R12 | `obligations-analyst` | D6 | emberdoor-risk | preparer | Mapping each obligation to a control, an owner and evidence | `workpaper.v1` | `compliance-engine` starts from a pack; this starts from the organisation's own obligations |
| R13 | `financial-crime-analyst` | D6 | emberdoor-risk | preparer | The programme file of a regulated product, with a test per rule | `workpaper.v1` | `appsec-reviewer` reviews code security, not screening and monitoring logic |
| R14 | `resilience-planner` | D6 | emberdoor-risk | preparer | Business activities, dependencies, recovery objectives and exercises | `plan.v1` | `sre-planner` plans service reliability, not business continuity |
| R15 | `diligence-analyst` | D7 | emberdoor-deals | reviewer | Running a request list against a target's records and tying each red flag to a document | `review.v1` | `fundraising-strategist` rehearses diligence on one's own project |
| R16 | `valuation-modeler` | D7 | emberdoor-deals | preparer | A value range for the owner's own decision with sourced or signed assumptions | `workpaper.v1` | `business-case-analyst` values a project decision, not an entity |
| R17 | `transaction-coordinator` | D7 | emberdoor-deals | preparer | The data room index, the question log and the completion arithmetic | `workpaper.v1` | none keeps a transaction's records consistent |
| R18 | `investigation-analyst` | D8 | emberdoor-risk | reviewer | A fact-finding file in which each finding survived an attempt to refute it | `review.v1` | `evidence-verifier` verifies one published claim; it keeps no evidence log |
| R19 | `quantitative-model-reviewer` | D9 | emberdoor-risk | reviewer | Re-performing and challenging a financial or actuarial model built by someone else | `review.v1` | `model-evaluator` evaluates a trained machine-learning model |
| R20 | `grant-reporting-preparer` | D10 | emberdoor-economics | preparer | The periodic cost statement under a call's rules file | `workpaper.v1` | `funding-analyst` advises on structure and holds no period |
| R21 | `compliance-calendar-operator` | D11 | emberdoor-business | preparer | Merging every department's dated obligations and sweeping them | `tracker-item.v1` | `decision-steward` sweeps decisions due for review |

Six of the 21 are reviewers and declare `disallowedTools: Write, Edit, NotebookEdit`. Three pairs
are close enough to merge if usage is low, and the register records them in `overlapsWith[]`:
R01 with R02; R08 with R09; R12 with R14.

**Totals of the design.**

| Asset | Count | Where |
|---|---|---|
| Departments | 11 | §6.0 |
| New role agents | 21 | this table |
| Existing agents reused without a new file | 19 | named in §6.3 to §6.13 |
| New skills | 33 | the skill tables of §6.3 to §6.13 |
| Department checks (three exit codes) | 29 | the check tables of §6.3 to §6.13 |
| Kernel checks | 8 | `reserved-acts-check`, `claims-lint`, `dated-values-check`, `workpaper-verify`, `mandate-check`, `evidence-pack`, `separation-check`, `fleet-usage` |
| New hooks | 2 | `guard-professional-claims` (`PreToolUse`), the D11 `SessionStart` reminder |
| Existing gates extended | 2 | the connector gate (Tier 2 for filings and submissions), the protected-path gate (the investigation file) |
| New contracts | 1 | `workpaper.v1` |
| New kernel data files | 1 | `data/reserved-acts.json` |
| Proposed plugins | 3 | `emberdoor-assurance`, `emberdoor-risk`, `emberdoor-deals` |

---

## 11. Priorities, traceability and the rejection list

### 11.1 Priorities

| Priority | Count | Share of 46 | Requirements |
|---|---|---|---|
| must | 16 | 35% | 001 to 009, 014, 017, 023, 026, 029, 041, 044 |
| should | 19 | 41% | 011 to 013, 015, 016, 018 to 021, 024, 025, 027, 028, 030, 032 to 034, 042, 045 |
| could | 10 | 22% | 022, 031, 035 to 040, 043, 046 |
| wont | 1 | 2% | 010 |

The `must` set is the walking skeleton of §5: the nine boundary requirements and one
deterministic layer for each of the seven departments a person meets first. No effort estimate
exists, and estimating is not this role's work, so the 60% cap on `must` is applied to the count
as a stated proxy: 16 of 46. The test applied to each `must`: if the release shipped without it,
either a department output could pass for a professional opinion (001 to 009), or a department
would have agents and no check behind them, which ROADMAP §2.3 forbids (the seven layers).

### 11.2 Traceability

The commands of the skill were run on the worktree on 2026-12-08.

| Measure | Result | Command |
|---|---|---|
| Requirements in this document | 46 | `grep -c '^#### REQ-CONS-FIN-' docs/research/consulting/finance-compliance.md` |
| Tests tagged with one of them | 0 | `grep -rEo '@REQ-CONS-FIN-[0-9]{3}' --include='*.test.*' --include='*.spec.*' plugins scripts` |
| Coverage gaps (requirement with no test) | 46, of which 16 `must` | by subtraction |
| Orphan tests (tag with no requirement) | 0 | the same grep returns nothing |
| Inventory rows that cite a requirement | 35 | `grep -c '| GAP |'` over §4.3 |
| Requirements cited by an inventory row | 23 of 46 | `grep -E '\| GAP \|'` over §4.3, then `grep -oE 'REQ-CONS-FIN-[0-9]{3}' \| sort -u \| wc -l`; the other 23 are the kernel layer and the agent, skill and gate requirements that no single offering maps to |

Every requirement is a proposal and none is implemented, so a coverage gap of 46 is the expected
state and not a defect of the tree. Each acceptance criterion names the script and the fixture
that a test would use; the tag to put in the test name is the requirement identifier.

### 11.3 Ambiguity scan

The blocked-word scan of the skill was run over §6 (the requirement text). Hits that remain are
the manifest value `stable` (two lines of `REQ-CONS-FIN-013`), which is a defined status of
`AUTHORING.md` §1.1 and not a quality claim. The scan's regular expression does not cover the
quantifiers "all" and "every"; where this document uses them they range over a set that the same
requirement enumerates (the checks of a table, the rows of a register, the departments of §6.0).
§13 gives the command and the count.

### 11.4 Rejection list: values this document does not set

Each line is a number that a requirement needs and that only the maintainer can decide. The
requirements are written so that the check exits 2 while the value is unset; none carries a
default invented here.

```
REQ-CONS-FIN-008 — blocked on "window" in "inside the configured window"
  question: over how many days is an agent's usage counted, and after how many empty windows is it removed or merged?
  awaiting: maintainer  since: 2026-12-08
REQ-CONS-FIN-012 — blocked on "tolerances" in "every rounding and matching tolerance"
  question: what difference, in currency units, is accepted when a statements total is compared with the trial balance, and when a bank line is matched to a ledger entry?
  awaiting: maintainer, after the practitioner review of REQ-CONS-FIN-013  since: 2026-12-08
REQ-CONS-FIN-016 — blocked on "escalateAt" in "at or above finance.assurance.escalateAt"
  question: from which finding severity of finding.v1 is a handoff to the producing department mandatory?
  awaiting: maintainer  since: 2026-12-08
REQ-CONS-FIN-017 — blocked on "quotation limit" in "longer than the quotation limit"
  question: is the limit the one of ROADMAP section 4.14.1 (decision D20) for every accounting and auditing standard, or a stricter one?
  awaiting: maintainer  since: 2026-12-08
REQ-CONS-FIN-023 — blocked on "warnDays" in "inside the warning window"
  question: how many days before a due date does an obligation enter the window, and does the number differ by tax type?
  awaiting: maintainer  since: 2026-12-08
REQ-CONS-FIN-029 — blocked on "exerciseIntervalDays" in "a last exercise older than"
  question: how often must a continuity plan be exercised before the check reports it stale?
  awaiting: maintainer  since: 2026-12-08
REQ-CONS-FIN-041 — blocked on "dailyCapacityHours" in "exceed finance.grants.dailyCapacityHours"
  question: what is the daily ceiling of hours per person, or must it always come from the call's rules file?
  awaiting: maintainer  since: 2026-12-08
REQ-CONS-FIN-044 — blocked on "window" in "due inside the window"
  question: how many days ahead does the merged calendar look, and is it one number for every department?
  awaiting: maintainer  since: 2026-12-08
```

---

## 12. Open questions for the maintainer

1. **Q1. Sequence against the Track V gate.** ROADMAP §9 defers Phase 2 to Phase 5 until the
   Track V gate passes (D24, kept by D26). The brief records a decision of 2026-12-08 that
   construction starts now for every service line. Which holds for this slice, and if
   construction starts now, does it start with the kernel layer of §6.1 only?
2. **Q2. `emberdoor-assurance` or `emberdoor-standards`.** M72 and M80 put internal audit of an
   adopted management system and the readiness set in `emberdoor-standards`. This document proposes
   a separate plugin so that the examiner is not the control owner. Is the separation worth a
   plugin, or is a reviewer agent inside `emberdoor-standards` enough?
3. **Q3. Tax inside `emberdoor-accounting`.** ROADMAP §3.3 gives tax to `emberdoor-accounting`. With
   this design that plugin would hold 5 agents and 8 skills before M19 to M22 add their own. At
   what size does tax become `emberdoor-tax`?
4. **Q4. `emberdoor-risk`.** Three departments (D6, D8, D9) share this proposed plugin because one
   person would own them. Is the owner test passed, or should D6 extend `emberdoor-standards` and
   D8 extend `emberdoor-security`?
5. **Q5. `emberdoor-deals` or `emberdoor-growth`.** `prepare-fundraise` already builds a data room.
   Should the deals department extend `emberdoor-growth`, whose owner is the founder, instead of
   adding a plugin?
6. **Q6. The usage window and the removal rule** of `REQ-CONS-FIN-008` (§11.4).
7. **Q7. Unattended operation.** A managed service runs without the client present; ROADMAP §9
   defers scheduling. Is the `SessionStart` reminder of `REQ-CONS-FIN-046` the whole of D11 until
   that row is revisited?
8. **Q8. Personal data in financial records.** Rule B12 has a mechanism only for D8. Should the
   kernel raise a signal to `privacy-engineer` whenever a workpaper's inputs sit under a path
   configured as holding personal data?
9. **Q9. Jurisdiction of the first register entries.** Which countries does the first edition of
   `reserved-acts.json` cover beyond the design classifications: Italy only, or the four
   first-wave jurisdictions of the tax packs (IT, EU, UK, US)?
10. **Q10. The six firms not retrieved** (Crowe, Alvarez & Marsal, WTW, HLB International,
    Kreston Global, Yamada Consulting Group) and the bodies not retrieved (FATF, ISO, EUR-Lex).
    Should a second retrieval be attempted from a browser session, or is the coverage enough?
11. **Q11. `workpaper.v1` and M63.** M63 decides the pending `v2` candidates of existing
    contracts. Is a new `v1` contract acceptable before that milestone, given ROADMAP §4.11 adds
    contracts only with usage evidence before 1.0?
12. **Q12. Who is the practitioner.** `REQ-CONS-FIN-013` needs a named reviewer per profession
    for the Track E rows. Does the maintainer have an accountant, a lawyer and a grant auditor
    willing to review fixtures?
13. **Q13. New agents in stable plugins.** ROADMAP §2.5 forbids removing an asset of a stable
    plugin in a patch. Should the five agents this design adds to `emberdoor-economics`,
    `emberdoor-legal` and `emberdoor-business` ship first in an incubating plugin, so that
    `REQ-CONS-FIN-008` can remove the unused ones quickly?

---

## 13. Checks run on this document

Run in the worktree on 2026-12-08, with `D=docs/research/consulting/finance-compliance.md`.

| Check | Command | Result |
|---|---|---|
| Firms attempted | `grep -cE '^\| F[0-9]{2} \|' $D` | 37 |
| Firms covered | `grep -cE '^\| F[0-9]{2} \|.*\| covered \|$' $D` | 31 |
| Sources retrieved by the script | ``grep -cE '^\| `[MABC]-[A-Z-]+-[0-9]+` \| .* \| 200 \|' $D`` | 221 (plus 2 recorded by hand in §2.4) |
| Attempts with no usable page | ``grep -cE '^\| `[MABC]-[A-Z-]+-[0-9]+` \| .* \| (4[0-9]{2}\|no response\|202\|429) \|' $D`` | 50 |
| Inventory rows with a verdict | `grep -cE '^\| FIN-[A-J][0-9]{2} \| .* \| (yes\|no) \| (EXISTS\|PLANNED\|GAP\|OUT OF REACH) \|' $D` | 78 |
| EXISTS / PLANNED / GAP / OUT OF REACH | the same pattern with one verdict | 10 / 22 / 35 / 11 |
| Rows with a reserved core | the same pattern with `yes` | 42 |
| Requirements | `grep -c '^#### REQ-CONS-FIN-' $D` | 46 |
| Index rows | `grep -cE '^\| REQ-CONS-FIN-[0-9]{3} \|' $D` | 46 |
| Host plugins of the 11 departments | distinct values of the host column of the table in §6.0 | 7: four existing or planned, three proposed |
| Role register rows | `grep -cE '^\| R[0-9]{2} \|' $D` | 21 |
| New skills | distinct `/emberdoor-<plugin>:<skill>` invocations in the skill tables of §6 | 33 |
| Department checks | rows of the check tables of §6 that start with `scripts/` | 29 |
| Provisional wording | `grep -ciE '\bTBD\b\|placeholder\|to be defined\|to be decided' $D` | 1: this row, which contains the pattern; 0 elsewhere |
| Blocked words in §6 | the regular expression of `write-requirements` step 5 over §6 | 2 lines, both the manifest value `stable` |
| Source identifiers cited outside §2.5 that were not retrieved | every identifier in backticks compared with the log | 0 |
| Existing asset paths cited in §4.3 | `test -f` on each of the ten `plugins/…` paths | 10 of 10 exist |

**Quotations.** A script took every quoted string of 25 characters or more that stands next to a
source identifier in §3 to §12 and searched for it, with whitespace and typographic quotes
normalised, in the saved text of the sources cited in the same paragraph or table row
(`text/<id>.txt` and the PDF extractions). 103 strings were examined. Those not found fall in
three groups, each checked by hand: text between two quotations that the script paired wrongly;
the example phrases of §8.1 that Emberdoor must never write, which are this document's and not a
source's; and quotations in a table whose source identifier is in the header row (the EY and PwC
columns of §3.5), which were then searched one by one and found. Three quotations were reworded
after the check so that no quotation nests another.

**Not checked by command:** that a firm listed against an offering in §3.2 on the strength of a
menu entry sells what the normalised row describes; that is the author's reading of each menu. The
`A-`, `B-` and `C-` notes were written by three research agents and their quotations were
re-checked only where this document quotes them.
