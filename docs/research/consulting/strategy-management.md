# Consulting services as Emberdoor requirements: strategy and management

## 1. Header

| Field | Value |
|---|---|
| Slice | Strategy and management consulting worldwide: corporate and business-unit strategy, growth and innovation, business transformation, operating-model and organisation design, people and change, operations excellence, supply chain and procurement, programme, portfolio and project offices and delivery assurance, sustainability, ESG and climate strategy, pricing and commercial strategy, post-merger integration from the management side, public-sector advisory |
| Brief | `.foundry/scratch/2026-12-08/CONSULTING-BRIEF.md` (shared brief, read first) |
| Date of every retrieval | 2026-12-08 |
| Sources | 196 retrieved, 28 not retrieved (section 2.2; counted by command, section 2.4). Of the retrieved, 185 are firms' own pages and 11 are standards-body pages |
| Firms with at least one retrieved source of their own | 24 organisations (26 labels: EY and EY-Parthenon are one network, Capgemini and Capgemini Invent one group) |
| Named firms with no retrieved source | McKinsey (every request failed at transport level), TCS, Infosys, Tech Mahindra, HCLTech (403 or 404). Nothing about them appears in the inventory |
| Offerings inventoried | **114** normalised rows, ids `SM-001` to `SM-114`, in 12 service lines |
| Verdicts | EXISTS **17** · PLANNED **24** · GAP **58** · OUT OF REACH **15** |
| Requirements raised | 40, `REQ-CONS-STRAT-001` to `REQ-CONS-STRAT-040` (section 6) |
| Departments designed | 11 (section 6.4), hosted by 6 existing or already planned plugins; one new plugin is proposed and left as a question (QS-03) |
| Emberdoor baseline | branch `research/consulting-strategy` at `0c23f71`; `ROADMAP.md` of that commit (sections 2.2, 2.3, 3, 4.9 to 4.11, 6 and 9; milestones M15–M17, M23, M24, M27–M33, M59, M61, M72, M76, M78, M79 and M106 in full; of M25 only the line that places REQ-K410B-021; M26, M71, M73–M75, M77, M80 and M81 not read); `AUTHORING.md`; the `author-new-plugin` runbook |
| Author role | `requirements-analyst` (emberdoor-pmo), following the `write-requirements` skill |
| Status | proposed, not decided |

**What this document is.** One research and requirements document. It does not write
`requirement.v1` artifacts to the blackboard, files under `docs/requirements/`, facts in memory or
issues in the tracker: the brief asks for one document, as the parity analyses under
`docs/research/parity/` did. The `write-requirements` step 0 was still run on 2026-12-08: no
`docs/requirements/REQ-*.md` file exists, no `REQ-CONS-*` id exists anywhere under `docs/`, no test
carries a `@REQ-` tag (`grep` count 0), and `gh` is authenticated. Traceability is therefore one
way: requirement to nothing. Coverage gaps equal the number of requirements (40) and orphan tests
equal 0.

**What was not copied.** No sentence of a firm's page is reproduced beyond short quoted phrases,
each marked with its source id. Service names are kept as identifiers so that a verdict can be
traced to the page that names the service.

**How a cell is sourced.** A firm appears in a row only when a page retrieved today names that
service; the source id follows the firm in square brackets. "Not stated in retrieved sources" means
the pages read do not say it. It does not mean the firm does not do it. Marketing pages name
services and seldom describe deliverables, staffing, steps, inputs or controls; those columns are
therefore filled once per subject in section 4.13 from careers pages and standards bodies, and the
gaps are stated there.

**Two conflicts this document does not resolve.** They are questions for the maintainer
(section 9):

1. The brief records today's decision that construction starts now for all service lines.
   `ROADMAP.md` decisions D24 and D26 keep Phase 2 (M18–M33), where almost every department of this
   slice lands, behind the Track V gate (QS-01).
2. The brief asks for a complete department per service line. `ROADMAP.md` section 3.1 allows a
   new plugin only when the owner test fails, and section 3.3 states that "no new plugin" is an
   acceptable outcome. This document separates the two: a **department** is a registry entry with
   its own agents, skills, checks and gates; the **plugin** that hosts it is decided by the owner
   test (QS-02, QS-03).

**Verdict rule.** One verdict per offering, following the offering's primary job as it applies to
one person or a small team. EXISTS cites a tracked file (each path was checked with a file-exists
test when the tables were generated). PLANNED cites the roadmap milestone and, where one exists,
the `REQ-K410B` requirement already attached to it. GAP cites the requirement of section 6 that
closes it; 24 GAP rows point at `REQ-CONS-STRAT-009`, the register of offerings recorded as outside
personal-project scale (`wont`, kept so the boundary is not re-argued). OUT OF REACH states why no
coding agent can do the work.

---

## 2. Method and sources

### 2.1 How the sources were retrieved

- `curl` with the client string `Mozilla/5.0 (compatible; research-client/1.0)`, HTTP/1.1,
  compressed transfer, redirects followed; the raw HTML was saved and headings, link texts and body
  text were extracted by script. No personal or project detail was sent in any request.
- Where a site refused that client, the page was read through `WebFetch` and asked for verbatim
  headings and link texts (BCG and one Accenture page). A `WebFetch` answer passes through a small
  model, so those cells are marked by their `-wf` source ids or the method column.
- No client string was changed to imitate a browser in order to pass a refusal. A refused page is
  "not retrieved".
- A search-index query on McKinsey's domain returned page titles. Titles are locators, not reads;
  they are listed as `S-mck-ws` and used nowhere.
- Filing sites that ask automated clients for contact details were not queried.
- No headcount, revenue or office count is stated as a fact of this document.

### 2.2 Source ledger

Retrieval date for every row: 2026-12-08. "HTTP" is the status of the last attempt.

| Source id | Firm or body | URL | Method | HTTP | Status | Note |
|---|---|---|---|---|---|---|
| S-mck-cap | McKinsey | https://www.mckinsey.com/capabilities | curl | ERR | not retrieved | HTTP/2 stream error on every attempt; WebFetch: no data for 30 s |
| S-bcg-cap | BCG | https://www.bcg.com/capabilities | curl | 403 | not retrieved | curl refused; read through WebFetch instead (see S-bcg-cap-wf) |
| S-bain-cap | Bain | https://www.bain.com/consulting-services/ | curl | 200 | retrieved |  |
| S-ow-cap | Oliver Wyman | https://www.oliverwyman.com/our-expertise/capabilities.html | curl | 200 | retrieved | https://www.oliverwyman.com/en/capabilities/ |
| S-rb-cap | Roland Berger | https://www.rolandberger.com/en/Expertise/ | curl | 200 | retrieved | https://www.rolandberger.com/en/expertise |
| S-kea-cap | Kearney | https://www.kearney.com/service | curl | 200 | retrieved |  |
| S-lek-cap | L.E.K. | https://www.lek.com/capabilities | curl | 200 | retrieved |  |
| S-sand-cap | Strategy& | https://www.strategyand.pwc.com/gx/en/functions.html | curl | 200 | retrieved | https://www.strategyand.pwc.com/gx/en/capabilities.html |
| S-mond-cap | Monitor Deloitte | https://www.deloitte.com/global/en/services/consulting/services/monitor-deloitte.html | curl | 200 | retrieved |  |
| S-eyp-cap | EY-Parthenon | https://www.ey.com/en_gl/services/strategy/parthenon | curl | 200 | retrieved |  |
| S-kpmg-cap | KPMG | https://kpmg.com/xx/en/what-we-do/services/advisory.html | curl | 200 | retrieved |  |
| S-acn-cap | Accenture Strategy | https://www.accenture.com/us-en/services/strategy | curl | 200-empty | not retrieved | curl returned a script shell with no headings; read through WebFetch instead (see S-acn-cap-wf) |
| S-cap-cap | Capgemini Invent | https://www.capgemini.com/about-us/who-we-are/our-brands/capgemini-invent/ | curl | 200 | retrieved |  |
| S-kf-cap | Korn Ferry | https://www.kornferry.com/capabilities | curl | 200 | retrieved |  |
| S-mer-cap | Mercer | https://www.mercer.com/en-us/solutions/ | curl | 200 | retrieved | https://www.mercer.com/en-us/ (the en-us solutions URL redirected to the home page) |
| S-gar-cap | Gartner | https://www.gartner.com/en/consulting | curl | 200 | retrieved |  |
| S-adl-cap | Arthur D. Little | https://www.adlittle.com/en/services | curl | 200 | retrieved | https://www.adlittle.com/en |
| S-sk-cap | Simon-Kucher | https://www.simon-kucher.com/en/consulting | curl | 200 | retrieved |  |
| S-nri-cap | NRI | https://www.nri.com/en/service/mcs | curl | 200 | retrieved | https://www.nri.com/en/service |
| S-abeam-cap | ABeam | https://www.abeam.com/eu/en/expertise/ | curl | 200 | retrieved | redirected to https://www.abeam.com/eu/en/ |
| S-tcs-cap | TCS | https://www.tcs.com/what-we-do/services/consulting | curl | 403 | not retrieved | curl and WebFetch both 403 |
| S-infy-cap | Infosys Consulting | https://www.infosys.com/services/consulting.html | curl | 403 | not retrieved | curl and WebFetch both 403 |
| S-wipro-cap | Wipro | https://www.wipro.com/consulting/ | curl | 200 | retrieved |  |
| S-ntt-cap | NTT DATA | https://www.nttdata.com/global/en/services | curl | 200 | retrieved | https://www.nttdata.com/global/en/404 |
| S-falconi-cap | Falconi | https://www.falconi.com/ | curl | 200 | retrieved | https://falconi.com/ |
| S-dalberg-cap | Dalberg | https://dalberg.com/what-we-do/ | curl | 200 | retrieved |  |
| S-ycp-cap | YCP | https://ycp.com/ | curl | 200 | retrieved | https://ycp.com/services |
| S-bain-str | Bain | https://www.bain.com/consulting-services/strategy/ | curl | 200 | retrieved |  |
| S-bain-org | Bain | https://www.bain.com/consulting-services/organization/ | curl | 200 | retrieved |  |
| S-bain-ops | Bain | https://www.bain.com/consulting-services/operations/ | curl | 200 | retrieved |  |
| S-bain-proc | Bain | https://www.bain.com/consulting-services/operations/procurement/ | curl | 200 | retrieved |  |
| S-bain-sus | Bain | https://www.bain.com/consulting-services/sustainability-corporate-responsibility/ | curl | 200 | retrieved |  |
| S-bain-tra | Bain | https://www.bain.com/consulting-services/transformation/ | curl | 200 | retrieved |  |
| S-bain-chg | Bain | https://www.bain.com/consulting-services/change-management-results-delivery/ | curl | 200 | retrieved |  |
| S-bain-ma | Bain | https://www.bain.com/consulting-services/mergers-acquisitions/ | curl | 200 | retrieved |  |
| S-bain-csm | Bain | https://www.bain.com/consulting-services/customer-strategy-and-marketing/ | curl | 200 | retrieved |  |
| S-bain-car | Bain | https://www.bain.com/careers/work-with-us/our-work-areas/ | curl | 200 | retrieved |  |
| S-ow-pt | Oliver Wyman | https://www.oliverwyman.com/en/capabilities/performance-transformation/ | curl | 200 | retrieved |  |
| S-ow-cig | Oliver Wyman | https://www.oliverwyman.com/en/capabilities/customer-innovation-growth/ | curl | 200 | retrieved |  |
| S-ow-ma | Oliver Wyman | https://www.oliverwyman.com/en/capabilities/mergers-acquisitions/ | curl | 200 | retrieved |  |
| S-ow-car | Oliver Wyman | https://www.oliverwyman.com/en/careers/ | curl | 200 | retrieved |  |
| S-rb-cp | Roland Berger | https://www.rolandberger.com/en/expertise/services/corporate-performance | curl | 200 | retrieved | https://www.rolandberger.com/en/expertise/services/corporate-performance/publications |
| S-rb-ops | Roland Berger | https://www.rolandberger.com/en/expertise/services/operations | curl | 200 | retrieved | https://www.rolandberger.com/en/expertise/services/operations/publications |
| S-rb-po | Roland Berger | https://www.rolandberger.com/en/expertise/services/people-organization | curl | 200 | retrieved | https://www.rolandberger.com/en/expertise/services/people-organization/publications |
| S-rb-sus | Roland Berger | https://www.rolandberger.com/en/expertise/services/sustainability | curl | 200 | retrieved | https://www.rolandberger.com/en/expertise/services/sustainability/publications |
| S-rb-sm | Roland Berger | https://www.rolandberger.com/en/expertise/services/sales-marketing | curl | 200 | retrieved | https://www.rolandberger.com/en/expertise/services/sales-marketing/publications |
| S-rb-pub | Roland Berger | https://www.rolandberger.com/en/Expertise/Industries/Public-Sector/ | curl | 200 | retrieved | https://www.rolandberger.com/en/expertise/industries/public-sector/publications |
| S-rb-car | Roland Berger | https://www.rolandberger.com/en/join/your-development/career-stages | curl | 200 | retrieved |  |
| S-kea-str | Kearney | https://www.kearney.com/service/strategy-growth | curl | 200 | retrieved |  |
| S-kea-org | Kearney | https://www.kearney.com/service/organization | curl | 200 | retrieved |  |
| S-kea-ops | Kearney | https://www.kearney.com/service/operations-performance | curl | 200 | retrieved |  |
| S-kea-proc | Kearney | https://www.kearney.com/service/procurement | curl | 200 | retrieved |  |
| S-kea-sus | Kearney | https://www.kearney.com/service/sustainability | curl | 200 | retrieved |  |
| S-kea-tra | Kearney | https://www.kearney.com/service/transformation | curl | 200 | retrieved |  |
| S-kea-car | Kearney | https://www.kearney.com/careers | curl | 200 | retrieved |  |
| S-lek-str | L.E.K. | https://www.lek.com/capabilities/strategy | curl | 200 | retrieved |  |
| S-lek-org | L.E.K. | https://www.lek.com/capabilities/organizational-strategy | curl | 200 | retrieved |  |
| S-lek-pmi | L.E.K. | https://www.lek.com/capabilities/organizational-strategy/post-merger-integration-pmi | curl | 200 | retrieved |  |
| S-lek-ops | L.E.K. | https://www.lek.com/capabilities/operations-supply-chain | curl | 200 | retrieved |  |
| S-lek-pri | L.E.K. | https://www.lek.com/capabilities/pricing-revenue-optimization | curl | 200 | retrieved |  |
| S-lek-perf | L.E.K. | https://www.lek.com/capabilities/performance-improvement | curl | 200 | retrieved |  |
| S-lek-sus | L.E.K. | https://www.lek.com/capabilities/sustainability | curl | 200 | retrieved |  |
| S-lek-car | L.E.K. | https://www.lek.com/join-lek | curl | 200 | retrieved | https://www.lek.com/careers |
| S-sand-efs | Strategy& | https://www.strategyand.pwc.com/gx/en/capabilities/enterprise-functional-strategy.html | curl | 200 | retrieved |  |
| S-sand-ffg | Strategy& | https://www.strategyand.pwc.com/gx/en/capabilities/fit-for-growth.html | curl | 200 | retrieved |  |
| S-sand-sus | Strategy& | https://www.strategyand.pwc.com/gx/en/capabilities/sustainability-strategy.html | curl | 200 | retrieved |  |
| S-sand-katz | Strategy& | https://www.strategyand.pwc.com/gx/en/capabilities/katzenbach-center.html | curl | 200 | retrieved |  |
| S-sand-vrms | Strategy& | https://www.strategyand.pwc.com/gx/en/capabilities/value-realization-managed-services.html | curl | 200 | retrieved |  |
| S-sand-join | Strategy& | https://www.strategyand.pwc.com/gx/en/join-us.html | curl | 200 | retrieved |  |
| S-del-st | Deloitte | https://www.deloitte.com/global/en/services/consulting/services/strategy-transactions.html | curl | 200 | retrieved |  |
| S-del-hc | Deloitte | https://www.deloitte.com/global/en/services/consulting/services/human-capital.html | curl | 200 | retrieved |  |
| S-del-etp | Deloitte | https://www.deloitte.com/global/en/services/consulting/services/enterprise-technology-performance.html | curl | 200 | retrieved |  |
| S-del-sus | Deloitte | https://www.deloitte.com/global/en/issues/climate/sustainability-and-climate.html | curl | 200 | retrieved |  |
| S-eyp-strat | EY-Parthenon | https://www.ey.com/en_gl/services/strategy | curl | 200 | retrieved |  |
| S-eyp-pw | EY | https://www.ey.com/en_gl/services/workforce | curl | 200 | retrieved |  |
| S-eyp-sco | EY | https://www.ey.com/en_gl/services/consulting/supply-chain-operations | curl | 200 | retrieved |  |
| S-eyp-chg | EY | https://www.ey.com/en_gl/services/workforce/change-management-experience | curl | 200 | retrieved |  |
| S-eyp-mai | EY-Parthenon | https://www.ey.com/en_gl/services/strategy-transactions/mergers-acquisitions-integration | curl | 200 | retrieved |  |
| S-eyp-car | EY-Parthenon | https://www.ey.com/en_gl/careers/parthenon | curl | 200 | retrieved |  |
| S-kpmg-str | KPMG | https://kpmg.com/xx/en/what-we-do/services/advisory/strategy.html | curl | 200 | retrieved |  |
| S-kpmg-con | KPMG | https://kpmg.com/xx/en/what-we-do/services/advisory/consulting.html | curl | 200 | retrieved |  |
| S-kpmg-sus | KPMG | https://kpmg.com/xx/en/what-we-do/services/sustainability.html | curl | 200 | retrieved |  |
| S-kpmg-ce | KPMG | https://kpmg.com/xx/en/what-we-do/services/advisory/consulting/kpmg-connected-enterprise.html | curl | 200 | retrieved |  |
| S-acn-str | Accenture | https://www.accenture.com/us-en/services/strategy-index | curl | 200 | retrieved | https://www.accenture.com/en/services/strategy?country=IT |
| S-acn-tal | Accenture | https://www.accenture.com/us-en/services/talent-organization | curl | 200 | retrieved | https://www.accenture.com/en/services/talent-organization |
| S-acn-sc | Accenture | https://www.accenture.com/us-en/services/supply-chain | curl | 200 | retrieved | https://www.accenture.com/en/services/supply-chain |
| S-acn-sus | Accenture | https://www.accenture.com/us-en/services/sustainability | curl | 200 | retrieved | https://www.accenture.com/en/services/sustainability |
| S-cap-em | Capgemini | https://www.capgemini.com/services/enterprise-management/ | curl | 200 | retrieved |  |
| S-cap-et | Capgemini | https://www.capgemini.com/services/enterprise-management/enterprise-transformation/ | curl | 200 | retrieved |  |
| S-cap-sb | Capgemini | https://www.capgemini.com/services/sustainable-business/ | curl | 200 | retrieved |  |
| S-cap-car | Capgemini Invent | https://www.capgemini.com/careers/career-paths/careers-at-capgemini-invent/ | curl | 200 | retrieved |  |
| S-cap-ml | Capgemini Invent | https://www.capgemini.com/about-us/who-we-are/our-brands/capgemini-invent/the-management-lab-by-capgemini-invent/ | curl | 200 | retrieved |  |
| S-kf-os | Korn Ferry | https://www.kornferry.com/capabilities/organization-strategy | curl | 200 | retrieved |  |
| S-kf-tr | Korn Ferry | https://www.kornferry.com/capabilities/total-rewards-program | curl | 200 | retrieved |  |
| S-kf-bt | Korn Ferry | https://www.kornferry.com/capabilities/business-transformation | curl | 200 | retrieved |  |
| S-kf-as | Korn Ferry | https://www.kornferry.com/capabilities/assessment-succession | curl | 200 | retrieved |  |
| S-kf-lpd | Korn Ferry | https://www.kornferry.com/capabilities/leadership-professional-development | curl | 200 | retrieved |  |
| S-mer-wot | Mercer | https://www.mercer.com/en-us/solutions/transformation/workforce-and-organization-transformation/ | curl | 200 | retrieved |  |
| S-mer-hrt | Mercer | https://www.mercer.com/en-us/solutions/transformation/hr-transformation/ | curl | 200 | retrieved |  |
| S-mer-rs | Mercer | https://www.mercer.com/en-us/solutions/talent-and-rewards/rewards-strategy/ | curl | 200 | retrieved |  |
| S-mer-ja | Mercer | https://www.mercer.com/en-us/solutions/talent-and-rewards/job-architecture/ | curl | 200 | retrieved |  |
| S-mer-pe | Mercer | https://www.mercer.com/en-us/solutions/talent-and-rewards/rewards-strategy/pay-equity/ | curl | 200 | retrieved |  |
| S-mer-sk | Mercer | https://www.mercer.com/en-us/solutions/talent-and-rewards/skills-based-talent-practices/ | curl | 200 | retrieved |  |
| S-mer-ecc | Mercer | https://www.mercer.com/en-us/solutions/talent-and-rewards/employee-communication/ | curl | 200 | retrieved |  |
| S-gar-sc | Gartner | https://www.gartner.com/en/supply-chain | curl | 200 | retrieved |  |
| S-gar-hr | Gartner | https://www.gartner.com/en/human-resources | curl | 200 | retrieved |  |
| S-gar-about | Gartner | https://www.gartner.com/en/about | curl | 200 | retrieved |  |
| S-adl-str | Arthur D. Little | https://www.adlittle.com/en/capabilities/strategy | curl | 200 | retrieved |  |
| S-adl-org | Arthur D. Little | https://www.adlittle.com/en/capabilities/organization | curl | 200 | retrieved |  |
| S-adl-ops | Arthur D. Little | https://www.adlittle.com/en/capabilities/operation | curl | 200 | retrieved |  |
| S-adl-proc | Arthur D. Little | https://www.adlittle.com/en/capabilities/procurement | curl | 200 | retrieved |  |
| S-adl-chg | Arthur D. Little | https://www.adlittle.com/en/capabilities/change-management | curl | 200 | retrieved |  |
| S-adl-hr | Arthur D. Little | https://www.adlittle.com/en/capabilities/human-resources | curl | 200 | retrieved |  |
| S-adl-sus | Arthur D. Little | https://www.adlittle.com/en/capabilities/sustainability | curl | 200 | retrieved |  |
| S-adl-cul | Arthur D. Little | https://www.adlittle.com/en/capabilities/culture-leadership | curl | 200 | retrieved |  |
| S-adl-car | Arthur D. Little | https://www.adlittle.com/en/careers/working-us/your-career | curl | 200 | retrieved |  |
| S-sk-csp | Simon-Kucher | https://www.simon-kucher.com/en/consulting/commercial-strategy-pricing-consulting | curl | 200 | retrieved |  |
| S-sk-psrm | Simon-Kucher | https://www.simon-kucher.com/en/consulting/commercial-strategy-pricing-consulting/pricing-strategy-revenue-management | curl | 200 | retrieved |  |
| S-sk-mon | Simon-Kucher | https://www.simon-kucher.com/en/consulting/commercial-strategy-pricing-consulting/pricing-strategy-revenue-management/monetization-strategy | curl | 200 | retrieved |  |
| S-sk-se | Simon-Kucher | https://www.simon-kucher.com/en/consulting/commercial-strategy-pricing-consulting/sales-excellence | curl | 200 | retrieved |  |
| S-sk-cpm | Simon-Kucher | https://www.simon-kucher.com/en/consulting/commercial-strategy-pricing-consulting/customer-product-market-strategy | curl | 200 | retrieved |  |
| S-sk-car | Simon-Kucher | https://www.simon-kucher.com/en/careers | curl | 200 | retrieved |  |
| S-nri-ms | NRI | https://www.nri.com/en/service/theme/management_strategy/index.html | curl | 200 | retrieved |  |
| S-nri-bm | NRI | https://www.nri.com/en/service/theme/business_management/index.html | curl | 200 | retrieved |  |
| S-nri-sus | NRI | https://www.nri.com/en/service/theme/sustainability/index.html | curl | 200 | retrieved |  |
| S-abeam-str | ABeam | https://www.abeam.com/eu/en/service/strategy/ | curl | 200 | retrieved |  |
| S-abeam-cons | ABeam | https://www.abeam.com/eu/en/about/consultants/ | curl | 200 | retrieved |  |
| S-wipro-pc | Wipro | https://www.wipro.com/consulting/services/people-and-change-consulting/ | curl | 200 | retrieved | https://www.wipro.com/consulting/people-and-change-consulting/ |
| S-wipro-sco | Wipro | https://www.wipro.com/consulting/services/supply-chain-and-operations/ | curl | 200 | retrieved | https://www.wipro.com/consulting/supply-chain-and-operations/ |
| S-ntt-bc | NTT DATA | https://www.nttdata.com/global/en/services/business-consulting | curl | 200 | retrieved |  |
| S-ntt-sus | NTT DATA | https://www.nttdata.com/global/en/services/sustainability-services | curl | 200 | retrieved |  |
| S-fal-proc | Falconi | https://falconi.com/solucao/excelencia-em-processos/ | curl | 200 | retrieved |  |
| S-fal-comp | Falconi | https://falconi.com/solucao/gestao-de-compras/ | curl | 200 | retrieved |  |
| S-fal-csc | Falconi | https://falconi.com/solucao/gestao-de-csc | curl | 200 | retrieved |  |
| S-fal-pub | Falconi | https://falconi.com/segmento/setor-publico/ | curl | 200 | retrieved |  |
| S-ycp-adv | YCP | https://ycp.com/business/management-services/advisory | curl | 200 | retrieved |  |
| S-ycp-pmo | YCP | https://ycp.com/business/management-services/pmo | curl | 200 | retrieved |  |
| S-ycp-ops | YCP | https://ycp.com/business/professional-solutions/operational-transformation | curl | 200 | retrieved |  |
| S-ycp-scs | YCP | https://ycp.com/business/professional-solutions/supply-chain-solutions | curl | 200 | retrieved |  |
| S-dal-adv | Dalberg | https://dalberg.com/who-we-are/dalberg-advisors/ | curl | 200 | retrieved | https://dalberg.com/what-we-do/dalberg-advisors/ |
| S-mck-de | McKinsey | https://www.mckinsey.de/capabilities | curl | ERR | not retrieved | HTTP/2 stream error |
| S-mck-br | McKinsey | https://www.mckinsey.com.br/our-capabilities | curl | ERR | not retrieved | HTTP/2 stream error |
| S-mck-h1 | McKinsey | https://www.mckinsey.com/capabilities/people-and-organizational-performance/how-we-help-clients | curl | ERR | not retrieved | HTTP/2 stream error; WebFetch: no data for 30 s |
| S-techm-bc | Tech Mahindra | https://www.techmahindra.com/services/consulting/ | curl | 404 | not retrieved |  |
| S-hcl-cons | HCLTech | https://www.hcltech.com/digital-consulting | curl | 404 | not retrieved |  |
| S-tcs-ar | TCS | https://www.tcs.com/investor-relations | curl | 403 | not retrieved |  |
| S-rb-im | Roland Berger | https://www.rolandberger.com/en/expertise/services/interim-management | curl | 200 | retrieved | https://www.rolandberger.com/en/expertise/services/interim-management/publications |
| S-acn-om | Accenture | https://www.accenture.com/us-en/services/talent-organization/operating-model-organization-design | curl | 200 | retrieved | https://www.accenture.com/en/services/talent-organization/operating-model-organization-design |
| S-acn-chg | Accenture | https://www.accenture.com/us-en/services/talent-organization/change-management | curl | 200 | retrieved | https://www.accenture.com/en/services/talent-organization/change-management |
| S-acn-cpr | Accenture | https://www.accenture.com/us-en/services/strategy/cost-productivity-reinvention | curl | 200 | retrieved | https://www.accenture.com/en/services/strategy/cost-productivity-reinvention |
| S-acn-pub | Accenture | https://www.accenture.com/us-en/industries/public-service | curl | 200 | retrieved | https://www.accenture.com/en/industries/public-service |
| S-acn-car | Accenture | https://www.accenture.com/us-en/careers/explore-careers/area-of-interest/consulting-careers | curl | 200 | retrieved |  |
| S-del-gps | Deloitte | https://www.deloitte.com/global/en/Industries/government-public.html | curl | 200 | retrieved | https://www.deloitte.com/global/en/industries.html |
| S-del-sbd | Deloitte | https://www.deloitte.com/global/en/services/consulting/services/strategy-business-design.html | curl | 404 | not retrieved |  |
| S-del-owt | Deloitte | https://www.deloitte.com/global/en/services/consulting/services/organization-work-transformation.html | curl | 404 | not retrieved |  |
| S-del-scn | Deloitte | https://www.deloitte.com/global/en/services/consulting/services/supply-chain-network-operations.html | curl | 200 | retrieved |  |
| S-del-pir | Deloitte | https://www.deloitte.com/global/en/services/consulting/services/performance-improvement-restructuring.html | curl | 200 | retrieved |  |
| S-del-ma | Deloitte | https://www.deloitte.com/global/en/services/consulting/services/mergers-acquisitions.html | curl | 200 | retrieved |  |
| S-kpmg-gov | KPMG | https://kpmg.com/xx/en/what-we-do/industries/government-public-sector.html | curl | 404 | not retrieved |  |
| S-kpmg-is | KPMG | https://kpmg.com/xx/en/what-we-do/services/advisory/deal-advisory/integration-separation.html | curl | 404 | not retrieved |  |
| S-eyp-gov | EY | https://www.ey.com/en_gl/industries/government-public-sector | curl | 200 | retrieved |  |
| S-eyp-hrt | EY | https://www.ey.com/en_gl/services/workforce/hr-transformation | curl | 200 | retrieved |  |
| S-eyp-rr | EY | https://www.ey.com/en_gl/services/workforce/recognition-reward-advisory | curl | 200 | retrieved |  |
| S-eyp-wa | EY | https://www.ey.com/en_gl/services/workforce/workforce-analytics | curl | 200 | retrieved |  |
| S-eyp-ccs | EY | https://www.ey.com/en_gl/services/assurance/climate-change-sustainability-services | curl | 404 | not retrieved |  |
| S-eyp-comm | EY-Parthenon | https://www.ey.com/en_gl/services/strategy/commercial-strategy | curl | 404 | not retrieved |  |
| S-eyp-gs | EY-Parthenon | https://www.ey.com/en_gl/services/strategy/growth-strategy | curl | 404 | not retrieved |  |
| S-lek-mcp | L.E.K. | https://www.lek.com/capabilities/major-capital-projects-advisory | curl | 200 | retrieved |  |
| S-lek-se | L.E.K. | https://www.lek.com/capabilities/organizational-strategy/strategy-execution | curl | 200 | retrieved |  |
| S-lek-proc | L.E.K. | https://www.lek.com/capabilities/operations-supply-chain/procurement | curl | 200 | retrieved |  |
| S-kea-pub | Kearney | https://www.kearney.com/industry/public-sector | curl | 200 | retrieved |  |
| S-kea-about | Kearney | https://www.kearney.com/about | curl | 200 | retrieved |  |
| S-gar-gov | Gartner | https://www.gartner.com/en/consulting/state-local-government-contracts | curl | 200 | retrieved |  |
| S-gar-prod | Gartner | https://www.gartner.com/en/products | curl | 200 | retrieved | https://www.gartner.com/en/about |
| S-mer-wf | Mercer | https://www.mercer.com/en-us/solutions/workforce-solutions/ | curl | 200 | retrieved |  |
| S-mer-ex | Mercer | https://www.mercer.com/en-us/solutions/talent-and-rewards/employee-experience/ | curl | 200 | retrieved |  |
| S-mer-exec | Mercer | https://www.mercer.com/en-us/solutions/talent-and-rewards/executive-compensation/ | curl | 200 | retrieved |  |
| S-kf-ta | Korn Ferry | https://www.kornferry.com/capabilities/talent-acquisition | curl | 200 | retrieved |  |
| S-kf-board | Korn Ferry | https://www.kornferry.com/capabilities/board-ceo-services | curl | 200 | retrieved |  |
| S-cap-inv-soc | Capgemini Invent | https://www.capgemini.com/about-us/who-we-are/our-brands/capgemini-invent/invent-for-society/ | curl | 200 | retrieved |  |
| S-cap-pe | Capgemini | https://www.capgemini.com/services/enterprise-management/people-experience/ | curl | 200 | retrieved |  |
| S-cap-ibo | Capgemini | https://www.capgemini.com/services/enterprise-management/intelligent-business-operations/ | curl | 200 | retrieved |  |
| S-ycp-ms | YCP | https://ycp.com/business/management-services | curl | 200 | retrieved |  |
| S-ycp-sus | YCP | https://ycp.com/business/professional-solutions/sustainability-solutions | curl | 200 | retrieved |  |
| S-fal-desd | Falconi | https://falconi.com/solucao/desdobramento-de-metas/ | curl | 200 | retrieved |  |
| S-fal-oqf | Falconi | https://falconi.com/o-que-fazemos/ | curl | 200 | retrieved |  |
| S-abeam-scm | ABeam | https://www.abeam.com/eu/en/service/scm/ | curl | 200 | retrieved |  |
| S-abeam-hcm | ABeam | https://www.abeam.com/eu/en/service/talent_organization/ | curl | 404 | not retrieved |  |
| S-nri-about | NRI | https://www.nri.com/en/company/index.html | curl | 200 | retrieved |  |
| S-wipro-sus | Wipro | https://www.wipro.com/sustainability/ | curl | 200 | retrieved |  |
| S-sk-about | Simon-Kucher | https://www.simon-kucher.com/en/about-us | curl | 200 | retrieved | https://www.simon-kucher.com/en/who-we-are/about-us |
| S-adl-about | Arthur D. Little | https://www.adlittle.com/en/about | curl | 200 | retrieved |  |
| S-ow-about | Oliver Wyman | https://www.oliverwyman.com/en/about-us/ | curl | 200 | retrieved |  |
| S-iso-20700 | ISO | https://www.iso.org/standard/63501.html | curl | 200 | retrieved |  |
| S-iso-21502 | ISO | https://www.iso.org/standard/74947.html | curl | 200 | retrieved |  |
| S-iso-30414 | ISO | https://www.iso.org/standard/69338.html | curl | 200 | retrieved |  |
| S-iso-56002 | ISO | https://www.iso.org/standard/68221.html | curl | 200 | retrieved |  |
| S-iso-20400 | ISO | https://www.iso.org/standard/63026.html | curl | 403 | not retrieved |  |
| S-cmc | ICMCI | https://www.cmc-global.org/content/about-cmc-global | curl | 404 | not retrieved |  |
| S-pmi-std | PMI | https://www.pmi.org/standards | curl | 200 | retrieved |  |
| S-apqc | APQC | https://www.apqc.org/process-frameworks | curl | 200 | retrieved |  |
| S-ghg | GHG Protocol | https://ghgprotocol.org/corporate-standard | curl | 200 | retrieved |  |
| S-ifrs-s | IFRS | https://www.ifrs.org/issued-standards/ifrs-sustainability-standards-navigator/ | curl | 200 | retrieved |  |
| S-gri | GRI | https://www.globalreporting.org/standards/ | curl | 200 | retrieved |  |
| S-ascm | ASCM | https://www.ascm.org/corporate-solutions/standards-tools/scor-ds/ | curl | 200-empty | not retrieved | 212 bytes, no content |
| S-cips | CIPS | https://www.cips.org/intelligence-hub/procurement/procurement-cycle | curl | 404 | not retrieved |  |
| S-cipd | CIPD | https://www.cipd.org/en/the-people-profession/the-profession-map/ | curl | 200 | retrieved |  |
| S-mca | MCA | https://www.mca.org.uk/consulting-excellence | curl | 200 | retrieved |  |
| S-p3o | PeopleCert | https://www.peoplecert.org/browse-certifications/project-programme-and-portfolio-management/P3O-3961 | curl | 404 | not retrieved |  |
| S-bcg-cap-wf | BCG | https://www.bcg.com/capabilities | WebFetch | 200 | retrieved | 21 capability names |
| S-bcg-ps | BCG | https://www.bcg.com/capabilities/people-strategy/overview | WebFetch | 200 | retrieved |  |
| S-bcg-os | BCG | https://www.bcg.com/capabilities/organization-strategy/overview | WebFetch | 200 | retrieved |  |
| S-bcg-ops | BCG | https://www.bcg.com/capabilities/operations/overview | WebFetch | 200 | retrieved |  |
| S-bcg-prm | BCG | https://www.bcg.com/capabilities/pricing-revenue-management/overview | WebFetch | 200 | retrieved |  |
| S-bcg-cfs | BCG | https://www.bcg.com/capabilities/corporate-finance-strategy/overview | WebFetch | 200 | retrieved |  |
| S-bcg-bt | BCG | https://www.bcg.com/capabilities/business-transformation/overview | WebFetch | 200 | retrieved |  |
| S-bcg-ccs | BCG | https://www.bcg.com/capabilities/climate-change-sustainability/overview | WebFetch | 200 | retrieved |  |
| S-bcg-ma | BCG | https://www.bcg.com/capabilities/mergers-acquisitions-transactions-pmi/overview | WebFetch | 200 | retrieved |  |
| S-bcg-pub | BCG | https://www.bcg.com/industries/public-sector/overview | WebFetch | 200 | retrieved |  |
| S-bcg-car | BCG | https://careers.bcg.com/global/en/consulting | WebFetch | 404 | not retrieved |  |
| S-acn-cap-wf | Accenture | https://www.accenture.com/us-en/services/strategy | WebFetch | 200 | retrieved | seven strategy service cards |
| S-infy-ci | Infosys Consulting | https://www.infosysconsultinginsights.com/ | WebFetch | 302 | not retrieved | redirects to https://www.infosys.com/consulting/, which returned 403 |
| S-tcs-wf | TCS | https://www.tcs.com/what-we-do/services/consulting/solution/enterprise-agility-digital-business-transformation | WebFetch | 403 | not retrieved |  |
| S-mck-ws | McKinsey | search index, domain mckinsey.com | WebSearch | locator | not retrieved | ten page titles and URLs returned; no page body was read, so nothing from it is used in the inventory |

### 2.3 Observations made while reading (each from a retrieved page)

- Mercer's pages carry the banner "Mercer is now Marsh." [S-mer-wot]. The inventory keeps the
  label "Mercer" because the brief names the firm so.
- The Monitor Deloitte address returned Deloitte's global services page [S-mond-cap]; strategy
  services are listed there as "Strategy & Transactions" with "Strategy & Business Design" under
  it [S-del-st]. Rows therefore say "Deloitte".
- Strategy& publishes seven capability pages [S-sand-cap]; its former functions address redirects
  to them.
- KPMG groups "Strategy" under "Advisory" together with "Deal advisory" and "Consulting"
  [S-kpmg-cap].
- Gartner's consulting page separates a research subscription ("Analyst Consultations",
  "Executive Partners", "Proposal Reviews") from "Consulting: On-the-ground support" [S-gar-cap].
- Falconi's pages are in Portuguese; names are quoted in Portuguese.
- NRI and ABeam pages list themes without descriptions of deliverables [S-nri-ms] [S-abeam-str].

### 2.4 Counting commands

Run from the repository root; each prints the number this document states.

```bash
D=docs/research/consulting/strategy-management.md
grep -c '^| S-[a-z0-9-]* | .* | retrieved | ' "$D"        # sources retrieved
grep -c '^| S-[a-z0-9-]* | .* | not retrieved | ' "$D"    # sources not retrieved
grep -c '^| SM-[0-9]* | [A-Z]\{3\} | ' "$D"               # offerings (rows of section 5.2)
for v in EXISTS PLANNED GAP 'OUT OF REACH'; do printf '%s ' "$v"; grep -c "^| SM-[0-9]* | [A-Z]\{3\} | .* | \*\*$v\*\* | " "$D"; done
grep -c '^#### REQ-CONS-STRAT-[0-9]\{3\}' "$D"            # requirements
```

---

## 3. How the firms publish this slice

Top-level names exactly as each firm lists them on the page cited. The lists show how differently
the same work is cut: by function (Bain, L.E.K., Kearney), by outcome (Oliver Wyman, Strategy&),
by buyer role (Gartner), or by named programme (Falconi).

| Firm | Names as published | Source |
|---|---|---|
| Bain | "Accelerated Performance Transformation", "Agile", "Change Management & Implementation", "Customer Experience", "Learning & Development", "Mergers and Acquisitions", "Operations", "People and Organization", "Performance Improvement", "Private Equity", "Procurement", "Sales and Marketing", "Strategy", "Sustainability & Responsibility", "Transformation" | S-bain-cap |
| BCG | 21 capabilities, among them "Business Transformation", "Climate Change and Sustainability", "Corporate Finance and Strategy", "Cost Management", "Innovation Strategy and Delivery", "International Business", "M&A, Transactions, and PMI", "Operations", "Organization Strategy", "People Strategy", "Pricing and Revenue Management", "Social Impact" | S-bcg-cap-wf |
| Oliver Wyman | "Customer Innovation and Growth", "Finance, Risk, Turnaround, and Restructuring", "Mergers and Acquisitions", "Performance Transformation", "Quotient, AI by Oliver Wyman" | S-ow-cap |
| Roland Berger | "Corporate Performance", "CRO Management", "Digital", "Interim Management", "Mergers & Acquisitions", "Operations", "People & Organization", "Restructuring & Turnaround", "Sales & Marketing", "Sustainability", "Transaction Services" | S-rb-cap |
| Kearney | "Digital and Analytics", "Mergers and Acquisitions", "Operations and Performance", "Organization", "Procurement", "Product Excellence and Renewal Lab (PERLab)", "Sustainability", "Strategy and Growth", "Transformation", "Global Business Policy Council", "Kearney Foresight", "Kearney Innovate", "Kearney Activate" | S-kea-cap |
| L.E.K. | among them "Strategy", "Organization Design and Effectiveness", "Performance Improvement", "Pricing & Revenue Optimization", "Operations & Supply Chain", "Mergers & Acquisitions", "Marketing & Sales", "Digital", "Data & Analytics", "Artificial Intelligence", "Major Capital Projects Advisory", "Predictable Innovation" | S-lek-cap |
| Strategy& | "AI and technology", "Enterprise and functional strategy", "Fit for Growth", "Katzenbach Center", "Org DNA Profiler", "Sustainability strategy", "Value realization managed services" | S-sand-cap |
| Deloitte | under consulting: "Strategy & Transactions", "Human Capital", "Enterprise Technology & Performance", "Engineering, AI & Data", "Customer", "Cyber", "Risk, Regulatory & Forensic" | S-mond-cap |
| EY and EY-Parthenon | "Strategy Consulting" with "AI Strategy", "Commercial Strategy", "Disruptive Strategy", "Geopolitical Strategy", "Growth Strategy", "Software Strategy", "Sustainability Strategy", "Turnaround Strategy"; "M&A Integration"; "Supply chain and operations"; "Change management and experience"; "HR Transformation Services"; "Recognition and reward advisory"; "Workforce analytics" | S-eyp-cap |
| KPMG | "Advisory" with "Deal advisory", "Strategy", "Consulting"; "Sustainability" | S-kpmg-cap |
| Accenture | strategy cards: "Macroeconomic insights", "Cost & productivity reinvention", "Corporate strategy & growth", "Operating model & organization design", "Transaction Advisory", "Product & Service Innovation", "Technology strategy" | S-acn-cap-wf |
| Capgemini and Capgemini Invent | "Enterprise management" with "People experience", "Enterprise transformation", "Intelligent business operations"; "Sustainable business"; "Invent for society" | S-cap-cap, S-cap-em |
| Korn Ferry | "Board & CEO Services", "Organization Strategy", "Assessment & Succession", "Talent Acquisition", "Leadership & Professional Development", "Total Rewards", "Talent Suite", "Business Transformation", "Training & Certification" | S-kf-cap |
| Mercer | under workforce, rewards and transformation: "HR transformation", "Job architecture", "Skills-powered talent practices", "Workforce & organization transformation", "Rewards strategy", "Executive compensation", "Pay equity & transparency", "Sales compensation & effectiveness", "Employee communication & change", "Employee experience & engagement", "M&A advisory" | S-mer-cap |
| Gartner | "Analyst Consultations", "Consulting", "Executive Partners", "Proposal Reviews", "Gartner Score", "Accelerators", "BuySmart"; role pages such as "Human Resources" and "Supply Chain" | S-gar-cap |
| Arthur D. Little | capabilities: "AI & Digital", "Capital Investment", "Change Management", "Culture & Leadership", "Human Resources", "Information Technology", "M&A & Transaction", "Operation", "Organization", "Procurement", "Research & Development", "Risk & Resilience", "Sales & Marketing", "Strategy", "Sustainability", "Technology" | S-adl-cap |
| Simon-Kucher | "Commercial Strategy & Pricing Consulting" with "Customer, Product & Market Strategy", "Pricing & Revenue Management", "Sales Excellence", "Sustainability"; "Digital Growth - Elevate"; "Transaction Services & Private Equity" | S-sk-cap |
| NRI (Japan) | themes: "Management Strategy", "Business Management", "Sustainability", "Digital Transformation (DX)", "IT Management", "Marketing" | S-nri-cap |
| ABeam (Japan) | "Management Strategy/Reformation", "Data-Driven Management", "Startups and Open Innovation", "Supply Chain Management", "Engineering Chain Management", "Talent & Organization Management", "Financial Accounting and Business Management" | S-abeam-cap |
| NTT DATA (Japan) | services list including "Consulting" and "Sustainability Services" | S-ntt-cap |
| Wipro (India) | "AI Advisory and Tech Strategy", "Finance Transformation", "People and Change Consulting", "Sales & Marketing Consulting", "Supply Chain and Operations", "Sustainability" | S-wipro-cap |
| YCP (Asia) | "Advisory (Strategy)", "Project Management Office (PMO)", "Transaction (M&A)", "Digital Transformation", "Sustainability Solutions", "Supply Chain Solutions", "Operational Transformation" | S-ycp-cap |
| Falconi (Brazil) | "Desdobramento de Metas", "Gestão de Projetos de Capital", "Excelência Comercial", "Excelência em Processos", "Excelência Industrial", "Gestão Inteligente de Gastos", "Gestão de Compras", "Gestão de CSC", "Gestão de Ativos" | S-falconi-cap |
| Dalberg (global development) | Dalberg Advisors expertise areas including "Monitoring, Evaluation & Learning (MEL)", "Organizational Effectiveness", "Policy & Advocacy", "Responsible Business", "Strategy" | S-dal-adv |

---

## 4. Inventory

One row per distinct offering after normalising names across firms. The firm column lists every
firm whose retrieved page names the offering. The last column quotes what a page says the client
receives; most pages do not say.

### 4.1 Corporate and business strategy (`STR`, 14 offerings)

| Id | Offering | Firms that publish it (source) | What the client receives, as the firm states it |
|---|---|---|---|
| SM-001 | Corporate (enterprise) strategy | Bain [S-bain-str], BCG [S-bcg-cfs], L.E.K. [S-lek-cap], Strategy& [S-sand-efs], Kearney [S-kea-str], Oliver Wyman [S-ow-pt], Arthur D. Little [S-adl-str], Accenture [S-acn-cap-wf], EY-Parthenon [S-eyp-cap], KPMG [S-kpmg-cap], Deloitte [S-del-st], ABeam [S-abeam-cap], Falconi [S-fal-oqf], Dalberg [S-dal-adv] | Strategy&: choices on "Where to compete", "How to create value", "How to organize for growth", "How to sustain performance"  [S-sand-efs] |
| SM-002 | Business-unit (single project or product) strategy | Bain [S-bain-str], BCG [S-bcg-cfs], L.E.K. [S-lek-cap], NRI [S-nri-ms], YCP [S-ycp-adv] | not stated in retrieved sources |
| SM-003 | Growth strategy | L.E.K. [S-lek-cap], Kearney [S-kea-str], EY-Parthenon [S-eyp-cap], Accenture [S-acn-cap-wf], Simon-Kucher [S-sk-cpm], YCP [S-ycp-adv], Arthur D. Little [S-adl-str] | not stated in retrieved sources |
| SM-004 | Market entry and international expansion | YCP [S-ycp-adv], BCG [S-bcg-cap-wf] | not stated in retrieved sources |
| SM-005 | Scenario planning, foresight and geopolitical analysis | Arthur D. Little [S-adl-str], Kearney [S-kea-cap], Accenture [S-acn-cap-wf], EY-Parthenon [S-eyp-cap] | not stated in retrieved sources |
| SM-006 | Strategic planning cycle and goal deployment | BCG [S-bcg-cfs], L.E.K. [S-lek-se], Falconi [S-fal-desd] | Falconi: maturity diagnostic, mapping of context, strategy and culture, "arquitetura de KPIs e métricas"  [S-fal-desd] |
| SM-007 | Innovation strategy and new business building | Bain [S-bain-str], BCG [S-bcg-cap-wf], Kearney [S-kea-str], L.E.K. [S-lek-cap], Oliver Wyman [S-ow-cig], Accenture [S-acn-cap-wf], NRI [S-nri-bm], ABeam [S-abeam-cap], Simon-Kucher [S-sk-cpm] | Accenture: "Ideate, build, deliver and scale new products and ventures"  [S-acn-cap-wf] |
| SM-008 | Business model reinvention | Strategy& [S-sand-efs], EY-Parthenon [S-eyp-cap], Capgemini Invent [S-cap-inv-soc] | not stated in retrieved sources |
| SM-009 | Competitive analysis | YCP [S-ycp-adv] | not stated in retrieved sources |
| SM-010 | Regulatory strategy | Arthur D. Little [S-adl-str] | not stated in retrieved sources |
| SM-011 | Tender management and bid strategy | Arthur D. Little [S-adl-str] | not stated in retrieved sources |
| SM-012 | AI strategy (where AI creates value) | Bain [S-bain-str], L.E.K. [S-lek-cap], EY-Parthenon [S-eyp-cap], Wipro [S-wipro-cap], Oliver Wyman [S-ow-cap] | not stated in retrieved sources |
| SM-013 | Family business strategy | BCG [S-bcg-cfs] | not stated in retrieved sources |
| SM-014 | Value creation plan (investor-led) | BCG [S-bcg-cfs], KPMG [S-kpmg-str], EY-Parthenon [S-eyp-strat] | not stated in retrieved sources |

### 4.2 Transformation and performance improvement (`TRF`, 6 offerings)

| Id | Offering | Firms that publish it (source) | What the client receives, as the firm states it |
|---|---|---|---|
| SM-015 | Enterprise transformation programme | Bain [S-bain-tra], BCG [S-bcg-bt], Kearney [S-kea-tra], Oliver Wyman [S-ow-pt], Capgemini [S-cap-et], Korn Ferry [S-kf-bt], Arthur D. Little [S-adl-ops], KPMG [S-kpmg-con], NRI [S-nri-bm], ABeam [S-abeam-cap] | BCG: "Structure the transformation program and bring pace, governance, and executional certainty through rigorous processes"  [S-bcg-bt] |
| SM-016 | Cost transformation and zero-based redesign | Bain [S-bain-cap], BCG [S-bcg-cap-wf], L.E.K. [S-lek-cap], Strategy& [S-sand-ffg], Accenture [S-acn-cpr], Roland Berger [S-rb-cp], Falconi [S-falconi-cap], Korn Ferry [S-kf-bt] | L.E.K.: costs "treated as a portfolio of investments"; "a delivery plan with implementation support"  [S-lek-perf] |
| SM-017 | Performance improvement and performance management system | Bain [S-bain-cap], L.E.K. [S-lek-perf], Arthur D. Little [S-adl-ops], Deloitte [S-del-pir], Roland Berger [S-rb-cp] | L.E.K.: "The evidence base is collaboratively built and shared with the client"  [S-lek-perf] |
| SM-018 | Turnaround, restructuring and interim management | Roland Berger [S-rb-cap], Oliver Wyman [S-ow-cap], BCG [S-bcg-bt], Arthur D. Little [S-adl-ops], EY-Parthenon [S-eyp-cap], Deloitte [S-del-pir] | not stated in retrieved sources |
| SM-019 | AI value realisation | Bain [S-bain-tra], BCG [S-bcg-bt], Gartner [S-gar-cap] | not stated in retrieved sources |
| SM-020 | Agile enterprise and ways of working | Bain [S-bain-org], BCG [S-bcg-os], Accenture [S-acn-om], Arthur D. Little [S-adl-cul] | not stated in retrieved sources |

### 4.3 Organisation and operating model (`ORG`, 6 offerings)

| Id | Offering | Firms that publish it (source) | What the client receives, as the firm states it |
|---|---|---|---|
| SM-021 | Organisation design and target operating model | Bain [S-bain-org], BCG [S-bcg-os], L.E.K. [S-lek-org], Kearney [S-kea-org], Arthur D. Little [S-adl-org], Accenture [S-acn-om], Korn Ferry [S-kf-os], Mercer [S-mer-wot], Oliver Wyman [S-ow-pt], Roland Berger [S-rb-po], Deloitte [S-del-hc], Strategy& [S-sand-ffg] | L.E.K.: an operating model framework with "six key elements"  [S-lek-org] |
| SM-022 | Governance and decision rights | Arthur D. Little [S-adl-org], Bain [S-bain-org] | not stated in retrieved sources |
| SM-023 | Capability, role and job architecture | Arthur D. Little [S-adl-org], Korn Ferry [S-kf-os], Mercer [S-mer-ja] | Mercer: "a consistent foundation and framework for career progression", "underpinned with job evaluation and skills"  [S-mer-ja] |
| SM-024 | Organisational effectiveness diagnostic | L.E.K. [S-lek-cap], Kearney [S-kea-org], BCG [S-bcg-os], Dalberg [S-dal-adv], Strategy& [S-sand-cap] | not stated in retrieved sources |
| SM-025 | Leadership team effectiveness, board and CEO services | Bain [S-bain-org], Korn Ferry [S-kf-cap] | not stated in retrieved sources |
| SM-026 | Shared services, global business services and capability centres | BCG [S-bcg-os], Falconi [S-fal-csc], Accenture [S-acn-tal], Strategy& [S-sand-ffg], Bain [S-bain-ops], Capgemini [S-cap-em] | Falconi: "Definição da Estratégia e Modelo", "Implantação Estruturada", "Aprimoramento de CSCs Existentes"  [S-fal-csc] |

### 4.4 People and change (`PPL`, 21 offerings)

| Id | Offering | Firms that publish it (source) | What the client receives, as the firm states it |
|---|---|---|---|
| SM-027 | HR strategy and HR function transformation | Mercer [S-mer-hrt], EY [S-eyp-hrt], Deloitte [S-del-hc], Arthur D. Little [S-adl-hr], Wipro [S-wipro-pc], BCG [S-bcg-ps], Accenture [S-acn-tal], NRI [S-nri-ms], ABeam [S-abeam-cap], Gartner [S-gar-hr] | not stated in retrieved sources |
| SM-028 | Strategic workforce planning | EY [S-eyp-wa], Arthur D. Little [S-adl-hr], BCG [S-bcg-ps], Korn Ferry [S-kf-bt] | BCG: "Understand the talent and skills needed to deliver on business and tech strategy"  [S-bcg-ps] |
| SM-029 | Talent strategy and skills-based talent practices | Bain [S-bain-org], BCG [S-bcg-ps], Mercer [S-mer-sk], Korn Ferry [S-kf-os] | BCG: four aspects, "Anticipate", "Attract", "Develop", "Engage"  [S-bcg-ps] |
| SM-030 | Talent acquisition, executive search and recruitment outsourcing | Korn Ferry [S-kf-ta], EY [S-eyp-wa] | not stated in retrieved sources |
| SM-031 | Leadership assessment and succession planning | Korn Ferry [S-kf-as] | not stated in retrieved sources |
| SM-032 | Leadership development and executive coaching | BCG [S-bcg-ps], Korn Ferry [S-kf-lpd], Arthur D. Little [S-adl-cul], Strategy& [S-sand-katz], Accenture [S-acn-tal] | not stated in retrieved sources |
| SM-033 | Learning and capability building | Bain [S-bain-cap], EY [S-eyp-cap], Wipro [S-wipro-pc], Arthur D. Little [S-adl-hr], Kearney [S-kea-org], BCG [S-bcg-bt], Korn Ferry [S-kf-cap] | BCG: "Upskill and reskill talent in the flow of work"  [S-bcg-ps] |
| SM-034 | Culture change | Bain [S-bain-org], BCG [S-bcg-os], Strategy& [S-sand-katz], Arthur D. Little [S-adl-cul], Kearney [S-kea-tra], Mercer [S-mer-wot], Korn Ferry [S-kf-os], Falconi [S-fal-oqf] | Strategy&: "Align strategy and culture", "Activate behavior shifts", "Build transformative leaders"  [S-sand-katz] |
| SM-035 | Behaviour change | Bain [S-bain-org], BCG [S-bcg-os], Strategy& [S-sand-katz] | not stated in retrieved sources |
| SM-036 | Change management | Bain [S-bain-chg], EY [S-eyp-chg], Arthur D. Little [S-adl-chg], Accenture [S-acn-chg], Wipro [S-wipro-pc], NRI [S-nri-bm], L.E.K. [S-lek-pmi] | Accenture: "Develop a value-led, adaptable change strategy", "Engage people and personalize change", "Activate change and new ways of working", "Measure business outcomes, adjust and iterate"  [S-acn-chg] |
| SM-037 | Employee experience, engagement and listening | Mercer [S-mer-ex], Arthur D. Little [S-adl-hr], Capgemini [S-cap-pe] | not stated in retrieved sources |
| SM-038 | Employee communication | Mercer [S-mer-ecc] | Mercer: "Understand your needs", "Manage the end-to-end process"  [S-mer-ecc] |
| SM-039 | Total rewards strategy | Korn Ferry [S-kf-tr], Mercer [S-mer-rs], EY [S-eyp-rr] | Korn Ferry: "Define", "Structure", "Reward"; "Build a Career Framework with Work & Career Architecture"  [S-kf-tr] |
| SM-040 | Executive compensation | Korn Ferry [S-kf-tr], Mercer [S-mer-exec] | not stated in retrieved sources |
| SM-041 | Sales compensation | Korn Ferry [S-kf-tr], Mercer [S-mer-cap], Simon-Kucher [S-sk-se] | not stated in retrieved sources |
| SM-042 | Pay equity and pay transparency | Mercer [S-mer-pe] | not stated in retrieved sources |
| SM-043 | Compensation and benefits benchmarking data | Mercer [S-mer-cap], Korn Ferry [S-kf-tr] | Korn Ferry: "Benchmark Total Rewards with Success Profiles"  [S-kf-tr] |
| SM-044 | Workforce analytics and human capital reporting | EY [S-eyp-wa], Korn Ferry [S-kf-os], Oliver Wyman [S-ow-pt] | not stated in retrieved sources |
| SM-045 | Diversity and inclusion strategy | BCG [S-bcg-cap-wf] | not stated in retrieved sources |
| SM-046 | Career transition and outplacement | Korn Ferry [S-kf-bt] | not stated in retrieved sources |
| SM-047 | Work design and the split of work between people and AI | BCG [S-bcg-ps], Mercer [S-mer-wot], Deloitte [S-del-hc], Accenture [S-acn-tal] | not stated in retrieved sources |

### 4.5 Operations excellence (`OPS`, 7 offerings)

| Id | Offering | Firms that publish it (source) | What the client receives, as the firm states it |
|---|---|---|---|
| SM-048 | Operational excellence and continuous improvement | BCG [S-bcg-ops], YCP [S-ycp-ops], Falconi [S-fal-oqf], Arthur D. Little [S-adl-ops], Roland Berger [S-rb-ops] | not stated in retrieved sources |
| SM-049 | Process diagnostic, redesign and automation | Falconi [S-fal-proc], YCP [S-ycp-ops], Bain [S-bain-cap], Arthur D. Little [S-adl-ops], Capgemini [S-cap-ibo] | Falconi: "Diagnóstico de Processos", "Redesenho de Processos", "Automação de Processos"  [S-fal-proc] |
| SM-050 | Manufacturing excellence and production footprint | Bain [S-bain-ops], BCG [S-bcg-ops], L.E.K. [S-lek-ops], EY [S-eyp-sco], Arthur D. Little [S-adl-ops], ABeam [S-abeam-cap], YCP [S-ycp-ops] | not stated in retrieved sources |
| SM-051 | Service operations | Bain [S-bain-ops], BCG [S-bcg-ops] | not stated in retrieved sources |
| SM-052 | Maintenance, reliability and asset management | YCP [S-ycp-ops], Arthur D. Little [S-adl-ops], EY [S-eyp-sco], Falconi [S-falconi-cap] | not stated in retrieved sources |
| SM-053 | Capital projects excellence | Bain [S-bain-ops], BCG [S-bcg-ops], L.E.K. [S-lek-mcp], Falconi [S-falconi-cap], Arthur D. Little [S-adl-cap] | not stated in retrieved sources |
| SM-054 | Product development and R&D excellence | Bain [S-bain-ops], Kearney [S-kea-cap], Arthur D. Little [S-adl-cap], EY [S-eyp-sco], ABeam [S-abeam-cap] | not stated in retrieved sources |

### 4.6 Supply chain and procurement (`SCP`, 10 offerings)

| Id | Offering | Firms that publish it (source) | What the client receives, as the firm states it |
|---|---|---|---|
| SM-055 | Supply chain strategy and network design | Bain [S-bain-ops], BCG [S-bcg-ops], L.E.K. [S-lek-ops], Accenture [S-acn-sc], EY [S-eyp-sco], Wipro [S-wipro-sco], Deloitte [S-del-scn], NRI [S-nri-bm], ABeam [S-abeam-scm], YCP [S-ycp-scs], Kearney [S-kea-ops], Gartner [S-gar-sc] | Kearney: "cross-functional transformations that look at the end-to-end supply chain in an integrated way"  [S-kea-ops] |
| SM-056 | Supply chain planning (demand, supply, inventory) | L.E.K. [S-lek-ops], Accenture [S-acn-sc], YCP [S-ycp-ops], EY [S-eyp-sco], Kearney [S-kea-ops] | not stated in retrieved sources |
| SM-057 | Logistics, distribution and fulfilment | L.E.K. [S-lek-ops], EY [S-eyp-sco], Accenture [S-acn-sc] | not stated in retrieved sources |
| SM-058 | Procurement function and operating model | Bain [S-bain-proc], BCG [S-bcg-ops], Kearney [S-kea-proc], L.E.K. [S-lek-proc], EY [S-eyp-sco], Arthur D. Little [S-adl-proc], Falconi [S-fal-comp], YCP [S-ycp-scs] | Kearney: "The listen, shape, deliver framework: how to succeed in the first 100 days as a CPO"  [S-kea-proc] |
| SM-059 | Strategic sourcing and category management | Kearney [S-kea-proc], L.E.K. [S-lek-proc], Falconi [S-fal-comp], YCP [S-ycp-scs], Bain [S-bain-proc], Arthur D. Little [S-adl-proc] | not stated in retrieved sources |
| SM-060 | Spend analysis and procurement diagnostics | Bain [S-bain-proc], Kearney [S-kea-proc], L.E.K. [S-lek-proc], YCP [S-ycp-scs], BCG [S-bcg-ops] | Kearney: "Our benchmarking surveys offer a unique and powerful glimpse into the best practices in supply management"  [S-kea-proc] |
| SM-061 | Supplier relationship and performance management | Kearney [S-kea-proc], Falconi [S-fal-comp] | not stated in retrieved sources |
| SM-062 | Contract analysis and procurement governance | Bain [S-bain-proc], Falconi [S-fal-comp], Gartner [S-gar-cap] | not stated in retrieved sources |
| SM-063 | Supply risk and resilience | Arthur D. Little [S-adl-proc], Accenture [S-acn-sc] | not stated in retrieved sources |
| SM-064 | Sustainable supply chain and procurement | Arthur D. Little [S-adl-proc], Bain [S-bain-ops], BCG [S-bcg-ops], Deloitte [S-del-sus] | not stated in retrieved sources |

### 4.7 Programme, portfolio and project offices; delivery assurance (`PMO`, 5 offerings)

| Id | Offering | Firms that publish it (source) | What the client receives, as the firm states it |
|---|---|---|---|
| SM-065 | Programme and project management office | YCP [S-ycp-pmo], Bain [S-bain-chg], BCG [S-bcg-bt], Arthur D. Little [S-adl-chg], Falconi [S-fal-oqf] | YCP: "milestone tracking, cross-functional coordination, and delivery oversight"; "governance frameworks, reporting structures, and execution management support"  [S-ycp-pmo] |
| SM-066 | Transformation or value realisation office with benefit tracking | Strategy& [S-sand-vrms], BCG [S-bcg-bt], Bain [S-bain-chg], Kearney [S-kea-tra], Oliver Wyman [S-ow-pt] | Strategy&: "opportunity sizing, benefit tracking, risk management, and ownership handover"  [S-sand-vrms] |
| SM-067 | Delivery and impact assurance of a programme in flight | BCG [S-bcg-bt], YCP [S-ycp-pmo] | not stated in retrieved sources |
| SM-068 | Outcome-linked commercial and delivery models | Strategy& [S-sand-vrms], Gartner [S-gar-gov] | Strategy&: "flexible, milestone-based, self-funding, or shared-risk models"  [S-sand-vrms] |
| SM-069 | Chief transformation officer advisory and interim programme leadership | Bain [S-bain-tra], Roland Berger [S-rb-im] | not stated in retrieved sources |

### 4.8 Sustainability, ESG and climate strategy (`SUS`, 10 offerings)

| Id | Offering | Firms that publish it (source) | What the client receives, as the firm states it |
|---|---|---|---|
| SM-070 | Sustainability and ESG strategy with a roadmap | Bain [S-bain-sus], BCG [S-bcg-ccs], L.E.K. [S-lek-sus], Strategy& [S-sand-sus], Kearney [S-kea-sus], Arthur D. Little [S-adl-sus], Accenture [S-acn-sus], EY-Parthenon [S-eyp-cap], KPMG [S-kpmg-sus], Deloitte [S-del-sus], Simon-Kucher [S-sk-cap], NRI [S-nri-sus], ABeam [S-abeam-cap], YCP [S-ycp-sus], Capgemini [S-cap-sb], Roland Berger [S-rb-sus], NTT DATA [S-ntt-sus], Korn Ferry [S-kf-bt], Falconi [S-fal-oqf] | Accenture: "Define the sustainability ambition and roadmap for your organization"  [S-acn-sus] |
| SM-071 | Decarbonisation and net-zero pathway | BCG [S-bcg-ccs], L.E.K. [S-lek-sus], Arthur D. Little [S-adl-sus], Accenture [S-acn-sus], NRI [S-nri-sus], Capgemini Invent [S-cap-inv-soc], Deloitte [S-del-sus] | not stated in retrieved sources |
| SM-072 | Sustainability reporting and governance | KPMG [S-kpmg-sus], Deloitte [S-del-sus], YCP [S-ycp-sus], ABeam [S-abeam-cap], Arthur D. Little [S-adl-sus] | not stated in retrieved sources |
| SM-073 | Climate risk, adaptation and resilience | Bain [S-bain-sus], BCG [S-bcg-ccs], Arthur D. Little [S-adl-sus], Deloitte [S-del-sus] | not stated in retrieved sources |
| SM-074 | Circular economy | Bain [S-bain-sus], Arthur D. Little [S-adl-sus], NRI [S-nri-sus] | not stated in retrieved sources |
| SM-075 | Sustainable finance and investing | BCG [S-bcg-ccs], NRI [S-nri-sus], Deloitte [S-del-sus], Mercer [S-mer-cap] | not stated in retrieved sources |
| SM-076 | Carbon accounting and footprint measurement | BCG [S-bcg-ccs] | not stated in retrieved sources (a named solution, "CO2 AI", is listed without a description) |
| SM-077 | Carbon credits and offsets | Arthur D. Little [S-adl-sus] | not stated in retrieved sources |
| SM-078 | Nature and biodiversity | BCG [S-bcg-ccs], KPMG [S-kpmg-sus] | not stated in retrieved sources |
| SM-079 | Sustainability-driven growth and environmental claims | BCG [S-bcg-ccs], L.E.K. [S-lek-sus], Accenture [S-acn-sus] | not stated in retrieved sources |

### 4.9 Pricing and commercial strategy (`PRC`, 11 offerings)

| Id | Offering | Firms that publish it (source) | What the client receives, as the firm states it |
|---|---|---|---|
| SM-080 | Pricing strategy | Simon-Kucher [S-sk-psrm], BCG [S-bcg-prm], Bain [S-bain-csm], L.E.K. [S-lek-pri] | Simon-Kucher: "Value-based pricing", "capturing the true value your product delivers"  [S-sk-psrm] |
| SM-081 | Dynamic pricing | Simon-Kucher [S-sk-psrm] | not stated in retrieved sources |
| SM-082 | Monetisation strategy and recurring revenue models | Simon-Kucher [S-sk-mon], L.E.K. [S-lek-cap] | Simon-Kucher lists the models: direct sales, subscription, freemium, advertising, affiliate, licensing and royalties, transaction fees, data monetisation, partnerships, service monetisation  [S-sk-mon] |
| SM-083 | Revenue management | Simon-Kucher [S-sk-psrm], BCG [S-bcg-prm] | not stated in retrieved sources |
| SM-084 | Sector pricing and market access | L.E.K. [S-lek-cap] | not stated in retrieved sources |
| SM-085 | Commercial and sales excellence | Simon-Kucher [S-sk-se], L.E.K. [S-lek-cap], Oliver Wyman [S-ow-pt], Korn Ferry [S-kf-os], Bain [S-bain-csm], Falconi [S-falconi-cap] | not stated in retrieved sources |
| SM-086 | Go-to-market strategy | Simon-Kucher [S-sk-cpm], L.E.K. [S-lek-cap], Bain [S-bain-csm] | not stated in retrieved sources |
| SM-087 | Customer segmentation and value proposition | Simon-Kucher [S-sk-cpm], L.E.K. [S-lek-cap], Bain [S-bain-csm], Oliver Wyman [S-ow-cig], BCG [S-bcg-cap-wf] | not stated in retrieved sources |
| SM-088 | Product portfolio management | Simon-Kucher [S-sk-cpm], Bain [S-bain-csm] | not stated in retrieved sources |
| SM-089 | Sales negotiation and key account management | Simon-Kucher [S-sk-se] | not stated in retrieved sources |
| SM-090 | Pricing tools and enablement | BCG [S-bcg-prm], Simon-Kucher [S-sk-se] | not stated in retrieved sources |

### 4.10 Mergers, integration and separation (management side) (`PMI`, 9 offerings)

| Id | Offering | Firms that publish it (source) | What the client receives, as the firm states it |
|---|---|---|---|
| SM-091 | M&A strategy and deal origination | Bain [S-bain-ma], Oliver Wyman [S-ow-ma], BCG [S-bcg-ma], Deloitte [S-del-ma], NRI [S-nri-ms], YCP [S-ycp-ms] | Deloitte: "Stage 1: Assess opportunities and accelerate growth"  [S-del-ma] |
| SM-092 | Commercial, operational and technical due diligence | Bain [S-bain-ma], Oliver Wyman [S-ow-ma], L.E.K. [S-lek-cap], BCG [S-bcg-ma], EY-Parthenon [S-eyp-cap], Simon-Kucher [S-sk-cap] | not stated in retrieved sources |
| SM-093 | Post-merger integration and the integration management office | Bain [S-bain-ma], BCG [S-bcg-ma], Oliver Wyman [S-ow-ma], L.E.K. [S-lek-pmi], EY-Parthenon [S-eyp-mai], Kearney [S-kea-tra], NRI [S-nri-bm], KPMG [S-kpmg-str], Deloitte [S-del-ma], Mercer [S-mer-cap] | L.E.K.: "post-merger integration 'tool kit' and industry-specific functional integration playbooks"  [S-lek-pmi]; BCG: "a three-phase approach built upon 12 imperatives for success"  [S-bcg-ma] |
| SM-094 | Synergy identification and tracking | L.E.K. [S-lek-pmi], EY-Parthenon [S-eyp-mai] | L.E.K.: "robust tracking tools to assess deal synergies"  [S-lek-pmi] |
| SM-095 | Day-one readiness | EY-Parthenon [S-eyp-mai] | not stated in retrieved sources |
| SM-096 | Carve-outs, divestitures and separations | Bain [S-bain-ma], BCG [S-bcg-ma], Oliver Wyman [S-ow-ma], L.E.K. [S-lek-cap], EY-Parthenon [S-eyp-cap], KPMG [S-kpmg-str] | not stated in retrieved sources |
| SM-097 | Joint ventures and alliances | Bain [S-bain-ma], BCG [S-bcg-ma], Oliver Wyman [S-ow-ma], L.E.K. [S-lek-cap] | not stated in retrieved sources |
| SM-098 | M&A capability building | Bain [S-bain-ma] | not stated in retrieved sources |
| SM-099 | Talent and culture integration | EY-Parthenon [S-eyp-mai], L.E.K. [S-lek-pmi] | L.E.K.: "develop an effective combined organization while retaining key talent"  [S-lek-pmi] |

### 4.11 Public-sector advisory (`PUB`, 10 offerings)

| Id | Offering | Firms that publish it (source) | What the client receives, as the firm states it |
|---|---|---|---|
| SM-100 | Public-sector strategy and performance | Roland Berger [S-rb-pub], Kearney [S-kea-pub], Accenture [S-acn-pub], EY [S-eyp-gov], Deloitte [S-del-gps], Falconi [S-fal-pub], BCG [S-bcg-pub], Arthur D. Little [S-adl-cap], YCP [S-ycp-cap], KPMG [S-kpmg-cap], NRI [S-nri-cap], ABeam [S-abeam-cap] | Roland Berger: "Meeting public needs from analysis to implementation"  [S-rb-pub] |
| SM-101 | Economic development | BCG [S-bcg-pub] | not stated in retrieved sources |
| SM-102 | Digital government and citizen service design | BCG [S-bcg-pub], Accenture [S-acn-pub], EY [S-eyp-gov] | Accenture: "Design services for people, not agencies"  [S-acn-pub] |
| SM-103 | Public workforce capability | EY [S-eyp-gov], Accenture [S-acn-pub] | not stated in retrieved sources |
| SM-104 | Public financial management | EY [S-eyp-gov], Accenture [S-acn-pub] | not stated in retrieved sources |
| SM-105 | Policy and advocacy | Dalberg [S-dal-adv] | not stated in retrieved sources |
| SM-106 | Monitoring, evaluation and learning | Dalberg [S-dal-adv] | not stated in retrieved sources |
| SM-107 | Government contract vehicles and tender participation | Gartner [S-gar-gov] | Gartner names contract vehicles, among them "Deliverables-Based Information Technology Services (DBITS)"  [S-gar-gov] |
| SM-108 | Social impact and development advisory | Dalberg [S-dal-adv], BCG [S-bcg-cap-wf], Capgemini Invent [S-cap-inv-soc] | not stated in retrieved sources |
| SM-109 | Defence, security and space | BCG [S-bcg-pub] | not stated in retrieved sources |

### 4.12 Research, benchmarking and executive advisory (`ADV`, 5 offerings)

| Id | Offering | Firms that publish it (source) | What the client receives, as the firm states it |
|---|---|---|---|
| SM-110 | Analyst inquiry and research subscription | Gartner [S-gar-cap] | Gartner: decisions "grounded in objective research and real-world practitioner experience"  [S-gar-cap] |
| SM-111 | Benchmarking against peers | Gartner [S-gar-sc], BCG [S-bcg-ops], Kearney [S-kea-proc], Mercer [S-mer-cap] | not stated in retrieved sources |
| SM-112 | Executive partner and peer advisory | Gartner [S-gar-cap] | not stated in retrieved sources |
| SM-113 | Published foresight and thought leadership | Roland Berger [S-rb-cap], Kearney [S-kea-cap], Capgemini Invent [S-cap-ml], Dalberg [S-dalberg-cap] | not stated in retrieved sources |
| SM-114 | Vendor and technology selection research | Gartner [S-gar-cap] | not stated in retrieved sources |

### 4.13 Who does the work, the steps, the inputs and the controls

The retrieved service pages name offerings. Very few state staffing, steps, inputs or controls for
one offering, so these four columns are given once per subject, with the source of each statement.

**Roles and seniority.** One firm in this set publishes its ladder with a description of each
level:

| Level (Roland Berger) | What the page says the level does | Source |
|---|---|---|
| Consulting/Business Analyst | "take on individual project tasks" | S-rb-car |
| Junior Consultant, Consultant | "conduct market research, interviews and client workshops", analyse findings and prepare presentations | S-rb-car |
| Senior Consultant | "responsible for several project modules or smaller projects" | S-rb-car |
| Project Manager | "manage an entire project, with responsibility for the budget, team and success" | S-rb-car |
| Principal | brings in new business; "operational management" of the largest projects; mentors | S-rb-car |
| Partner | named as the top stage; the text after the heading was not extracted | S-rb-car |

Other statements read today: Capgemini Invent names example roles "Change Management Consultant",
"User Researcher", "Data Analyst" and three entry bands (early career, experienced, executives)
[S-cap-car]; Bain lists work areas, not levels ("Management Consulting", "Analytics, Data, &
Research", "Product Management & Innovation" and others) [S-bain-car]; Arthur D. Little describes
consultant traits, not levels [S-adl-car]. Level ladders of the other firms: not stated in
retrieved sources (the BCG careers page returned 404, `S-bcg-car`).

The pattern the one published ladder shows is a pyramid of four functions: analysis (analyst,
consultant), module ownership (senior consultant), engagement management (project manager) and
client ownership with quality responsibility (principal, partner). Section 6 maps those four
functions to agent classes instead of copying titles.

**Engagement steps.** Per-firm statements read today:

| Firm | Steps as stated | Source |
|---|---|---|
| Accenture (change) | "Develop a value-led, adaptable change strategy" → "Engage people and personalize change" → "Activate change and new ways of working" → "Measure business outcomes, adjust and iterate" | S-acn-chg |
| Deloitte (M&A) | "Stage 1: Assess opportunities and accelerate growth" → "Stage 2: Prepare for the transaction" → "Stage 3: Set up for success from transaction close" → a fourth stage whose title was cut in extraction | S-del-ma |
| Korn Ferry (rewards) | "Define" → "Structure" → "Reward" | S-kf-tr |
| Falconi (goal deployment) | maturity diagnostic → mapping of context, strategy and culture → KPI architecture → ideation and co-creation sessions | S-fal-desd |
| Falconi (process) | "Diagnóstico de Processos" → "Redesenho de Processos" → "Automação de Processos" | S-fal-proc |
| L.E.K. (performance) | evidence base built with the client → improvement opportunities → "a delivery plan with implementation support" | S-lek-perf |
| Strategy& (value realisation) | "Opportunity identification and sizing" → value governance → "AI-enabled value tracking" → ownership handover | S-sand-vrms |
| BCG (people) | "Anticipate" → "Attract" → "Develop" → "Engage" | S-bcg-ps |
| BCG (integration) | "a three-phase approach built upon 12 imperatives"; the phases are not named on the page | S-bcg-ma |

Neutral structure: ISO 20700:2017 "provides guidelines for the effective delivery of management
consultancy services" [S-iso-20700]. Only the abstract was read; the standard's text is paid and
was not opened, so its clause structure is not stated here. For projects, ISO 21502 "gives
guidelines for project management" for any delivery approach and "does not provide guidance on the
management of programmes or portfolios" [S-iso-21502]; PMI lists separate standards for programme
management, portfolio management and earned value management [S-pmi-std].

**Inputs.** Stated on pages: a client's cost data treated "as a portfolio of investments"
[S-lek-perf]; spend data for classification (Bain names tools "Spend Classifier", "Contract
Analyzer", "Cash Finder", "Category Navigator") [S-bain-proc]; job and pay data for a job
architecture "underpinned with job evaluation and skills" [S-mer-ja]; benchmark surveys
[S-kea-proc]. Inputs for the other offerings: not stated in retrieved sources.

**Quality and risk controls.** Stated on pages: "Philosophy of evidence over opinion … the correct
solution is deduced from the data" [S-lek-perf]; "Free from vendor incentives" [S-gar-cap];
governance structures that tie "program execution, stakeholder accountability, and measurable
outcomes" [S-sand-vrms]; a "proprietary risk dialogue to remove roadblocks" [S-bain-chg];
"reinforce accountability" and "establish clear ownership of results" [S-bcg-bt]. Internal review
practices (partner review, independence and conflict checks, document retention): not stated in
retrieved sources. The MCA "Consulting Excellence" page was retrieved but its principles were not
extracted [S-mca]; the ICMCI page returned 404 [S-cmc]. Section 6 therefore derives its controls
from Emberdoor's own rules, and says so, instead of attributing a review practice to a firm.

**Reference frameworks retrieved for structure** (each read at abstract or landing-page level
only): APQC Process Classification Framework [S-apqc]; GHG Protocol Corporate Standard, which
"provides requirements and guidance for companies and other organizations preparing a
corporate-level GHG emissions inventory" [S-ghg]; GRI Standards in three series (Universal, Sector,
Topic) [S-gri]; IFRS Sustainability Standards navigator [S-ifrs-s]; ISO 30414:2018 with eleven
human capital reporting areas [S-iso-30414]; ISO 56002:2019 guidance for an innovation management
system [S-iso-56002]; CIPD Profession Map [S-cipd]. ISO 20400, CIPS and PeopleCert pages were not
retrieved.

---

## 5. Mapping to Emberdoor

### 5.1 What Emberdoor holds today for this slice

Read from the tree at `0c23f71`:

| Plugin | Assets that touch this slice |
|---|---|
| `emberdoor-business` | agents `decision-steward`, `evidence-grader`, `fleet-architect`; skills `review-decisions`, `grade-evidence`, `design-role-fleet`, `audit-agent-fleet`; checks `scripts/review-due.mjs`, `scripts/fleet-lint.mjs`; hook `action-ledger.mjs` |
| `emberdoor-pmo` | ten agents (among them `roadmap-planner`, `risk-manager`, `delivery-reporter`, `flow-analyst`, `requirements-analyst`); twelve skills (`roadmap`, `risk-review`, `status-report`, `forecast-delivery`, `write-requirements` and others) |
| `emberdoor-economics` | `business-case-analyst`, `cost-engineer`, `finops-analyst`, `funding-analyst`; `business-plan`, `tco-model`, `budget-tracking`, `estimate-project` |
| `emberdoor-growth` | `positioning-strategist`, `launch-strategist`, `collaborator-scout`, `fundraising-strategist`; hook `guard-claims.mjs` |
| `emberdoor-research` | `domain-researcher`, `evidence-verifier`, `tech-scout`; `research-domain`, `evaluate-technology` |

Planned and read: M24 (sales, with pricing through REQ-K410B-010), M27
(support), M28 (`emberdoor-people`), M29 (`emberdoor-procurement`), M30 (contracts), M31 (product),
M32 (strategy and OKRs in `emberdoor-business`), M33 (business operations, home decided there), M61
(ESG and integrity packs), M76, M78 and M79 (flows F22–F41), M106 (organisation profile and metric
registry). Of M25 only the line placing the competitor register (REQ-K410B-021) was read.

### 5.2 One verdict per offering

| Id | Line | Offering | Verdict | Asset, milestone or requirement | Note |
|---|---|---|---|---|---|
| SM-001 | STR | Corporate (enterprise) strategy | **GAP** | REQ-CONS-STRAT-021 | decision-steward makes a decision reviewable but no asset frames the options |
| SM-002 | STR | Business-unit (single project or product) strategy | **GAP** | REQ-CONS-STRAT-021 | same case type, scoped to one project |
| SM-003 | STR | Growth strategy | **GAP** | REQ-CONS-STRAT-021 | the execution half exists in emberdoor-growth (position-project, plan-launch, build-audience) |
| SM-004 | STR | Market entry and international expansion | **GAP** | REQ-CONS-STRAT-023 | ROADMAP section 6 row 2 covers the compliance consequences only (M15) |
| SM-005 | STR | Scenario planning, foresight and geopolitical analysis | **GAP** | REQ-CONS-STRAT-024 | neighbours REQ-K410B-004 (pre-mortem and assumption register, M32) |
| SM-006 | STR | Strategic planning cycle and goal deployment | **PLANNED** | M32 | okr-lint plus the objective cascade and cadence of REQ-K410B-007 |
| SM-007 | STR | Innovation strategy and new business building | **GAP** | REQ-CONS-STRAT-025 | structure reference: ISO 56002  [S-iso-56002] |
| SM-008 | STR | Business model reinvention | **GAP** | REQ-CONS-STRAT-021 | business-plan models the money, not the model choice |
| SM-009 | STR | Competitive analysis | **PLANNED** | M25 | REQ-K410B-021 competitor evidence register (owner plugin open, Q79) |
| SM-010 | STR | Regulatory strategy | **GAP** | REQ-CONS-STRAT-023 | regulatory burden is an input from emberdoor-legal; never a legal opinion |
| SM-011 | STR | Tender management and bid strategy | **PLANNED** | M24 | REQ-K410B-011 tender answers bound to evidence |
| SM-012 | STR | AI strategy (where AI creates value) | **GAP** | REQ-CONS-STRAT-021 | overlaps the technology slice; emberdoor-ai agent-architect decides whether an agent is warranted |
| SM-013 | STR | Family business strategy | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale |
| SM-014 | STR | Value creation plan (investor-led) | **EXISTS** | `plugins/emberdoor-economics/skills/business-plan/SKILL.md` | P&L, cash flow, unit economics and the switching value; valuation itself is excluded by that skill |
| SM-015 | TRF | Enterprise transformation programme | **GAP** | REQ-CONS-STRAT-027 | roadmap and plan.v1 exist; the benefit side does not |
| SM-016 | TRF | Cost transformation and zero-based redesign | **GAP** | REQ-CONS-STRAT-029 | finops-analyst covers cloud waste; spend aggregation is REQ-K410B-033 (M29) |
| SM-017 | TRF | Performance improvement and performance management system | **PLANNED** | M32 | OKR lint and cadence; metric registry in M106 |
| SM-018 | TRF | Turnaround, restructuring and interim management | **OUT OF REACH** | - | an interim manager holds an office in a company and restructuring is insolvency-adjacent professional advice; an agent can hold neither role |
| SM-019 | TRF | AI value realisation | **GAP** | REQ-CONS-STRAT-027 | cost side exists (ai-spend-report); the benefit side is the register |
| SM-020 | TRF | Agile enterprise and ways of working | **EXISTS** | `plugins/emberdoor-pmo/agents/scrum-facilitator.md` | with run-sprint and run-retrospective |
| SM-021 | ORG | Organisation design and target operating model | **EXISTS** | `plugins/emberdoor-business/skills/design-role-fleet/SKILL.md` | for the organisation a personal project has: one person, collaborators and an agent fleet |
| SM-022 | ORG | Governance and decision rights | **GAP** | REQ-CONS-STRAT-030 | decision-steward reviews decisions; nothing records who may take which |
| SM-023 | ORG | Capability, role and job architecture | **GAP** | REQ-CONS-STRAT-031 | agent roles exist (fleet-lint); the human skills side does not |
| SM-024 | ORG | Organisational effectiveness diagnostic | **EXISTS** | `plugins/emberdoor-business/skills/audit-agent-fleet/SKILL.md` | measured drift of the agent organisation; flow-analyst measures the delivery system |
| SM-025 | ORG | Leadership team effectiveness, board and CEO services | **OUT OF REACH** | - | facilitating a group of people and advising a board need presence in the room; the written half is REQ-K410B-003 (M32) |
| SM-026 | ORG | Shared services, global business services and capability centres | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale |
| SM-027 | PPL | HR strategy and HR function transformation | **PLANNED** | M28 | emberdoor-people is the department's home |
| SM-028 | PPL | Strategic workforce planning | **GAP** | REQ-CONS-STRAT-031 | roadmap-planner sequences by capacity but keeps no skills record |
| SM-029 | PPL | Talent strategy and skills-based talent practices | **GAP** | REQ-CONS-STRAT-031 | same register |
| SM-030 | PPL | Talent acquisition, executive search and recruitment outsourcing | **EXISTS** | `plugins/emberdoor-growth/skills/find-collaborators/SKILL.md` | finding a co-founder, co-maintainer or contractor; running a search firm is not in reach |
| SM-031 | PPL | Leadership assessment and succession planning | **OUT OF REACH** | - | assessing a person needs validated instruments, consent and employment-law review (M28 flags candidate ranking as high-risk); succession appears only as a bus-factor risk.v1 |
| SM-032 | PPL | Leadership development and executive coaching | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale |
| SM-033 | PPL | Learning and capability building | **GAP** | REQ-CONS-STRAT-032 | a learning plan bound to the skills register |
| SM-034 | PPL | Culture change | **OUT OF REACH** | - | nothing in a repository observes a workforce's culture; the community analogue is emberdoor-oss community-manager |
| SM-035 | PPL | Behaviour change | **OUT OF REACH** | - | for people; for agents it is what Emberdoor's hooks already do |
| SM-036 | PPL | Change management | **PLANNED** | M33 | REQ-K410B-024 change-communication consistency, on top of change-impact.v1 (M15) |
| SM-037 | PPL | Employee experience, engagement and listening | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale; contributor experience is emberdoor-oss community-manager |
| SM-038 | PPL | Employee communication | **PLANNED** | M33 | REQ-K410B-024 |
| SM-039 | PPL | Total rewards strategy | **PLANNED** | M28 | REQ-K410B-032 pay band register |
| SM-040 | PPL | Executive compensation | **OUT OF REACH** | - | rests on licensed market data and on advice to a remuneration committee |
| SM-041 | PPL | Sales compensation | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale |
| SM-042 | PPL | Pay equity and pay transparency | **PLANNED** | M28 | the job-ad pay information check; the statistical analysis and the legal conclusion stay with professionals |
| SM-043 | PPL | Compensation and benefits benchmarking data | **OUT OF REACH** | - | the data is a licensed survey product; Emberdoor ships no figure without a dated source |
| SM-044 | PPL | Workforce analytics and human capital reporting | **PLANNED** | M78 | flow F32; ISO 30414 stays a reporting pointer  [S-iso-30414]; per-person monitoring is refused by existing skills |
| SM-045 | PPL | Diversity and inclusion strategy | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale |
| SM-046 | PPL | Career transition and outplacement | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale |
| SM-047 | PPL | Work design and the split of work between people and AI | **EXISTS** | `plugins/emberdoor-business/agents/fleet-architect.md` | each role derived from work that exists; emberdoor-ai agent-architect decides agent versus code |
| SM-048 | OPS | Operational excellence and continuous improvement | **PLANNED** | M33 | process and SOP register; runbooks are the SOPs |
| SM-049 | OPS | Process diagnostic, redesign and automation | **GAP** | REQ-CONS-STRAT-033 | structure reference: APQC Process Classification Framework  [S-apqc] |
| SM-050 | OPS | Manufacturing excellence and production footprint | **OUT OF REACH** | - | a plant floor is not observable from a repository; hardware projects belong to the industry-verticals slice |
| SM-051 | OPS | Service operations | **PLANNED** | M27 | SLA clock and the queue staffing model of REQ-K410B-013 |
| SM-052 | OPS | Maintenance, reliability and asset management | **OUT OF REACH** | - | physical assets; the software analogue (dependency and certificate upkeep) is supply-chain-guardian and M44 |
| SM-053 | OPS | Capital projects excellence | **OUT OF REACH** | - | construction sites, contractors and engineering sign-off |
| SM-054 | OPS | Product development and R&D excellence | **EXISTS** | `plugins/emberdoor-pmo/skills/write-requirements/SKILL.md` | with the emberdoor-dev and emberdoor-quality disciplines; M31 adds the product links |
| SM-055 | SCP | Supply chain strategy and network design | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale; a hardware bill of materials belongs to the industry-verticals slice |
| SM-056 | SCP | Supply chain planning (demand, supply, inventory) | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale |
| SM-057 | SCP | Logistics, distribution and fulfilment | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale |
| SM-058 | SCP | Procurement function and operating model | **PLANNED** | M29 | emberdoor-procurement |
| SM-059 | SCP | Strategic sourcing and category management | **GAP** | REQ-CONS-STRAT-034 | evaluate-technology fixes weights before scoring for technology only |
| SM-060 | SCP | Spend analysis and procurement diagnostics | **PLANNED** | M29 | REQ-K410B-033 spend aggregation |
| SM-061 | SCP | Supplier relationship and performance management | **PLANNED** | M29 | REQ-K410B-033 vendor scorecards |
| SM-062 | SCP | Contract analysis and procurement governance | **PLANNED** | M30 | contract register with the notice sweep; M29 renewal sweep |
| SM-063 | SCP | Supply risk and resilience | **EXISTS** | `plugins/emberdoor-pmo/agents/risk-manager.md` | risk.v1 has a `vendor` category; software supply chain is supply-chain-guardian |
| SM-064 | SCP | Sustainable supply chain and procurement | **PLANNED** | M76 | flow F25; ISO 20400 is a guidance pointer in M29 (its ISO page returned 403 today) |
| SM-065 | PMO | Programme and project management office | **EXISTS** | `plugins/emberdoor-pmo/skills/status-report/SKILL.md` | with roadmap, risk-review, groom-backlog and forecast-delivery |
| SM-066 | PMO | Transformation or value realisation office with benefit tracking | **GAP** | REQ-CONS-STRAT-027 | decision-steward measures a decision; no asset ties a milestone to a benefit |
| SM-067 | PMO | Delivery and impact assurance of a programme in flight | **GAP** | REQ-CONS-STRAT-028 | delivery-reporter reports; nobody independent re-derives the status |
| SM-068 | PMO | Outcome-linked commercial and delivery models | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale; contract terms are a boundary item |
| SM-069 | PMO | Chief transformation officer advisory and interim programme leadership | **OUT OF REACH** | - | a human office-holder |
| SM-070 | SUS | Sustainability and ESG strategy with a roadmap | **GAP** | REQ-CONS-STRAT-035 | M61 and M79 cover standards packs that resolve to `undetermined` |
| SM-071 | SUS | Decarbonisation and net-zero pathway | **GAP** | REQ-CONS-STRAT-036 | structure reference: GHG Protocol Corporate Standard  [S-ghg] |
| SM-072 | SUS | Sustainability reporting and governance | **PLANNED** | M79 | flow F41 (register, baseline, data source); assurance of a report is a boundary item |
| SM-073 | SUS | Climate risk, adaptation and resilience | **OUT OF REACH** | - | needs hazard models and site data; a known exposure can still be a risk.v1 row |
| SM-074 | SUS | Circular economy | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale |
| SM-075 | SUS | Sustainable finance and investing | **OUT OF REACH** | - | investment advice is regulated; see the finance slice |
| SM-076 | SUS | Carbon accounting and footprint measurement | **GAP** | REQ-CONS-STRAT-036 | same inventory check |
| SM-077 | SUS | Carbon credits and offsets | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale |
| SM-078 | SUS | Nature and biodiversity | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale |
| SM-079 | SUS | Sustainability-driven growth and environmental claims | **GAP** | REQ-CONS-STRAT-037 | extends the guard-claims hook of emberdoor-growth with environmental terms as dated data |
| SM-080 | PRC | Pricing strategy | **PLANNED** | M24 | REQ-K410B-010 pricing analysis and versioned price book |
| SM-081 | PRC | Dynamic pricing | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale; a pricing engine is an application built with emberdoor-dev |
| SM-082 | PRC | Monetisation strategy and recurring revenue models | **GAP** | REQ-CONS-STRAT-038 | business-plan "models a price; it does not set one" |
| SM-083 | PRC | Revenue management | **PLANNED** | M24 | REQ-K410B-008 revenue metrics and forecast backtest |
| SM-084 | PRC | Sector pricing and market access | **OUT OF REACH** | - | pharmaceutical and medical-device market access is a regulated negotiation; see the industry-verticals slice |
| SM-085 | PRC | Commercial and sales excellence | **PLANNED** | M24 | sales-pipeline checks and REQ-K410B-009 |
| SM-086 | PRC | Go-to-market strategy | **EXISTS** | `plugins/emberdoor-growth/skills/plan-launch/SKILL.md` | with position-project |
| SM-087 | PRC | Customer segmentation and value proposition | **EXISTS** | `plugins/emberdoor-growth/skills/position-project/SKILL.md` | the real user against the imagined one; user research is REQ-K410B-022 (M31) |
| SM-088 | PRC | Product portfolio management | **GAP** | REQ-CONS-STRAT-026 | at personal scale the portfolio is the owner's set of projects |
| SM-089 | PRC | Sales negotiation and key account management | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale |
| SM-090 | PRC | Pricing tools and enablement | **PLANNED** | M24 | the price book as data |
| SM-091 | PMI | M&A strategy and deal origination | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale |
| SM-092 | PMI | Commercial, operational and technical due diligence | **EXISTS** | `plugins/emberdoor-core/workflows/audit-sweep.js` | a codebase audit with adversarial verification; licence-audit covers IP; financial due diligence belongs to the finance slice |
| SM-093 | PMI | Post-merger integration and the integration management office | **GAP** | REQ-CONS-STRAT-039 | at personal scale: merging two projects, taking over maintenance, absorbing a fork |
| SM-094 | PMI | Synergy identification and tracking | **GAP** | REQ-CONS-STRAT-027 | a synergy is a benefit row |
| SM-095 | PMI | Day-one readiness | **GAP** | REQ-CONS-STRAT-039 | the readiness checklist |
| SM-096 | PMI | Carve-outs, divestitures and separations | **GAP** | REQ-CONS-STRAT-039 | code-level extraction exists (decompose-service); project-level separation does not |
| SM-097 | PMI | Joint ventures and alliances | **EXISTS** | `plugins/emberdoor-growth/agents/collaborator-scout.md` | ownership, licensing, credit, decision rights and exit agreed before the work starts |
| SM-098 | PMI | M&A capability building | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale |
| SM-099 | PMI | Talent and culture integration | **GAP** | REQ-CONS-STRAT-039 | contributor and maintainer hand-over |
| SM-100 | PUB | Public-sector strategy and performance | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale: the client is a government |
| SM-101 | PUB | Economic development | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale |
| SM-102 | PUB | Digital government and citizen service design | **EXISTS** | `profiles/pa-italia.json` | a civic-technology project runs on that profile with the accessibility and privacy assets |
| SM-103 | PUB | Public workforce capability | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale |
| SM-104 | PUB | Public financial management | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale; the applicant side of public money is funding-analyst |
| SM-105 | PUB | Policy and advocacy | **GAP** | REQ-CONS-STRAT-040 | the evidence base is research-domain; advocacy itself is a person's act |
| SM-106 | PUB | Monitoring, evaluation and learning | **GAP** | REQ-CONS-STRAT-027 | baseline, indicator, measurement and review are the benefit register's fields |
| SM-107 | PUB | Government contract vehicles and tender participation | **PLANNED** | M24 | REQ-K410B-011 |
| SM-108 | PUB | Social impact and development advisory | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale |
| SM-109 | PUB | Defence, security and space | **GAP** | REQ-CONS-STRAT-009 | recorded as outside personal-project scale |
| SM-110 | ADV | Analyst inquiry and research subscription | **EXISTS** | `plugins/emberdoor-research/skills/research-domain/SKILL.md` | with evidence-verifier for a single load-bearing claim |
| SM-111 | ADV | Benchmarking against peers | **OUT OF REACH** | - | peer data is a proprietary product; a benchmark the user supplies is graded by grade-evidence and bound by REQ-CONS-STRAT-003 |
| SM-112 | ADV | Executive partner and peer advisory | **PLANNED** | M32 | REQ-K410B-003 isolated multi-role deliberation; a human peer is not in reach |
| SM-113 | ADV | Published foresight and thought leadership | **EXISTS** | `plugins/emberdoor-growth/skills/build-audience/SKILL.md` | publishing mined from work that already happened |
| SM-114 | ADV | Vendor and technology selection research | **EXISTS** | `plugins/emberdoor-research/skills/evaluate-technology/SKILL.md` | overlaps the technology slice |

### 5.3 Reading the verdicts

- **EXISTS (17).** Emberdoor already does the primary job for one person or a small team. Eight of
  the seventeen sit in `emberdoor-growth` and `emberdoor-business`, which is where a personal project's
  "strategy department" has been growing without that name.
- **PLANNED (24).** All land in Phase 2 (M24–M33) or the flow milestones M76–M79, which
  wait on the Track V gate. No verdict here asks to move a milestone; QS-01 asks the maintainer
  whether today's decision does.
- **GAP (58).** 34 rows are closed by nineteen capability requirements (`REQ-CONS-STRAT-021` and
  `-023` to `-040`); 24 rows are recorded as outside personal-project scale under
  `REQ-CONS-STRAT-009`. The five requirements that close the most rows are the strategy case
  (`-021`, 5 rows), the initiative and benefit register (`-027`, 5), combination and separation
  readiness (`-039`, 4), the skills and capacity register (`-031`, 3), and the market-entry
  assessment and the emissions inventory (`-023`, `-036`, 2 each).
- **OUT OF REACH (15).** Three reasons recur: the work is a human office or a human relationship
  (interim management, board advice, culture and behaviour change among people, assessment of
  people); the work rests on licensed peer data (compensation benchmarks, benchmarking databases);
  or the work happens on a physical site (plants, assets, construction, climate hazard modelling).
  Regulated advice (investment, market access, restructuring) is out of reach for a second reason,
  set out in section 7.

---

## 6. Department design

### 6.0 Conventions

- Ids `REQ-CONS-STRAT-001` to `-040`. None existed before (`grep -rhoE 'REQ-CONS-[A-Z]+-[0-9]+' docs`
  returned nothing on 2026-12-08).
- **Owner** of each requirement: the Emberdoor maintainer, the person who decides whether it is
  satisfied.
- **Priority** is MoSCoW. `must` means the department layer is not released without it. Effort was
  not estimated (estimation belongs to `emberdoor-economics`), so the 60% cap is checked by count:
  7 of 40 are `must` (17.5%).
- **Paths marked (new)** do not exist; the requirement creates them. Paths without the mark were
  checked to exist at `0c23f71`.
- **Acceptance criteria name a command.** "Exits 0, 1, 2" follows `ROADMAP.md` section 2.3: clean,
  violations found, could not measure. Fixture values are invented.
- **No rate, threshold, deadline or legal citation appears as a fact.** Where a number belongs to
  the owner, the requirement names the configuration key and the check exits 2 while the key is
  unset. Where a number belongs to a standard or a law, it lives in a dated data file with `source`,
  `retrieved` and `expires`.
- **Vocabulary.** "Engagement" already means the signed offensive scope of `engagement.v1` (M34).
  A consulting engagement is called an **advisory case** here, and its record a **case file**.
  "Pipeline" and "ledger" keep the qualified forms of the Phase 2 shared rules.
- **Order inside a department** is Emberdoor's: check first, then contract or gate, then agent. An
  agent is proposed only where a task needs judgement a check cannot give, and each proposed agent
  names the check it calls.

### 6.1 Story map

The user is the owner of a personal project who uses the departments the way a client uses a firm.
Backbone, in the owner's time order:

```
Ask  →  Scope  →  Diagnose  →  Decide  →  Deliver  →  Measure  →  Review
```

| Activity | Walking skeleton (first release) | Later |
|---|---|---|
| Ask | one question opens one case file (`-002`) | intake routed to several departments (`-007`) |
| Scope | one department from the registry (`-001`) | scale-dependent strictness (`-008`) |
| Diagnose | each number in the working papers bound to graded evidence (`-003`) | issue tree (`-022`), process map (`-033`), skills register (`-031`) |
| Decide | a strategy case with options and a choice recorded as `adr.v1` (`-021`) | scenarios (`-024`), portfolio (`-026`), sourcing (`-034`), monetisation (`-038`) |
| Deliver | one initiative with a benefit row (`-027`) | combination readiness (`-039`), learning plan (`-032`) |
| Measure | the existing `review-due.mjs` sweep reads the benefit row's review date | programme health check (`-028`) |
| Review | boundary gate on the deliverable (`-004`); usage signal per agent (`-005`) | independent review before release (`-006`) |

The skeleton touches all seven activities with seven `must` requirements. Cells with no
requirement are in `REQ-CONS-STRAT-009`.

### 6.2 Index

| REQ | Title | Kind | Host | Extends | Priority |
|---|---|---|---|---|---|
| 001 | Department registry as data | functional | `emberdoor-core` data | section 3 plugin map | must |
| 002 | Advisory case file | functional | `emberdoor-business` | `decision-steward`, `review-due.mjs` | must |
| 003 | Evidence binding for numbers in a deliverable | functional | `emberdoor-business` | `grade-evidence` | must |
| 004 | Professional-boundary gate | constraint | `emberdoor-core` hook | `fact-0006` rule | must |
| 005 | Usage signal and dormancy contract per department agent | functional | `emberdoor-business` | `fleet-lint.mjs` | must |
| 006 | Independent review before release | functional | `emberdoor-business` | `review.v1` | should |
| 007 | Hand-offs between departments | functional | `emberdoor-core` | `handoff.v2`, M15 | should |
| 008 | Strictness by scale | functional | `emberdoor-core` | M16 | should |
| 009 | Offerings recorded as outside personal-project scale | constraint | this document, then limits page | M89 | wont |
| 010 | Strategy department | functional | `emberdoor-business` | M32 | should |
| 011 | Transformation and programme office department | functional | `emberdoor-pmo` | shipped | should |
| 012 | Organisation and operating-model department | functional | `emberdoor-business` | shipped | should |
| 013 | People and change department | functional | `emberdoor-people` | M28 | could |
| 014 | Operations excellence department | functional | per M33 decision | M33 | could |
| 015 | Supply chain and procurement department | functional | `emberdoor-procurement` | M29 | could |
| 016 | Sustainability and climate department | functional | open (QS-03) | M61, M79 | could |
| 017 | Pricing and commercial strategy department | functional | `emberdoor-sales` | M24 | could |
| 018 | Combination and separation department | functional | `emberdoor-business` | new | could |
| 019 | Public-sector advisory department | functional | `emberdoor-research`, `emberdoor-economics` | shipped | could |
| 020 | Research and benchmarking desk | functional | `emberdoor-research` | shipped | should |
| 021 | Strategy case: options and a choice | functional | dept 010 | new | must |
| 022 | Issue tree with a hypothesis register | functional | dept 010 | new | should |
| 023 | Market-entry assessment | functional | dept 010 | section 6 row 2 | could |
| 024 | Scenario set with indicators | functional | dept 010 | REQ-K410B-004 | should |
| 025 | Idea funnel with stop criteria | functional | dept 010 | REQ-K410B-014 (M31) | could |
| 026 | Project portfolio review | functional | dept 010 | `review-due.mjs` | should |
| 027 | Initiative and benefit register | functional | dept 011 | `plan.v1`, M32 `okr-lint` | must |
| 028 | Programme health check | functional | dept 011 | `status-report`, M79 F40 | should |
| 029 | Cost-base review | functional | dept 011, `emberdoor-economics` | REQ-K410B-033 | should |
| 030 | Decision-rights register | functional | dept 012 | new | should |
| 031 | Skills and capacity register | functional | dept 013 | M28, M72 I6 | should |
| 032 | Learning plan bound to a skills gap | functional | dept 013 | new | could |
| 033 | Process map with a waste check | functional | dept 014 | M33 | should |
| 034 | Sourcing event record | functional | dept 015 | M29 | should |
| 035 | Materiality and target register | functional | dept 016 | M79 F41 | could |
| 036 | Emissions inventory check | functional | dept 016 | M79 F41 | could |
| 037 | Environmental-claim terms in the outbound copy gate | regulatory | `emberdoor-growth` | `guard-claims.mjs` | should |
| 038 | Monetisation options record | functional | dept 017 | REQ-K410B-010 | should |
| 039 | Combination and separation readiness | functional | dept 018 | new | could |
| 040 | Policy and consultation-response brief | functional | dept 019 | `research-domain` | could |

Counted from the table by command: must 7, should 18, could 14, wont 1.

### 6.3 The firm layer: what makes eleven departments one firm

#### REQ-CONS-STRAT-001 · Department registry as data

- **Kind / priority / owner:** functional · must · maintainer.
- **Story:** As the owner of a project, I want one file that lists each department, the plugin
  that hosts it and the assets it consists of, so that I can see which departments are installed
  and which are only planned.
- **Design.** `plugins/emberdoor-core/data/departments.json` (new; whether the kernel or
  `emberdoor-business` holds it is QS-04). One entry per department: `id`, `serviceLine` (one of the
  twelve codes of section 4), `hostPlugin`, `owner`, `status` (`active`, `incubating`, `planned`),
  `agents[]` (the agents the department owns), `borrows[]` (agents owned elsewhere that it calls),
  `skills[]`, `checks[]`, `hooks[]`, `consumes[]`, `emits[]`, `handsTo[]`, `receivesFrom[]`. `scripts/check-departments.mjs` (new) reads it.
- **Acceptance criteria:**
  - Given a registry in which each listed asset path exists, when
    `node scripts/check-departments.mjs` runs, then it exits 0 and prints one line per department
    with its counts of agents, skills, checks and hooks.
  - Given a registry entry with status `active` that lists `agents/strategy-analyst.md` and that
    file is absent, when the check runs, then it exits 1 and names the department and the path.
  - Given an agent that two registry entries both list under `agents[]`, when the check runs, then
    it exits 1 and names the agent and both departments; the same agent under `agents[]` of one
    entry and `borrows[]` of another exits 0 (boundary: one owner, many borrowers).
  - Given an agent file under a host plugin that no registry entry lists (today, for example,
    `github-operator`), when the check runs, then it is printed as `unassigned` and the exit code
    is unchanged.
  - Given no registry file, when the check runs, then it exits 2 with "could not measure: registry
    missing".
- **Traces to:** `ROADMAP.md` section 3.1 (coherence rule); `plugins/emberdoor-business/scripts/fleet-lint.mjs` (roster against disk).

#### REQ-CONS-STRAT-002 · Advisory case file

- **Kind / priority / owner:** functional · must · maintainer.
- **Story:** As the owner of a project, I want each question I put to a department recorded with
  its scope, the person who decides and the outputs I will receive, so that I can tell at the end
  whether the question was answered.
- **Design.** Directory `.emberdoor/advisory/<case-id>/` (new; tracked in git, as `.emberdoor/ims/` is
  under D19). `case.json` holds: `id`, `question` (one sentence ending in a question mark),
  `decisionOwner` (a named person), `department`, `opened`, `status` (`open`, `in-review`,
  `released`, `closed`, `abandoned`), `outOfScope[]`, `deliverables[]` (path, acceptance
  statement), `reviewOn`, `professionalReview` (`none-needed` or the profession and the named
  reviewer, see `-004`). Skill `/emberdoor-business:open-case "<question>" [--department <id>]` (new)
  writes it and returns the path. Check `plugins/emberdoor-business/scripts/case-lint.mjs` (new).
  A case is data, not a new kernel contract: only `emberdoor-business` writes it, and the artifacts it
  points at use existing contracts (`adr.v1`, `plan.v1`, `risk.v1`, `review.v1`, `estimate.v1`).
- **Acceptance criteria:**
  - Given a case directory whose `case.json` carries each field above, when
    `node plugins/emberdoor-business/scripts/case-lint.mjs .emberdoor/advisory` runs, then it exits 0.
  - Given a case whose `decisionOwner` is empty or reads "the team", when the check runs, then it
    exits 1 with reason `NO_DECISION_OWNER`.
  - Given a case with status `released` and a listed deliverable path that does not exist, when the
    check runs, then it exits 1 with reason `DELIVERABLE_MISSING`.
  - Given a case whose `reviewOn` equals the run date, when `review-due.mjs --on <that date>` runs,
    then the case is not listed as overdue; with `--on` one day later it is (boundary: the
    script's existing rule, a review due today is not yet late). This needs an extension:
    `review-due.mjs` today scans the blackboard, `docs/adr`, memory facts and the action ledger,
    and gains `.emberdoor/advisory/**` with the date keys `reviewOn`, `checkOn` and `measureOn`.
  - Given an `.emberdoor/advisory` directory that does not exist, when the check runs, then it exits
    2.
- **Traces to:** `plugins/emberdoor-business/scripts/review-due.mjs`; ISO 20700:2017 as the named
  guideline for delivery of management consultancy services [S-iso-20700] (abstract only).

#### REQ-CONS-STRAT-003 · Evidence binding for numbers in a deliverable

- **Kind / priority / owner:** functional · must · maintainer.
- **Story:** As the decision owner, I want each market figure, benchmark and forecast in a
  deliverable tied to a graded evidence row, so that I do not decide on a number nobody can trace.
- **Design.** Each case holds `claims.json` in the format `grade-evidence` already reads. A
  deliverable marks a bound number as `[[claim:<id>]]`. Check
  `plugins/emberdoor-business/scripts/claims-bind.mjs` (new) finds numerals with a unit, a currency
  or a percent sign in `deliverables/*.md`, outside code blocks and outside lines that carry a
  claim marker, and compares the markers with `claims.json`.
- **Acceptance criteria:**
  - Given a deliverable in which each number carries a marker that resolves to a claim graded A, B
    or C, when `node plugins/emberdoor-business/scripts/claims-bind.mjs <case-dir>` runs, then it
    exits 0.
  - Given a deliverable containing "the market is worth 4 billion" with no marker, when the check
    runs, then it exits 1 and prints the file, the line and `UNBOUND_NUMBER`.
  - Given a marker that resolves to a claim flagged `synthetic`, when the check runs, then it exits
    1 with `SYNTHETIC_EVIDENCE` (model-generated input never backs a number).
  - Given a marker that resolves to a claim whose `source.retrieved` is older than the claim's own
    `expires`, when the check runs, then it exits 1 with `EVIDENCE_EXPIRED`; with `expires` equal
    to the run date it exits 0 (boundary).
  - Given a case with no `claims.json` and a deliverable with no number, when the check runs, then
    it exits 0; with no `deliverables` directory it exits 2.
- **Traces to:** `plugins/emberdoor-business/skills/grade-evidence/SKILL.md`;
  `plugins/emberdoor-growth/hooks/guard-claims.mjs` (the outbound sibling).

#### REQ-CONS-STRAT-004 · Professional-boundary gate

- **Kind / priority / owner:** constraint · must · maintainer. Source of authority: the brief,
  section 5 ("output never asserts compliance or a professional opinion from absence of evidence");
  `ROADMAP.md` section 9, the row "Acting as, or replacing, the auditor or certification body".
- **Design.** Hook `plugins/emberdoor-core/hooks/guard-deliverable.mjs` (new), `PreToolUse` on
  `Write|Edit`, exec form, scoped to `.emberdoor/advisory/*/deliverables/**` and to
  `.emberdoor/advisory/*/case.json` (for the release rule of `-006`); shell writes to the same paths
  fall under the M82 rule. It differs on purpose from `guard-claims.mjs` of `emberdoor-growth`,
  which only ever returns `ask`: a professional conclusion is not a judgement the author settles
  in one sentence. It reads `plugins/emberdoor-core/data/boundary-terms.json`
  (new): phrase patterns grouped by profession (`audit`, `legal`, `tax`, `investment`, `medical`,
  `safety-certification`, `people-assessment`), each group with `source`, `retrieved`, `expires`.
  It denies a write that states a professional conclusion as Emberdoor's own, and a write into a case
  whose `professionalReview` is unset while the text matches a group. It lives in the kernel so
  that disabling a department cannot remove it. The check form is
  `plugins/emberdoor-core/scripts/boundary-lint.mjs` (new) for CI.
- **Acceptance criteria:**
  - Given a deliverable draft that says "prepared for review by a qualified tax adviser; not tax
    advice" in a case with `professionalReview: {profession: "tax", reviewer: "A. Example"}`, when
    the write is attempted, then the hook allows it.
  - Given a draft containing "this structure is compliant with" followed by a law name, in a case
    with `professionalReview` unset, when the write is attempted, then the hook returns `deny` with
    the matched group and the instruction to name a reviewer.
  - Given a draft that quotes the same sentence inside a block quote attributed to a named source,
    when the write is attempted, then the hook allows it (boundary: quoted text is not Emberdoor's
    conclusion).
  - Given `boundary-terms.json` missing or past its `expires`, when
    `node plugins/emberdoor-core/scripts/boundary-lint.mjs <case-dir>` runs, then it exits 2, and the
    hook denies with "could not measure" instead of allowing.
- **Traces to:** `AUTHORING.md` section 1.5 (`PreToolUse` is blocking and matches on tool name);
  `fact-0006` as cited in `ROADMAP.md` section
  2.3; M72 exit criterion on the words "compliant" and "certified".

#### REQ-CONS-STRAT-005 · Usage signal and dormancy contract per department agent

- **Kind / priority / owner:** functional · must · maintainer.
- **Story:** As the maintainer, I want each department agent to carry a counted usage signal and a
  written reason to exist, so that an unused role is seen and retired instead of kept.
- **Why.** The audit of 2026-10-29 recorded in `plugins/emberdoor-business/references/evidence.md`
  found 47 of 121 role files dormant, and only 1 of those 47 with any trace of use.
- **Design.** Each agent proposed in section 6.4 declares in its body: the one task it alone fits,
  the check it calls, and a usage signal expressed as a command. Check
  `plugins/emberdoor-business/scripts/agent-usage.mjs` (new) counts, per agent listed in the
  registry, the blackboard artifacts whose `producedBy` equals the agent and the `handoff.v2`
  artifacts addressed `to` it, inside a window of `business.usage.windowDays` days. The date of an
  artifact is the modification time of its file: of the contracts involved only `adr.v1` carries
  a date field. The blackboard is listed in `.gitignore`, so the signal is local to one machine;
  an empty blackboard cannot tell an unused agent from a fresh clone. An agent with
  a zero count needs a dormancy contract in the form `design-role-fleet` already defines (a
  trigger with a `verify:` clause).
- **Acceptance criteria:**
  - Given `business.usage.windowDays: 60` and a blackboard holding two artifacts produced by
    `strategy-analyst` whose files were modified inside the window, when
    `node plugins/emberdoor-business/scripts/agent-usage.mjs` runs, then it exits 0 and prints
    `strategy-analyst 2`.
  - Given an active agent with zero artifacts in the window and no dormancy contract, when the
    check runs, then it exits 1 with `UNUSED_NO_TRIGGER` and the agent's name.
  - Given the same agent carrying `## Status: dormant` and a trigger with a `verify:` clause, when
    the check runs, then it exits 0 and lists the agent as dormant.
  - Given an artifact whose file was modified exactly `windowDays` days before the run date, when the check runs,
    then it is counted (boundary: the window is inclusive).
  - Given `business.usage.windowDays` unset, when the check runs, then it exits 2: the window is
    the maintainer's number (QS-05).
  - Given a blackboard directory with no artifact at all, when the check runs, then it exits 2
    with "could not measure: no local history", and no agent is reported unused.
- **Traces to:** `plugins/emberdoor-business/skills/design-role-fleet/SKILL.md` and its
  `references/dormancy-contract.md`; `plugins/emberdoor-business/scripts/fleet-lint.mjs`.

#### REQ-CONS-STRAT-006 · Independent review before release

- **Kind / priority / owner:** functional · should · maintainer.
- **Story:** As the decision owner, I want a deliverable examined by a reviewer that did not write
  it before I read it as final, so that the author's blind spots are not mine.
- **Design.** Agent `deliverable-reviewer` (section 6.4.1). Skill
  `/emberdoor-business:review-deliverable <case-id>` (new) returns a `review.v1` with `dimension:
  "advisory-deliverable"`. `guard-deliverable.mjs` denies setting `status: "released"` in
  `case.json` unless a `review.v1` for that case exists with verdict `pass` or
  `pass-with-comments` and a `producedBy` different from the author recorded in the deliverable's
  front matter.
- **Acceptance criteria:**
  - Given a case with a `review.v1` of verdict `pass` produced by `deliverable-reviewer` and a
    deliverable authored by `strategy-analyst`, when `case.json` is edited to `released`, then the
    edit is allowed.
  - Given the same case with no `review.v1`, when the edit is attempted, then it is denied with
    `NO_REVIEW`.
  - Given a `review.v1` whose `producedBy` equals the deliverable's author, when the edit is
    attempted, then it is denied with `SELF_REVIEW` (boundary: same agent, different run, is still
    the author).
  - Given `scale: solo` and `advisory.review: "warn"`, when the edit is attempted without a
    review, then it is allowed and a warning names the missing review.
- **Traces to:** `plugins/emberdoor-core/schemas/review.v1.schema.json`; `ROADMAP.md` section 4.9
  (two-person rule under `enterprise`).

#### REQ-CONS-STRAT-007 · Hand-offs between departments

- **Kind / priority / owner:** functional · should · maintainer.
- **Story:** As the owner, I want a department that needs another one to say so through a record,
  so that work does not stall in a sentence nobody acts on.
- **Design.** A department hands work over with `handoff.v2` (`to`, `requestedAction`,
  `expectedOutput`, `reviewBy`, `status`). Once M15 ships, an observation for another department
  that is not a request is a `signal.v1`, and a deliberate change that touches several departments
  is a `change-impact.v1`. `check-departments.mjs --routes` (new flag) verifies that each
  `handoff.v2` written inside a case names a `to` that is an agent of a registered department, and
  that a hand-off with status `awaiting-reply` past its `reviewBy` is reported.
- **Acceptance criteria:**
  - Given a case in which `strategy-analyst` hands to `business-case-analyst` with a `reviewBy`
    date in the future, when `node scripts/check-departments.mjs --routes .emberdoor/blackboard`
    runs, then it exits 0.
  - Given a hand-off addressed to `finance-team`, which no registry entry lists, when the check
    runs, then it exits 1 with `UNKNOWN_ADDRESSEE`.
  - Given a hand-off with status `awaiting-reply` whose `reviewBy` equals the run date, when the
    check runs, then it exits 0; one day later it exits 1 with `REPLY_OVERDUE` (boundary).
- **Traces to:** `plugins/emberdoor-core/schemas/handoff.v2.schema.json`; M15; `ROADMAP.md` section 6.

#### REQ-CONS-STRAT-008 · Strictness by scale

- **Kind / priority / owner:** functional · should · maintainer.
- **Design.** `profiles/scales.json` gains an `advisory` block with three keys per scale:
  `review` (`off`, `warn`, `gate`), `claims` (`warn`, `gate`) and `boundary` (always `gate`; the
  validator rejects another value). The values proposed for `solo`, `sme` and `enterprise` are
  QS-06.
- **Acceptance criteria:**
  - Given the 5 context profiles and 3 scales, when the existing profile test applies each of the
    15 combinations, then each resulting `config.json` contains an `advisory` block that validates.
  - Given a `scales.json` in which `advisory.boundary` is `warn` for a scale, when
    `node scripts/validate-assets.mjs` runs, then it exits non-zero and names the key.
- **Traces to:** `profiles/scales.json`; M16.

#### REQ-CONS-STRAT-009 · Offerings recorded as outside personal-project scale

- **Kind / priority / owner:** constraint · wont · maintainer.
- **Statement.** The 24 offerings whose verdict cites this requirement are not built: `SM-013`,
  `SM-026`, `SM-032`, `SM-037`, `SM-041`, `SM-045`, `SM-046`, `SM-055`, `SM-056`, `SM-057`,
  `SM-068`, `SM-074`, `SM-077`, `SM-078`, `SM-081`, `SM-089`, `SM-091`, `SM-098`, `SM-100`,
  `SM-101`, `SM-103`, `SM-104`, `SM-108`, `SM-109`. The reason per row is in section 5.2 and the
  common reasons are in section 7.2. Each is input to the limits page (M89). A row is reopened
  only by a new requirement that names a real project needing it.
- **Acceptance criterion:** Given this document, when
  `grep -c '^| SM-[0-9]* | .* | REQ-CONS-STRAT-009 | ' docs/research/consulting/strategy-management.md`
  runs, then it prints 24, and each of the 24 ids above appears in exactly one such row.

### 6.4 The departments

Each department is one requirement. Its block states the host plugin and why, the role agents, the
skills with their exact invocation and what each returns, the checks and gates that enforce its
quality bar, the contracts it consumes and emits, the departments it hands to and receives from,
its configuration keys, and its acceptance criteria. Capability requirements `-021` to `-040`
(section 6.5) specify the new checks and skills in detail; a department block lists them.

Agent rows follow `AUTHORING.md`: name `<domain>-<role>`, `model` and `effort` from the section 2
routing table, `tools` omitted to inherit the session's tools (which keeps the `emberdoor` MCP tools
reachable) unless a deny-list is stated, an input and an output contract, and the context firewall
(full output to `.emberdoor/blackboard/<wave>/<agent>.json`, a summary of at most 300 tokens to the
caller). No agent sets `permissionMode`, `mcpServers` or `hooks`.

#### 6.4.1 Two roles shared by every department

| Agent | Use it when | Model / effort | Tools | Consumes → emits | Check it calls | The task it alone fits | Usage signal |
|---|---|---|---|---|---|---|---|
| `deliverable-reviewer` (new, `emberdoor-business`) | a case is about to move to `released` | `opus` / `xhigh` (adversarial verification row) | deny `Write`, `Edit`, `NotebookEdit`; writes through `blackboard_write` | case file, deliverables, `claims.json` → `review.v1` | `claims-bind.mjs`, `boundary-lint.mjs` | trying to refute a whole deliverable: each recommendation traced to an option record and to graded evidence; `evidence-verifier` takes one claim at a time and reviews no document | `review.v1` artifacts with `dimension: "advisory-deliverable"` per window |
| `emberdoor-orchestrator` (exists, `emberdoor-core`) | a case needs more than one department | as declared | as declared | `plan.v1` waves | `check-departments.mjs --routes` | already the wave coordinator; a playbook `advisory.yaml` (new) gives it the Ask → Review backbone, so no "engagement manager" agent is added | waves run from `advisory.yaml` |

The four functions of the published ladder (section 4.13) map as follows: analysis → the
department's analyst agent; module ownership → the skill, which fixes the steps; engagement
management → `emberdoor-orchestrator` under `advisory.yaml`; client ownership and quality →
the human decision owner named in the case file, with `deliverable-reviewer` as the second reader.
No agent plays "partner": the accountable party is a person.

#### REQ-CONS-STRAT-010 · Strategy department

- **Priority / owner:** should · maintainer. **Service line:** `STR`. **Host:** `emberdoor-business`,
  which `ROADMAP.md` section 3.2 already names as the home of strategy (M32); the owner test holds
  because the founder who reviews decisions is the one who frames them.
- **Agents.**

| Agent | Use it when | Model / effort | Tools | Consumes → emits | Check it calls | The task it alone fits | Usage signal |
|---|---|---|---|---|---|---|---|
| `strategy-analyst` (new) | a question asks where a project competes, for whom, or which of several directions to fund | `opus` / `high` | inherit | case file, graded claims, `estimate.v1` → `adr.v1` (status `proposed`) | `strategy-lint.mjs`, `issue-tree-lint.mjs` | producing at least two structurally different options plus "change nothing", scored against criteria fixed before scoring; `decision-steward` starts after the choice and `positioning-strategist` writes the claim, not the choice | `adr.v1` artifacts it produced per window |
| `decision-steward`, `evidence-grader` (exist) | after the choice; before a claim informs it | as declared | as declared | `adr.v1`; `finding.v1` | `review-due.mjs` | unchanged | unchanged |
| `business-case-analyst`, `positioning-strategist`, `domain-researcher` (exist, other plugins) | the option needs money figures, a claim, or a domain sweep | as declared | as declared | by `handoff.v2` | — | unchanged | unchanged |

- **Skills.** `/emberdoor-business:open-case "<question>"` → case file path (`-002`);
  `/emberdoor-business:frame-strategy <case-id>` → `options.json` and an `adr.v1` (`-021`);
  `/emberdoor-business:build-issue-tree <case-id>` → `issue-tree.json` (`-022`);
  `/emberdoor-business:assess-market-entry <case-id> --market <code>` → an assessment file and a
  `handoff.v2` to `emberdoor-legal` (`-023`); `/emberdoor-business:plan-scenarios <case-id>` →
  `scenarios.json` and `risk.v1` rows (`-024`); `/emberdoor-business:run-idea-funnel [--root <dir>]`
  → funnel report (`-025`); `/emberdoor-business:review-portfolio [--on <date>]` → portfolio
  dispositions (`-026`). Shipped: `review-decisions`, `grade-evidence`.
- **Checks and gates.** `strategy-lint.mjs`, `issue-tree-lint.mjs`, `scenario-lint.mjs`,
  `market-entry-lint.mjs`, `funnel-lint.mjs`, `portfolio-lint.mjs` (each new, exit 0/1/2); `okr-lint.mjs` (M32);
  `claims-bind.mjs` and the boundary gate from the firm layer.
- **Contracts.** Consumes `fact.v1` (domain, metric), `estimate.v1`, `finding.v1`. Emits `adr.v1`,
  `risk.v1`, `handoff.v2`. No new contract.
- **Communicates.** Receives from the research desk (domain brief), `emberdoor-economics` (business
  case), `emberdoor-legal` (regulatory burden as `compliance-check.v1`). Hands to the transformation
  and programme office (a chosen option becomes initiatives), to `emberdoor-growth` (positioning and
  launch), to pricing (a monetisation question).
- **Configuration.** `advisory.strategy.minOptions` (integer, the owner's number; unset exits 2),
  `advisory.strategy.criteriaFile`, `business.usage.windowDays`.
- **Acceptance criteria:**
  - Given a registry entry `strategy` whose listed assets exist, when
    `node scripts/check-departments.mjs --department strategy` runs, then it exits 0 and prints
    1 new agent, 6 new skills and 6 new checks.
  - Given the fixture case `strategy-basic`, when `open-case`, `frame-strategy` and
    `review-deliverable` are run in that order, then the case directory holds `case.json`,
    `options.json`, one `adr.v1` and one `review.v1`, and `case-lint.mjs` exits 0.
  - Given the department with no case opened inside the usage window, when `agent-usage.mjs` runs,
    then `strategy-analyst` is reported unused unless it carries a dormancy contract (rejection
    path of `-005`).

#### REQ-CONS-STRAT-011 · Transformation and programme office department

- **Priority / owner:** should · maintainer. **Service lines:** `TRF`, `PMO`. **Host:**
  `emberdoor-pmo`; the PMO owner already runs `roadmap`, `risk-review` and `status-report`.
- **Agents.**

| Agent | Use it when | Model / effort | Tools | Consumes → emits | Check it calls | The task it alone fits | Usage signal |
|---|---|---|---|---|---|---|---|
| `programme-assurer` (new) | a programme reports "on track" and a decision depends on it, or at a gate | `opus` / `xhigh` | deny `Write`, `Edit`, `NotebookEdit` | `plan.v1`, tracker items, benefit register, the last status report → `review.v1` with `finding.v1` | `benefits-lint.mjs`, the gate commands named in `plan.v1` | re-deriving a programme's status from evidence without reading the author's narrative first; `delivery-reporter` writes the report it then tests | `review.v1` with `dimension: "programme-health"` per window |
| `roadmap-planner`, `risk-manager`, `delivery-reporter`, `flow-analyst`, `scrum-facilitator` (exist) | as today | as declared | as declared | `plan.v1`, `risk.v1` | — | unchanged | unchanged |
| `cost-engineer`, `finops-analyst` (exist, `emberdoor-economics`) | the cost-base review needs figures | as declared | as declared | `estimate.v1` | — | unchanged | unchanged |

- **Skills.** `/emberdoor-pmo:track-benefits [--root <dir>] [--on <date>]` → benefit register report
  and overdue measurements (`-027`); `/emberdoor-pmo:check-programme-health <plan-path>` →
  `review.v1` (`-028`); `/emberdoor-economics:review-cost-base <costs.csv>` → dispositions per cost
  line (`-029`). Shipped: `roadmap`, `status-report`, `risk-review`, `forecast-delivery`,
  `run-sprint`, `run-retrospective`, `groom-backlog`.
- **Checks and gates.** `benefits-lint.mjs`, `cost-base-lint.mjs` (new). Gate: `status-report`
  refuses to print a benefit as realised unless the register row has a measured value and the
  command or source that produced it.
- **Contracts.** Consumes `adr.v1` (the chosen option), `plan.v1`, `tracker-item.v1`, `estimate.v1`.
  Emits `plan.v1`, `risk.v1`, `review.v1`, `finding.v1`.
- **Communicates.** Receives from strategy (chosen option), from combination and separation
  (integration waves). Hands to each delivering department by `handoff.v2`; hands benefit
  measurements back to strategy for `review-decisions`.
- **Configuration.** `advisory.benefits.file` (default path of the register), `advisory.health.gate`
  (`warn` or `gate`).
- **Acceptance criteria:**
  - Given the registry entry `programme-office`, when `check-departments.mjs --department
    programme-office` runs, then it exits 0 and prints 1 new agent, 3 new skills, 2 new checks.
  - Given a fixture plan whose status report says "on track" while one gate command of `plan.v1`
    exits 1, when `check-programme-health` runs, then the `review.v1` verdict is `block` and one
    finding cites the failing command.
  - Given a fixture plan with no gate command at all, when the skill runs, then the verdict is
    `block` with the finding `NO_VERIFIABLE_GATE` (the skill does not return `pass` for lack of
    evidence).

#### REQ-CONS-STRAT-012 · Organisation and operating-model department

- **Priority / owner:** should · maintainer. **Service line:** `ORG`. **Host:** `emberdoor-business`.
  For a personal project the organisation is one person, a few collaborators and an agent fleet,
  and `fleet-architect` already designs that.
- **Agents.** No new agent. `fleet-architect` (design, shrink, repair the role set), with
  `governance-architect` of `emberdoor-oss` when the project is open source and
  `agent-architect` of `emberdoor-ai` for the agent-or-code decision.
- **Skills.** `/emberdoor-business:map-decision-rights [--root <dir>]` → `decision-rights.json` and
  its lint result (`-030`). Shipped: `design-role-fleet`, `audit-agent-fleet`.
- **Checks and gates.** `decision-rights-lint.mjs` (new); `fleet-lint.mjs`,
  `check-departments.mjs`.
- **Contracts.** Emits `plan.v1` (roles and perimeters), `adr.v1` (a governance choice), `risk.v1`
  (a decision type with one holder and no deputy).
- **Communicates.** Receives from strategy (a choice that changes who does what) and from
  combination and separation. Hands to people and change (roles that need a skill), and to
  `emberdoor-oss` (governance documents).
- **Configuration.** `advisory.decisionRights.file`.
- **Acceptance criteria:**
  - Given the registry entry `organisation`, when `check-departments.mjs --department organisation`
    runs, then it exits 0 and prints 0 new agents, 1 new skill, 1 new check.
  - Given a project with `decision-rights.json` and an ADR under `docs/adr/` whose `deciders:`
    line names a person the register does not list for the ADR's `decisionType:`, when `decision-rights-lint.mjs` runs, then it
    exits 1 with `DECIDER_NOT_ENTITLED`.

#### REQ-CONS-STRAT-013 · People and change department

- **Priority / owner:** could · maintainer. **Service line:** `PPL`. **Host:** `emberdoor-people`
  (M28, planned, incubating). This requirement adds to that plugin; it does not scaffold it.
- **Agents.**

| Agent | Use it when | Model / effort | Tools | Consumes → emits | Check it calls | The task it alone fits | Usage signal |
|---|---|---|---|---|---|---|---|
| `capability-planner` (new) | the roadmap needs a skill nobody on the project holds, or one person holds it alone | `sonnet` / `medium` | inherit | `plan.v1`, `skills.csv` → `risk.v1` (category `people`) and `plan.v1` (learning plan) | `skills-lint.mjs` | comparing the skills a plan demands with the skills register and hours stated; `collaborator-scout` finds a person once the gap is named, and never measures the gap | `risk.v1` and `plan.v1` artifacts it produced per window |
| `collaborator-scout` (exists, `emberdoor-growth`), `community-manager` (exists, `emberdoor-oss`) | the gap is closed by a person; the people are contributors | as declared | as declared | — | — | unchanged | unchanged |
| `ai-governance-analyst`, `privacy-engineer` (exist, `emberdoor-legal`) | anything ranks or assesses people | as declared (read-only) | as declared | `compliance-check.v1` | — | unchanged | unchanged |

- **Skills.** `/emberdoor-people:plan-capacity [--plan <path>]` → gap table, `risk.v1` rows (`-031`);
  `/emberdoor-people:plan-learning <skill>` → `plan.v1` with dated milestones (`-032`). Planned
  elsewhere: the job-ad, onboarding and offboarding checks of M28; the change-communication check
  of REQ-K410B-024 (M33).
- **Checks and gates.** `skills-lint.mjs` (new). Gate inherited from M28: a prompt or script that
  ranks people produces a `signal.v1` to `emberdoor-legal`, never a result.
- **Contracts.** Consumes `plan.v1`. Emits `risk.v1`, `plan.v1`, `handoff.v2`.
- **Communicates.** Receives from organisation (roles) and the programme office (plan). Hands to
  `emberdoor-growth` (find a collaborator) and `emberdoor-legal` (anything about assessing people).
- **Configuration.** `advisory.people.skillsFile`, `advisory.people.hoursPerWeek` (the owner's
  number; unset exits 2).
- **Acceptance criteria:**
  - Given the registry entry `people-change` with status `planned` while `plugins/emberdoor-people`
    does not exist, when `check-departments.mjs` runs, then it exits 0 and prints the department as
    planned with its assets not checked (a planned department is not a failure).
  - Given the same entry switched to `active` with the plugin directory absent, when the check
    runs, then it exits 1.

#### REQ-CONS-STRAT-014 · Operations excellence department

- **Priority / owner:** could · maintainer. **Service line:** `OPS`. **Host:** the plugin M33
  decides (default `emberdoor-business`); this requirement follows that decision and does not reopen
  it. An Emberdoor runbook is the SOP, as M33 states.
- **Agents.**

| Agent | Use it when | Model / effort | Tools | Consumes → emits | Check it calls | The task it alone fits | Usage signal |
|---|---|---|---|---|---|---|---|
| `process-analyst` (new) | a recurring task has no runbook, or a runbook exists and the task still stalls | `sonnet` / `medium` | inherit | `process/*.json`, runbooks, tracker items → `review.v1` with `finding.v1` | `process-lint.mjs` | reading a process as steps, hand-offs and waits and naming where time is lost; `flow-analyst` measures the board and `runbook-author` writes the runbook, neither maps a process that crosses tools | `review.v1` with `dimension: "process"` per window |
| `runbook-author`, `flow-analyst`, `cost-engineer` (exist) | the redesign needs a runbook, flow data or an automation estimate | as declared | as declared | — | — | unchanged | unchanged |

- **Skills.** `/emberdoor-business:map-process <name>` → `process/<name>.json`, findings, automation
  candidates each with an `estimate.v1` request (`-033`).
- **Checks and gates.** `process-lint.mjs` (new); the process register and `review-due.mjs` of M33.
- **Contracts.** Emits `review.v1`, `finding.v1`, `handoff.v2`.
- **Communicates.** Receives from any department that reports a stalled recurring task. Hands to
  `emberdoor-economics` (estimate), `emberdoor-dev` (build the automation), `runbook-author`.
- **Configuration.** `advisory.process.dir`.
- **Acceptance criteria:**
  - Given the registry entry `operations`, when `check-departments.mjs --department operations`
    runs, then it prints 1 new agent, 1 new skill, 1 new check.
  - Given an automation candidate in a `map-process` result with no `estimate.v1` reference, when
    `process-lint.mjs` runs, then it exits 1 with `AUTOMATION_UNCOSTED`.

#### REQ-CONS-STRAT-015 · Supply chain and procurement department

- **Priority / owner:** could · maintainer. **Service line:** `SCP`. **Host:**
  `emberdoor-procurement` (M29, planned). Physical supply chain offerings are outside scale (`-009`).
- **Agents.**

| Agent | Use it when | Model / effort | Tools | Consumes → emits | Check it calls | The task it alone fits | Usage signal |
|---|---|---|---|---|---|---|---|
| `sourcing-analyst` (new) | a purchase or a vendor change is above the owner's configured amount, or replaces a vendor with a notice period | `sonnet` / `medium` | inherit | requirements, quotes supplied by the user, `vendors.csv` → `adr.v1` | `sourcing-lint.mjs` | comparing supplier quotes against criteria and weights written before the quotes were read; `tech-scout` does this for technologies only and `cost-engineer` prices one option | `adr.v1` artifacts it produced per window |
| `cost-engineer` (`tco-model`), `licence-analyst`, `privacy-engineer`, `risk-manager` (exist) | total cost, licence terms, a processor of personal data, supplier risk | as declared | as declared | `estimate.v1`, `compliance-check.v1`, `risk.v1` | — | unchanged | unchanged |

- **Skills.** `/emberdoor-procurement:run-sourcing-event <name>` → `sourcing/<name>.json`, an
  `adr.v1` (`-034`). Planned elsewhere: vendor register, renewal sweep, spend aggregation and
  scorecards (M29, REQ-K410B-033).
- **Checks and gates.** `sourcing-lint.mjs` (new). Gate: a connector call that places an order or
  pays is Tier 2 under M17 and stays behind the connector gate; the department never buys.
- **Contracts.** Consumes `estimate.v1`, `compliance-check.v1`. Emits `adr.v1`, `risk.v1`
  (category `vendor`), and after M15 a `change-impact.v1` for "new vendor or sub-processor"
  (`ROADMAP.md` section 6 row 5).
- **Communicates.** Receives from any department that needs to buy. Hands to `emberdoor-legal`
  (contract and DPA), `emberdoor-economics` (budget), security (vendor review).
- **Configuration.** `advisory.sourcing.thresholdAmount` and `.currency` (the owner's numbers;
  unset exits 2).
- **Acceptance criteria:**
  - Given the registry entry `procurement` with status `planned`, when the check runs, then it
    prints 1 new agent, 1 new skill, 1 new check as planned.
  - Given a sourcing record whose chosen vendor processes personal data and no hand-off to
    `privacy-engineer` exists, when `sourcing-lint.mjs` runs, then it exits 1 with `NO_DPA_REVIEW`.

#### REQ-CONS-STRAT-016 · Sustainability and climate department

- **Priority / owner:** could · maintainer. **Service line:** `SUS`. **Host:** open (QS-03).
  `emberdoor-standards` (M55–M61, planned) holds the ISO 14001 and 50001 packs, whose owner is a
  management-system manager. The strategy half (materiality, targets, an inventory) has no owner in
  the plugin map. The options are a new incubating plugin `emberdoor-sustainability`, or
  `emberdoor-business` for the register and `emberdoor-standards` for the packs. Until QS-03 is
  answered the registry entry is `planned` with `hostPlugin: null`, and the check accepts that
  only for `planned`.
- **Agents.**

| Agent | Use it when | Model / effort | Tools | Consumes → emits | Check it calls | The task it alone fits | Usage signal |
|---|---|---|---|---|---|---|---|
| `sustainability-analyst` (new) | a project must state its environmental footprint or a target, for a funder, a tender or its own site | `sonnet` / `medium` per `AUTHORING.md` section 2: the arithmetic is in the check and the topic ranking is returned as options for the owner | inherit | activity data supplied by the user, emission-factor data file → `finding.v1` list and an inventory file | `emissions-inventory.mjs`, `materiality-lint.mjs` | turning usage data into an inventory with a stated boundary, and saying which rows could not be measured; `compliance-engine` assesses controls and computes nothing | inventory files and `finding.v1` artifacts it produced per window |
| `compliance-engine` (exists), `finops-analyst` (exists) | a pack control asks for the register; cloud usage data is the activity data | as declared | as declared | `compliance-check.v1` | — | unchanged | unchanged |

- **Skills.** Under the default of QS-03 (no new plugin): `/emberdoor-business:assess-materiality` →
  `materiality.json` (`-035`); `/emberdoor-business:inventory-emissions <activity.csv>` → inventory and `check-result.v1` (`-036`).
  The environmental-claim terms (`-037`) are data in `emberdoor-growth`.
- **Checks and gates.** `materiality-lint.mjs`, `emissions-inventory.mjs` (new). Gate: a claim such
  as "carbon neutral" in outbound copy makes `guard-claims.mjs` return `ask` unless it is bound to
  an inventory row (`-037`).
- **Contracts.** Emits `finding.v1`, `check-result.v1`, `risk.v1`. No emission factor is shipped in
  code; factors are a dated data file the user points at.
- **Communicates.** Receives from `emberdoor-economics` (cloud usage), procurement (supplier data).
  Hands to `emberdoor-growth` (what may be claimed), `emberdoor-standards` (evidence for F41),
  strategy (targets as objectives).
- **Configuration.** `advisory.sustainability.factorsFile`, `.boundary`, `.reportingPeriod`.
- **Acceptance criteria:**
  - Given the registry entry `sustainability` with `hostPlugin: null` and status `planned`, when
    the check runs, then it exits 0; with status `active` and `hostPlugin: null` it exits 1.

#### REQ-CONS-STRAT-017 · Pricing and commercial strategy department

- **Priority / owner:** could · maintainer. **Service line:** `PRC`. **Host:** `emberdoor-sales`
  (M24, planned), where REQ-K410B-010 already places pricing analysis and the versioned price book.
- **Agents.**

| Agent | Use it when | Model / effort | Tools | Consumes → emits | Check it calls | The task it alone fits | Usage signal |
|---|---|---|---|---|---|---|---|
| `pricing-analyst` (new) | a project is about to charge for the first time, or to change how it charges | `opus` / `high` (economic modelling row) | inherit | graded willingness-to-pay claims, unit economics from `business-plan`, competitor register → `adr.v1` | `monetisation-lint.mjs`, `check-change-impact.mjs` (M15) | comparing monetisation models on the same unit economics and stating which evidence would change the choice; `business-case-analyst` models a given price and `positioning-strategist` does not price | `adr.v1` artifacts it produced per window |
| `business-case-analyst`, `evidence-grader`, `positioning-strategist` (exist) | figures, evidence, the claim | as declared | as declared | — | — | unchanged | unchanged |

- **Skills.** `/emberdoor-sales:design-monetisation <case-id>` → `monetisation.json`, an `adr.v1`
  (`-038`). Planned elsewhere: price book, deal check, revenue metrics (M24). Shipped:
  `position-project`, `plan-launch` for go-to-market.
- **Checks and gates.** `monetisation-lint.mjs` (new). Gate from M31 and the Phase 2 gate: a
  pricing change without a `change-impact.v1` manifest is rejected.
- **Contracts.** Consumes `estimate.v1`, `finding.v1`. Emits `adr.v1`, `change-impact.v1` (M15).
- **Communicates.** Receives from strategy. Hands to accounting, sales, marketing, legal and
  support through the pricing row of `ROADMAP.md` section 6.
- **Configuration.** `advisory.pricing.currency`.
- **Acceptance criteria:**
  - Given a monetisation `adr.v1` with status `accepted` and no `change-impact.v1` manifest, when
    `check-change-impact.mjs` runs after M15, then it exits 1.

#### REQ-CONS-STRAT-018 · Combination and separation department

- **Priority / owner:** could · maintainer. **Service line:** `PMI`. **Host:** `emberdoor-business`.
  At personal scale the transactions are: two projects merge, a maintainer takes over a project, a
  fork is absorbed, a module becomes its own project. Deal origination and valuation are not here.
- **Agents.**

| Agent | Use it when | Model / effort | Tools | Consumes → emits | Check it calls | The task it alone fits | Usage signal |
|---|---|---|---|---|---|---|---|
| `integration-planner` (new) | two code bases, communities or products are to become one, or one is to become two | `sonnet` / `medium` | inherit | audit results, licence inventory, both projects' access and release lists → `plan.v1` (waves: before, day one, after) | `combination-lint.mjs` | sequencing a combination so that on day one names, access, licences, releases and announcements agree; `collaborator-scout` agrees terms with a person and `emberdoor-orchestrator` runs waves it is given | `plan.v1` artifacts it produced per window |
| `licence-analyst`, `governance-architect`, `release-communicator`, `collaborator-scout` (exist) | IP and licences, who decides afterwards, the announcement, the terms | as declared | as declared | `finding.v1`, `adr.v1` | — | unchanged | unchanged |

- **Skills.** `/emberdoor-business:plan-combination <case-id> --kind merge|takeover|absorb-fork|split`
  → `combination.json`, a `plan.v1` (`-039`). Shipped: `emberdoor-audit-sweep` and `licence-audit`
  for diligence; `decompose-service` for code-level separation.
- **Checks and gates.** `combination-lint.mjs` (new). Gate: a day-one item that transfers a
  repository, a package name or a domain is an outward, irreversible action and goes through the
  action ledger and, by connector, through the M17 gate.
- **Contracts.** Consumes `review.v1`, `finding.v1`. Emits `plan.v1`, `risk.v1`, `handoff.v2`.
- **Communicates.** Receives from strategy (the decision to combine). Hands to `emberdoor-legal`
  (licences, contributor IP), `emberdoor-oss` (governance, release notes), the programme office
  (benefit rows for the expected gains).
- **Configuration.** `advisory.combination.dayOneDate`.
- **Acceptance criteria:**
  - Given the registry entry `combination`, when the check runs, then it prints 1 new agent, 1 new
    skill, 1 new check.

#### REQ-CONS-STRAT-019 · Public-sector advisory department

- **Priority / owner:** could · maintainer. **Service line:** `PUB`. **Host:** none of its own.
  Advising a government is outside scale (`-009`). What a person meets is the other side of the
  table: answering a consultation, applying for public money, bidding in a tender, building a
  civic service. Those have owners already: `emberdoor-research` (evidence), `emberdoor-economics`
  (`funding-analyst`), `emberdoor-sales` after M24 (tender answers, REQ-K410B-011), and the
  `pa-italia` profile.
- **Agents.** No new agent: `domain-researcher`, `evidence-verifier`, `technical-writer`,
  `funding-analyst`, `accessibility-compliance-analyst`.
- **Skills.** `/emberdoor-research:write-policy-brief <case-id>` → a brief in which each factual
  sentence carries a source tier and two dates (`-040`). Shipped: `research-domain`,
  `prepare-fundraise`.
- **Checks and gates.** `claims-bind.mjs`; the boundary gate (a brief states a position, never a
  legal conclusion).
- **Contracts.** Consumes `fact.v1` (domain). Emits a deliverable under the case and `review.v1`.
- **Communicates.** Receives from strategy. Hands to `emberdoor-legal` (a legal question raised by
  the consultation) and `emberdoor-growth` (publication).
- **Configuration.** none beyond the case file.
- **Acceptance criteria:**
  - Given the registry entry `public-sector`, when the check runs, then it prints 0 new agents,
    1 new skill, 0 new checks, and lists the five existing agents as borrowed (an agent borrowed by
    a department stays in its own department's count).

#### REQ-CONS-STRAT-020 · Research and benchmarking desk

- **Priority / owner:** should · maintainer. **Service line:** `ADV`. **Host:** `emberdoor-research`,
  unchanged. It is the desk every other department asks first.
- **Agents.** No new agent: `domain-researcher`, `evidence-verifier`, `tech-scout`.
- **Skills.** Shipped: `research-domain`, `evaluate-technology`. No new skill: a benchmark figure
  from outside is a claim under `-003`, and a peer database cannot be shipped (`SM-111`).
- **Checks and gates.** `claims-bind.mjs` treats a figure labelled as a benchmark like every other
  number: source, retrieval date, expiry.
- **Contracts.** Emits `fact.v1` (domain, glossary), `adr.v1` (technology), `finding.v1`.
- **Communicates.** Hands to every department by `handoff.v2`; receives questions the same way.
- **Acceptance criteria:**
  - Given a deliverable containing "the sector median is 12%" bound to a claim whose source is
    "recalled", when `claims-bind.mjs` runs, then it exits 1 with `NO_SOURCE` (a remembered
    benchmark is not evidence).
  - Given the registry entry `research-desk`, when the check runs, then it prints 0 new agents,
    0 new skills, 0 new checks.

### 6.5 Capability requirements

Each closes one or more GAP rows of section 5.2. Scripts live in the host plugin's `scripts/`
directory and tests in its `test/` directory, with fixtures for exit 0, 1 and 2; each writes
`check-result.v1` when asked for JSON. Files a user keeps are under the case directory or under
`.emberdoor/advisory/`.

#### REQ-CONS-STRAT-021 · Strategy case: options and a choice

- **Priority / owner:** must · maintainer. **Closes:** `SM-001`, `SM-002`, `SM-003`, `SM-008`,
  `SM-012`.
- **Story:** As the owner of a project, I want a strategic question answered as a set of
  comparable options with the criteria fixed beforehand, so that the choice can be reviewed against
  what was known when it was made.
- **Design.** `options.json` in the case directory: `criteria[]` (name, weight, how it is
  measured), `criteriaFixedAt` (timestamp), `options[]` (id, description, what it stops doing,
  scores with `scoredAt` and the claim id behind each score, cost reference to an `estimate.v1`), one option with
  `kind: "no-change"`, `chosen`, `rejectedBecause` per unchosen option. `strategy-lint.mjs` checks
  the file; the skill then writes an `adr.v1` whose `options` mirror it. `adr.v1` has no field for a review
  date (its schema is closed), so the expected result and the date go where `review-due.mjs`
  already reads them: `expectedResult:` and `reviewOn:` lines at the top of the ADR's Markdown
  file under `docs/adr/`.
- **Acceptance criteria:**
  - Given `advisory.strategy.minOptions: 2` and an `options.json` with three options, one of kind
    `no-change`, weights summing to 1, and each score bound to a claim id, when
    `node plugins/emberdoor-business/scripts/strategy-lint.mjs <case-dir>` runs, then it exits 0.
  - Given a file with exactly `minOptions` options including the `no-change` one, when the check
    runs, then it exits 0; with one fewer it exits 1 with `TOO_FEW_OPTIONS` (boundary).
  - Given a file with no option of kind `no-change`, when the check runs, then it exits 1 with
    `NO_BASELINE_OPTION`.
  - Given a score whose `scoredAt` precedes `criteriaFixedAt`, when the check
    runs, then it exits 1 with `SCORED_BEFORE_CRITERIA`.
  - Given two options whose descriptions differ only in a number (same fields, same "stops doing"
    list), when the check runs, then it reports `review` with `OPTIONS_NOT_DISTINCT`; it does not
    report `pass` (a heuristic result is never a pass).
  - Given `chosen` set and an ADR file under `docs/adr/` with no `reviewOn:` line in its first 60
    lines, when the check runs, then it exits 1 with `NO_REVIEW_DATE`.
  - Given no `options.json`, when the check runs, then it exits 2.
- **Traces to:** `plugins/emberdoor-core/schemas/adr.v1.schema.json`;
  `plugins/emberdoor-research/skills/evaluate-technology/SKILL.md` (weights before scoring);
  Strategy&'s four choices as one published framing [S-sand-efs].

#### REQ-CONS-STRAT-022 · Issue tree with a hypothesis register

- **Priority / owner:** should · maintainer. **Supports** `-021`.
- **Design.** `issue-tree.json`: the case question as root; each node has `question`, `children[]`
  or, on a leaf, `hypothesis`, `analysis` (what would confirm or refute it), `status` (`open`,
  `confirmed`, `refuted`, `dropped`) and `claims[]`. `issue-tree-lint.mjs` checks structure only;
  whether the branches are exhaustive is a judgement the reviewer records.
- **Acceptance criteria:**
  - Given a tree whose leaves each carry a hypothesis, an analysis and a status, when
    `node plugins/emberdoor-business/scripts/issue-tree-lint.mjs <case-dir>` runs, then it exits 0.
  - Given a leaf with status `confirmed` and an empty `claims[]`, when the check runs, then it
    exits 1 with `CONFIRMED_WITHOUT_EVIDENCE`.
  - Given a node with exactly one child, when the check runs, then it exits 1 with
    `SINGLE_CHILD` (a split into one part is not a split).
- **Traces to:** `plugins/emberdoor-business/skills/grade-evidence/SKILL.md`.

#### REQ-CONS-STRAT-023 · Market-entry assessment

- **Priority / owner:** could · maintainer. **Closes:** `SM-004`, `SM-010`.
- **Design.** `market-entry/<market>.json`: demand claims (ids), the alternatives present there,
  cost to serve (an `estimate.v1` reference), `regulatory` (a reference to a `compliance-check.v1`
  set produced by `emberdoor-legal`, or `pending` with the `handoff.v2` id), `go` / `no-go` /
  `defer` with a review date. `market-entry-lint.mjs` checks it.
- **Acceptance criteria:**
  - Given an assessment with `go` and `regulatory: "pending"`, when
    `node plugins/emberdoor-business/scripts/market-entry-lint.mjs <case-dir>` runs, then it exits 1
    with `REGULATORY_PENDING`.
  - Given an assessment with `defer`, a review date and each demand claim graded, when the check
    runs, then it exits 0.
  - Given an assessment whose text states that an activity "is permitted" in the market, when the
    boundary gate of `-004` reads it, then the write is denied unless a reviewer is named.
- **Traces to:** `ROADMAP.md` section 6 row 2; `plugins/emberdoor-legal` compliance engine.

#### REQ-CONS-STRAT-024 · Scenario set with indicators

- **Priority / owner:** should · maintainer. **Closes:** `SM-005`.
- **Design.** `scenarios.json`: two to `advisory.scenarios.max` scenarios; each names the
  assumptions it changes, the effect on each option of `-021`, and at least one `indicator` with a
  source or command and a `checkOn` date. Each changed assumption becomes a `risk.v1` or links to
  the assumption register of REQ-K410B-004 when M32 ships it. `checkOn` is swept by the
  `review-due.mjs` extension of `-002`.
- **Acceptance criteria:**
  - Given two scenarios each with one indicator and a `checkOn` date, when
    `node plugins/emberdoor-business/scripts/scenario-lint.mjs <case-dir>` runs, then it exits 0.
  - Given a scenario with no indicator, when the check runs, then it exits 1 with
    `NO_LEADING_INDICATOR`.
  - Given one scenario only, when the check runs, then it exits 1 with `SINGLE_SCENARIO`; given
    `advisory.scenarios.max` unset, it exits 2.
- **Traces to:** `plugins/emberdoor-core/schemas/risk.v1.schema.json`; REQ-K410B-004 (M32).

#### REQ-CONS-STRAT-025 · Idea funnel with stop criteria

- **Priority / owner:** could · maintainer. **Closes:** `SM-007`.
- **Design.** `.emberdoor/advisory/funnel.csv`: `id`, `idea`, `stage` (`idea`, `test`, `build`,
  `stopped`, `shipped`), `assumptionUnderTest`, `stopIf` (a measurable condition with a date),
  `evidence` (claim ids), `updated`. `funnel-lint.mjs` checks it. Overlap: REQ-K410B-014 (M31)
  pre-registers an experiment and its readout. The funnel is the list across ideas; once M31 ships,
  a row in stage `test` points at the pre-registration and does not restate the criterion.
- **Acceptance criteria:**
  - Given a row in stage `test` with a `stopIf` condition and date, when
    `node plugins/emberdoor-business/scripts/funnel-lint.mjs` runs, then it exits 0.
  - Given a row in stage `build` with empty `evidence`, when the check runs, then it exits 1 with
    `BUILT_WITHOUT_TEST`.
  - Given a row whose `stopIf` date has passed and whose stage is unchanged, when the check runs
    with `--on <date>`, then it exits 1 with `STOP_DATE_PASSED`.
- **Traces to:** ISO 56002:2019 as the named guidance for an innovation management system
  [S-iso-56002] (abstract only).

#### REQ-CONS-STRAT-026 · Project portfolio review

- **Priority / owner:** should · maintainer. **Closes:** `SM-088`.
- **Story:** As a person with several projects, I want each one given a disposition on a fixed
  date, so that hours go where I decided and not where habit takes them.
- **Design.** `.emberdoor/advisory/portfolio.csv`, kept in the repository the owner names as the
  portfolio root: `project`, `path`, `purpose`, `metric` (name, source or command), `hoursPerWeek`,
  `disposition` (`invest`, `hold`, `stop`, `hand-over`), `decidedOn`, `reviewOn`.
  `portfolio-lint.mjs` checks it; the skill runs each metric command it is allowed to run and
  records the value.
- **Acceptance criteria:**
  - Given three rows whose `hoursPerWeek` sum to at most `advisory.people.hoursPerWeek`, each with a
    metric source and a future `reviewOn`, when
    `node plugins/emberdoor-business/scripts/portfolio-lint.mjs` runs, then it exits 0.
  - Given rows whose hours sum to more than the configured hours, when the check runs, then it
    exits 1 with `OVERCOMMITTED` and both figures; a sum equal to the configured hours exits 0
    (boundary).
  - Given a row with disposition `invest` and no metric source, when the check runs, then it exits
    1 with `INVEST_WITHOUT_MEASURE`.
- **Traces to:** `plugins/emberdoor-business/scripts/review-due.mjs`.

#### REQ-CONS-STRAT-027 · Initiative and benefit register

- **Priority / owner:** must · maintainer. **Closes:** `SM-015`, `SM-019`, `SM-066`, `SM-094`,
  `SM-106`.
- **Story:** As the decision owner, I want each initiative tied to the benefit it was funded for
  and to the measurement that will show it, so that "delivered" and "worked" are two separate
  facts.
- **Design.** `.emberdoor/advisory/benefits.csv`: `initiative` (a milestone id of `plan.v1` or a
  tracker item), `decision` (the `adr.v1` number), `benefit`, `metric`, `unit`, `baseline`,
  `baselineOn`, `target`, `measureBy` (a command or a named source), `measureOn`, `measured`,
  `measuredOn`, `owner`. Status is computed, never typed: `not-due`, `due`, `met`, `missed`,
  `unmeasured`. `benefits-lint.mjs` checks and computes; `track-benefits` runs it and hands
  overdue rows to `decision-steward`. Overlap: M32's `okr-lint.mjs` checks the same kind of fields
  on key results (number, baseline, target, date, owner, measurement source, grades computed).
  The difference is the join: a benefit row is tied to a delivered initiative and to the decision
  that funded it, and is measured after delivery. If M32 ships first, the field checks are shared
  code and this requirement adds the two joins (`ORPHAN_BENEFIT`, the decision reference) and the
  computed status.
- **Acceptance criteria:**
  - Given a row with baseline 40, target 60, a `measureBy` command, a `measureOn` date in the
    future and a named owner, when `node plugins/emberdoor-pmo/scripts/benefits-lint.mjs` runs, then
    it exits 0 and reports the row `not-due`.
  - Given a row with a `status` column typed by hand, when the check runs, then it exits 1 with
    `STATUS_TYPED`.
  - Given a row whose `measureOn` equals the run date and whose `measured` is empty, when the
    check runs with `--on <that date>`, then the row is `due` and the exit is 0; one day later the
    row is `unmeasured` and the exit is 1 (boundary).
  - Given a row with `measured` filled and `measuredOn` empty, or `measureBy` empty, when the
    check runs, then it exits 1 with `MEASUREMENT_UNTRACEABLE`.
  - Given a row with no baseline, when the check runs, then it exits 1 with `NO_BASELINE`; the row
    is never reported `met`.
  - Given an initiative id that matches no milestone of the plan and no tracker item, when the
    check runs, then it exits 1 with `ORPHAN_BENEFIT`.
  - Given no register file, when the check runs, then it exits 2.
- **Traces to:** `plugins/emberdoor-core/schemas/plan.v1.schema.json`;
  `plugins/emberdoor-business/agents/decision-steward.md` (outcome `unmeasured`, never `met` by
  default); Strategy&'s "benefit tracking … and ownership handover" [S-sand-vrms]; M106 metric
  registry, which the `metric` column reads once it exists.

#### REQ-CONS-STRAT-028 · Programme health check

- **Priority / owner:** should · maintainer. **Closes:** `SM-067`.
- **Design.** `check-programme-health` gives `programme-assurer` the plan, the tracker export and
  the benefit register, and withholds the last status report until its own findings are written.
  It then compares. Output: `review.v1`, `dimension: "programme-health"` (`dimension` is a free
  string in the schema), one `finding.v1` per disagreement between the report and the evidence.
  Overlap: flow F40 of M79 reports whether a project's plan, risks and gates leave their records;
  this review is one more record that flow can point at, produced by a reader who is not the
  author.
- **Acceptance criteria:**
  - Given a fixture in which the status report and the gate commands agree, when the skill runs,
    then the verdict is `pass` and the artifact lists the commands it ran.
  - Given a fixture in which the report says a milestone is complete and its exit-criterion
    command exits 1, when the skill runs, then the verdict is `block`.
  - Given a fixture whose tracker export is older than `advisory.health.maxExportAgeDays`, when the
    skill runs, then the verdict is `block` with `STALE_INPUT`; with the key unset the skill stops
    with exit 2.
- **Traces to:** `plugins/emberdoor-pmo/skills/status-report/SKILL.md`; ISO 21502 and PMI's
  programme and earned-value standards as named references [S-iso-21502] [S-pmi-std].

#### REQ-CONS-STRAT-029 · Cost-base review

- **Priority / owner:** should · maintainer. **Closes:** `SM-016`.
- **Design.** Input `costs.csv` supplied by the user (or the spend aggregate of REQ-K410B-033
  after M29): `line`, `amount`, `currency`, `period`, `vendor`, `purpose`. The review adds
  `class` (`keeps-the-lights-on`, `serves-the-strategy`, `unclear`), `disposition` (`keep`, `cut`,
  `renegotiate`, `replace`), `decidedBy`, `reviewOn`. `cost-base-lint.mjs` checks the result.
- **Acceptance criteria:**
  - Given each line classed and disposed with a `reviewOn` date, when
    `node plugins/emberdoor-economics/scripts/cost-base-lint.mjs costs.csv` runs, then it exits 0 and
    prints totals per class.
  - Given a line with class `unclear` and disposition `keep`, when the check runs, then it exits 1
    with `KEPT_WITHOUT_PURPOSE`.
  - Given a line whose amount has no currency code, when the check runs, then it exits 2 for that
    file: totals across unknown currencies are not computed.
- **Traces to:** `plugins/emberdoor-economics/skills/budget-tracking/SKILL.md`; L.E.K.'s framing of
  costs "as a portfolio of investments" [S-lek-perf].

#### REQ-CONS-STRAT-030 · Decision-rights register

- **Priority / owner:** should · maintainer. **Closes:** `SM-022`.
- **Design.** `.emberdoor/advisory/decision-rights.json`: `decisionTypes[]`, each with `id`,
  `examples`, `accountable` (exactly one named person or role), `consulted[]`, `informed[]`,
  `mayBeDelegatedToAgent` (boolean), `deputy`. `decision-rights-lint.mjs` checks the register and
  compares it with each ADR Markdown file under `docs/adr/` that carries a `decisionType:` line
  (a new line in the ADR's head; `adr.v1` itself is closed and gains no field), reading its
  `deciders:` and `producedBy:` lines.
- **Acceptance criteria:**
  - Given a register in which each type has one accountable holder, when
    `node plugins/emberdoor-business/scripts/decision-rights-lint.mjs` runs, then it exits 0.
  - Given a type with two accountable holders, or none, when the check runs, then it exits 1 with
    `ACCOUNTABLE_NOT_ONE`.
  - Given a type with `mayBeDelegatedToAgent: false` and an ADR file of that type whose
    `producedBy:` is an agent and whose status is `accepted` with no `deciders:`, when the check
    runs, then it exits 1 with `AGENT_DECIDED`.
  - Given a type with no `deputy`, when the check runs, then it exits 0 and emits one `risk.v1`
    of category `people`.
- **Traces to:** `plugins/emberdoor-oss/agents/governance-architect.md` (bus-factor `risk.v1`).

#### REQ-CONS-STRAT-031 · Skills and capacity register

- **Priority / owner:** should · maintainer. **Closes:** `SM-023`, `SM-028`, `SM-029`.
- **Design.** `.emberdoor/advisory/skills.csv`: `skill`, `holder` (a person or an agent name),
  `level` (`none`, `guided`, `independent`, `can-teach`), `evidence` (a path, a commit, a
  certificate reference), `updated`. A plan declares the skills a milestone needs. `skills-lint.mjs`
  joins the two. Levels describe the holder's own statement with evidence; the register is never
  used to rank people, and a file that holds more than `advisory.people.maxPeople` human holders
  makes the check stop and ask for `emberdoor-legal` review. Overlap: M72 plans
  `.emberdoor/ims/competence.csv` (element I6) as the competence record of a management system.
  The two must be one file once M72 ships; this requirement adds the join with what a plan
  demands and the single-holder risk, which I6 does not ask for.
- **Acceptance criteria:**
  - Given a plan that needs `postgres` at `independent` and a register row giving a human holder
    that level with an evidence path, when `node plugins/emberdoor-people/scripts/skills-lint.mjs`
    runs, then it exits 0.
  - Given a needed skill held at the needed level by exactly one holder, when the check runs, then
    it exits 0 and emits a `risk.v1` (category `people`) naming the skill.
  - Given a needed skill no row holds at the needed level, when the check runs, then it exits 1
    with `SKILL_GAP`.
  - Given a row with a level above `none` and empty `evidence`, when the check runs, then the row
    is reported `review`, not counted as held.
- **Traces to:** M28; ISO 30414:2018 "skills and capabilities" and "succession planning" as
  reporting areas [S-iso-30414], a pointer only.

#### REQ-CONS-STRAT-032 · Learning plan bound to a skills gap

- **Priority / owner:** could · maintainer. **Closes:** `SM-033`.
- **Acceptance criteria:**
  - Given a `SKILL_GAP` finding for `postgres`, when `/emberdoor-people:plan-learning postgres`
    runs, then it returns a `plan.v1` whose milestones each name an exercise in the project's own
    repository and a check command that shows the exercise done, and whose last milestone updates
    the register row.
  - Given a skill with no gap finding, when the skill runs, then it stops and says so; it writes
    no plan.
- **Traces to:** `plugins/emberdoor-core/schemas/plan.v1.schema.json`.

#### REQ-CONS-STRAT-033 · Process map with a waste check

- **Priority / owner:** should · maintainer. **Closes:** `SM-049`.
- **Design.** `process/<name>.json`: `trigger`, `outcome`, `owner`, `steps[]` (actor, tool,
  input, output, `handsTo`, measured or estimated `touchMinutes` and `waitMinutes`, each labelled
  `measured` or `estimated`), `runbook` (path or `none`), `frequencyPerMonth`. `process-lint.mjs`
  reports hand-offs, waits and steps with no output, and totals labelled by how they were obtained.
- **Acceptance criteria:**
  - Given a process whose steps each have an actor, an output and a labelled duration, when
    `node plugins/emberdoor-business/scripts/process-lint.mjs process/release.json` (the default host
    of M33) runs, then it exits 0 and prints
    total touch time and total wait time, each marked `measured` or `estimated`.
  - Given a step with no output, when the check runs, then it exits 1 with `STEP_WITHOUT_OUTPUT`.
  - Given a process run more often than `advisory.process.runbookAbove` times per month with
    `runbook: "none"`, when the check runs, then it exits 1 with `NO_RUNBOOK`; at exactly that
    frequency it exits 0 (boundary); with the key unset it exits 2.
- **Traces to:** M33; APQC Process Classification Framework as a naming reference [S-apqc];
  Falconi's diagnostic → redesign → automation sequence [S-fal-proc].

#### REQ-CONS-STRAT-034 · Sourcing event record

- **Priority / owner:** should · maintainer. **Closes:** `SM-059`.
- **Design.** `sourcing/<name>.json`: `need`, `requirements[]` (each `must` or `want`),
  `criteria[]` with weights, `criteriaFixedAt`, `quotes[]` (vendor, document path supplied by the
  user, `receivedAt`, price with currency and period, term, notice), `scores`, `tco` (reference to
  a `tco-model` result), `chosen`, `handoffs[]`. `sourcing-lint.mjs` checks it.
- **Acceptance criteria:**
  - Given two quotes each received after `criteriaFixedAt`, each scored on each criterion, and a
    `tco` reference, when `node plugins/emberdoor-procurement/scripts/sourcing-lint.mjs` runs, then
    it exits 0.
  - Given a quote with `receivedAt` earlier than `criteriaFixedAt`, when the check runs, then it
    exits 1 with `CRITERIA_AFTER_QUOTES`.
  - Given one quote only and no `singleSourceReason`, when the check runs, then it exits 1 with
    `SINGLE_SOURCE_UNEXPLAINED`.
  - Given a chosen vendor that fails a `must` requirement, when the check runs, then it exits 1
    with `MUST_NOT_MET`.
- **Traces to:** `plugins/emberdoor-economics/skills/tco-model/SKILL.md`; M29.

#### REQ-CONS-STRAT-035 · Materiality and target register

- **Priority / owner:** could · maintainer. **Closes:** `SM-070`.
- **Design.** `materiality.json`: `topics[]` (name, why it applies to this project, who is
  affected, `evidence` claim ids, `rank`), `targets[]` (topic, metric, baseline, target, date,
  measurement source), `framework` (a pointer such as "GRI" or "ISSB" with the edition the user
  works from; no text of a standard is shipped). Targets are also rows of the benefit register.
- **Acceptance criteria:**
  - Given a topic with a reason, evidence and a target that has a baseline and a measurement
    source, when `node plugins/emberdoor-business/scripts/materiality-lint.mjs` runs (default of QS-03), then it exits 0.
  - Given a target with no baseline, when the check runs, then it exits 1 with `NO_BASELINE`.
  - Given a file that says the project "complies with" a named framework, when the boundary gate
    reads it, then the write is denied.
- **Traces to:** GRI Standards structure [S-gri]; IFRS Sustainability Standards navigator
  [S-ifrs-s]; M79 flow F41.

#### REQ-CONS-STRAT-036 · Emissions inventory check

- **Priority / owner:** could · maintainer. **Closes:** `SM-071`, `SM-076`.
- **Design.** `emissions-inventory.mjs` multiplies user-supplied activity rows (`activity`,
  `quantity`, `unit`, `period`, `source`) by factors from the file named in
  `advisory.sustainability.factorsFile`, in which each factor carries `unit`, `source`,
  `retrieved` and `expires`. It ships no factor. It reports each row as computed, or as could not
  measure with the reason, and never fills a gap with an average.
- **Acceptance criteria:**
  - Given an activity row in kWh and a factor for kWh inside its validity dates, when
    `node plugins/emberdoor-business/scripts/emissions-inventory.mjs activity.csv` (default of QS-03) runs, then it exits 0 and prints the
    row's result with the factor's source and retrieval date.
  - Given a row whose unit has no factor, when the check runs, then it exits 1, that row is
    reported `could-not-measure`, and the printed total is labelled "partial: n of m rows".
  - Given a factor past its `expires`, when the check runs, then it exits 1 with
    `FACTOR_EXPIRED`; on the `expires` date itself it exits 0 (boundary).
  - Given no factors file, when the check runs, then it exits 2.
- **Traces to:** GHG Protocol Corporate Standard as the named reference for a corporate-level
  inventory [S-ghg] (landing page only; scope definitions were not read and are not encoded).

#### REQ-CONS-STRAT-037 · Environmental-claim terms in the outbound copy gate

- **Priority / owner:** should · maintainer. **Kind:** regulatory; the legal reading is for
  `emberdoor-legal`, which this requirement does not replace. **Closes:** `SM-079`.
- **Design.** `plugins/emberdoor-growth` gains a data file of environmental claim terms (for example
  "carbon neutral", "net zero", "green", "climate positive"), each with the evidence kind that
  binds it (an inventory row, a target row, a certificate reference), `source`, `retrieved`,
  `expires`. The existing `guard-claims.mjs` reads it and keeps its rule: it returns `ask`, never
  `deny`, for what copy says. No law is cited as fact in the file's messages.
- **Acceptance criteria:**
  - Given outbound copy with "carbon neutral" and a reference to an inventory file whose total is
    not partial, when `node --test plugins/emberdoor-growth/test/guard-claims.test.mjs` runs the
    fixture, then the hook returns no decision and the write proceeds.
  - Given the same copy with no reference, when the fixture runs, then the hook returns `ask` and
    the message names the missing evidence kind.
  - Given the same copy bound to an inventory labelled partial, when the fixture runs, then the
    hook returns `ask` and names the partial total.
- **Traces to:** `plugins/emberdoor-growth/hooks/guard-claims.mjs`; `ROADMAP.md` section 6 row 12.

#### REQ-CONS-STRAT-038 · Monetisation options record

- **Priority / owner:** should · maintainer. **Closes:** `SM-082`.
- **Design.** `monetisation.json`: `models[]` (name, who pays, for what unit, when), each with
  unit economics taken from one `business-plan` run on shared assumptions, the willingness-to-pay
  claims behind its price point with their grades, and `whatWouldChangeThis`. One model has kind
  `free`. `monetisation-lint.mjs` checks it; the choice is an `adr.v1`.
- **Acceptance criteria:**
  - Given two paid models and one `free` model sharing one assumptions file, each price point
    bound to a claim graded C or higher, when
    `node plugins/emberdoor-sales/scripts/monetisation-lint.mjs <case-dir>` runs, then it exits 0.
  - Given a price point bound only to a claim graded D or E, when the check runs, then it exits 1
    with `PRICE_ON_OPINION`.
  - Given models computed from different assumption files, when the check runs, then it exits 1
    with `ASSUMPTIONS_DIFFER`.
- **Traces to:** `plugins/emberdoor-economics/skills/business-plan/SKILL.md` ("It models a price; it
  does not set one"); REQ-K410B-010; Simon-Kucher's list of monetisation models [S-sk-mon].

#### REQ-CONS-STRAT-039 · Combination and separation readiness

- **Priority / owner:** could · maintainer. **Closes:** `SM-093`, `SM-095`, `SM-096`, `SM-099`.
- **Design.** `combination.json`: `kind`, `parties[]`, `dayOne` date, and checklist groups each
  with items carrying `owner`, `state` and `evidence`: `names` (repository, package, domain),
  `access` (who holds which permission before and after), `licences` (reference to a
  `licence-audit` result), `contributors` (CLA or DCO state), `releases` (next version of each
  side), `communication` (what is announced, where, when), `benefits` (ids in the benefit
  register), `rollback` (what is still reversible after day one).
- **Acceptance criteria:**
  - Given a `merge` file in which each group has at least one item and each item has an owner, when
    `node plugins/emberdoor-business/scripts/combination-lint.mjs <case-dir>` runs, then it exits 0.
  - Given a `licences` group with no audit reference, when the check runs, then it exits 1 with
    `LICENCES_UNCHECKED`.
  - Given an `access` item whose "after" list still holds a person marked as leaving, when the
    check runs with `--on` equal to `dayOne`, then it exits 1 with `ACCESS_NOT_REVOKED`; the day
    before `dayOne` it exits 0 with a warning (boundary).
  - Given an empty `rollback` group, when the check runs, then it exits 1 with `NO_ROLLBACK_STATED`.
- **Traces to:** `plugins/emberdoor-legal/skills/licence-audit/SKILL.md`; L.E.K.'s integration
  elements (integration strategy, synergy realisation, integration office, organisation,
  communications) [S-lek-pmi]; EY-Parthenon's "Operating model and Day One readiness" [S-eyp-mai].

#### REQ-CONS-STRAT-040 · Policy and consultation-response brief

- **Priority / owner:** could · maintainer. **Closes:** `SM-105`.
- **Acceptance criteria:**
  - Given a case of department `public-sector` and a consultation document supplied by the user,
    when `/emberdoor-research:write-policy-brief <case-id>` runs, then the deliverable has four
    parts (the question asked, the evidence, the position, what is not known), and
    `claims-bind.mjs` exits 0 on it.
  - Given a draft sentence that states what a law requires, when the boundary gate reads it, then
    the write is denied unless the sentence is a quotation with a source and a retrieval date.
- **Traces to:** `plugins/emberdoor-research/skills/research-domain/SKILL.md`.

### 6.6 How the departments talk to each other

Three mechanisms, all existing or planned, none new:

| Mechanism | Used for | State |
|---|---|---|
| `handoff.v2` on the blackboard | a request with an addressee, an expected output and a reply date | shipped schema |
| `signal.v1` | an observation for another department that is not a request | planned, M15 |
| `change-impact.v1` | a deliberate change that several departments must act on | planned, M15 |

Until M15 ships, an observation travels as a `handoff.v2` with `requestedAction: "decide whether
to act"`. The case file is the shared index: each artifact a department writes for a case is
listed in it, so a reader finds the whole case from one path.

**Scenario A. "Should my open-source tool become a paid product?"**

```
owner ── question ──▶ open-case (strategy)                               case.json
   strategy-analyst ── handoff.v2 ──▶ domain-researcher (research desk)   fact.v1 domain, claims
   strategy-analyst ── handoff.v2 ──▶ evidence-grader                     finding.v1 (grades A–E)
   strategy-analyst ── frame-strategy ──▶ options.json                    3 options + no-change
   strategy-analyst ── handoff.v2 ──▶ business-case-analyst (economics)   estimate.v1, plan figures
   strategy-analyst ── handoff.v2 ──▶ pricing-analyst (pricing)           monetisation.json, adr.v1
   pricing-analyst  ── handoff.v2 ──▶ licence-analyst (legal, read-only)  finding.v1: licence change
   deliverable-reviewer ── review-deliverable ──▶                         review.v1
owner decides ──▶ adr.v1 accepted (decision-steward sets reviewOn)
   decision ──▶ programme office: benefits.csv rows, plan.v1 milestones
   pricing change ── change-impact.v1 (after M15) ──▶ accounting, sales, marketing, legal, support
   positioning-strategist, launch-strategist (growth) ◀── handoff.v2 ── programme office
on reviewOn ──▶ review-due.mjs ──▶ track-benefits ──▶ decision-steward: met / missed / unmeasured
```

Gates on the path: `claims-bind.mjs` (no unbound number reaches the owner), the boundary gate (the
licence finding is "for review by counsel", never "the relicensing is lawful"),
`strategy-lint.mjs` (a no-change option exists), `monetisation-lint.mjs` (no price on opinion),
the release gate of `-006`.

**Scenario B. "The maintainer of a library I depend on has gone quiet; I want to take it over and
fold in my fork."**

```
owner ── question ──▶ open-case (combination)
   integration-planner ── handoff.v2 ──▶ emberdoor-audit-sweep (dev)         review.v1, finding.v1
   integration-planner ── handoff.v2 ──▶ licence-analyst (legal)           licence inventory, DCO/CLA state
   integration-planner ── handoff.v2 ──▶ governance-architect (oss)        adr.v1: who decides after
   integration-planner ── plan-combination ──▶ combination.json, plan.v1   before / day one / after
   integration-planner ── handoff.v2 ──▶ capability-planner (people)       risk.v1: skills held by one person
   deliverable-reviewer ──▶ review.v1
owner decides ──▶ adr.v1
   day one: repository transfer, package name, domain ── outward actions ──▶ action ledger; connector gate (M17)
   release-communicator (oss) ◀── handoff.v2: announcement and version plan
   programme office ◀── benefits.csv: what the takeover was for, measured on a date
```

Gates: `combination-lint.mjs` (licences checked, access list agreed, a stated rollback), the
connector gate for each irreversible transfer, the boundary gate (no statement that the takeover
"is permitted by the licence" without a named reviewer).

**Scenario C. "A public call funds prototypes; I need a second pair of hands, one supplier and an
honest footprint statement."**

```
owner ── question ──▶ open-case (public-sector)
   domain-researcher ── research-domain ──▶ fact.v1: the call's own text, read today
   funding-analyst (economics) ◀── handoff.v2: eligible-cost structure, evidence to keep
   capability-planner (people) ── plan-capacity ──▶ SKILL_GAP, hours against portfolio.csv
        └─ handoff.v2 ──▶ collaborator-scout (growth): gap named, terms before names
   sourcing-analyst (procurement) ── run-sourcing-event ──▶ adr.v1, tco reference
        └─ handoff.v2 ──▶ privacy-engineer (legal) if the supplier processes personal data
   sustainability-analyst ── inventory-emissions ──▶ inventory (partial rows labelled)
   technical-writer ── write-policy-brief / application text ──▶ deliverable
   deliverable-reviewer ──▶ review.v1
owner submits (a person's act; an agent does not submit)
```

Gates: `claims-bind.mjs` on each figure of the application, `skills-lint.mjs`,
`sourcing-lint.mjs` (criteria before quotes), `emissions-inventory.mjs` (a partial total cannot
back a claim), the boundary gate (the application never says an expenditure "is eligible"; it says
which rule of the call the owner relied on, with the date read). `funding-analyst` already refuses
to state a programme's current rates or deadlines.

### 6.7 Which plugin hosts which department

| Department | Host plugin | Exists today | New plugin needed |
|---|---|---|---|
| Strategy (`-010`) | `emberdoor-business` | yes | no |
| Transformation and programme office (`-011`) | `emberdoor-pmo` (cost-base review in `emberdoor-economics`) | yes | no |
| Organisation and operating model (`-012`) | `emberdoor-business` | yes | no |
| People and change (`-013`) | `emberdoor-people` | no, planned M28 | no (already planned) |
| Operations excellence (`-014`) | as M33 decides; default `emberdoor-business` | yes | no |
| Supply chain and procurement (`-015`) | `emberdoor-procurement` | no, planned M29 | no (already planned) |
| Sustainability and climate (`-016`) | open | — | **proposed: `emberdoor-sustainability`, or none** (QS-03) |
| Pricing and commercial strategy (`-017`) | `emberdoor-sales` | no, planned M24 | no (already planned) |
| Combination and separation (`-018`) | `emberdoor-business` | yes | no |
| Public-sector advisory (`-019`) | `emberdoor-research`, `emberdoor-economics` | yes | no |
| Research and benchmarking desk (`-020`) | `emberdoor-research` | yes | no |
| Firm layer (`-001` to `-008`) | `emberdoor-core` (registry, boundary gate), `emberdoor-business` (case, claims, usage, review) | yes | no |

Eleven departments, six host plugins, three of which the roadmap already plans. At most one
plugin is added by this slice. If it is, the `author-new-plugin` runbook applies as written: the
manifest and marketplace entry first; the kernel dependency pinned to the kernel's current minor;
`incubating` and `defaultEnabled: false`; disjoint write perimeters per authoring agent; each
cited `references/*.md` written in the same lot; no shipped asset citing `.emberdoor/blackboard/`;
the plugin count updated in the thirteen places of trap 5, with `profiles/full.json` treated as
functional; bilingual site pages; the icon decided before any submission; and the full gate list
(`validate-assets`, the test glob, `emberdoor doctor`, `claude plugin validate` on the plugin and
the marketplace, the site build).

The owner test of `ROADMAP.md` section 3.1 applied to the one open case: would the person who
opens `emberdoor-standards` to prepare an ISO 14001 audit run a materiality ranking and an
emissions inventory as part of the same job? In a company, often not; for one person, the same
person does both and also keeps the OKRs. That is why the answer is left to the maintainer.

### 6.8 Tally of what the design adds

| Unit | New agents | New skills | New checks | New hooks |
|---|---|---|---|---|
| Firm layer | 1 (`deliverable-reviewer`) | 2 (`open-case`, `review-deliverable`) | 5 (`check-departments`, `case-lint`, `claims-bind`, `boundary-lint`, `agent-usage`) | 1 (`guard-deliverable`) |
| Strategy | 1 | 6 | 6 | 0 |
| Transformation and programme office | 1 | 3 | 2 | 0 |
| Organisation | 0 | 1 | 1 | 0 |
| People and change | 1 | 2 | 1 | 0 |
| Operations excellence | 1 | 1 | 1 | 0 |
| Procurement | 1 | 1 | 1 | 0 |
| Sustainability | 1 | 2 | 2 | 0 |
| Pricing | 1 | 1 | 1 | 0 |
| Combination and separation | 1 | 1 | 1 | 0 |
| Public-sector advisory | 0 | 1 | 0 | 0 |
| Research desk | 0 | 0 | 0 | 0 |
| **Total** | **9** | **21** | **21** | **1** |

Also added: two data files in the kernel (`departments.json`, `boundary-terms.json`), one data
file in `emberdoor-growth` (environmental claim terms, extending the existing hook), one playbook
(`advisory.yaml`), one `advisory` block in `profiles/scales.json`. No new contract schema: each
register is a data file checked by a script, the pattern `ROADMAP.md` section 4.11 records for
revision 2c. The ratio is 21 checks to 9 agents, and each agent names a check it calls, which is
the rule of section 2.2 of the roadmap (`fact-0019`).

---

## 7. Boundaries

### 7.1 Regulated and professional work

Emberdoor's rule, restated from the brief: output never asserts compliance or a professional opinion
from absence of evidence, and never states a rate, threshold, deadline or legal citation as fact
without a dated source. `REQ-CONS-STRAT-004` turns the first half into a gate on advisory
deliverables; the dated-data rule of `ROADMAP.md` section 2.3 covers the second.

| Where this slice touches it | Offerings | What Emberdoor may do | What Emberdoor must never claim |
|---|---|---|---|
| Legal advice | regulatory strategy and market entry (`SM-004`, `SM-010`), contract terms (`SM-062`, `SM-068`), licence and IP questions in a combination (`SM-093`–`SM-099`), employment matters in the people line | list the regimes that appear to apply and the evidence found; organise documents; draft questions and a first text for a lawyer; record the lawyer's answer with name and date | that an activity is lawful, permitted or compliant; that a contract clause is enforceable; that a licence allows a use |
| Statutory audit and assurance | sustainability reporting (`SM-072`), internal control in cost and programme work | assemble the register, the data sources and the calculation trail; show what could not be measured | an opinion, "assured", "verified", "audited", or a statement that a report meets a reporting standard |
| Tax | reward design (`SM-039`–`SM-041`), cross-border market entry | keep the facts a tax adviser will ask for; point to the pack control (M19–M22) | a tax treatment, a rate, a filing position |
| Investment and financial advice | sustainable finance (`SM-075`), carbon credits (`SM-077`), valuation inside M&A (`SM-091`, `SM-092`), fundraising terms | model scenarios on the user's own assumptions (`business-plan`); state the switching value | a recommendation to buy, sell or hold; a valuation presented as fair; a return |
| Insolvency and restructuring | turnaround (`SM-018`) | compute runway from the user's figures; list decisions that have dates | advice to directors on duties or on a filing |
| Medical and clinical | sector pricing and market access (`SM-084`) | nothing in this slice; see the industry-verticals slice | any clinical or reimbursement conclusion |
| Safety certification | manufacturing, maintenance, capital projects (`SM-050`, `SM-052`, `SM-053`) | nothing in this slice | that a product, plant or procedure is safe or certified |
| Assessment of people | assessment and succession (`SM-031`), workforce analytics (`SM-044`), the skills register (`-031`) | record what a holder states about their own skills, with evidence; flag single holders as a project risk | a ranking, score or suitability judgement about a person; M28 routes any candidate-ranking prompt to `emberdoor-legal` as a signal |
| Environmental claims | `SM-079`, `-036`, `-037` (a question to the author, not a block: `guard-claims.mjs` returns `ask`) | compute an inventory from the user's data with dated factors; label partial totals | "carbon neutral", "net zero" or similar as Emberdoor's conclusion; a statement that a claim satisfies a consumer or advertising rule |
| Standards | references in sections 4.13 and 6.5 | name a standard and the page read today | the content of a clause not read; conformity to a standard; a copy of its text (`ROADMAP.md` section 9) |

Where a case touches one of these rows, `case.json` names the profession and the reviewer, and the
deliverable carries the line "prepared for review by <profession>; not <profession> advice". The
gate checks both. A case with no named reviewer can still be worked; its deliverable cannot contain
a conclusion from that profession.

### 7.2 What makes sense for one person or a small team

| A global firm sells | For a personal project | Verdict pattern |
|---|---|---|
| a strategy study by a team over weeks | one case file, three options and a no-change option, a decision with a review date | build (`-021`) |
| a transformation office with a tracking tool | one CSV of benefits whose status is computed, swept by a script that exists | build (`-027`) |
| an organisation redesign for thousands | who decides what, and which skill has one holder | build (`-030`, `-031`); the fleet side exists |
| HR function design, rewards, engagement surveys | nothing until there are employees; then M28 | planned, or outside scale |
| lean programmes on a plant floor | a process map for a recurring task and a runbook | build (`-033`); the plant is out of reach |
| category management over a large spend | one sourcing record per purchase above the owner's amount; a vendor register | build (`-034`); M29 |
| network design, planning, logistics | nothing; a hardware bill of materials belongs to the verticals slice | outside scale |
| net-zero programmes | an inventory from cloud and travel data, a target as an objective, a claim gate | build small (`-035` to `-037`) |
| pricing transformation | the first price, chosen among models on shared assumptions | build (`-038`); M24 |
| post-merger integration of companies | merging two repositories and their communities without breaking day one | build (`-039`) |
| advice to governments | the applicant's and respondent's side: grant, tender, consultation | exists and planned; `-040` |
| analyst subscription and peer benchmarks | a research sweep with source tiers; no peer data | exists; benchmarks out of reach |

What does not transfer at all is the firm's own machinery for scale: staffing pyramids,
utilisation, partner economics, alumni networks, proprietary benchmark databases, named tools. A
single owner needs the firm's **discipline** (a question, options, evidence, a decision, a
measurement, a second reader) and none of its **headcount**. The department layer above is sized
to that: twelve units, nine new agents, and seven requirements that must exist before the rest
has a use.

---

## 8. Risks and weaknesses

### 8.1 Role agents that nobody launches

The audit of 2026-10-29 found 47 of 121 role files dormant, holding 37.4% of the lines, with one
of the 47 showing any trace of use (`plugins/emberdoor-business/references/evidence.md`;
`design-role-fleet/SKILL.md`). The maintainer has chosen complete departments. The design answers
in four ways:

1. **Nine new agents, not one per offering.** 114 offerings map to 9 new agents and 21 checks;
   three departments add no agent.
2. **Each agent has a counted signal** (`-005`) and the one task it alone fits, stated against
   the existing agent nearest to it (the tables of section 6.4).
3. **An unused agent must be dormant with a trigger that a command can verify**, or the check
   fails. Proposed triggers:

| Agent | Dormant until | `verify:` |
|---|---|---|
| `strategy-analyst` | a case names the strategy department | `grep -l '"department": "strategy"' .emberdoor/advisory/*/case.json` |
| `deliverable-reviewer` | a case reaches `in-review` | `grep -l '"status": "in-review"' .emberdoor/advisory/*/case.json` |
| `programme-assurer` | a `plan.v1` with at least one gate command exists and a status report was produced | `ls .emberdoor/blackboard/*/roadmap-planner.json .emberdoor/blackboard/*/delivery-reporter.json` |
| `capability-planner` | a skills register exists | `test -f .emberdoor/advisory/skills.csv` |
| `process-analyst` | a process file exists | `ls .emberdoor/advisory/process/*.json` |
| `sourcing-analyst` | the vendor register of M29 exists | `test -f vendors.csv` |
| `sustainability-analyst` | an activity file exists | `ls .emberdoor/advisory/sustainability/activity*.csv` |
| `pricing-analyst` | a case names the pricing department | `grep -l '"department": "pricing"' .emberdoor/advisory/*/case.json` |
| `integration-planner` | a case names the combination department | `grep -l '"department": "combination"' .emberdoor/advisory/*/case.json` |

4. **Departments on planned plugins stay `planned` in the registry**, so they are neither
   installed nor counted as active until their host exists.

The residual risk is stated plainly: with one owner and occasional cases, several of the nine
agents will be dormant most of the time. That is the correct state, and the check makes it
visible instead of hiding it.

### 8.2 Weakness register

| # | Weakness | Consequence | What limits it |
|---|---|---|---|
| W1 | The inventory is built from marketing pages | names of services, few deliverables; a firm's absence from a row proves nothing | every cell sourced; "not stated" written out; section 4.13 says which columns are thin |
| W2 | McKinsey, TCS, Infosys, Tech Mahindra and HCLTech were not retrieved | the first-named firm and two of the three largest Indian integrators are missing; India is represented by Wipro only | listed as not retrieved with the failure; QS-11 |
| W3 | BCG and one Accenture page were read through a model-mediated fetch | a heading could be paraphrased | names were asked for verbatim and are quoted; source ids end in `-wf` |
| W4 | ISO 20700, 21502, 30414 and 56002 were read at abstract level; ISO 20400, ICMCI, CIPS and PeopleCert not at all; MCA principles not extracted | no clause structure can be cited; controls in section 6 are Emberdoor's own, not a standard's | said in section 4.13; no clause is quoted |
| W5 | `claims-bind.mjs` finds numbers by pattern | a version number or a date can be flagged; an unbound number written in words is missed | QS-07; the reviewer reads the deliverable regardless |
| W6 | `boundary-terms.json` is a phrase list | a conclusion phrased in unlisted words passes | the reviewer; the `professionalReview` field; terms as dated data that can grow |
| W7 | Two new kernel files and one kernel hook | the kernel's frozen surface grows for a business feature | QS-04 offers `emberdoor-business` as the alternative, at the cost of a gate that disappears when the plugin is disabled |
| W8 | Two agents of the adversarial class (`opus` / `xhigh`) | cost per case; both fall under the gated classes of `AUTHORING.md` section 2 (M68) | QS-08 asks whether to merge them |
| W9 | Verdict EXISTS rests on a personal-scale reading | `SM-021` (organisation design) exists for an agent fleet, not for a company | the note column says so on each such row |
| W10 | Overlap with sibling slices | pricing and go-to-market (market slice), turnaround and valuation (finance slice), AI strategy (technology slice), physical operations (industry slice), the firm's own structure (organisation-model slice) may be designed twice | QS-12; ids are prefixed per slice so a merge can be mechanical |
| W11 | The departments depend on milestones behind the Track V gate | four of eleven departments wait on M24, M28, M29 or M33, and one has no host yet | registry status `planned`; QS-01 |
| W13 | The usage signal reads file modification times on a gitignored blackboard | it is per machine, resets on a fresh clone, and a touched file counts as use | exit 2 on an empty blackboard; M100 gate telemetry is the better source once it exists |
| W12 | Configuration keys whose values belong to the owner | seven checks exit 2 until the owner sets a number | deliberate: an assumed number would be a commitment made on the owner's behalf; section 10 lists them |

---

## 9. Open questions for the maintainer

Numbered `QS-nn` so they do not collide with Q1–Q120 of `ROADMAP.md`.

| # | Question | Blocks | Default if unanswered |
|---|---|---|---|
| QS-01 | Today's decision says construction starts now for all service lines; D24 and D26 keep Phase 2 behind the Track V gate. Does the firm layer (`-001` to `-008`) and the three departments on existing plugins start now, with the rest waiting for their milestones? | everything | nothing starts; this document stays research |
| QS-02 | Is "a complete department" satisfied by a registry entry with its own agents, skills, checks and gates inside a host plugin, or must each department be its own plugin? | `-001`, section 6.7 | registry entry inside a host plugin (section 3.1 of the roadmap) |
| QS-03 | Sustainability: a new incubating plugin `emberdoor-sustainability`, or the register in `emberdoor-business` and the packs in `emberdoor-standards`? | `-016`, `-035`, `-036` | no new plugin; registry entry stays `planned` |
| QS-04 | Do `departments.json`, `boundary-terms.json` and `guard-deliverable.mjs` live in `emberdoor-core` or in `emberdoor-business`? | `-001`, `-004` | `emberdoor-core`, because a gate must not disappear with a plugin |
| QS-05 | What is the usage window, in days, after which an agent with no artifact must be dormant or fail the check? | `-005` | none; the check exits 2 |
| QS-06 | Which values does the `advisory` block take per scale (`review` and `claims` for `solo`, `sme`, `enterprise`)? | `-008` | none proposed as fact; `boundary` is `gate` at every scale |
| QS-07 | May a deliverable mark a number as not a claim (for example a version or a date), and is that marker counted and shown to the reviewer? | `-003` | no marker; versions inside code spans are skipped |
| QS-08 | Are `programme-assurer` and `deliverable-reviewer` one agent or two? | `-006`, `-028` | two, because their inputs and owners differ |
| QS-09 | Is `.emberdoor/advisory/` tracked in git by default, as `.emberdoor/ims/` is, given that case files can hold commercially sensitive text? | `-002` | tracked; the owner may ignore it |
| QS-10 | The owner's numbers: minimum options in a strategy case; maximum scenarios; hours per week; the number of human holders above which the skills register needs legal review; the monthly frequency above which a process needs a runbook; the purchase amount above which a sourcing record is required; the maximum age of a tracker export in a health check | seven checks | each exits 2 until set |
| QS-11 | Should the five firms not retrieved be tried again by another route the maintainer approves (a browser session he drives, or their printed reports), or is their absence accepted? | W2 | accepted and stated |
| QS-12 | Which slice owns the overlaps listed in W10? | merge of the consulting documents | this slice keeps the management side and cites the other |
| QS-14 | If M32 and M72 ship first, are `benefits.csv` and `skills.csv` second inputs to `okr-lint.mjs` and `competence.csv`, or files of their own? | `-027`, `-031` | one file each with the milestone's asset; this document's checks add only the joins |
| QS-13 | `sustainability-analyst` is proposed at `sonnet` / `medium` with the judgement returned as options. Is that the right class, or is materiality ranking `opus` / `high`? | `-016` | as proposed |

---

## 10. Ambiguity check, rejection list and exit criteria

### 10.1 The blocked-word scan

The scan of the `write-requirements` skill was run over sections 6.3 to 6.5 of this file on
2026-12-08 (command and result in section 10.4). Every hit is either inside a quotation of a
firm's page, inside the name of an existing asset, or a bounded quantifier ("each row of the
file", "each listed asset"). The compound-title rule was run too
(`grep -c '^#### REQ-CONS-STRAT.* and ' "$D"`, result in section 10.4): in the titles that contain
"and", the word joins the two columns of one register ("Skills and capacity", "Initiative and
benefit", "Materiality and target") or is part of a department's name. One title is a true
compound, `-005` "Usage signal and dormancy contract": it is kept as one requirement because one
check enforces both and neither half can be tested without the other. No requirement uses "fast", "secure", "scalable", "simple",
"flexible" or "should be able to" as a criterion.

### 10.2 Rejection list

Intents that could not become requirements as stated, each with the exact open question. Owner in
each case: the maintainer. Since: 2026-12-08.

```
INTENT-01 — blocked on "all" in "all the services that … consulting companies provide"
  question: Is the set the 114 offerings retrieved today from 24 firms, or is there a list of
            firms and service lines that defines "all"? Who extends it, and when is it re-read?
INTENT-02 — blocked on "complete" in "a complete department per service line"
  question: Which properties make a department complete — a registry entry, at least one check
            with fixtures, an agent, a gate, a task catalogue with coverage above zero? (QS-02)
INTENT-03 — blocked on "most important" in "the most important consulting firms worldwide"
  question: Important by which measure, from which dated source? This document used the firms the
            task named plus regional firms it could retrieve; it ranks none.
INTENT-04 — blocked on "strengthen" in "to develop and strengthen personal projects"
  question: From what baseline to what target, measured by what? The benefit register (-027)
            can hold the answer per project once the metric is named.
INTENT-05 — blocked on "communicate" in "makes them communicate with one another"
  question: Is a hand-off record with a reply date (-007) the required behaviour, or is a live
            exchange between running agents required? Within what time must a reply arrive?
REQ-CONS-STRAT-005 — blocked on the usage window
  question: After how many days without an artifact is an agent unused? (QS-05)
REQ-CONS-STRAT-008 — blocked on the per-scale values
  question: For solo, sme and enterprise: is independent review off, a warning or a gate? (QS-06)
REQ-CONS-STRAT-021, -024, -026, -028, -031, -033, -034 — blocked on an owner's number each
  question: the seven values of QS-10
```

None of these was quantified on the maintainer's behalf. The affected checks exit 2 until the
value exists, which is the mechanical form of an open question.

### 10.3 Exit criteria of the `write-requirements` skill

| Criterion | State |
|---|---|
| Story map with a named backbone and a walking skeleton | met, section 6.1 |
| Each requirement has at least one Given/When/Then; each `must` has a rejection path and a boundary | met for `-001` to `-005`, `-021`, `-027` (section 10.4 counts the criteria) |
| Ambiguity checklist run; surviving hits on the rejection list with a question and an owner | met, sections 10.1 and 10.2 |
| Non-functional requirements carry metric, value, unit, condition, window, method | not applicable: no requirement of kind non-functional is raised; latency and cost budgets of hooks follow the kernel's own (M88) |
| Standards cited by identifier where one exists | met as pointers only (ISO 20700, 21502, 30414, 56002, GHG Protocol, GRI); no clause cited because none was read |
| No technology or UI element in a requirement unless a constraint with a source | partly: file formats (CSV, JSON) and script names are named, because the brief asks for the design of hooks, skills and contracts; `-004` and `-009` are constraints with their source stated |
| `must` at most 60% | met by count, 7 of 40; effort not estimated |
| Named human owner | met: the maintainer |
| Traceability commands run | run; 0 tagged tests, 40 coverage gaps, 0 orphan tests |
| Each `requirement.v1` validates | not applicable: no artifact was written, by the brief's instruction of one document |

### 10.4 Commands run for this section, with their results (2026-12-08)

```bash
D=docs/research/consulting/strategy-management.md
awk '/^### 6.3 /{f=1} /^### 6.6 /{f=0} f' "$D" > /tmp/req-section.md     # sections 6.3 to 6.5

# blocked-word scan (the write-requirements list plus support, handle, manage, all, any, every)
grep -nEi '\b(fast|quick|responsive|snappy|performant|scalable|secure|user-?friendly|intuitive|seamless|reliable|stable|robust|flexible|configurable|extensible|simple|easy|modern|best practice|industry standard|approximately|roughly|around|etc\.?|and so on|improve|optimi[sz]e|enhance|better|minimal|real-?time|as needed|if necessary|where appropriate|should be able to|support|handle|manage|all|any|every)\b' /tmp/req-section.md

grep -c '^  - Given' /tmp/req-section.md                                  # acceptance criteria
grep -c 'TBD\|placeholder' "$D"                                           # provisional wording
```

| Check | Result |
|---|---|
| Blocked-word hits in sections 6.3 to 6.5 | 10 lines: "any trace of use" (the audit's finding, restated); "every department", "every other department", "every other number" and "any department" twice (bounded: the registered departments, the numbers in one deliverable); "no gate command at all" and "no artifact at all" (bounded: zero); "support" once, as the name of the support department |
| Hits that are an unquantified quality word in a criterion | 0 |
| Acceptance criteria in sections 6.3 to 6.5 | 125 across 40 requirements |
| Criteria per `must` requirement (`-001`, `-002`, `-003`, `-004`, `-005`, `-021`, `-027`) | 5, 5, 5, 4, 6, 7, 7; each has a rejection path and a boundary |
| Requirement titles containing " and " | 15 of 40; one true compound (`-005`), kept for the reason given in section 10.1 |
| Provisional wording ("TBD", "placeholder") in the document outside this section's command and criteria text | 0 |
| Local checks | `node scripts/validate-assets.mjs`: "All assets conform to AUTHORING.md."; `node --test 'plugins/*/test/*.test.mjs'`: tests 2461, pass 2461, fail 0; the site build was not run, because this change adds one file under `docs/research/` and nothing under `site/` |
| Asset paths cited as existing | each EXISTS path in section 5.2 was tested when the table was generated; the other cited paths were tested with `test -f` on the same day |

The handoffs this skill names (sequencing to `roadmap`, tracker items to `groom-backlog`) were not
performed. `groom-backlog` was loaded with this task; it was not run, because no tracker item may
be created from a requirement that is proposed and not decided, and the brief asks for one
document and no mutation.
