# Consulting-firm services as Emberdoor requirements: market and customers

## 1. Header

| Field | Value |
|---|---|
| Slice | Market and customers: brand and marketing strategy; creative and content production; social media; performance marketing and media buying; search; marketing technology and data; sales and commerce; customer experience and service design; product and UX/UI design; customer service operations; communications and public relations; loyalty; market research and insight |
| Brief | `.foundry/scratch/2026-12-08/CONSULTING-BRIEF.md` |
| Branch and worktree | `research/consulting-market`, `.claude/worktrees/cons-market`, based on `0c23f71` |
| Requirement prefix | `REQ-CONS-MKT-NNN` (none existed before this document) |
| Date of every retrieval | 2026-12-08 |
| Author role | `requirements-analyst` (emberdoor-pmo) |
| Status | proposed, not decided. The numbered questions in §11 are the decisions this document needs. |
| Firms | 26 named: 21 read first-hand (Interpublic through its redirect to Omnicom), 5 through search listings only; 3 further firms attempted with nothing usable (§3.3) |
| Source rows | 116 requests logged: 76 retrieved, 40 not retrieved (§3.1); 6 search listings (§3.2) |
| Offerings inventoried | 82 rows over 13 service lines (§5) |
| Verdicts | EXISTS 13 · PLANNED 20 · GAP 30 · OUT-OF-REACH 19 |
| Departments designed | 13, hosted by 6 plugins (3 shipped, 3 already planned); no further plugin proposed (§6.1) |
| Assets proposed | 11 new role agents (21 existing reused), 28 new skills, 3 hooks (1 new), 31 checks (27 new), 1 new contract (§6) |
| Requirements raised | 35, `REQ-CONS-MKT-001` to `-035`: must 7 · should 19 · could 9 (§7) |
| Open questions | 20 (§11) |
| Counts | every count above is produced by a command listed in §12, with its output |

**What was not copied.** No sentence, table or method of any firm is reproduced as Emberdoor
material. Offering names are kept as identifiers so each row can be traced to its page; short
phrases are quoted with their source id where the wording itself is the evidence.

**What "read today" means here.** A firm's page counts as read only when its bytes were fetched
on 2026-12-08 and the text extracted from them was inspected (§3.1). A page that refused the
request is listed as "not retrieved" with its HTTP status. For five firms whose own sites refused
every request, the only material read today is a search-engine listing of their pages (titles and
a machine-written digest of snippets). Those ids end in `-S` and carry an asterisk wherever they
are used; nothing in this document rests on them alone.

---

## 2. Method

1. **Retrieval.** `curl` with one fixed, non-personal User-Agent string, one request per URL, no
   cookies, no login. Raw bytes were saved, then reduced to title, headings and body text by a
   standard-library script. A site that answered 403 was not retried with another identity. Two
   further attempts were allowed per firm on other public URLs of the same firm; after that the
   firm is marked "not retrieved".
2. **Evidence per cell.** Every inventory cell that says what a firm offers cites a source id.
   A cell with no published basis says "not published in retrieved sources". Roles, engagement
   steps and quality controls are rarely published; §4 lists the few that are and does not fill
   the rest from general knowledge.
3. **Normalisation.** One row per distinct offering. Two firms' offerings share a row when the
   deliverable named on both pages is the same kind of thing. Branded accelerators are folded into
   the offering they deliver.
4. **Verdicts.** One per offering, by the offering's **primary deliverable as a one-person or
   small-team project would receive it**:
   - `EXISTS`: a shipped Emberdoor asset already produces it; the path under `plugins/` is cited.
   - `PLANNED`: a roadmap milestone's scope or exit criteria cover it; `Mnn` is cited, with the
     `REQ-K410B-*` id when the roadmap already carries one.
   - `GAP`: neither; a `REQ-CONS-MKT-*` is raised or extended.
   - `OUT-OF-REACH`: the deliverable depends on something a coding agent cannot hold: authority
     to commit money, human fieldwork or a respondent panel, physical production or events, a
     human workforce, relationships with journalists or officials, a proprietary benchmark
     database, or a professional opinion. The reason is stated on the row.
5. **Requirements** follow `write-requirements`: Given/When/Then criteria that name a command,
   no invented threshold (a number that would have to be invented is a configuration key plus a
   numbered question), MoSCoW priority with `must` capped at 60%.

---

## 3. Sources

### 3.1 Firm pages and reference pages requested on 2026-12-08

Generated from the fetch log (§12, check 1). "Retrieved" means HTTP 200 with usable page text.

| Id | Firm or body | URL requested | Result | Date |
|---|---|---|---|---|
| ACN-1 | Accenture Song | https://www.accenture.com/us-en/about/accenture-song-index → redirected to https://www.accenture.com/en/about/accenture-song-index | retrieved | 2026-12-08 |
| ACN-2 | Accenture Song | https://www.accenture.com/us-en/services/song | not retrieved (HTTP 404) | 2026-12-08 |
| ACN-3 | Accenture Song | https://www.accenture.com/us-en/services/marketing-experience → redirected to https://www.accenture.com/en/services/marketing-experience | retrieved | 2026-12-08 |
| ACN-4 | Accenture Song | https://www.accenture.com/us-en/services/sales-commerce → redirected to https://www.accenture.com/en/services/sales-commerce | retrieved | 2026-12-08 |
| ACN-5 | Accenture Song | https://www.accenture.com/us-en/services/customer-service → redirected to https://www.accenture.com/en/services/customer-service | retrieved | 2026-12-08 |
| ACN-6 | Accenture | https://www.accenture.com/us-en/about/reinvention-services → redirected to https://www.accenture.com/en/about/reinvention-services | retrieved | 2026-12-08 |
| AMEC-1 | AMEC | https://amecorg.com/barcelona-principles/ → redirected to https://amecorg.com/the-barcelona-principles/ | retrieved | 2026-12-08 |
| BAIN-1 | Bain | https://www.bain.com/consulting-services/customer-strategy-and-marketing/ | retrieved | 2026-12-08 |
| BAIN-2 | Bain | https://www.bain.com/consulting-services/customer-experience/ | not retrieved (HTTP 404) | 2026-12-08 |
| BAIN-3 | Bain | https://www.bain.com/consulting-services/customer-experience/ | not retrieved (HTTP 404) | 2026-12-08 |
| BCG-1 | BCG | https://www.bcg.com/capabilities/marketing-sales/overview | retrieved | 2026-12-08 |
| BCG-2 | BCG | https://www.bcg.com/capabilities/pricing-revenue-management/overview | retrieved | 2026-12-08 |
| BCG-3 | BCG | https://www.bcg.com/capabilities/customer-insights/overview | retrieved | 2026-12-08 |
| BLUE-1 | BlueFocus | https://www.bluefocus.com/en/ | not retrieved (HTTP 404) | 2026-12-08 |
| CAP-1 | Capgemini | https://www.capgemini.com/services/customer-first/ | retrieved | 2026-12-08 |
| CHE-1 | Cheil | https://www.cheil.com/hq/ → redirected to https://www.cheil.com/kr | retrieved | 2026-12-08 |
| CHE-2 | Cheil | https://www.cheil.com/kr/service/ | retrieved | 2026-12-08 |
| CHE-3 | Cheil | https://www.cheil.com/kr/about/ | retrieved | 2026-12-08 |
| DD-1 | Deloitte Digital | https://www.deloittedigital.com/us/en.html | retrieved | 2026-12-08 |
| DD-2 | Deloitte Digital | https://www.deloittedigital.com/us/en/services.html | not retrieved (HTTP 404) | 2026-12-08 |
| DD-3 | Deloitte Digital | https://www.deloittedigital.com/us/en/capabilities/customer-commercial-strategy.html | retrieved | 2026-12-08 |
| DD-4 | Deloitte Digital | https://www.deloittedigital.com/us/en/what-we-do/advertising.html | retrieved | 2026-12-08 |
| DD-5 | Deloitte Digital | https://www.deloittedigital.com/us/en/what-we-do/marketing.html | retrieved | 2026-12-08 |
| DD-6 | Deloitte Digital | https://www.deloittedigital.com/us/en/what-we-do/digital-commerce.html | retrieved | 2026-12-08 |
| DD-7 | Deloitte Digital | https://www.deloittedigital.com/us/en/what-we-do/sales.html | retrieved | 2026-12-08 |
| DD-8 | Deloitte Digital | https://www.deloittedigital.com/us/en/what-we-do/service.html | retrieved | 2026-12-08 |
| DD-9 | Deloitte Digital | https://www.deloittedigital.com/us/en/what-we-do/digital-product.html | retrieved | 2026-12-08 |
| DD-10 | Deloitte Digital | https://www.deloittedigital.com/us/en/about.html | retrieved | 2026-12-08 |
| DD-11 | Deloitte Digital | https://www.deloittedigital.com/us/en/careers.html | retrieved | 2026-12-08 |
| DEN-1 | Dentsu | https://www.dentsu.com/what-we-do | not retrieved (HTTP 404) | 2026-12-08 |
| DEN-2 | Dentsu | https://www.group.dentsu.com/en/about-us/ | retrieved | 2026-12-08 |
| DEN-3 | Dentsu | https://www.group.dentsu.com/en/group/ | retrieved | 2026-12-08 |
| DEN-4 | Dentsu | https://www.dentsu.com/?global=true | retrieved | 2026-12-08 |
| DEN-5 | Dentsu | https://www.dentsu.com/us/en/what-we-do | not retrieved (HTTP 404) | 2026-12-08 |
| DEN-6 | Dentsu | https://www.dentsu.com/us/en | retrieved | 2026-12-08 |
| EDL-1 | Edelman | https://www.edelman.com/expertise | not retrieved (HTTP 403) | 2026-12-08 |
| EDL-2 | Edelman | https://www.edelman.com/about-us | not retrieved (HTTP 403) | 2026-12-08 |
| EDL-3 | Edelman | https://www.edelman.co.uk/expertise | not retrieved (HTTP 403) | 2026-12-08 |
| ESO-1 | ESOMAR | https://esomar.org/code-and-guidelines/icc-esomar-code → redirected to https://esomar.org/representation/icc-esomar-code-of-conduct#introduction | retrieved | 2026-12-08 |
| EY-1 | EY | https://www.ey.com/en_gl/services/consulting/customer-growth | not retrieved (HTTP 404) | 2026-12-08 |
| EY-2 | EY | https://www.ey.com/en_gl/services/customer | not retrieved (HTTP 404) | 2026-12-08 |
| EY-3 | EY | https://www.ey.com/en_us/services/consulting/commercial-excellence-services | retrieved | 2026-12-08 |
| EY-4 | EY | https://www.ey.com/en_ie/services/consulting/customer-and-growth | retrieved | 2026-12-08 |
| EY-5 | EY | https://www.ey.com/en_in/insights/customer/customer-and-growth-services | retrieved | 2026-12-08 |
| EY-6 | EY | https://www.ey.com/en_gl/services/consulting | retrieved | 2026-12-08 |
| FROG-1 | Capgemini frog | https://www.frog.co/ | retrieved | 2026-12-08 |
| FROG-2 | Capgemini frog | https://www.frog.co/services | retrieved | 2026-12-08 |
| FTC-1 | FTC | https://www.ftc.gov/business-guidance/resources/ftcs-endorsement-guides-what-people-are-asking | retrieved | 2026-12-08 |
| GLO-1 | Globant | https://www.globant.com/studios | not retrieved (page returned no usable content) | 2026-12-08 |
| GLO-2 | Globant | https://www.globant.com/sitemap.xml | not retrieved (page returned no usable content) | 2026-12-08 |
| HAK-1 | Hakuhodo DY | https://www.hakuhodody-holdings.co.jp/english/group/ | retrieved | 2026-12-08 |
| HAK-2 | Hakuhodo | https://www.hakuhodo-global.com/ | retrieved | 2026-12-08 |
| HAK-3 | Hakuhodo DY | https://www.hakuhodody-holdings.co.jp/english/group/group_outline/ | retrieved | 2026-12-08 |
| HAK-4 | Hakuhodo DY | https://www.hakuhodody-holdings.co.jp/english/group/about/group.html | retrieved | 2026-12-08 |
| HAV-1 | Havas | https://www.havas.com/what-we-do/ | retrieved | 2026-12-08 |
| HAV-2 | Havas | https://www.havas.com/ | retrieved | 2026-12-08 |
| HCL-1 | HCLTech | https://www.hcltech.com/digital-business | not retrieved (no response) | 2026-12-08 |
| IBM-1 | IBM iX | https://www.ibm.com/consulting/ibmix | retrieved | 2026-12-08 |
| IBM-2 | IBM iX | https://www.ibm.com/consulting/customer-experience | retrieved | 2026-12-08 |
| ICC-1 | ICC | https://iccwbo.org/news-publications/policies-reports/icc-advertising-and-marketing-communications-code/ → redirected to https://iccwbo.org/business-solutions/the-icc-advertising-and-marketing-communications-code/ | retrieved | 2026-12-08 |
| INFY-1 | Infosys | https://www.infosys.com/services/digital-marketing.html | not retrieved (HTTP 403) | 2026-12-08 |
| INFY-2 | Infosys | https://www.infosys.com/aster.html | not retrieved (HTTP 403) | 2026-12-08 |
| INFY-3 | Infosys | https://www.wongdoody.com/ | not retrieved (HTTP 403) | 2026-12-08 |
| IPG-1 | Interpublic | https://www.interpublic.com/ → redirected to https://www.omc.com/ | retrieved | 2026-12-08 |
| IPS-1 | Ipsos | https://www.ipsos.com/en/solutions/overview | retrieved | 2026-12-08 |
| IPS-2 | Ipsos | https://www.ipsos.com/en/solutions → redirected to https://www.ipsos.com/en/inflation/how-you-can-act | not retrieved (page returned no usable content) | 2026-12-08 |
| IPS-3 | Ipsos | https://www.ipsos.com/en/about-us | retrieved | 2026-12-08 |
| ISO-1 | ISO | https://www.iso.org/standard/73671.html | not retrieved (HTTP 403) | 2026-12-08 |
| ISO-2 | ISO | https://www.iso.org/standard/77520.html | not retrieved (HTTP 403) | 2026-12-08 |
| ISO-3 | ISO | https://www.iso.org/standard/64739.html | not retrieved (HTTP 403) | 2026-12-08 |
| ISO-4 | ISO | https://www.iso.org/standard/71580.html | not retrieved (HTTP 403) | 2026-12-08 |
| KAN-1 | Kantar | https://www.kantar.com/expertise → redirected to https://www.kantar.com/404 | not retrieved (page returned no usable content) | 2026-12-08 |
| KAN-2 | Kantar | https://www.kantar.com/solutions | retrieved | 2026-12-08 |
| KAN-3 | Kantar | https://www.kantar.com/about | retrieved | 2026-12-08 |
| KPMG-1 | KPMG | https://kpmg.com/xx/en/what-we-do/services/advisory/consulting/customer-advisory.html | not retrieved (HTTP 404) | 2026-12-08 |
| KPMG-2 | KPMG | https://kpmg.com/us/en/capabilities-services/advisory-services/customer-advisory.html | retrieved | 2026-12-08 |
| MCK-1 | McKinsey | https://www.mckinsey.com/capabilities/growth-marketing-and-sales/how-we-help-clients | not retrieved (no response) | 2026-12-08 |
| MCK-2 | McKinsey | https://www.mckinsey.com/capabilities/growth-marketing-and-sales/our-insights | not retrieved (no response) | 2026-12-08 |
| NTT-1 | NTT DATA | https://www.nttdata.com/global/en/services/customer-experience | not retrieved (HTTP 404) | 2026-12-08 |
| NTT-2 | NTT DATA | https://www.nttdata.com/global/en/services/cx-digital-products | retrieved | 2026-12-08 |
| OMC-1 | Omnicom | https://www.omnicomgroup.com/our-capabilities/ | not retrieved (HTTP 404) | 2026-12-08 |
| OMC-2 | Omnicom | https://www.omnicomgroup.com/about/ → redirected to https://www.omc.com/about/ | retrieved | 2026-12-08 |
| OMC-3 | Omnicom | https://www.omc.com/capabilities/capability-advertising/ | retrieved | 2026-12-08 |
| OMC-4 | Omnicom | https://www.omc.com/capabilities/capability-precision-marketing/ | retrieved | 2026-12-08 |
| OMC-5 | Omnicom | https://www.omc.com/capabilities/capability-public-relations/ | retrieved | 2026-12-08 |
| OMC-6 | Omnicom | https://www.omc.com/capabilities/capability-commerce/ | retrieved | 2026-12-08 |
| OMC-7 | Omnicom | https://www.omc.com/capabilities/capability-media/ | retrieved | 2026-12-08 |
| OMC-8 | Omnicom | https://www.omc.com/capabilities/capability-branding/ | retrieved | 2026-12-08 |
| OMC-9 | Omnicom | https://www.omc.com/capabilities/capability-experiential/ | retrieved | 2026-12-08 |
| OMC-10 | Omnicom | https://www.omc.com/capabilities/capability-production/ | retrieved | 2026-12-08 |
| OMC-11 | Omnicom | https://www.omc.com/news/ | retrieved | 2026-12-08 |
| PG-1 | Publicis Groupe | https://www.publicisgroupe.com/en/the-groupe/about-publicis-groupe | retrieved | 2026-12-08 |
| PG-2 | Publicis Groupe | https://www.publicisgroupe.com/en/services | not retrieved (HTTP 404) | 2026-12-08 |
| PRSA-1 | PRSA | https://www.prsa.org/about/ethics/prsa-code-of-ethics → redirected to https://www.prsa.org/professional-development/prsa-resources/ethics#code | retrieved | 2026-12-08 |
| PS-1 | Publicis Sapient | https://www.publicissapient.com/solutions → redirected to https://www.publicissapient.com/platforms | retrieved | 2026-12-08 |
| PS-2 | Publicis Sapient | https://www.publicissapient.com/company/capabilities | retrieved | 2026-12-08 |
| PS-3 | Publicis Sapient | https://www.publicissapient.com/solutions/customer-engagements | retrieved | 2026-12-08 |
| PS-4 | Publicis Sapient | https://www.publicissapient.com/solutions/commerce | retrieved | 2026-12-08 |
| PS-5 | Publicis Sapient | https://www.publicissapient.com/solutions/experience-transformation | retrieved | 2026-12-08 |
| PS-6 | Publicis Sapient | https://www.publicissapient.com/company/capabilities/experience | retrieved | 2026-12-08 |
| PWC-1 | PwC | https://www.pwc.com/us/en/services/consulting/front-office-transformation.html | not retrieved (HTTP 403) | 2026-12-08 |
| PWC-2 | PwC | https://www.pwc.com/gx/en/services/consulting/customer-transformation.html | not retrieved (HTTP 403) | 2026-12-08 |
| PWC-4 | PwC | https://www.pwc.co.uk/services/consulting/customer.html | not retrieved (HTTP 403) | 2026-12-08 |
| PWC-5 | PwC | https://www.strategyand.pwc.com/gx/en/functions/customer-strategy.html | not retrieved (HTTP 403) | 2026-12-08 |
| TCS-1 | TCS | https://www.tcs.com/what-we-do/services/tcs-interactive | not retrieved (HTTP 403) | 2026-12-08 |
| TCS-2 | TCS | https://www.tcs.com/what-we-do/services/tcs-interactive/marketing-transformation | not retrieved (HTTP 403) | 2026-12-08 |
| TM-1 | Tech Mahindra | https://www.techmahindra.com/services/experience-design-services/ | not retrieved (page returned no usable content) | 2026-12-08 |
| TM-2 | Tech Mahindra | https://www.techmahindra.com/services/ | not retrieved (page returned no usable content) | 2026-12-08 |
| WIP-1 | Wipro Designit | https://www.designit.com/ | retrieved | 2026-12-08 |
| WIP-2 | Wipro | https://www.wipro.com/designit/ | not retrieved (HTTP 404) | 2026-12-08 |
| WIP-3 | Wipro Designit | https://www.designit.com/services | retrieved | 2026-12-08 |
| WIPRO-1 | Wipro | https://www.wipro.com/consulting/ | retrieved | 2026-12-08 |
| WPP-1 | WPP | https://www.wpp.com/en/what-we-do | not retrieved (HTTP 404) | 2026-12-08 |
| WPP-2 | WPP | https://www.wpp.com/en/about | retrieved | 2026-12-08 |
| WPP-3 | WPP | https://www.wpp.com/en/about/our-company | retrieved | 2026-12-08 |
| WPP-4 | WPP | https://www.wpp.com/en/careers | retrieved | 2026-12-08 |

### 3.2 Search-engine listings (lower tier, read 2026-12-08)

The firm's own site refused the page requests above. Each row is one web search restricted to the
firm's domain; what was read is the list of result titles and URLs plus the search tool's digest.

| Id | Firm | Query (site-restricted) | Result URLs relied on | What the listing shows |
|---|---|---|---|---|
| PWC-S | PwC | customer transformation, front office, marketing, sales, service | `pwc.com/us/en/services/consulting/front-office-transformation.html` (title "Customer Transformation"); `.../commercial-excellence/marketing-sales-service.html`; `.../front-office/contact-center-modernization.html`; `pwc.co.uk/services/consulting/customer-and-service-excellence.html` | a customer-transformation practice spanning marketing, sales, commerce and service; a contact-centre modernisation page |
| MCK-S | McKinsey | Growth, Marketing & Sales, how we help clients | `mckinsey.com/capabilities/growth-marketing-and-sales/how-we-help-clients` and `/about-this-practice`; `/solutions/mckinsey-sciences-for-growth` | a practice named Growth, Marketing & Sales; no sub-offering list could be read |
| EDL-S | Edelman | expertise, practices | `edelman.com/expertise`; `/expertise/corporate-reputation`; `/expertise/public-government-affairs`; `/expertise/crisis-risk`; `/expertise/litigation-legal-affairs` | expertise pages for brand, corporate reputation, crisis and risk, public and government affairs, litigation and legal affairs |
| INFY-S | Infosys | Infosys Aster, marketing services | `infosys.com/aster.html`; `/aster/strategy.html`; `/aster/marketing-operations.html`; `/aster/martech.html`; `/aster/performance-marketing.html`; `/aster/digital-commerce.html`; `/aster/brand-services.html` | a marketing suite named Infosys Aster with pages for strategy, brand services, martech, performance marketing, marketing operations, digital commerce and digital experiences |
| TCS-S | TCS | TCS Interactive, services | `tcs.com/what-we-do/services/tcs-interactive`; `/what-we-do/services/consulting/customer-experience` | a unit named TCS Interactive; a CX transformation brief naming "CX Strategy and Design" and "Marketing Transformation" |
| EY-S | EY | customer and growth consulting | used only to locate EY-3, EY-4 and EY-5, which were then retrieved directly | none taken from the listing |

### 3.3 Coverage

| Group | Firms |
|---|---|
| Read first-hand (21) | Accenture (Song), Deloitte Digital, EY, KPMG, IBM (iX), Capgemini and frog, Publicis Sapient, Publicis Groupe, WPP, Omnicom (which now also answers at Interpublic's address, §3.4), Dentsu, Havas, BCG, Bain, Kantar, Ipsos, Wipro and Designit, Hakuhodo DY Holdings, Cheil Worldwide, NTT DATA, and Interpublic through its redirect |
| Search listing only (5) | PwC, McKinsey, Edelman, Infosys, TCS |
| Attempted, nothing usable (3) | Globant, Tech Mahindra, HCLTech |
| Outside the United States and the European Union | Dentsu and Hakuhodo DY (Japan), Cheil (South Korea), NTT DATA (Japan), Wipro and Designit, Infosys and TCS (India), WPP and Kantar (United Kingdom) |

The slice named 20 firms; 16 of them were read first-hand, Interpublic resolved to Omnicom, and
PwC, McKinsey and Edelman are listing-only. Infosys, TCS, Wipro, Hakuhodo DY, Cheil and NTT DATA
were added to meet the brief's worldwide rule.

### 3.4 What the pages say about names and structure

Recorded because several names in the slice definition are older than the pages.

| Firm | What the retrieved page states | Source |
|---|---|---|
| Interpublic (IPG) | `https://www.interpublic.com/` redirects to `https://www.omc.com/`. Omnicom's news page describes itself as carrying updates "on IPG merger". Omnicom's capability pages list leaders of FleishmanHillard and Golin Ketchum under Public Relations, of Momentum and Octagon under Experiential, and of FutureBrand under Branding. This document therefore treats Interpublic as part of Omnicom; the date and terms of the transaction were not read. | IPG-1, OMC-5, OMC-8, OMC-9, OMC-11 |
| Omnicom | "The world's leading marketing and sales company". Ten "Connected Capabilities": media, commerce, consulting, precision marketing, advertising, production, health, public relations, branding, experiential. A platform named Omni. | IPG-1, OMC-2 |
| Accenture Song | Song is one of the "Reinvention Partners" inside Accenture's "Reinvention Services". Its page lists five connected services: Design & Digital Products, Marketing, Sales, Commerce, Service. | ACN-1, ACN-6 |
| Deloitte Digital | Six "what we do" areas (Advertising, Marketing, Digital Commerce, Sales, Service, Digital Product) plus Customer Strategy; the three area pages read for it (Advertising, Sales, Digital Product) repeat four building blocks: Customer & Commercial Strategy, Creative & Experience Design, Technology & Operations, Customer Data & Analytics. 47 studios. | DD-1, DD-3, DD-4, DD-7, DD-9 |
| EY | The global consulting page lists "Customer & Growth by EY Studio+". Country pages name Marketing, Sales and Service Transformation, Product and Service Innovation, Customer Experience, and "commercial excellence services". | EY-3, EY-4, EY-5, EY-6 |
| KPMG | "Customer Advisory": "Modernize and connect marketing, sales, and service". Four action areas: customer operations, customer technology, customer insight, innovation at scale. | KPMG-2 |
| IBM iX | "your global experience design partner within IBM Consulting". Capabilities: customer experience transformation, employee experience transformation, product engineering and service design; related services for commerce, marketing, sales and customer service transformation. | IBM-1, IBM-2 |
| frog | Page title: "frog, part of Capgemini Invent". Services grouped as Business, Brand, Experience, Activation, Enablement. Capgemini's own customer-first page uses four stages: imagine, build and scale, accelerate, run. | FROG-2, CAP-1 |
| Publicis Groupe | "4 Solutions Hubs": Publicis Communications, Publicis Media, Publicis Sapient, Publicis Health. A "Global Client Leader" is the single point of access. 114,000 employees and 14,547 million euro 2025 net revenue are the figures on the page. | PG-1 |
| Publicis Sapient | Capabilities: Strategy, Product, Experience, Engineering, Data & AI. Solutions include Customer Engagement, Digital Commerce and Experience Transformation. | PS-1, PS-2, PS-3 |
| WPP | Four operating units: WPP Media, WPP Creative, WPP Enterprise Solutions, WPP Production, connected by a platform named WPP Open. | WPP-2, WPP-3, WPP-4 |
| Dentsu | "approximately 140 companies in Japan and approximately 540 companies outside of Japan"; about 67,000 employees; services integrated "across Media, CXM and Creative"; leadership brands Dentsu Creative, Tag, Carat, iProspect, dentsu X and Merkle. | DEN-2, DEN-3, DEN-6 |
| Havas | Nine areas: Business Consultancy & Transformation; Brand Consultancy & Design; Creative; Media; Health & Wellness; Customer Experience; PR, Public Affairs and Corporate Communications; Brand Partnership, Sponsorship & Events; Production & Content at Scale. | HAV-1 |
| Kantar | Three groups: Signal Intelligence, Decision Intelligence, Strategic Intelligence. | KAN-2 |
| Ipsos | Solutions grouped by audience: Consumers & Brands; Citizens; Customers & Employees; Doctors & Patients; plus Capabilities. | IPS-1 |
| Hakuhodo DY | 457 subsidiaries and affiliates, 28,921 employees, more than 30 countries and regions (as of March 2026, as stated on the page). | HAK-3 |
| Cheil | Five capabilities: Strategy & Branding; Content & Production; Experience & Operations; Data & Analytics; Tech & System Implement. The capability page is in Korean; its sub-areas are rendered in English by this document's author. | CHE-1, CHE-2 |
| NTT DATA | "CX and Digital Products": CX Strategy; XD and Digital Products; Marketing and Commerce; Customer Experience and Omnichannel. | NTT-2 |
| Wipro and Designit | Designit lists Innovation & futures; Brand & marketing; Experience & loyalty; Sustainability by design. Wipro Consulting lists "Sales & Marketing Consulting". | WIP-3, WIPRO-1 |
| BCG | Marketing and Sales services: Digital Sales, E-Commerce, Digital Marketing, Sales Channel Strategy, Personalization, Marketing Function Excellence; related: Pricing and Revenue Management, Customer Insights. | BCG-1, BCG-2, BCG-3 |
| Bain | Sales & Marketing: Brand Strategy, Modern Marketing, Product & Portfolio Management, Pricing Optimization, Go-to-Market Strategy, Customer Experience, Sales Management, Customer Insights & Segmentation. | BAIN-1 |

### 3.5 Neutral references for structure

| Id | Body | What was read today | Use in this document |
|---|---|---|---|
| ICC-1 | International Chamber of Commerce | The page of the ICC Advertising and Marketing Communications Code. It states the Code was "Updated in 2024", that it covers "influencer marketing, AI and environmental claims" and "marketing to children and teenagers", and that it is "the benchmark for almost 50 self-regulatory codes". The Code text itself was not read. | pointer for claim classes (§7, REQ-CONS-MKT-005); no article is cited |
| ESO-1 | ESOMAR | The page title and description of the "ICC/Esomar International Code on Market, Opinion and Social Research and Data Analytics". The Code text was not read. | pointer for research conduct (REQ-CONS-MKT-033 to -035) |
| PRSA-1 | Public Relations Society of America | The ethics page: the Code "applies to PRSA members", and "Emphasis on enforcement of the Code has been eliminated". The provisions were not read in full. | pointer for communications conduct (§8) |
| AMEC-1 | International Association for the Measurement and Evaluation of Communication | The Barcelona Principles page. It presents "Barcelona Principles 2.0" material; whether a later edition is current was not established from this page. | pointer only; no principle is cited |
| FTC-1 | United States Federal Trade Commission | "FTC's Endorsement Guides: What People Are Asking". It states the Endorsement Guides "were revised in 2023"; its sections cover disclosure of material connections, social media contests, online review programs, intermediaries, affiliate marketing and employee endorsements. | dated source for the endorsement boundary in §8 (United States only) |
| ISO-1 to ISO-4 | ISO catalogue pages | not retrieved (HTTP 403). No ISO edition, title or clause is asserted here on the strength of today's retrieval. ISO 10002:2018 appears only as `ROADMAP.md` already records it (C-27, `low`). | none |

---

## 4. How these firms organise and deliver the work

### 4.1 Service-line structures

The firms group the same work in three recognisable ways (sources in §3.4):

- **By customer-facing function**: marketing, sales, commerce, service, with design or product
  alongside (Accenture Song, Deloitte Digital, EY, KPMG, IBM, NTT DATA).
- **By craft**: creative, media, production, public relations, branding, experiential, commerce,
  precision marketing (Omnicom, WPP, Havas, Dentsu, Publicis Groupe, Cheil).
- **By decision the client must take**: monitor, decide, plan (Kantar); by audience studied
  (Ipsos); by topic (Bain, BCG).

The thirteen departments of §6 follow the slice definition, which mixes the first two. §6.1 says
where they differ from any single firm's structure.

### 4.2 Roles and seniority that the pages publish

| Statement on the page | Source |
|---|---|
| "strategists, researchers, designers, creatives, engineers, and industry" specialists; staff quoted with the titles analyst, Manager and Senior Manager | DD-11 |
| "VP and Senior Partner, Global Chief Design Officer" as the lead of IBM iX | IBM-1 |
| "Partner" and "Advisory Partner" as the titles of practice experts | BAIN-1 |
| a "Global Client Leader" as "one point of access and one point of accountability" | PG-1 |
| per capability: Chief Executive Officer, Chief Financial Officer, Chief Client Development Officer; per agency: Chief Executive Officer, Global President, Chief Client Officer | OMC-4, OMC-5, OMC-6, OMC-8, OMC-9 |
| "strategists, designers, innovators"; separate "technology and domain experts in customer experience" | CAP-1 |
| "Lead – Integrated Delivery Governance and Integrated Quality" | ACN-6 |
| "15K+ digital products and CX professionals", "20 studios" | NTT-2 |

Career ladders, grade names below partner, staffing ratios and day rates: **not published in
retrieved sources** for any firm.

### 4.3 Engagement steps that the pages publish

| Firm | Steps as stated | Source |
|---|---|---|
| IBM | "Set your CX strategy" (assess experience across marketing, sales, commerce and service; identify friction, data gaps and opportunities); "Design and build connected customer experiences"; "Front-office transformation and optimization" (feedback, analytics, experimentation) | IBM-2 |
| Capgemini | "Imagine the future"; "Build and scale with AI"; "Accelerate"; "Run the future" (operate customer operations) | CAP-1 |
| KPMG | "Modernize customer operations"; "Advance customer technology"; "Unlock customer insight"; "Deliver and scale innovation" ("Pilot, implement, and optimize") | KPMG-2 |
| Accenture Song | "We see. We solve. We simplify. We scale."; for service: "Design, implement and run a service function" | ACN-1, ACN-5 |
| Deloitte Digital | the four building blocks of §3.4, in the order strategy, design, technology and operations, data and analytics | DD-4 |
| Publicis Sapient | "a Four-Week AI Strategy and Build Sprint" | PS-2 |
| Designit | "At every stage of the project—from definition to launch" a framework is used "to evaluate, reassess, and mitigate potential negative effects" | WIP-1 |

Inputs a client must supply, and the duration of any step except the Publicis Sapient sprint:
**not published in retrieved sources**.

### 4.4 Quality and risk controls that the pages publish

| Control as stated | Source |
|---|---|
| A named function for "Integrated Delivery Governance and Integrated Quality" that "strengthen[s] quality and consistency across engagements" | ACN-6 |
| "Do No Harm is our guiding principle"; a framework applied at every project stage to assess negative effects | WIP-1 |
| Being "transparent in how we measure success" and treating "clients as the owners of their data"; a platform that connects data "without data ever being shared" | WPP-2 |
| A "privacy-first" identity base "without relying on third-party cookies" | OMC-2 |
| A workflow and governance platform ensuring "a consistent application of the IBM Garage methodology" | IBM-2 |
| INTEGRITY as a stated value: "independent, objective experts delivering reliable information" | IPS-3 |
| An AI platform "fueled by uniquely robust human and synthetic data" (stated as a strength; it is recorded here because Emberdoor treats synthetic input differently, §8) | KAN-2 |
| Self-regulation of advertising under a published code, used as the benchmark for national codes | ICC-1 |

Review gates, sign-off rules, sampling standards and claim-substantiation procedures of any firm:
**not published in retrieved sources**. The controls proposed in §6 are therefore Emberdoor's own,
built on its existing gates, and are not presented as any firm's practice.

---

## 5. Inventory and verdicts

Columns: id; service line (the letter of the department in §6); the normalised offering; what the
client receives, as the cited pages state it; the firms and source ids (an asterisk marks a
search-listing source, §3.2); the verdict; the Emberdoor asset, milestone or requirement.
"none" in the firms column means no retrieved page names the offering separately.

| Id | Line | Offering | What the client receives (as stated) | Firms and source ids | Verdict | Emberdoor citation |
|---|---|---|---|---|---|---|
| O-01 | A | Customer growth strategy | strategies to grow the customer base and revenue from new and existing customers; a de-risked path to growth; sales, commercial, brand and marketing strategies combined with pricing | Deloitte Digital DD-3; Accenture ACN-6; frog FROG-2; EY EY-3; KPMG KPMG-2 | GAP | REQ-CONS-MKT-006 |
| O-02 | A | Brand strategy and positioning | a brand strategy tied to business strategy; brand positioning, differentiation and architecture | Bain BAIN-1; Kantar KAN-2; frog FROG-2; Deloitte Digital DD-3; Cheil CHE-2; Omnicom OMC-8; Havas HAV-1; Edelman EDL-S*; Infosys INFY-S* | EXISTS | `plugins/emberdoor-growth/skills/position-project`, `plugins/emberdoor-growth/agents/positioning-strategist.md` (project and person scale; a company's version is M25) |
| O-03 | A | Brand identity | brand story, visual and verbal identity | Cheil CHE-2; Havas HAV-1; Omnicom OMC-8; frog FROG-2 | GAP | REQ-CONS-MKT-008 |
| O-04 | A | Brand purpose and sustainability positioning | a defined purpose translated into experiences; sustainability consultancy on "where to play" | frog FROG-2; Kantar KAN-2; Designit WIP-3; Ipsos IPS-1 | GAP | REQ-CONS-MKT-005 (environmental claim class). M61 covers ESG standards packs, not marketing claims |
| O-05 | A | Brand valuation and return on brand investment | a measure of the impact of brand investment; brand value measurement | Deloitte Digital DD-1; Cheil CHE-2; Omnicom OMC-8 | OUT-OF-REACH | a valuation needs a proprietary benchmark database and an expert opinion; Emberdoor computes only metrics the project declares (M106) |
| O-06 | A | Go-to-market strategy | a go-to-market model across commercial functions; a B2B growth model | Bain BAIN-1; BCG BCG-1; Accenture ACN-3; EY EY-4 | EXISTS | `plugins/emberdoor-growth/skills/plan-launch`, `plugins/emberdoor-growth/skills/position-project` (launch scale); commercial policy is M24 |
| O-07 | A | Marketing operating model and function transformation | a redesigned marketing organisation: operating model, talent, processes, tools | Accenture ACN-3; BCG BCG-1; Deloitte Digital DD-5; EY EY-4; frog FROG-2; IBM IBM-1; Bain BAIN-1; TCS TCS-S* | OUT-OF-REACH | reorganising a human department is change in people, not an artefact; the analogue for agent-run functions exists in `plugins/emberdoor-business/skills/design-role-fleet` |
| O-08 | A | Customer segmentation | segments that direct where resources go | Bain BAIN-1 | GAP | REQ-CONS-MKT-007 |
| O-09 | A | Product and portfolio management (commercial) | decisions on what is offered and how | Bain BAIN-1; EY EY-4 | PLANNED | M31; M24 (REQ-K410B-010) |
| O-10 | A | Trust measurement | a trust score on four factors, with actions | Deloitte Digital DD-1 | OUT-OF-REACH | a proprietary instrument with its own benchmark; a project's own survey falls under REQ-CONS-MKT-033 and -034 |
| O-11 | B | Advertising and campaign creative | campaign concepts, storytelling, copy and design | Deloitte Digital DD-4; Omnicom OMC-3; WPP WPP-3; Havas HAV-1; Dentsu DEN-6; Cheil CHE-2; Hakuhodo DY HAK-3 | GAP | REQ-CONS-MKT-009; the claim gate for company copy is M25 (REQ-K410B-018) |
| O-12 | B | Content production at volume | film, digital and visual assets produced at volume | WPP WPP-3; Omnicom OMC-10; Havas HAV-1; Deloitte Digital DD-1; Cheil CHE-2 | OUT-OF-REACH | film, photography and studio capacity; text and code-rendered assets fall under O-11 |
| O-13 | B | Content and communication strategy | a content and communication strategy for a target audience | frog FROG-2 | EXISTS | `plugins/emberdoor-growth/skills/build-audience`, `plugins/emberdoor-growth/agents/audience-builder.md` |
| O-14 | B | Content operations and asset management | management of multi-format content; automated content operations | frog FROG-2; Deloitte Digital DD-1; IBM IBM-1 | GAP | REQ-CONS-MKT-010, REQ-CONS-MKT-011 |
| O-15 | B | B2B agency services | "a full agency experience" for B2B clients | Deloitte Digital DD-1 | GAP | REQ-CONS-MKT-009 |
| O-16 | B | Brand partnerships, sponsorship, events and experiential | partnership and sponsorship strategies; live and digital experiences; brand experience spaces | Havas HAV-1; Omnicom OMC-9; Cheil CHE-2 | OUT-OF-REACH | physical events and negotiated rights |
| O-17 | C | Social strategy | a social-first approach built on "community, content and conversion" | Deloitte Digital DD-1 | PLANNED | M26 |
| O-18 | C | Community management | campaign and community management | Infosys INFY-S*; frog FROG-2 (communities analysed) | GAP | REQ-CONS-MKT-012 |
| O-19 | C | Social content production | social content and short-form video per platform | Cheil CHE-2; Deloitte Digital DD-4 | PLANNED | M26 (REQ-K410B-020) |
| O-20 | C | Influencer and creator marketing | influencer activations; social and influencer marketing capability | Accenture ACN-3 (news heading on an acquisition); Dentsu DEN-6 (case title); frog FROG-2 | GAP | REQ-CONS-MKT-014; the disclosure flag on a sponsored row is M26 |
| O-21 | C | Social listening | insight from "social listening and analysis of influencers, communities, channel data and search"; "digital listening tools" | frog FROG-2; BCG BCG-3; Ipsos IPS-1 (a capability listed by name only) | GAP | REQ-CONS-MKT-013 |
| O-22 | C | Paid social | not published as a separate offering | none | GAP | REQ-CONS-MKT-015, REQ-CONS-MKT-016 |
| O-23 | D | Media strategy and planning | media strategy; orchestrated media ecosystems | Havas HAV-1; Omnicom OMC-7; WPP WPP-3; Dentsu DEN-6; Cheil CHE-2 | GAP | REQ-CONS-MKT-015 |
| O-24 | D | Media buying, including programmatic | "programmatic buying"; media investment placed for clients | Havas HAV-1; Omnicom OMC-7; Cheil CHE-2 | OUT-OF-REACH | committing a client's money and holding inventory access; Emberdoor prepares the plan and gates a spend change (REQ-CONS-MKT-016) |
| O-25 | D | Performance marketing | performance marketing; marketing strategies "with ROI tracking" | Havas HAV-1; Omnicom OMC-4; frog FROG-2; Infosys INFY-S* | PLANNED | M25 (REQ-K410B-015) |
| O-26 | D | Marketing effectiveness and return measurement | marketing ROI measurement; media effectiveness; media optimisation; measurement optimisation | Kantar KAN-2; BCG BCG-1; Accenture ACN-3 (news headings); EY EY-4; Ipsos IPS-1 (listed by name only) | GAP | REQ-CONS-MKT-018 |
| O-27 | D | Creative testing | tested and optimised creative | Kantar KAN-2; Ipsos IPS-1 | PLANNED | M31 (REQ-K410B-014) |
| O-28 | D | Retail and commerce media | a commerce and retail media accelerator; advertising revenue from first-party data | Omnicom OMC-6; Accenture ACN-4 | OUT-OF-REACH | requires owning a marketplace or retail audience to sell |
| O-29 | D | Identity and audience data platforms | a person-based identity platform; "2.6B+ verified global IDs" | Omnicom OMC-2; Dentsu DEN-6; Publicis Sapient PS-3 | OUT-OF-REACH | a third-party identity graph; not a thing one project builds or should hold |
| O-30 | E | Search engine optimisation | SEO strategy (listed under digital commerce) | Infosys INFY-S*; no first-hand page names it | EXISTS | `plugins/emberdoor-growth/skills/build-audience/references/site-discoverability.md`; the lint on built HTML is M25 |
| O-31 | E | Paid search | not published as a separate offering | none | GAP | REQ-CONS-MKT-017 |
| O-32 | F | Marketing technology strategy and implementation | martech transformation; customer technology; platforms for personalisation | Publicis Sapient PS-3; Deloitte Digital DD-4; KPMG KPMG-2; NTT DATA NTT-2; Omnicom OMC-4; Infosys INFY-S* | PLANNED | M25, M70, M17 |
| O-33 | F | CRM | CRM strategy and activation | EY EY-4; Omnicom OMC-4; Accenture ACN-1 | PLANNED | M24 |
| O-34 | F | Customer data platform and data hubs | a customer data platform; customer platforms and data hubs; unified customer data | Publicis Sapient PS-3; frog FROG-2; KPMG KPMG-2 | GAP | REQ-CONS-MKT-019 |
| O-35 | F | Marketing automation and activation | real-time, omnichannel customer activation; marketing cloud operation | frog FROG-2; Deloitte Digital DD-1; IBM IBM-1 | GAP | REQ-CONS-MKT-020 |
| O-36 | F | Personalisation | personalisation programmes and platforms | BCG BCG-1; Publicis Sapient PS-3; Deloitte Digital DD-1 | GAP | REQ-CONS-MKT-020 |
| O-37 | F | Customer analytics | customer data and analytics; customer insight | Deloitte Digital DD-4; KPMG KPMG-2; Accenture ACN-3; Cheil CHE-1 | EXISTS | `plugins/emberdoor-data/agents/data-analyst.md`, `plugins/emberdoor-data/skills/explore-dataset`; the metric registry is M106 |
| O-38 | F | Data monetisation | revenue from first-party data | Publicis Sapient PS-3; Accenture ACN-4 | OUT-OF-REACH | selling audience data needs an audience at a size no personal project has, and a lawful basis only a lawyer can confirm |
| O-39 | F | Experimentation | experimentation on customer engagement; A/B testing | IBM IBM-2; Infosys INFY-S* | PLANNED | M31 (REQ-K410B-014) |
| O-40 | G | Sales transformation and enablement | sales operating model, processes and enablement; sales management | Deloitte Digital DD-7; EY EY-4; IBM IBM-1; frog FROG-2; Bain BAIN-1; Wipro WIPRO-1; KPMG KPMG-2 | PLANNED | M24 |
| O-41 | G | Digital sales and channel strategy | omnichannel sales; partner channel design | BCG BCG-1 | PLANNED | M24 |
| O-42 | G | Revenue operations | a revenue operations function; revenue lifecycle management | Deloitte Digital DD-1; BCG BCG-1 | PLANNED | M24 (REQ-K410B-008) |
| O-43 | G | Sales compensation and revenue recognition support | simplified "compensation and revenue recognition" | Deloitte Digital DD-1 | PLANNED | M18 (revenue-recognition pointers), M28 (pay) |
| O-44 | G | Digital commerce strategy and platform build | commerce strategy; commerce platforms designed and built; B2B commerce | Deloitte Digital DD-6; Accenture ACN-4; Publicis Sapient PS-4; BCG BCG-1; frog FROG-2; IBM IBM-1; EY EY-4; Omnicom OMC-6; NTT DATA NTT-2 | EXISTS | building a storefront is application engineering: `plugins/emberdoor-dev/agents/` (the stack engineers), `plugins/emberdoor-dev/skills/design-api-contract` |
| O-45 | G | Commerce operations | run commerce "smarter"; merchandising | Accenture ACN-4; Infosys INFY-S* | GAP | REQ-CONS-MKT-021 |
| O-46 | G | Pricing and revenue management | pricing optimisation; pricing and margin capture | Bain BAIN-1; BCG BCG-2; Deloitte Digital DD-1; EY EY-3 | PLANNED | M24 (REQ-K410B-010), M31 |
| O-47 | G | Promotions | not published as a separate offering | none | GAP | REQ-CONS-MKT-022 |
| O-48 | G | Conversational and agent-led commerce | generative-AI customer interactions that sell; agentic commerce strategy | BCG BCG-1; Hakuhodo HAK-2 (news heading); Accenture ACN-1 (news heading) | GAP | REQ-CONS-MKT-028 for the guardrails; payment authority for an agent is declined in `ROADMAP.md` §9 |
| O-49 | H | Customer experience strategy | a CX strategy from an assessment across marketing, sales, commerce and service | IBM IBM-2; NTT DATA NTT-2; frog FROG-2; Bain BAIN-1; EY EY-5; Havas HAV-1; Capgemini CAP-1; TCS TCS-S* | GAP | REQ-CONS-MKT-023 |
| O-50 | H | Journey and omnichannel experience design | aligned digital and physical interactions; designed customer journeys | Deloitte Digital DD-3; EY EY-4; Publicis Sapient PS-5 | GAP | REQ-CONS-MKT-023 |
| O-51 | H | Service design | services designed with human-centred research | frog FROG-2; IBM IBM-1; Deloitte Digital DD-8; EY EY-4 | GAP | REQ-CONS-MKT-024 |
| O-52 | H | Customer experience measurement | CX measurement; customer experience tracking | EY EY-4; Kantar KAN-2; Ipsos IPS-1; Bain BAIN-1 | PLANNED | M27, M77 (F31); extended by REQ-CONS-MKT-025 |
| O-53 | H | Design capability building and DesignOps | an embedded studio; design capability and culture; DesignOps | frog FROG-2; EY EY-4; NTT DATA NTT-2 | OUT-OF-REACH | embedding people and training a client's staff |
| O-54 | I | Digital product strategy and innovation | new products and services envisioned, designed and launched | Deloitte Digital DD-9; EY EY-4; frog FROG-2; Accenture ACN-1; Publicis Sapient PS-2; NTT DATA NTT-2; Designit WIP-3 | EXISTS | `plugins/emberdoor-pmo/agents/requirements-analyst.md`, `plugins/emberdoor-pmo/skills/roadmap`, `plugins/emberdoor-dev/agents/solution-architect.md` |
| O-55 | I | UX and UI design | product design (UI and UX); experience design | EY EY-4; Deloitte Digital DD-9; NTT DATA NTT-2; Publicis Sapient PS-6 | EXISTS | `plugins/emberdoor-dev/agents/ux-architect.md`, `plugins/emberdoor-dev/skills/ux-review` |
| O-56 | I | Accessibility | not published as a separate offering on the pages read | none | EXISTS | `plugins/emberdoor-dev/agents/accessibility-engineer.md`, `plugins/emberdoor-dev/skills/audit-accessibility`, `plugins/emberdoor-legal/skills/accessibility-statement` |
| O-57 | I | Prototyping and proof of concept | prototypes and proofs of concept; concept to code | frog FROG-2; Deloitte Digital DD-9 | EXISTS | the stack engineers in `plugins/emberdoor-dev/agents/`; state coverage is REQ-CONS-MKT-026 |
| O-58 | I | Design systems | systematised design operations | frog FROG-2 | EXISTS | `plugins/emberdoor-dev/skills/design-tokens` |
| O-59 | I | Value proposition design | a value proposition | EY EY-4 | EXISTS | `plugins/emberdoor-growth/skills/position-project` |
| O-60 | J | Customer service strategy and transformation | a service vision, strategy and delivery; redesigned service operations | Accenture ACN-5; Deloitte Digital DD-8; EY EY-4, EY-5; IBM IBM-1; frog FROG-2; KPMG KPMG-2 | PLANNED | M27 |
| O-61 | J | Contact-centre platforms | contact-centre technology suites; cloud contact-centre solutions; contact-centre modernisation | Deloitte Digital DD-8; NTT DATA NTT-2; EY EY-4; PwC PWC-S* | OUT-OF-REACH | telephony platforms and a seated workforce; the support-ticket clock is M27 |
| O-62 | J | AI service agents and conversational AI | AI customer service agents; AI in contact centres | Deloitte Digital DD-1; Accenture ACN-1 (news heading); PwC PWC-S* | GAP | REQ-CONS-MKT-028; the building blocks exist in `plugins/emberdoor-ai/` |
| O-63 | J | Field service operations | field service technology and operations | Deloitte Digital DD-1 | OUT-OF-REACH | people and vehicles in the field |
| O-64 | J | Managed customer operations | customer operations run for the client | Capgemini CAP-1; Accenture ACN-5 | OUT-OF-REACH | a human workforce under contract |
| O-65 | K | Public relations | public relations for brands | Omnicom OMC-5; Havas HAV-1; Dentsu DEN-3 (a PR company listed by name); Edelman EDL-S* | GAP | REQ-CONS-MKT-029 |
| O-66 | K | Corporate communications and reputation | communications with stakeholders; corporate reputation | Havas HAV-1; Edelman EDL-S*; Ipsos IPS-1 (as research) | GAP | REQ-CONS-MKT-029 |
| O-67 | K | Public affairs | public affairs; policy navigation | Omnicom OMC-5; Havas HAV-1; Edelman EDL-S* | OUT-OF-REACH | relationships with officials and, in many places, registration duties that need a lawyer |
| O-68 | K | Crisis and reputation risk | issues and crisis response | Edelman EDL-S* | GAP | REQ-CONS-MKT-030 |
| O-69 | K | Litigation communications | communications around legal disputes | Edelman EDL-S* | OUT-OF-REACH | directed by counsel; privilege is a legal matter |
| O-70 | L | Loyalty and membership programme design | membership and loyalty programmes; loyalty programme development | frog FROG-2; Publicis Sapient PS-3; Designit WIP-3; Deloitte Digital DD-1; Infosys INFY-S* | GAP | REQ-CONS-MKT-032 |
| O-71 | L | Retention and customer lifetime value | loyalty and retention from customer data; end-to-end customer management | Accenture ACN-5; BCG BCG-1; EY EY-3 | PLANNED | M27 (REQ-K410B-012) |
| O-72 | M | Brand health tracking | brand health tracking; brand monitoring and guidance | Ipsos IPS-1; Kantar KAN-2; Cheil CHE-2 | OUT-OF-REACH | continuous fieldwork on a respondent panel |
| O-73 | M | Market, consumer and shopper understanding | market strategy and understanding; consumer and shopper behaviour; market and consumer analysis | Ipsos IPS-1; Kantar KAN-2; BCG BCG-3; Cheil CHE-2; Hakuhodo DY HAK-3 | EXISTS | `plugins/emberdoor-research/skills/research-domain`, `plugins/emberdoor-business/skills/grade-evidence` |
| O-74 | M | Qualitative research | qualitative research | Kantar KAN-2; Ipsos IPS-1; BCG BCG-3 | PLANNED | M31 (REQ-K410B-022) |
| O-75 | M | Surveys, panels and omnibus | panels, online communities, omnibus surveys, research services | Ipsos IPS-1; Kantar KAN-2 | GAP | REQ-CONS-MKT-033, REQ-CONS-MKT-034 for a project's own survey; a standing panel is out of reach |
| O-76 | M | Mystery shopping | mystery shopping | Ipsos IPS-1 | OUT-OF-REACH | people visiting locations |
| O-77 | M | Innovation and concept testing | innovation and product development research | Kantar KAN-2; Ipsos IPS-1 | PLANNED | M31 (REQ-K410B-014) |
| O-78 | M | Audience measurement | audience measurement; media development | Ipsos IPS-1 | OUT-OF-REACH | an industry measurement panel |
| O-79 | M | User experience research | user experience research; customer research and insights | Ipsos IPS-1; frog FROG-2 | PLANNED | M31 (REQ-K410B-022) |
| O-80 | M | Synthetic and AI-assisted research | intelligence drawn from "human and synthetic data" | Kantar KAN-2; frog FROG-1 (insight title) | GAP | REQ-CONS-MKT-034; `plugins/emberdoor-business/agents/evidence-grader.md` already bars synthetic input from an evidence list |
| O-81 | M | Public opinion and reputation research | public affairs and corporate reputation research | Ipsos IPS-1 | OUT-OF-REACH | representative sampling of a population |
| O-82 | M | Competitor intelligence | competitor positioning mapping | Cheil CHE-2 | PLANNED | M25 (REQ-K410B-021) |

**Not inventoried, with the reason.** Health and wellness communications (Havas HAV-1, Omnicom
IPG-1, Publicis Groupe PG-1) belong to the industry-verticals slice and to a regulated domain.
Employee experience (IBM IBM-1, Ipsos IPS-1) belongs to people and HR. Venture building and
innovation strategy (frog FROG-2) belong to the strategy slice.

### 5.1 What the verdicts show

- **Nothing in this slice is absent from the roadmap as a department.** `emberdoor-marketing`,
  `emberdoor-sales` and `emberdoor-support` are planned (M24 to M27), and `ROADMAP.md` already carries
  REQ-K410B-008 to -022 on those milestones. The GAP rows are artefacts and gates inside those
  departments that neither the milestones nor the K410B requirements name.
- **The out-of-reach rows are where a global firm's weight sits**: media money, production
  studios, panels, identity graphs, contact-centre seats, public affairs. A personal project does
  not need them, and Emberdoor must not pretend to hold them (§8.2).
- **Search engine optimisation and paid search are not named as offerings on any page read
  first-hand.** They exist in the slice definition and in Emberdoor's roadmap (M25), so they are
  inventoried with "none" or a listing-only source and that fact is stated.

---

## 6. Department design

### 6.1 The thirteen departments and their hosts

One department per service line of the slice. A department is a named owner, a task catalogue,
checks, gates, skills, role agents and the contracts it exchanges. A plugin can host more than
one department when the same person would open it for both (`ROADMAP.md` §3.1).

| Line | Department | Host plugin | Host status | Owner the host already names | Owner-test result |
|---|---|---|---|---|---|
| A | Brand and marketing strategy | `emberdoor-marketing` | planned, M25 | marketing manager / CMO | passes: the marketing manager owns the plan, the segments and the brand kit. `emberdoor-growth` keeps the founder's own positioning (§3.4 of the roadmap rejects a merge) |
| B | Creative and content production | `emberdoor-marketing` | planned, M25 | marketing manager / CMO | passes: briefs and copy are written for the campaigns the same owner runs |
| C | Social media | `emberdoor-marketing` | planned, M26 | marketing manager / CMO | decided by the roadmap: "the same department owns the calendar" |
| D | Performance marketing and media | `emberdoor-marketing` | planned, M25 | marketing manager / CMO | passes: the budget and the channel report have one owner |
| E | Search | `emberdoor-marketing` | planned, M25 | marketing manager / CMO | passes; M25 already requires one SEO implementation shared with `emberdoor-growth` |
| F | Marketing technology and data | `emberdoor-marketing` | planned, M25 and M70 | marketing manager / CMO | passes for the tracking plan and message register; the CRM connector stays in `emberdoor-sales` (M24) |
| G | Sales and commerce | `emberdoor-sales` | planned, M24 | head of sales / RevOps | passes for pipeline, pricing and promotions; weak for a storefront catalogue, whose owner in a larger company is an e-commerce manager (Q-MKT-05) |
| H | Customer experience and service design | `emberdoor-pmo` | shipped | PMO / product manager | passes: the roadmap gives `emberdoor-pmo` "the product ↔ department links", and a journey map is the artefact that names, stage by stage, which department owns each touchpoint. It fails for `emberdoor-dev`, whose owner does not own billing or support touchpoints (Q-MKT-04) |
| I | Product and UX/UI design | `emberdoor-dev` | shipped | application engineer | passes: `ux-architect`, `accessibility-engineer`, `design-tokens` already serve the person who builds the interface |
| J | Customer service operations | `emberdoor-support` | planned, M27 | head of support / customer success | decided by the roadmap (D4) |
| K | Communications and public relations | `emberdoor-marketing` | planned, M25 | marketing manager / CMO | passes at solo and SME scale, where one person issues the announcement and runs the campaign. It fails at enterprise scale, where corporate communications is a separate owner (Q-MKT-06) |
| L | Loyalty and retention | `emberdoor-support` | planned, M27 | head of support / customer success | passes: M27 already holds customer health and retention signals (REQ-K410B-012); programme terms hand off to marketing, legal and accounting |
| M | Market research and insight | `emberdoor-research` | shipped | research / discovery | passes: `domain-researcher` and `evidence-verifier` already own source discipline; `emberdoor-business:evidence-grader` grades the output |

**New plugins needed by this slice: none beyond the three the roadmap already plans**
(`emberdoor-marketing`, `emberdoor-sales`, `emberdoor-support`). Each is scaffolded through
`.foundry/runbooks/author-new-plugin.md`: manifest and marketplace entry first, a kernel
dependency pinned to the kernel's current minor, disjoint write perimeters per lot, tracked files
only, counts and both documentation languages updated last, the six-command gate list at the end.

**Alternatives considered.**

| Alternative | Rejected because |
|---|---|
| An `emberdoor-experience` plugin for department H | no owner exists at personal or SME scale who is not already the product owner; two artefacts (journey map, service blueprint) do not earn a plugin. Reopened by Q-MKT-04 if an enterprise user appears |
| An `emberdoor-communications` plugin for department K | same reasoning; crisis communication is bound to the incident record that `emberdoor-quality` already owns (§9, scenario 3) |
| An `emberdoor-design` plugin splitting UX out of `emberdoor-dev` | the roadmap already rejected splitting `emberdoor-dev` (§3.4, risk R13); this slice adds one check to it |
| Folding company marketing into `emberdoor-growth` | rejected by the roadmap (§3.4); kept |
| One department file per firm structure (media, creative, production, PR as at Omnicom or WPP) | production, media buying and public affairs are out of reach (§5), so those departments would hold no check |

**Size risk.** `emberdoor-marketing` hosts seven of the thirteen departments. That is the same risk
the roadmap records for `emberdoor-dev` (R13). REQ-CONS-MKT-001 makes the department boundary
explicit inside the plugin so a later split is a move of files, not a redesign.

### 6.2 Role agents

Emberdoor's Phase 2 rule applies: the task catalogue, checks and fixtures come first; "the agent
comes last, and only if a catalogue task needs judgement that a check cannot give". Each agent
below names that task. Model and effort follow `AUTHORING.md` §2. No agent sets `permissionMode`,
`mcpServers` or `hooks`. An agent that writes to the blackboard omits `tools:` so the `emberdoor`
MCP tools stay reachable; a read-only agent declares `disallowedTools: Write, Edit`.

**New agents (11).**

| Agent | Line | Host | Model / effort | Tools | Use when | The task it is the only good fit for | Usage signal (REQ-CONS-MKT-002) |
|---|---|---|---|---|---|---|---|
| `marketing-planner` | A | `emberdoor-marketing` | `sonnet` / `medium` | inherits | a period marketing plan must be built from positioning, segments and a budget | reconciling objectives, segments, channels and budget into one plan in which each objective has a registered metric. `audience-builder` sizes one person's publishing cadence and `launch-strategist` plans one launch; neither allocates a budget across channels | `plan.v1` at `.emberdoor/blackboard/<wave>/marketing-planner.json`; catalogue task `plan-marketing-period` |
| `content-editor` | B | `emberdoor-marketing` | `sonnet` / `medium` | inherits | outbound copy must be drafted or revised against a brief | writing the copy itself. `positioning-strategist` states it does not write the copy, and no shipped agent has copy as its output | `review.v1` of copy against its `brief.v1`; task `draft-copy-from-brief` |
| `social-manager` | C | `emberdoor-marketing` | `sonnet` / `medium` | inherits | a calendar must be filled, or public replies drafted | drafting a public reply that cites the source it relies on, inside a channel's dated limits, for a human to confirm | `plan.v1`; tasks `plan-social-calendar`, `draft-public-replies` |
| `media-analyst` | D | `emberdoor-marketing` | `sonnet` / `medium` | inherits | a spend or performance export has arrived, or a media plan is being drafted | reading pacing and performance against the plan and proposing a reallocation with its arithmetic shown. It never changes a budget (REQ-CONS-MKT-016) | `review.v1`; tasks `review-media-pacing`, `plan-media-period` |
| `search-analyst` | E | `emberdoor-marketing` | `haiku` / `low` | `disallowedTools: Write, Edit` | the SEO lint or a search export has findings to sort | lint triage: grouping findings by page template and ranking by affected URLs. The class is "lint triage" in `AUTHORING.md` §2 | `review.v1`; task `triage-search-findings` |
| `tracking-architect` | F | `emberdoor-marketing` | `sonnet` / `medium` | inherits | a tool that holds customer data is added, or a conversion is redefined | deciding the system of record per customer field and the definition of each conversion, across tools no single engineer owns | `review.v1`; tasks `map-customer-data`, `define-conversions` |
| `revenue-analyst` | G | `emberdoor-sales` | `sonnet` / `medium` | inherits | a pipeline, catalogue or promotion export needs reading, or a price is about to change | explaining a pipeline or promotion finding in commercial terms and listing which departments a price or promotion change touches. Money models stay with `emberdoor-economics:business-case-analyst` | `review.v1`; tasks `review-pipeline-export`, `assess-price-change` |
| `journey-designer` | H | `emberdoor-pmo` | `sonnet` / `medium` | inherits | a journey map or service blueprint is created or revised | turning graded evidence into journey stages, each with an owning department and a metric, and into backstage steps with a failure path. `ux-architect` owns the flow inside the interface, not the service around it | `review.v1`; tasks `map-journey`, `blueprint-service` |
| `support-analyst` | J | `emberdoor-support` | `sonnet` / `medium` | inherits | a support-ticket export needs triage, or replies need drafting | drafting a support reply bound to a policy file and version, and naming the article that is missing. `emberdoor-oss:issue-triager` covers repository issues, not customers | `review.v1`; tasks `triage-support-queue`, `draft-support-replies` |
| `communications-officer` | K | `emberdoor-marketing` | `sonnet` / `medium` | inherits | an announcement, a statement or a holding statement must be prepared | assembling an announcement pack in which each factual sentence has a ledger row, and a holding statement that separates what is known from what is not. `emberdoor-oss:release-communicator` covers release communication (changelog, upgrade guides, advisories), not public statements | `plan.v1`; tasks `prepare-announcement`, `draft-holding-statement` |
| `survey-methodologist` | M | `emberdoor-research` | `sonnet` / `medium` | `disallowedTools: Write, Edit` | a questionnaire or an analysis plan is about to be used | reviewing question wording, population, sampling method and the analysis plan before any response exists. `data-analyst` works after the data exists; `evidence-grader` grades a finished claim | `review.v1`; tasks `review-questionnaire`, `review-analysis-plan` |

**Existing agents the departments reuse (21).** `positioning-strategist`, `launch-strategist`,
`audience-builder` (growth; A, B, C, K); `evidence-grader`, `decision-steward` (business; A, M);
`ux-architect`, `accessibility-engineer`, `frontend-performance-engineer`, `integration-architect`
(dev; H, I, F); `data-analyst` (data; D, F, L, M); `business-case-analyst` (economics; G, L);
`privacy-engineer` (legal; C, F, K, M); `requirements-analyst` (pmo; H); `domain-researcher`,
`evidence-verifier` (research; M); `agent-architect`, `prompt-engineer`, `rag-engineer`,
`llm-evaluator` (ai; J); `release-communicator` (oss; K); `sre-planner` (quality; K).

**Departments with no new agent.** I (product and UX/UI) and L (loyalty and retention). Their
catalogue tasks are covered by checks and by the existing agents above; adding a role would add a
file with no task of its own, which is the failure the 2026-10-29 fleet audit measured (§10).

### 6.3 Skills

Twenty-eight new skills. Each returns the named artefact; blackboard artefacts go to
`.emberdoor/blackboard/<wave>/<agent>.json`. File locations are defaults of the configuration keys
in §6.7.

| Line | Invocation | Returns |
|---|---|---|
| A | `/emberdoor-marketing:plan-marketing [--horizon <N>w] [--budget <amount> <currency>]` | `docs/marketing/plan.json` + `plan.v1` |
| A | `/emberdoor-marketing:define-segments [--from <export>]` | `docs/marketing/segments.json` + `review.v1` |
| A | `/emberdoor-marketing:brand-kit [--check]` | `docs/marketing/brand-kit.json` + `check-result.v1` |
| B | `/emberdoor-marketing:write-brief [--for copy\|media\|research\|announcement]` | `brief.v1` |
| B | `/emberdoor-marketing:draft-copy <brief-file>` | the copy file, its claim ledger, `review.v1` |
| B | `/emberdoor-marketing:check-assets [<dir>]` | `check-result.v1` (rights and provenance) |
| C | `/emberdoor-marketing:plan-social [--weeks <N>]` | `content-calendar.csv` + `plan.v1` |
| C | `/emberdoor-marketing:draft-replies --export <file>` | reply drafts with source references + `review.v1` |
| C | `/emberdoor-marketing:listen-social --export <file>` | `review.v1` holding counts only |
| D | `/emberdoor-marketing:plan-media [--period <YYYY-MM>]` | `docs/marketing/media-plan.csv` + `plan.v1` |
| D | `/emberdoor-marketing:review-media --export <file>` | `check-result.v1` (pacing) + `review.v1` |
| E | `/emberdoor-marketing:audit-search [--site <dir>] [--paid-export <file>]` | `check-result.v1` + `review.v1` |
| F | `/emberdoor-marketing:map-customer-data` | `docs/marketing/customer-data-map.json` + `review.v1` |
| F | `/emberdoor-marketing:register-lifecycle` | `docs/marketing/lifecycle-messages.json` + `check-result.v1` |
| G | `/emberdoor-sales:check-catalogue --export <file>` | `check-result.v1` |
| G | `/emberdoor-sales:plan-promotion` | `docs/sales/promotions.json` + `change-impact.v1` |
| H | `/emberdoor-pmo:map-journey [--segment <segment-id>]` | `docs/experience/journey.json` + `review.v1` |
| H | `/emberdoor-pmo:blueprint-service <stage-id>` | `docs/experience/blueprint.json` + `requirement.v1` |
| I | `/emberdoor-dev:check-ui-states [--flow <file>]` | `check-result.v1` |
| J | `/emberdoor-support:triage-queue --export <file>` | `review.v1` |
| J | `/emberdoor-support:audit-knowledge-base` | `check-result.v1` + `review.v1` |
| J | `/emberdoor-support:design-assistant` | `docs/support/assistant.json` + `plan.v1` |
| K | `/emberdoor-marketing:prepare-announcement <brief-file>` | `docs/comms/<slug>/` + `plan.v1` |
| K | `/emberdoor-marketing:draft-holding-statement --incident <id>` | the statement file + `review.v1` |
| K | `/emberdoor-marketing:check-contacts <file>` | `check-result.v1` |
| L | `/emberdoor-support:check-loyalty-terms` | `check-result.v1` + `change-impact.v1` |
| M | `/emberdoor-research:design-survey` | `brief.v1` + `docs/research/surveys/<slug>/questionnaire.json` + `review.v1` |
| M | `/emberdoor-research:report-survey --responses <file>` | the report file + `review.v1` |

**Shipped skills the departments reuse.** `/emberdoor-growth:position-project`,
`/emberdoor-growth:plan-launch`, `/emberdoor-growth:build-audience` (A, B, C, K);
`/emberdoor-business:grade-evidence`, `/emberdoor-business:review-decisions` (A, M);
`/emberdoor-dev:ux-review`, `/emberdoor-dev:design-tokens`, `/emberdoor-dev:audit-accessibility` (I);
`/emberdoor-legal:privacy-review`, `/emberdoor-legal:accessibility-statement` (F, I, M);
`/emberdoor-data:explore-dataset` (D, L, M); `/emberdoor-research:research-domain` (M);
`/emberdoor-ai:build-eval-suite`, `/emberdoor-ai:harden-prompt`, `/emberdoor-ai:build-rag-pipeline` (J);
`/emberdoor-economics:business-plan`, `/emberdoor-economics:budget-tracking` (D, G, L);
`/emberdoor-quality:postmortem` (K); `/emberdoor-pmo:write-requirements` (H).

**Planned skills and checks this slice relies on and does not re-raise.** M24: pipeline export
checks, quote to invoice intent, REQ-K410B-008 to -011. M25: UTM checks, SEO lint, consent basis
per segment, REQ-K410B-015 to -019 and -021. M26: calendar checks, REQ-K410B-020. M27: SLA
calculator, policy-statement provenance, CSAT from raw responses, REQ-K410B-012 and -013. M31:
REQ-K410B-014 and -022. M106: organisation profile and metric registry.

### 6.4 Hooks, gates and checks that enforce the quality bar

Emberdoor's order is check first, then contract or gate, then agent. A **hook** is registered on a
Claude Code event. A **check** is a script that exits 0 (pass), 1 (finding) or 2 (could not
measure) through the kernel check runner (`plugins/emberdoor-core/lib/checks.mjs`).

| Id | Kind | What is verified mechanically | Status |
|---|---|---|---|
| H-1 | hook, `PreToolUse` on `mcp__.*` | a connector call in an outward or irreversible class asks for confirmation and leaves a ledger row | shipped: `plugins/emberdoor-core/hooks/connector-gate.mjs`, `plugins/emberdoor-business/hooks/action-ledger.mjs`; classes extended by REQ-CONS-MKT-004 and -016 |
| H-2 | hook, `PreToolUse` on `Write\|Edit` | outbound copy carrying an unsupported claim pattern raises `ask` | shipped for growth paths: `plugins/emberdoor-growth/hooks/guard-claims.mjs`; company paths planned in M25 (REQ-K410B-018); claim classes added by REQ-CONS-MKT-005 |
| H-3 | hook, `PreToolUse` on `Write\|Edit` | a new copy file under a configured copy path names an existing `brief.v1` | new: REQ-CONS-MKT-009 |
| C-1 | check | each department has a catalogue; each agent cites a catalogue task | new: REQ-CONS-MKT-001 |
| C-2 | check | each agent has a usage signal and a counted usage record | new: REQ-CONS-MKT-002 |
| C-3 | check | marketing plan: each objective has a metric id, baseline, target and date; channel budgets sum to the plan budget | new: REQ-CONS-MKT-006 |
| C-4 | check | each segment has a rule, a size source and an evidence grade | new: REQ-CONS-MKT-007 |
| C-5 | check | brand kit files exist and each has a rights row | new: REQ-CONS-MKT-008, -011 |
| C-6 | check | content inventory rows carry provenance and a review date | new: REQ-CONS-MKT-010 |
| C-7 | check | calendar rows complete, no collision, sponsored rows flagged, limits from dated data | planned: M26 |
| C-8 | check | a sponsored or partner row resolves to a partnership record | new: REQ-CONS-MKT-014 |
| C-9 | check | spend against plan per channel and period | new: REQ-CONS-MKT-015 |
| C-10 | check | campaign links tagged; consent basis per segment | planned: M25 |
| C-11 | check | paid-search export rows: destination resolves, tags present, spend inside plan | new: REQ-CONS-MKT-017 |
| C-12 | check | a reported conversion is defined in the register with model and window | new: REQ-CONS-MKT-018 |
| C-13 | check | each customer field has a system of record and a deletion path | new: REQ-CONS-MKT-019 |
| C-14 | check | each automated message has a segment, a consent basis, a stop mechanism and an owner | new: REQ-CONS-MKT-020 |
| C-15 | check | pipeline export rules; price book version; deal within policy | planned: M24 |
| C-16 | check | catalogue export price equals the price-book price | new: REQ-CONS-MKT-021 |
| C-17 | check | promotions: dated, with terms, no stacking below the floor | new: REQ-CONS-MKT-022 |
| C-18 | check | journey stages: owner department, metric, graded evidence | new: REQ-CONS-MKT-023 |
| C-19 | check | blueprint steps: backstage owner, failure path, support reference | new: REQ-CONS-MKT-024 |
| C-20 | check | experience metrics report n, window and response rate | new: REQ-CONS-MKT-025; CSAT base planned in M27 |
| C-21 | check | each screen of a declared flow has its states implemented | new: REQ-CONS-MKT-026 |
| C-22 | check | SLA clock; macro policy provenance | planned: M27 |
| C-23 | check | knowledge-base articles: owner, review date, policy reference; uncovered ticket categories listed | new: REQ-CONS-MKT-027 |
| C-24 | check | assistant: policy-bound answer classes, escalation path, eval run before `live` | new: REQ-CONS-MKT-028 |
| C-25 | check | announcement: ledger row per factual sentence, named approver, embargo respected | new: REQ-CONS-MKT-029 |
| C-26 | check | holding statement cites an incident record and asserts no cause without a postmortem | new: REQ-CONS-MKT-030 |
| C-27 | check | each contact has a source and a recorded basis | new: REQ-CONS-MKT-031 |
| C-28 | check | loyalty rule changes carry a change-impact manifest | new: REQ-CONS-MKT-032 |
| C-29 | check | questionnaire and research brief complete | new: REQ-CONS-MKT-033 |
| C-30 | check | survey report: n and base per percentage, small bases suppressed, synthetic rows excluded | new: REQ-CONS-MKT-034 |
| C-31 | check | respondent data location, consent and deletion date | new: REQ-CONS-MKT-035 |

Totals by command are in §12: 3 hooks (2 shipped or planned, 1 new) and 31 checks (4 planned
rows, 27 new).

### 6.5 Contracts

| Contract | Status | Emitted by | Consumed by |
|---|---|---|---|
| `plan.v1` | shipped | `marketing-planner`, `social-manager`, `communications-officer`, skills `plan-media`, `design-assistant` | `emberdoor-pmo:backlog-manager`, `emberdoor-business:decision-steward` |
| `review.v1`, `finding.v1` | shipped | every analyst and reviewer agent of §6.2 | the requesting department; `emberdoor-pmo:risk-manager` for findings marked as risks |
| `requirement.v1` | shipped | `journey-designer` through `blueprint-service` | `emberdoor-pmo:requirements-analyst`, the engineers of `emberdoor-dev` |
| `adr.v1` | shipped | `positioning-strategist` (existing) | departments A, B and K read the positioning decision |
| `check-result.v1` | shipped | every check of §6.4 | `emberdoor doctor`, the orchestrator, the publish and price paths |
| `handoff.v2` | shipped | any department | the addressed department |
| `fact.v1` | shipped | constraints and glossary terms found by any department | the memory index |
| `estimate.v1` | shipped | `emberdoor-economics` | departments D and G read it for budgets and price changes |
| `signal.v1`, `change-impact.v1` | planned, M15 | `revenue-analyst`, skills `plan-promotion`, `check-loyalty-terms` | every department a price, promotion or policy change touches |
| `brief.v1` | **new**, REQ-CONS-MKT-003 | `marketing-planner`, `survey-methodologist`, skill `write-brief` | `content-editor`, `media-analyst`, `communications-officer`, `survey-methodologist` |

One new contract is proposed. The other new artefacts (plan, segments, brand kit, calendar, media
plan, data map, message register, promotions, journey, blueprint, assistant, loyalty terms,
questionnaire) are plugin-local data files checked by tests, the pattern the roadmap uses for
`connectors.json` and for the M66 event format: a file becomes a kernel contract only when a
second plugin consumes it through the blackboard. `journey.json` is the first candidate, because
four plugins read it (Q-MKT-07).

### 6.6 How the departments communicate

**Mechanisms.** A department hands work over with `handoff.v2` on the blackboard, naming the
addressee. A change that others must act on travels as `change-impact.v1` (planned, M15), whose
"touches" list names departments. A department that notices something outside its remit raises
`signal.v1` (planned, M15) instead of acting. Nothing is passed by pasting text between agents:
the context firewall of `AUTHORING.md` §2 applies (artifact path plus a summary of at most 300
tokens).

| From | To | What crosses | Contract |
|---|---|---|---|
| growth (positioning) | A, B, K | who it is for, the claim, the non-goals | `adr.v1` |
| M Research | A Strategy | graded findings, segment evidence | `review.v1` + grades from `grade-evidence` |
| A Strategy | B, C, D, K | objective, audience, single message, mandatory inclusions, claims with evidence | `brief.v1` |
| A Strategy | economics | budget request | `plan.v1` → `estimate.v1` back |
| B Content | C, D, K | approved copy with its claim ledger; asset rights rows | files + `check-result.v1` |
| C Social | J Support | a public reply that is a support case | `handoff.v2` |
| D Media | F Martech | which conversions a report needs | `review.v1` |
| F Martech | legal (`privacy-engineer`) | customer data map; consent basis per message | `handoff.v2`, answered by `finding.v1` |
| G Sales | A, B, J, L, accounting, legal | price or promotion change | `change-impact.v1` |
| G Sales | accounting | won deal | `invoice-intent` row (M18, M24) |
| H Experience | every line | journey stage owners and metrics | `journey.json`; `requirement.v1` for gaps |
| H Experience | I Product | a stage that needs interface work | `requirement.v1` |
| I Product | J Support | error states and their messages | `review.v1` from `ux-review` |
| J Support | H, M | ticket categories with counts; CSAT | `review.v1` holding counts |
| J Support | legal | a complaint or a withdrawal request | `signal.v1` |
| K Communications | quality | request for incident facts | `handoff.v2` (`awaiting-reply`) |
| L Loyalty | accounting, legal, J | a rule change that alters what customers are owed | `change-impact.v1` |
| every line | business (`decision-steward`) | a decision with an expected result and a review date | the decision record `review-decisions` already sweeps |

### 6.7 Configuration surface

Keys live in `.emberdoor/config.json` under each plugin's namespace and are declared in the plugin's
`data/config-keys.json`, which `emberdoor doctor` type-checks
(`plugins/emberdoor-core/lib/plugin-config.mjs`). No key below has a numeric default: a default
that would have to be invented is a question in §11.

| Key | Type | Read by | Purpose |
|---|---|---|---|
| `marketing.paths.plan`, `.segments`, `.brandKit`, `.calendar`, `.mediaPlan`, `.dataMap`, `.lifecycle`, `.copy[]`, `.comms` | string, string[] | the skills and checks of lines A to F and K | where each data file lives |
| `marketing.claimGuard` | boolean | H-2 | switch for the company copy gate (the growth key is `growth.claimGuard`) |
| `marketing.claimClasses` | object | C checks of REQ-CONS-MKT-005 | which claim classes are enforced and which evidence kind each needs |
| `marketing.briefRequired` | boolean | H-3 | whether a copy file needs a brief |
| `marketing.spend.ceilings` | object keyed by channel, amount plus currency | H-1 extension, C-9 | the approved ceiling per channel and period (Q-MKT-08) |
| `marketing.spend.tolerance` | number, percent | C-9 | overspend tolerance before exit 1 (Q-MKT-08) |
| `marketing.channels` | object with `limitsFile` | C-7 | dated, sourced channel limits (REQ-K410B-020) |
| `marketing.disclosure.rulesFile` | string | C-8 | dated, sourced disclosure wording per channel and market |
| `marketing.embargo.enforce` | boolean | C-25 | whether a publish before the embargo is refused |
| `sales.paths.catalogue`, `.promotions`, `.priceBook` | string | C-16, C-17 | data file locations |
| `sales.promotions.priceFloor` | object keyed by product or `rule` | C-17 | the floor a stacked promotion may not cross (Q-MKT-09) |
| `support.paths.assistant`, `.knowledgeBase`, `.loyaltyTerms` | string | C-23, C-24, C-28 | data file locations |
| `support.assistant.maxTurnsBeforeHuman` | integer | C-24 | escalation bound (Q-MKT-10) |
| `support.assistant.policyBoundClasses` | string[] | C-24 | answer classes that must be retrieved from a policy file |
| `support.experience.minResponses` | integer | C-20 | minimum n below which a metric is "could not measure" (Q-MKT-11) |
| `research.survey.minBase` | integer | C-30 | subgroup base below which a percentage is suppressed (Q-MKT-11) |
| `research.survey.responsesOutsideRepo` | boolean | C-31 | whether raw responses must live outside the repository |
| `pmo.paths.journey`, `.blueprint` | string | C-18, C-19 | data file locations |
| `dev.ui.flowsFile` | string | C-21 | the flow inventory the state check reads |
| `fleet.usageWindowDays`, `fleet.dormantAfterDays` | integer | C-2 | the window for the usage count and the age at which a role is reported dormant (Q-MKT-03) |

### 6.8 Roll-up per department

New assets counted from §6.2 to §6.4; a check shared by two lines is counted once, under the line
that owns its data file. Two checks (C-1, C-2) and one hook (H-1) are cross-cutting and are not in
a row.

| Line | Department | Host | New agent | Existing agents reused | New skills | Hooks | Checks | Main artefact out |
|---|---|---|---|---|---|---|---|---|
| A | Brand and marketing strategy | `emberdoor-marketing` | `marketing-planner` | `positioning-strategist`, `evidence-grader`, `decision-steward` | 3 | none | C-3, C-4, C-5 | `plan.v1`, `brief.v1` |
| B | Creative and content production | `emberdoor-marketing` | `content-editor` | `positioning-strategist`, `launch-strategist` | 3 | H-2, H-3 | C-6 | copy with claim ledger, `review.v1` |
| C | Social media | `emberdoor-marketing` | `social-manager` | `audience-builder`, `privacy-engineer` | 3 | none | C-7, C-8 | `plan.v1`, reply drafts |
| D | Performance marketing and media | `emberdoor-marketing` | `media-analyst` | `data-analyst` | 2 | none | C-9 | `plan.v1`, `review.v1` |
| E | Search | `emberdoor-marketing` | `search-analyst` | `audience-builder` | 1 | none | C-10, C-11 | `review.v1` |
| F | Marketing technology and data | `emberdoor-marketing` | `tracking-architect` | `integration-architect`, `privacy-engineer`, `data-analyst` | 2 | none | C-12, C-13, C-14 | `review.v1` |
| G | Sales and commerce | `emberdoor-sales` | `revenue-analyst` | `business-case-analyst` | 2 | none | C-15, C-16, C-17 | `review.v1`, `change-impact.v1` |
| H | Customer experience and service design | `emberdoor-pmo` | `journey-designer` | `ux-architect`, `requirements-analyst` | 2 | none | C-18, C-19, C-20 | `review.v1`, `requirement.v1` |
| I | Product and UX/UI design | `emberdoor-dev` | none | `ux-architect`, `accessibility-engineer`, `frontend-performance-engineer` | 1 | none | C-21 | `review.v1` |
| J | Customer service operations | `emberdoor-support` | `support-analyst` | `agent-architect`, `prompt-engineer`, `rag-engineer`, `llm-evaluator` | 3 | none | C-22, C-23, C-24 | `review.v1`, `plan.v1` |
| K | Communications and public relations | `emberdoor-marketing` | `communications-officer` | `launch-strategist`, `release-communicator`, `sre-planner`, `privacy-engineer` | 3 | none | C-25, C-26, C-27 | `plan.v1`, `review.v1` |
| L | Loyalty and retention | `emberdoor-support` | none | `data-analyst`, `business-case-analyst`, `privacy-engineer` | 1 | none | C-28 | `change-impact.v1` |
| M | Market research and insight | `emberdoor-research` | `survey-methodologist` | `domain-researcher`, `evidence-verifier`, `evidence-grader`, `data-analyst`, `privacy-engineer` | 2 | none | C-29, C-30, C-31 | `brief.v1`, `review.v1` |

Departments I and L have no role agent of their own; that is a decision for the maintainer
(Q-MKT-20).

---

## 7. Requirements

### 7.0 Conventions and index

- Ids start at `REQ-CONS-MKT-001`; none existed before. Ids are never reused or renumbered.
- **Owner** of each requirement is the Emberdoor maintainer, the one person who decides whether it
  is satisfied.
- **Priority** is MoSCoW. `must` here means: the department it belongs to is not released without
  it. 7 of 35 are `must` (20%), inside the 60% cap of `write-requirements`.
- **Kind** is one of `functional`, `constraint`, `regulatory`. A `regulatory` requirement records
  an obligation's existence as a pointer and routes interpretation to `emberdoor-legal`; it states
  no rule, duration or threshold of any law or code.
- **No invented number.** Where a criterion needs a threshold, it names a configuration key; the
  fixture supplies a value. The questions that fix defaults are in §11.
- **Commands** name the script the requirement creates. Exit codes follow Emberdoor's check
  convention: 0 pass, 1 finding, 2 could not measure.
- **Not re-raised.** REQ-K410B-008 to -022 are already on M24 to M31, and M25 also carries
  REQ-ECCS-021 to -023 (competitor analysis, a voice profile as data, an approval ledger that binds
  an approval to the hash of the exact text). The requirement paragraphs of REQ-K410B-008 and -012
  to -022 and the opening of REQ-ECCS-021 to -023 were read; their acceptance criteria were not
  compared line by line (Q-MKT-18). Where a requirement below touches one, it says "extends" and
  adds only what that requirement does not state.

| REQ | Title | Kind | Line | Home | Extends | Priority |
|---|---|---|---|---|---|---|
| 001 | Department register with catalogue-before-agent rule | functional | all | `emberdoor-core` data + each host | Phase 2 shared rules | must |
| 002 | Usage signal and stated reason per role agent | functional | all | `emberdoor-business` (`fleet-lint`) | shipped `fleet-lint.mjs` | must |
| 003 | `brief.v1` contract | functional | A, B, D, K, M | `emberdoor-core/schemas` | new contract | should |
| 004 | Outward action classes for market-facing connectors | constraint | C, D, G, J, K, M | `emberdoor-core/data/outward-tools.json` | M17 | must |
| 005 | Claim classes with class-specific evidence | regulatory | A, B, K | `emberdoor-marketing` | REQ-K410B-018 | must |
| 006 | Marketing plan as data | functional | A | `emberdoor-marketing` | M25, M106 | should |
| 007 | Segment register with evidence grade | functional | A | `emberdoor-marketing` | M25 consent check | should |
| 008 | Brand kit as data | functional | A | `emberdoor-marketing` | shipped `design-tokens` | could |
| 009 | Brief before copy | functional | B | `emberdoor-marketing` | new | should |
| 010 | Content inventory with provenance | functional | B | `emberdoor-marketing` | new | could |
| 011 | Asset rights register | functional | B | `emberdoor-marketing` | new | should |
| 012 | Public reply drafts with source and confirmation | functional | C | `emberdoor-marketing` | M26, M27 | should |
| 013 | Social listening digest in counts | functional | C | `emberdoor-marketing` | M70 privacy rule | could |
| 014 | Partnership and endorsement register | regulatory | C | `emberdoor-marketing` | M26 disclosure flag | should |
| 015 | Media plan and pacing check | functional | D | `emberdoor-marketing` | REQ-K410B-015 | should |
| 016 | Spend-change gate with ceiling | functional | D | `emberdoor-core` gate + `emberdoor-marketing` data | M17, M70 | must |
| 017 | Paid-search export checks | functional | E | `emberdoor-marketing` | M25 UTM checks | could |
| 018 | Conversion and attribution definitions as data | functional | D, F | `emberdoor-marketing` | REQ-K410B-016, M106 | should |
| 019 | Customer data map | functional | F | `emberdoor-marketing` | shipped `privacy-review` | should |
| 020 | Lifecycle message register | functional | F | `emberdoor-marketing` | M25 consent check | should |
| 021 | Storefront catalogue check | functional | G | `emberdoor-sales` | REQ-K410B-010 | could |
| 022 | Promotion register | functional | G | `emberdoor-sales` | M24, M15 | should |
| 023 | Journey map as data | functional | H | `emberdoor-pmo` | M31 | should |
| 024 | Service blueprint check | functional | H | `emberdoor-pmo` | new | could |
| 025 | Experience metrics with n, window and response rate | functional | H, J | `emberdoor-support` | M27, M77 F31 | could |
| 026 | Interface state coverage check | functional | I | `emberdoor-dev` | shipped `ux-review` | could |
| 027 | Knowledge-base freshness and coverage | functional | J | `emberdoor-support` | M27 | could |
| 028 | Customer-facing assistant guardrails with eval gate | functional | G, J | `emberdoor-support` | M27, shipped `build-eval-suite` | must |
| 029 | Announcement pack with ledger, approver and embargo | functional | K | `emberdoor-marketing` | REQ-K410B-018 | should |
| 030 | Holding statement bound to an incident record | functional | K | `emberdoor-marketing` | shipped `postmortem` | should |
| 031 | Contact list provenance | regulatory | K, C | `emberdoor-marketing` | shipped growth refusal rules | should |
| 032 | Loyalty programme terms as data | functional | L | `emberdoor-support` | M15, REQ-K410B-012 | should |
| 033 | Research brief and questionnaire check | functional | M | `emberdoor-research` | REQ-K410B-022 | should |
| 034 | Survey reporting rules with synthetic exclusion | functional | M | `emberdoor-research` | shipped `evidence-grader` | must |
| 035 | Respondent data handling | regulatory | M | `emberdoor-research` | shipped `privacy-review` | should |

### 7.1 Cross-cutting

#### REQ-CONS-MKT-001 · Department register with catalogue-before-agent rule

- **Inventory rows.** All (department structure, §6.1).
- **User story.** As the Emberdoor maintainer, I want each department declared in one data file
  with its host, owner role and task catalogue, so that a role agent cannot be added to a
  department before a catalogued task and a check exist for it.
- **Requirement.** A data file lists the thirteen departments of §6.1: id, name, host plugin,
  owner role, path of the task catalogue (`references/tasks.json` in the host, the format
  `emberdoor-business` already ships). The register also lists each department's agents by name. `validate-assets`
  fails a **listed** agent whose body cites no task id of its department's catalogue, and fails a
  catalogue task that names an agent but no check or skill. Agents of a host plugin that the
  register does not list (the agents `emberdoor-pmo`, `emberdoor-dev` and `emberdoor-research` ship
  today) are untouched.
- **Configuration.** None.
- **Acceptance criteria.**
  1. Given the register and a host plugin whose three agents each cite a catalogued task, when
     `node scripts/validate-assets.mjs` runs, then it exits 0.
  2. Given an agent file that cites no catalogued task, when the validator runs, then it exits 1
     and prints the agent path and the department id.
  3. Given a department row whose catalogue file does not exist, when the validator runs, then it
     exits 1 and names the missing path.
  4. Given a department with a catalogue and zero agents, when the validator runs, then it exits 0
     (a department of checks only is valid).
- **Depends on:** M25, M24, M27 for the planned hosts. **Priority:** must.

#### REQ-CONS-MKT-002 · Usage signal and stated reason per role agent

- **Inventory rows.** §6.2 (each agent); risk in §10.
- **User story.** As the Emberdoor maintainer, I want each role agent to carry the task it is the
  only good fit for and a counted usage record, so that an unused role is reported with its age
  instead of staying in the tree unnoticed.
- **Requirement.** Each agent listed in the department register (REQ-CONS-MKT-001) declares, in a
  data file beside the task catalogue, its `onlyFitFor` task ids and its `signal`: the blackboard file pattern it writes.
  `fleet-lint` counts matching artefacts inside `fleet.usageWindowDays` from the blackboard. Token
  records of M69 (`plugins/emberdoor-core/lib/usage.mjs`) are not used: whether they attribute usage
  to an agent was not established. It reports per
  agent: count, date of last artefact, and `dormant` when the last artefact is older than
  `fleet.dormantAfterDays`. It never deletes or disables a role.
- **Configuration.** `fleet.usageWindowDays`, `fleet.dormantAfterDays` (Q-MKT-03).
- **Acceptance criteria.**
  1. Given a fixture blackboard with two artefacts of `media-analyst` inside the window, when
     `node plugins/emberdoor-business/scripts/fleet-lint.mjs --usage` runs, then the row for
     `media-analyst` shows count 2 and the later date, and the exit code is 0.
  2. Given an agent with no artefact newer than the configured age, when the command runs, then
     the row is marked `dormant` and the exit code is 1.
  3. Given an agent with no `onlyFitFor` entry, when the command runs, then it exits 1 and names
     the agent.
  4. Given no readable blackboard directory, when the command runs, then it exits 2 and prints no
     count.
  5. Given an artefact dated exactly on the window boundary, when the command runs, then it is
     counted (the window is inclusive).
- **Depends on:** REQ-CONS-MKT-001. **Priority:** must.

#### REQ-CONS-MKT-003 · `brief.v1` contract

- **Inventory rows.** O-11, O-15, O-23, O-65, O-75.
- **User story.** As a marketing manager, I want one brief object that strategy writes and
  content, media, communications and research read, so that the audience, the single message and
  the permitted claims are stated once.
- **Requirement.** A new schema `plugins/emberdoor-core/schemas/brief.v1.schema.json` (a new file;
  no existing schema is edited). Fields: `id`, `purpose` (`copy`, `media`, `research`,
  `announcement`), `objective` with a metric id, `audience` as segment ids, `message`, `claims[]`
  each with an evidence reference, `mandatory[]`, `exclusions[]`, `approver`, `due`, `tracesTo[]`.
- **Configuration.** None.
- **Acceptance criteria.**
  1. Given a brief with each required field, when it is passed to the `contract_validate` tool of
     the `emberdoor` MCP server, then validation succeeds.
  2. Given a brief whose `claims[0]` has no evidence reference, when it is validated, then
     validation fails and names the path `claims/0`.
  3. Given a brief with zero claims, when it is validated, then validation succeeds (a brief may
     assert nothing).
  4. Given the schema directory, when `node --test 'plugins/*/test/*.test.mjs'` runs, then the
     existing schema tests pass and no file other than the new schema differs under `schemas/`.
- **Depends on:** M106 for metric ids, REQ-CONS-MKT-007 for segment ids. **Priority:** should.

#### REQ-CONS-MKT-004 · Outward action classes for market-facing connectors

- **Inventory rows.** O-17 to O-24, O-33, O-35, O-46, O-47, O-62, O-65, O-75.
- **Source of authority.** `ROADMAP.md` §4.10: outward and irreversible connector tools are data
  in `plugins/emberdoor-core/data/outward-tools.json`; the list already includes create, update,
  delete, send, post, publish, pay, refund and transfer.
- **Requirement.** The data file classifies a tool name by the verbs of its operation, per class
  (`read`, `outward`, `irreversible`), and its default class is `outward`. Two additions:
  (a) the verbs `reply`, `invite` and `import` are listed, `reply` and `invite` as irreversible
  (a published reply and a sent invitation have no undo); (b) a verb cannot tell a budget change
  from a label change, so each connector entry of the M70 catalogue
  (`plugins/emberdoor-core/data/connectors.json`, planned) names in its `irreversible` field the
  tools that change a budget, a bid, a campaign status, a price or a loyalty balance, as §4.13
  already asks of Google Ads ("because they move money"). The gate takes the more severe of the
  two classifications. `emberdoor-business` keeps its byte-identical copy of the verb file.
- **Acceptance criteria.**
  1. Given a fixture catalogue entry listing `update_campaign_budget` as irreversible, when
     `node --test plugins/emberdoor-core/test/outward-tools.test.mjs` runs, then the name classifies
     as irreversible.
  2. Given the same tool name and no catalogue entry, then it classifies as outward (the verb
     class) and never as a read.
  3. Given `get_campaign_report`, then it classifies as a read.
  4. Given `reply_to_comment` and `invite_respondents`, then each classifies as irreversible.
  5. Given the two copies of the data file differing by one byte, then the existing equality test
     fails.
- **Depends on:** M17 (shipped gate), M70 (catalogue). **Priority:** must.

#### REQ-CONS-MKT-005 · Claim classes with class-specific evidence

- **Inventory rows.** O-04, O-11, O-65, O-66; §8.1.
- **Obligation recorded.** Advertising claims are regulated, and self-regulatory codes exist. The
  ICC page read today states its Code covers "influencer marketing, AI and environmental claims"
  (ICC-1). Which rule applies in which market is for `emberdoor-legal`; this requirement checks only
  that evidence of the right kind is attached.
- **Requirement.** Extends REQ-K410B-018. The claim ledger of company copy gains a `class` per
  row, and each class requires one kind of evidence reference:
  `comparative` → a row of the competitor evidence register (REQ-K410B-021) that has not expired
  (REQ-K410B-018 already raises the signal to `emberdoor-legal` for this class);
  `statistical` → a dataset or survey report with n and date (REQ-CONS-MKT-034);
  `testimonial` → a consent record of the person quoted;
  `environmental` → a measurement artefact and a `signal.v1` to `emberdoor-legal`;
  `price` → a price-book version;
  `ai-generated` (a statement about how the content was made) → the provenance row of
  REQ-CONS-MKT-010. A row whose reference is missing or of the wrong kind fails.
- **Configuration.** `marketing.claimClasses`.
- **Acceptance criteria.**
  1. Given a ledger whose `comparative` row cites a dated register row, when
     `node plugins/emberdoor-marketing/scripts/check-claims.mjs <ledger>` runs, then it exits 0.
  2. Given a `statistical` row citing a report with no n, then it exits 1 and names the row.
  3. Given a `testimonial` row with no consent record, then it exits 1.
  4. Given an `environmental` row, then the output lists a `signal.v1` addressed to
     `emberdoor-legal` whether or not the row passes.
  5. Given a ledger row with an unknown class, then it exits 2.
  6. Given an empty ledger for a copy file that contains no claim pattern, then it exits 0.
- **Depends on:** M25, REQ-K410B-018, REQ-K410B-021. **Priority:** must.

### 7.2 Line A: brand and marketing strategy

#### REQ-CONS-MKT-006 · Marketing plan as data

- **Inventory rows.** O-01.
- **User story.** As a marketing manager, I want the period plan held as data with a metric per
  objective, so that the plan can be checked and later measured by the same definitions.
- **Requirement.** `plan.json`: period, total budget with currency, objectives (each with a metric
  id of the M106 registry, baseline with date and source, target, date), segments by id, channels
  with a budget each. The check fails an objective without baseline, a channel budget sum that
  differs from the total, and a segment id absent from the register.
- **Configuration.** `marketing.paths.plan`.
- **Acceptance criteria.**
  1. Given a plan whose channel budgets sum to its total, when
     `node plugins/emberdoor-marketing/scripts/check-plan.mjs` runs, then it exits 0.
  2. Given an objective with a target and no baseline, then it exits 1 and names the objective.
  3. Given a metric id absent from the registry, then it exits 1.
  4. Given no plan file, then it exits 2.
- **Depends on:** M106, REQ-CONS-MKT-007. **Priority:** should.

#### REQ-CONS-MKT-007 · Segment register with evidence grade

- **Inventory rows.** O-08.
- **User story.** As a marketing manager, I want each audience segment defined by a rule and
  backed by graded evidence, so that a plan cannot target a segment that exists only as a belief.
- **Requirement.** `segments.json`: id, selection rule, size with source and date, the evidence
  grade assigned by `grade-evidence` (A to E), consent basis reference when the segment is a
  mailing audience (M25). The check fails a segment with no grade, and a segment graded from
  synthetic input.
- **Configuration.** `marketing.paths.segments`.
- **Acceptance criteria.**
  1. Given a segment with rule, sourced size and grade B, when
     `node plugins/emberdoor-marketing/scripts/check-segments.mjs` runs, then it exits 0.
  2. Given a segment with no grade, then it exits 1.
  3. Given a segment whose only evidence is marked synthetic, then it exits 1 and says the input
     cannot carry a grade.
  4. Given a segment whose size has no date, then it exits 1.
- **Depends on:** shipped `grade-evidence`. **Priority:** should.

#### REQ-CONS-MKT-008 · Brand kit as data

- **Inventory rows.** O-03.
- **User story.** As a marketing manager, I want the name rules, identity files and voice profile
  referenced from one file, so that copy and interface draw on the same declared identity.
- **Requirement.** `brand-kit.json` references: name and trademark usage notes, the token file
  that `design-tokens` maintains, the voice profile that REQ-ECCS-022 defines as a data file, identity files (logo, font,
  image) each with a rights row (REQ-CONS-MKT-011). The check fails a referenced file that does
  not exist or has no rights row.
- **Configuration.** `marketing.paths.brandKit`.
- **Acceptance criteria.**
  1. Given a kit whose four referenced files exist with rights rows, when
     `node plugins/emberdoor-marketing/scripts/check-brand-kit.mjs` runs, then it exits 0.
  2. Given a referenced font file with no rights row, then it exits 1.
  3. Given a referenced token file that is absent, then it exits 1 and names the path.
- **Depends on:** REQ-CONS-MKT-011. **Priority:** could.

### 7.3 Line B: creative and content production

#### REQ-CONS-MKT-009 · Brief before copy

- **Inventory rows.** O-11, O-15.
- **User story.** As a marketing manager, I want a copy file to name the brief it answers, so that
  copy is written for a stated audience and message and its claims are known in advance.
- **Requirement.** Hook H-3: a `Write` that creates a file under `marketing.paths.copy[]` returns
  `ask` when the content names no existing `brief.v1` id. It fails closed on an unreadable
  payload, stays silent when `.emberdoor/` is absent, and is switched off by
  `marketing.briefRequired: false`, following `guard-claims.mjs`.
- **Acceptance criteria.**
  1. Given a new copy file whose front matter names an existing brief, when
     `node --test plugins/emberdoor-marketing/test/guard-brief.test.mjs` runs, then the hook allows.
  2. Given a new copy file naming no brief, then the hook returns `ask` with the missing field.
  3. Given an edit to an existing copy file, then the hook allows (it gates creation only).
  4. Given an empty stdin payload, then the hook exits 2.
  5. Given `marketing.briefRequired: false`, then the hook allows.
- **Depends on:** REQ-CONS-MKT-003. **Priority:** should.

#### REQ-CONS-MKT-010 · Content inventory with provenance

- **Inventory rows.** O-14.
- **User story.** As a marketing manager, I want each published piece listed with where it came
  from and when it was last reviewed, so that outdated or unattributed content is found by a
  command.
- **Requirement.** An inventory row per piece: path or URL, brief id, source artefact, `madeWith`
  (`human`, `ai-assisted`, `ai-generated`), reviewer, review date. The check lists rows past
  their review date and rows with no `madeWith`.
- **Acceptance criteria.**
  1. Given ten rows each with `madeWith` and a future review date, when
     `node plugins/emberdoor-marketing/scripts/check-content.mjs` runs, then it exits 0.
  2. Given a row with no `madeWith`, then it exits 1.
  3. Given a row whose review date is today, then it passes (the date is inclusive).
- **Depends on:** REQ-CONS-MKT-003. **Priority:** could.

#### REQ-CONS-MKT-011 · Asset rights register

- **Inventory rows.** O-14, O-03.
- **User story.** As a marketing manager, I want each image, font, track and clip listed with its
  licence and permitted channels, so that nothing is published on a channel its licence does not
  cover.
- **Requirement.** A register row per asset: file, source, licence name or agreement reference,
  permitted channels, expiry, attribution text. The check fails a calendar row, copy file or kit
  that references an asset with no row, an expired row, or a channel outside the permitted list.
  It does not interpret a licence; an unfamiliar licence raises a `signal.v1` to
  `emberdoor-legal:licence-analyst`.
- **Acceptance criteria.**
  1. Given a calendar row using an asset permitted on that channel, when
     `node plugins/emberdoor-marketing/scripts/check-assets.mjs` runs, then it exits 0.
  2. Given an asset whose expiry is yesterday, then it exits 1.
  3. Given an asset with no row, then it exits 1 and names the referencing file.
  4. Given an asset expiring today, then it passes.
- **Depends on:** M26 for the calendar. **Priority:** should.

### 7.4 Line C: social media

#### REQ-CONS-MKT-012 · Public reply drafts with source and confirmation

- **Inventory rows.** O-18.
- **User story.** As a person answering the public for a project, I want each drafted reply to
  cite the file it relies on and to wait for my confirmation, so that nothing is posted that I
  have not read and that no reply states a policy from memory.
- **Requirement.** `draft-replies` reads an export of mentions or comments and writes one draft
  per item with a `source` (a policy file and version, a documentation page, or `none`). A draft
  that states a price, a refund term or a date with `source: none` fails. Posting goes through
  H-1 only, and the approval is the one REQ-ECCS-023 defines (bound to the hash of the exact
  text, void after an edit). A mention that is a support case is handed to line J with `handoff.v2`.
- **Acceptance criteria.**
  1. Given a draft that states a refund term and cites `policy/refunds.md@3`, when
     `node plugins/emberdoor-marketing/scripts/check-replies.mjs` runs, then it exits 0.
  2. Given a draft stating a price with `source: none`, then it exits 1.
  3. Given a fixture call to a tool classified as a public reply, when the connector gate test
     runs, then the gate asks and a ledger row is written.
- **Depends on:** M26, M27, REQ-CONS-MKT-004. **Priority:** should.

#### REQ-CONS-MKT-013 · Social listening digest in counts

- **Inventory rows.** O-21.
- **User story.** As a marketing manager, I want a periodic digest of what is said about the
  project as counts by theme, so that I see the pattern without keeping other people's posts.
- **Requirement.** `listen-social` reads a dated export and writes counts per theme and period
  with at most a configured number of paraphrased examples. It stores no handle, no verbatim post
  and no profile link, following the §4.13 rule "counts and outcomes, never report rows".
- **Configuration.** `marketing.listening.maxExamples` (integer; no default, the fixture supplies one).
- **Acceptance criteria.**
  1. Given an export of 40 posts, when `node plugins/emberdoor-marketing/scripts/listen.mjs --export <file>`
     runs, then the output holds theme counts summing to 40 and exits 0.
  2. Given the same export, then the output contains none of the handles present in the fixture.
  3. Given no export and no connector, then it exits 2.
- **Depends on:** M70. **Priority:** could.

#### REQ-CONS-MKT-014 · Partnership and endorsement register

- **Inventory rows.** O-20.
- **Obligation recorded.** Paid or rewarded endorsements carry disclosure duties. The FTC page
  read today says its Endorsement Guides "were revised in 2023" and treats material connections,
  contests, review programs and affiliate links (FTC-1, United States only). The roadmap holds
  the EU pointer (UCPD Annex I point 11, C-23). Wording and placement rules per market are dated
  data reviewed by `emberdoor-legal`, never literals in a check.
- **Requirement.** A register row per partner: who, what was given (payment, product, access,
  affiliate rate), the agreement reference, the channels, the approval of the partner's content.
  A calendar row flagged sponsored (M26) fails unless it resolves to a register row, and fails
  when the dated disclosure data has no entry for its channel and market.
- **Configuration.** `marketing.disclosure.rulesFile`.
- **Acceptance criteria.**
  1. Given a sponsored calendar row that resolves to a partner row, with a disclosure entry for
     its channel and market, when `node plugins/emberdoor-marketing/scripts/check-partners.mjs`
     runs, then it exits 0.
  2. Given a sponsored row with no partner row, then it exits 1.
  3. Given a partner row with something given and a calendar row not flagged sponsored, then it
     exits 1.
  4. Given no disclosure entry for the row's market, then it exits 2 and says the rule was not
     found, never that none applies.
- **Depends on:** M26, M30. **Priority:** should.

### 7.5 Line D: performance marketing and media

#### REQ-CONS-MKT-015 · Media plan and pacing check

- **Inventory rows.** O-22, O-23.
- **User story.** As the person paying for advertising, I want planned and actual spend compared
  per channel and period, so that an overspend is reported the day the export shows it.
- **Requirement.** `media-plan.csv`: channel, period, planned amount with currency, objective id.
  The pacing check reads a dated spend export (Tier 0) or a connector read (Tier 1) and reports,
  per channel and period, planned, actual and the difference. Actual above planned by more than
  `marketing.spend.tolerance` exits 1. Performance figures stay with REQ-K410B-015.
- **Acceptance criteria.**
  1. Given a plan of 100 units and an export of 90, when
     `node plugins/emberdoor-marketing/scripts/check-pacing.mjs --export <file>` runs, then it exits 0.
  2. Given a fixture tolerance of 5 percent and an export of 106, then it exits 1.
  3. Given an export of exactly 105, then it exits 0.
  4. Given an export in a currency other than the plan's, then it exits 2.
  5. Given no export and no connector, then it exits 2.
- **Depends on:** REQ-CONS-MKT-006. **Priority:** should.

#### REQ-CONS-MKT-016 · Spend-change gate with ceiling

- **Inventory rows.** O-22, O-24.
- **User story.** As the person paying for advertising, I want a change to a budget, a bid or a
  campaign status refused unless it sits under a ceiling I approved, so that an agent cannot
  commit my money by its own judgement.
- **Requirement.** For a connector tool in the irreversible spend class (REQ-CONS-MKT-004), the
  connector gate denies when no ceiling exists for the channel and period in
  `marketing.spend.ceilings`, denies when the requested amount exceeds it, and otherwise asks.
  It never allows without a confirmation. The ledger row records channel, amount, ceiling and the
  approver. The gate reads the amount and the channel from the tool call through a field map held
  in the connector's catalogue entry (a new `spend` object: the argument that carries the amount,
  its currency and the channel). A spend-class tool whose entry has no such map is denied
  (Q-MKT-19).
- **Acceptance criteria.**
  1. Given a ceiling of 200 units and a request for 150, when
     `node --test plugins/emberdoor-core/test/connector-gate.test.mjs` runs, then the gate asks.
  2. Given a request for 250, then the gate denies and prints the ceiling.
  3. Given a request for exactly 200, then the gate asks.
  4. Given no ceiling for the channel, then the gate denies.
  5. Given an unparseable amount, then the gate denies.
  6. Given a spend-class tool with no field map in its catalogue entry, then the gate denies and
     names the missing map.
- **Depends on:** REQ-CONS-MKT-004, M17, M70. **Priority:** must.

### 7.6 Line E: search

#### REQ-CONS-MKT-017 · Paid-search export checks

- **Inventory rows.** O-31.
- **User story.** As the person paying for search advertising, I want an account export checked
  for broken destinations, missing tags and spend outside the plan, so that money is not spent
  sending people to a page that does not load.
- **Requirement.** The check reads a paid-search export: each destination URL resolves inside the
  built site or a configured allowlist; each carries the campaign tags of M25; each campaign maps
  to a media plan row.
- **Acceptance criteria.**
  1. Given an export of five rows that each resolve and are tagged, when
     `node plugins/emberdoor-marketing/scripts/check-paid-search.mjs --export <file> --site <dir>`
     runs, then it exits 0.
  2. Given a destination absent from the built site, then it exits 1.
  3. Given a campaign with no media plan row, then it exits 1.
  4. Given no built site directory, then it exits 2.
- **Depends on:** M25, REQ-CONS-MKT-015. **Priority:** could.

### 7.7 Line F: marketing technology and data

#### REQ-CONS-MKT-018 · Conversion and attribution definitions as data

- **Inventory rows.** O-26.
- **User story.** As a marketing manager, I want each conversion and the attribution rule behind
  a reported figure declared once, so that two reports cannot use one word for two counts.
- **Requirement.** Extends REQ-K410B-016 (events and properties) and REQ-K410B-015 (which already
  requires the attribution model to be named in each output). What is added is the definition
  register. Each conversion in the tracking plan has: the event it
  counts, the source system, the attribution model name, the lookback window, and a metric id of
  the M106 registry. A report or plan citing a conversion that is absent, or a return figure with
  no named model and window, fails. Emberdoor computes only what the declared model defines; it
  does not fit a statistical mix model (§8.2).
- **Acceptance criteria.**
  1. Given a report citing conversion `signup` defined with model and window, when
     `node plugins/emberdoor-marketing/scripts/check-conversions.mjs <report>` runs, then it exits 0.
  2. Given a report citing an undefined conversion, then it exits 1.
  3. Given a return-on-spend figure with no model named, then it exits 1.
  4. Given two definitions with one name, then it exits 1.
- **Depends on:** REQ-K410B-016, M106. **Priority:** should.

#### REQ-CONS-MKT-019 · Customer data map

- **Inventory rows.** O-34.
- **User story.** As the person responsible for customer data, I want each customer field listed
  with the tool that is its system of record and the way it is deleted, so that a deletion
  request can be carried out in each tool.
- **Requirement.** `customer-data-map.json`: per tool, the customer fields held; per field, the
  system of record, sync direction, whether it is personal data, the consent field it depends on,
  and the deletion path (a connector tool, a manual step with an owner, or `none`). The check
  fails a personal field with deletion path `none` and a field with two systems of record. The
  map is handed to `privacy-engineer`; the map is an inventory, not a lawful-basis ruling.
- **Acceptance criteria.**
  1. Given a map of three tools in which each personal field has a deletion path, when
     `node plugins/emberdoor-marketing/scripts/check-data-map.mjs` runs, then it exits 0.
  2. Given a personal field with deletion path `none`, then it exits 1.
  3. Given a field with two systems of record, then it exits 1.
  4. Given a tool listed in the connector catalogue and absent from the map, then it exits 1.
- **Depends on:** M70. **Priority:** should.

#### REQ-CONS-MKT-020 · Lifecycle message register

- **Inventory rows.** O-35, O-36.
- **User story.** As a marketing manager, I want each automated message listed with its trigger,
  audience and stop mechanism, so that no message runs that nobody owns or that people cannot
  stop.
- **Requirement.** A register row per automated or personalised message: trigger, segment id,
  consent basis reference (M25), template file, frequency cap, stop mechanism, owner. The check
  fails a row with no consent basis when the profile has `markets.eu`, no stop mechanism, or no
  owner, and fails a template with no claim ledger.
- **Acceptance criteria.**
  1. Given four rows each complete, when
     `node plugins/emberdoor-marketing/scripts/check-lifecycle.mjs` runs, then it exits 0.
  2. Given a row with no stop mechanism, then it exits 1.
  3. Given `markets.eu` and a row with no consent basis, then it exits 1.
  4. Given no `markets.*` fact in the profile, then it exits 2 for the consent rule and still
     reports the other rules.
- **Depends on:** M25, REQ-CONS-MKT-007. **Priority:** should.

### 7.8 Line G: sales and commerce

#### REQ-CONS-MKT-021 · Storefront catalogue check

- **Inventory rows.** O-45.
- **User story.** As the person running a small storefront, I want the published catalogue
  compared with the price book, so that a customer is never shown a price the business did not
  set.
- **Requirement.** The check reads a catalogue or product-feed export: each product has the
  required attributes of a configured list, a price equal to the current price-book version
  (REQ-K410B-010), a currency code and an availability value from the allowed set.
- **Acceptance criteria.**
  1. Given a catalogue of six products matching price book version 4, when
     `node plugins/emberdoor-sales/scripts/check-catalogue.mjs --export <file>` runs, then it exits 0.
  2. Given one product priced differently from the price book, then it exits 1 and prints both
     prices.
  3. Given a product with no currency code, then it exits 1.
  4. Given no price book, then it exits 2.
- **Depends on:** M24, REQ-K410B-010. **Priority:** could.

#### REQ-CONS-MKT-022 · Promotion register

- **Inventory rows.** O-47.
- **User story.** As the person setting prices, I want each promotion recorded with its dates,
  terms and stacking rule, so that two offers cannot combine into a price below the floor and an
  ended offer does not stay live.
- **Requirement.** A register row per promotion: mechanic, start and end, eligible products,
  discount, stacking rule, terms file, approver. The check fails overlapping promotions whose
  combined effect crosses `sales.promotions.priceFloor`, a promotion past its end still marked
  live, and a promotion with no terms file. Creating or changing a row emits `change-impact.v1`
  touching marketing, support, accounting and legal. Promotion law per market (contests, price
  reductions) is a `signal.v1` to `emberdoor-legal`; no rule is encoded.
- **Configuration.** `sales.promotions.priceFloor` (Q-MKT-09).
- **Acceptance criteria.**
  1. Given two promotions on different products, when
     `node plugins/emberdoor-sales/scripts/check-promotions.mjs` runs, then it exits 0.
  2. Given two stackable promotions whose combination is below the fixture floor, then it exits 1.
  3. Given a combination exactly at the floor, then it exits 0.
  4. Given a promotion ended yesterday and marked live, then it exits 1.
  5. Given a changed row with no `change-impact.v1`, then it exits 1.
- **Depends on:** M15, M24. **Priority:** should.

### 7.9 Line H: customer experience and service design

#### REQ-CONS-MKT-023 · Journey map as data

- **Inventory rows.** O-49, O-50.
- **User story.** As a product owner, I want the customer's path held as stages that each name an
  owning department, a metric and the evidence for each pain point, so that an experience problem
  is routed to the department that can fix it.
- **Requirement.** `journey.json`: per segment, ordered stages; per stage, the touchpoints, the
  owning department id of REQ-CONS-MKT-001, one metric id, and pain points each with an evidence
  reference and its grade. The stages of a segment's journey are the backbone of the story map in
  `write-requirements`. The check fails a stage with no owner, a pain point with no graded
  evidence, and a touchpoint owned by a department absent from the register.
- **Acceptance criteria.**
  1. Given a five-stage journey with owners, metrics and graded pain points, when
     `node plugins/emberdoor-pmo/scripts/check-journey.mjs` runs, then it exits 0.
  2. Given a stage with no owning department, then it exits 1.
  3. Given a pain point whose evidence is marked synthetic, then it exits 1.
  4. Given a journey with one stage, then it exits 0 (one stage is a valid journey).
- **Depends on:** REQ-CONS-MKT-001, M106. **Priority:** should.

#### REQ-CONS-MKT-024 · Service blueprint check

- **Inventory rows.** O-51.
- **User story.** As a product owner, I want each step the customer sees tied to who does the
  work behind it and to what happens when it fails, so that a failure has an owner before it
  occurs.
- **Requirement.** `blueprint.json`: per journey stage, the customer-visible steps; per step, the
  backstage owner, the system involved, the failure path, and the support macro or runbook that
  covers the failure. The check fails a step with no failure path and a failure path that
  references a macro or runbook that does not exist.
- **Acceptance criteria.**
  1. Given a blueprint whose six steps each have an owner, a failure path and an existing
     reference, when `node plugins/emberdoor-pmo/scripts/check-blueprint.mjs` runs, then it exits 0.
  2. Given a step with no failure path, then it exits 1.
  3. Given a failure path naming a runbook absent from `runbook_list`, then it exits 1.
- **Depends on:** REQ-CONS-MKT-023, M27. **Priority:** could.

#### REQ-CONS-MKT-025 · Experience metrics with n, window and response rate

- **Inventory rows.** O-52.
- **User story.** As a head of support, I want each satisfaction figure printed with the number of
  responses, the period and the response rate, so that a score from a handful of answers is not
  read as a trend.
- **Requirement.** Extends M27's rule that CSAT is computed from raw responses. The same
  computation covers the recommendation and effort questions when the raw file holds them, each
  defined in the M106 registry. Each figure prints n, window and response rate. Below
  `support.experience.minResponses` the figure is withheld and the check exits 2.
- **Acceptance criteria.**
  1. Given a raw file of responses above the fixture minimum, when
     `node plugins/emberdoor-support/scripts/experience-metrics.mjs --responses <file>` runs, then
     each figure prints with n, window and response rate, and it exits 0.
  2. Given fewer responses than the minimum, then no figure is printed and it exits 2.
  3. Given exactly the minimum, then figures are printed.
  4. Given a typed score with no raw file, then it exits 1.
- **Depends on:** M27, M106. **Priority:** could.

### 7.10 Line I: product and UX/UI design

#### REQ-CONS-MKT-026 · Interface state coverage check

- **Inventory rows.** O-57.
- **User story.** As an application engineer, I want each screen of a declared flow checked for
  its empty, loading and error states, so that a prototype is not shipped with the failure states
  missing.
- **Requirement.** A flow inventory lists screens and, per screen, the states it must have and
  the component or route that implements each. The check fails a declared state with no
  implementing file. It complements `ux-review`, which judges the states; this check only proves
  they exist.
- **Configuration.** `dev.ui.flowsFile`.
- **Acceptance criteria.**
  1. Given a flow of three screens whose nine declared states each map to an existing file, when
     `node plugins/emberdoor-dev/scripts/check-ui-states.mjs` runs, then it exits 0.
  2. Given a screen with a declared error state and no implementing file, then it exits 1.
  3. Given no flow inventory, then it exits 2.
- **Depends on:** none. **Priority:** could.

### 7.11 Line J: customer service operations

#### REQ-CONS-MKT-027 · Knowledge-base freshness and coverage

- **Inventory rows.** O-60.
- **User story.** As a head of support, I want each help article to carry an owner and a review
  date, and each frequent ticket category to map to an article, so that the gaps are a list.
- **Requirement.** Each article has an owner, a review date and, where it states a price or a
  policy, the policy reference M27 requires. The check lists articles past review and, from a
  support-ticket export, the categories with no article, in descending count.
- **Acceptance criteria.**
  1. Given twelve articles in date and an export whose categories each map to an article, when
     `node plugins/emberdoor-support/scripts/check-knowledge-base.mjs --export <file>` runs, then it
     exits 0.
  2. Given an article past its review date, then it exits 1.
  3. Given a category of 30 tickets with no article, then it exits 1 and lists the category first.
  4. Given no export, then the freshness rules still run and the coverage rule reports exit 2.
- **Depends on:** M27. **Priority:** could.

#### REQ-CONS-MKT-028 · Customer-facing assistant guardrails with eval gate

- **Inventory rows.** O-48, O-62.
- **User story.** As the owner of a product with an automated assistant, I want its answers about
  price, policy and refunds bound to the policy files, a path to a person, and a recorded eval
  run before it goes live, so that the assistant cannot commit the business to something it made
  up.
- **Requirement.** `assistant.json` declares: the answer classes; for each class in
  `support.assistant.policyBoundClasses`, the policy files it may answer from; the escalation
  path and `support.assistant.maxTurnsBeforeHuman`; the actions it may take (none in the
  irreversible class of REQ-CONS-MKT-004); and `status`. `status: live` is refused unless an eval
  run id from `build-eval-suite` exists whose dataset covers each policy-bound class, and unless a
  disclosure line states the customer is talking to an automated assistant. A change to a
  referenced policy file sets the status back to `needs-eval` through `change-impact.v1`.
  `ROADMAP.md` records a court decision on a chatbot's misstatement as `[UNVERIFIED]` (M27); this
  requirement does not rely on it.
- **Acceptance criteria.**
  1. Given a configuration with an eval run covering each policy-bound class, when
     `node plugins/emberdoor-support/scripts/check-assistant.mjs` runs, then it exits 0.
  2. Given `status: live` and no eval run id, then it exits 1.
  3. Given a policy-bound class with no policy file, then it exits 1.
  4. Given an action in the irreversible class, then it exits 1.
  5. Given a policy file changed after the eval run, then it exits 1 and names the file.
  6. Given `status: draft` and no eval run, then it exits 0.
- **Depends on:** M27, M15, REQ-CONS-MKT-004. **Priority:** must.

### 7.12 Line K: communications and public relations

#### REQ-CONS-MKT-029 · Announcement pack with ledger, approver and embargo

- **Inventory rows.** O-65, O-66.
- **User story.** As the person announcing something on behalf of a project, I want the
  announcement, its question-and-answer sheet and its facts assembled with a ledger and my
  approval, so that nothing is issued early or with a statement nobody can back.
- **Requirement.** `prepare-announcement` produces a directory holding the announcement, a
  question-and-answer sheet, a fact sheet, the claim ledger (REQ-CONS-MKT-005) and a manifest:
  approver (a named person), embargo date and time with zone, channels. A quotation attributed to
  a person needs that person's recorded approval. The check fails a factual sentence with no
  ledger row and a quotation with no approval. With `marketing.embargo.enforce`, a publish call
  before the embargo is denied by the connector gate. The binding is the approval ledger of
  REQ-ECCS-023: the approval record for the exact text carries the embargo from the manifest, and
  the gate denies a publish whose text hash has an approval with a later embargo. A publish whose
  text has no approval record is outside this requirement and is handled by REQ-ECCS-023.
- **Acceptance criteria.**
  1. Given a pack whose ledger covers each factual sentence and whose quotation is approved, when
     `node plugins/emberdoor-marketing/scripts/check-announcement.mjs <dir>` runs, then it exits 0.
  2. Given a quotation with no approval record, then it exits 1.
  3. Given a fixture publish call one minute before the embargo, then the gate denies.
  4. Given a publish call at the embargo time, then the gate asks.
  5. Given a manifest with no approver, then it exits 1.
- **Depends on:** REQ-CONS-MKT-003, -004, -005; REQ-ECCS-023. **Priority:** should.

#### REQ-CONS-MKT-030 · Holding statement bound to an incident record

- **Inventory rows.** O-68.
- **User story.** As the person who must say something while an incident is open, I want a
  statement that separates what is known from what is not and cites the incident record, so that
  I do not state a cause before it is established.
- **Requirement.** `draft-holding-statement` requires an incident id that resolves to a record
  owned by `emberdoor-quality`. The statement has three lists: confirmed facts with their source,
  open points, next update time. The check fails a sentence stating a cause when no postmortem
  artefact exists for the incident, and fails a statement with no next update time. Each
  statement raises a `signal.v1` to `emberdoor-legal` and waits for a named human approver; under an
  open notification duty the clock belongs to M39.
- **Acceptance criteria.**
  1. Given an incident record and a statement with the three lists, when
     `node plugins/emberdoor-marketing/scripts/check-statement.mjs <file>` runs, then it exits 0.
  2. Given a statement naming a cause with no postmortem artefact, then it exits 1.
  3. Given an incident id that does not resolve, then it exits 2.
  4. Given a statement with no next update time, then it exits 1.
- **Depends on:** shipped `postmortem`; M39 for clocks. **Priority:** should.

#### REQ-CONS-MKT-031 · Contact list provenance

- **Inventory rows.** O-65, O-18.
- **Obligation recorded.** A list of journalists, creators or prospects is personal data.
  Whether a basis is valid is for `emberdoor-legal`; this requirement checks that one is recorded.
- **Requirement.** Each contact row has a source (where the address came from, with date) and a
  recorded basis reference. The check fails a row with no source and reports the share of rows
  from one bulk source. `emberdoor-growth` already refuses scraped lists by name; this extends the
  same rule to company lists as a check.
- **Acceptance criteria.**
  1. Given 20 rows each with source and basis, when
     `node plugins/emberdoor-marketing/scripts/check-contacts.mjs <file>` runs, then it exits 0.
  2. Given one row with no source, then it exits 1 and prints the row number, not the address.
  3. Given a file with no header row, then it exits 2.
- **Depends on:** M25. **Priority:** should.

### 7.13 Line L: loyalty and retention

#### REQ-CONS-MKT-032 · Loyalty programme terms as data

- **Inventory rows.** O-70.
- **User story.** As the owner of a membership or points scheme, I want its rules held as data
  tied to the published terms, so that a rule change reaches accounting, legal and support before
  it reaches customers.
- **Requirement.** `loyalty-terms.json`: earning rules, redemption rules, expiry, tiers, each with
  the clause of the published terms file it implements. The check fails a rule with no clause
  reference and a changed rule with no `change-impact.v1` touching accounting (what customers are
  owed), legal (terms change) and support (macros). Emberdoor reports the count of outstanding
  units from an export; valuing them is an accounting judgement and is not computed.
- **Acceptance criteria.**
  1. Given rules each citing a clause of the terms file, when
     `node plugins/emberdoor-support/scripts/check-loyalty-terms.mjs` runs, then it exits 0.
  2. Given a rule with no clause reference, then it exits 1.
  3. Given a changed expiry rule with no manifest, then it exits 1.
  4. Given a terms file that does not exist, then it exits 2.
- **Depends on:** M15, M27. **Priority:** should.

### 7.14 Line M: market research and insight

#### REQ-CONS-MKT-033 · Research brief and questionnaire check

- **Inventory rows.** O-75.
- **User story.** As a person about to survey users, I want the brief and questionnaire checked
  for completeness and reviewed for wording before I send them, so that the answers can bear the
  decision I want to take.
- **Requirement.** A research `brief.v1` states the decision the research informs, the
  population, the sampling method, the mode, and the analysis plan. `questionnaire.json` lists
  questions with type, options and the brief objective each serves; it carries a consent text and
  a retention period. The check fails a question serving no objective, a missing consent text and
  a missing analysis plan. `survey-methodologist` then reviews wording (leading or double
  questions, unbalanced scales) as `review.v1` findings; wording is a judgement, so those are
  findings and not exit codes.
- **Acceptance criteria.**
  1. Given a brief and a ten-question questionnaire in which each question maps to an objective,
     when `node plugins/emberdoor-research/scripts/check-questionnaire.mjs <dir>` runs, then it
     exits 0.
  2. Given a questionnaire with no consent text, then it exits 1.
  3. Given a question mapped to no objective, then it exits 1.
  4. Given a brief with no analysis plan, then it exits 1.
- **Depends on:** REQ-CONS-MKT-003, REQ-K410B-022. **Priority:** should.

#### REQ-CONS-MKT-034 · Survey reporting rules with synthetic exclusion

- **Inventory rows.** O-75, O-80.
- **User story.** As a person deciding from survey results, I want each percentage printed with
  its base and each model-generated answer kept out of the figures, so that a result is not
  stronger on the page than in the data.
- **Requirement.** `report-survey` computes from the raw response file only. Each percentage
  prints its n and base. A subgroup below `research.survey.minBase` is suppressed. Weighting, if
  used, is declared with its targets. Each response row carries `origin` (`human` or
  `synthetic`); synthetic rows are excluded from each figure and counted separately, and a file
  with no `origin` column is refused. The report states the sampling method from the brief and,
  for a non-probability sample, that it describes respondents and not the population.
- **Configuration.** `research.survey.minBase` (Q-MKT-11).
- **Acceptance criteria.**
  1. Given 120 human responses, when
     `node plugins/emberdoor-research/scripts/report-survey.mjs --responses <file>` runs, then each
     percentage prints n and base and it exits 0.
  2. Given a file with 100 human and 50 synthetic rows, then each figure uses n = 100 and the
     report prints "50 synthetic rows excluded".
  3. Given a file with no `origin` column, then it exits 2 and prints no figure.
  4. Given a subgroup one below the fixture minimum, then its percentage is suppressed.
  5. Given a subgroup exactly at the minimum, then its percentage is printed.
  6. Given a typed percentage in the report with no matching computation, then it exits 1.
- **Depends on:** shipped `grade-evidence`, `explore-dataset`. **Priority:** must.

#### REQ-CONS-MKT-035 · Respondent data handling

- **Inventory rows.** O-74, O-75, O-79.
- **Obligation recorded.** Responses and interview records are personal data, and a research
  code of conduct exists (ESO-1, text not read). Interpretation is for `emberdoor-legal`.
- **Requirement.** Each study has a data sheet: where raw responses live, whether they are
  pseudonymised, the consent record, the deletion date, who may read them. With
  `research.survey.responsesOutsideRepo`, a raw response file inside the repository fails. A
  study past its deletion date is reported by the `review-due` sweep.
- **Acceptance criteria.**
  1. Given a data sheet with location, consent record and a future deletion date, when
     `node plugins/emberdoor-research/scripts/check-study-data.mjs <dir>` runs, then it exits 0.
  2. Given a raw response file tracked in the repository while the key is true, then it exits 1.
  3. Given a deletion date of yesterday, then it exits 1.
  4. Given no data sheet, then it exits 2.
- **Depends on:** shipped `privacy-review`, `review-due.mjs`. **Priority:** should.

---

## 8. Boundaries

Emberdoor's standing rule applies to each department of this slice: output never asserts
compliance or a professional opinion from an absence of evidence, and never states a rate,
threshold, deadline or legal citation as fact without a dated source. A check that cannot find
the rule for a market exits 2 and says so; it does not pass.

### 8.1 Regulated and professional work in this slice

| Area | What Emberdoor may do | What Emberdoor must never claim or do | Hand-off |
|---|---|---|---|
| Advertising claims and substantiation | keep a claim ledger; require evidence of the right kind per claim class (REQ-CONS-MKT-005); raise `ask` on unsupported patterns | that copy "complies" with advertising law or a self-regulatory code; that a claim is true because no check fired (`guard-claims.mjs` says of itself that a silent run means "nothing obvious") | `emberdoor-legal`; pointer ICC-1 (Code text not read) |
| Endorsements, influencers, reviews | keep the partnership register and the disclosure flag; hold disclosure wording as dated data per channel and market (REQ-CONS-MKT-014) | that a disclosure is sufficient in a given market; wording stated from memory. The one dated source read is FTC-1 (United States; Guides "revised in 2023"); the EU pointer is the roadmap's C-23 | `emberdoor-legal` |
| Marketing consent and customer data | record a consent basis per segment and message; map customer fields to tools and deletion paths (REQ-CONS-MKT-019, -020) | that a lawful basis is valid; that a legitimate-interest balance holds | `emberdoor-legal:privacy-engineer` |
| Environmental and sustainability claims | require a measurement artefact and raise a signal for each such claim | that a product is "green", "neutral" or similar; ICC-1 lists environmental claims as a covered topic and no rule was read | `emberdoor-legal` |
| Pricing and promotions | keep the price book and promotion register; compute stacking against a floor the owner set; route each change (REQ-CONS-MKT-022) | advice on competition law, price-reduction announcements, contests or sweepstakes; any statement that a price practice is lawful. FTC-1 has a section on social media contests; nothing else was read | `emberdoor-legal` |
| Loyalty schemes | hold rules as data tied to the published terms; count outstanding units (REQ-CONS-MKT-032) | the accounting value of outstanding points, a tax treatment, or the validity of a terms change | accounting (M18), `emberdoor-legal` |
| Financial figures in marketing and sales | cite an `estimate.v1` or a price-book version | a forecast, a return or a saving presented without its source; financial advice to a customer | `emberdoor-economics` |
| Health, medical and wellness communication | nothing specific to the sector in this slice | any health claim, clinical statement or patient-directed message as fit to publish. Three firms list health as its own service line (HAV-1, IPG-1, PG-1), which is why it is not inventoried here | the industry-verticals slice; a qualified professional |
| Public affairs and lobbying | draft a position paper for a named human to use | contact with an official on the user's behalf; any statement about registration or reporting duties | a lawyer |
| Crisis and litigation communication | draft a holding statement bound to the incident record, separating known from unknown (REQ-CONS-MKT-030) | a cause, a liability position or an apology with legal effect, without the named approver; anything during a dispute without counsel | `emberdoor-legal`; counsel |
| Customer service statements | bind policy and price statements to a policy file and version (M27); bind an assistant's answers the same way (REQ-CONS-MKT-028) | a refund, a credit or a contractual promise issued without confirmation; the legal effect of an assistant's statement (the roadmap holds the one case it knows of as `[UNVERIFIED]`) | Tier 2 confirmation; `emberdoor-legal` |
| Market research | check the brief and questionnaire; compute from raw responses with n and base; exclude synthetic rows (REQ-CONS-MKT-033 to -035) | that a non-probability sample represents a population; that a result is "significant" without the test and its inputs; that model-generated respondents are evidence | `emberdoor-data:data-analyst`; pointer ESO-1 |
| Accessibility of the interface | audit against the success criteria and draft a statement from the evidence (shipped) | a conformance claim wider than what was tested | `emberdoor-legal:accessibility-compliance-analyst` |
| Marketing to children and teenagers | flag a segment whose rule names minors and raise a signal | anything about what is permitted; ICC-1 lists it as a covered topic and no rule was read | `emberdoor-legal` |

Three limits hold across the table:

1. **Money.** A budget, bid or campaign-status change is an irreversible outward action. It is
   denied without an approved ceiling and confirmed each time (REQ-CONS-MKT-016). An agent with
   payment authority is declined by the roadmap (§9, "Not now").
2. **Speech in the user's name.** Publishing, replying, mailing and inviting are outward actions
   confirmed each time through the connector gate, with a ledger row (shipped).
3. **Evidence.** Model-generated input is never evidence. `evidence-grader` already says so for
   business claims; REQ-CONS-MKT-007, -023 and -034 carry the rule into segments, journey pain
   points and survey figures. One firm presents "human and synthetic data" as a strength (KAN-2);
   Emberdoor labels the synthetic part and keeps it out of each figure.

### 8.2 Personal-project scale

What of a global firm's offering makes sense for one person or a small team, and what does not.

| Makes sense at this scale | Why | Where |
|---|---|---|
| Positioning, a period plan, a segment register | one person can hold them, and they stop effort being spread across audiences nobody verified | shipped growth skills; REQ-CONS-MKT-006, -007 |
| A brief, copy with a claim ledger, an asset rights register | the cost of one unsupported claim or one unlicensed image falls on the person, not on a legal department | REQ-CONS-MKT-005, -009, -011 |
| A content calendar, drafted replies, a listening digest in counts | a single maintainer answers the public alone; drafts and confirmation fit that | M26; REQ-CONS-MKT-012, -013 |
| A small media plan with a ceiling and a pacing check | a personal card is the budget; an overspend is felt at once | REQ-CONS-MKT-015, -016 |
| The lint of the built site and a search export | free, local and repeatable | shipped reference; M25 |
| A tracking plan, a customer data map, a message register | three or four tools already hold customer data in a one-person business | REQ-K410B-016; REQ-CONS-MKT-018 to -020 |
| Pipeline lint, price book, promotion register, catalogue check | a wrong price or a stacked discount costs real money at any size | M24; REQ-CONS-MKT-021, -022 |
| A journey map and a service blueprint | with one person in each role, the map is the only place the hand-offs are written down | REQ-CONS-MKT-023, -024 |
| Interface review, tokens, accessibility | shipped | `emberdoor-dev` |
| Support macros bound to policy, an SLA clock, a guarded assistant | a small product often puts an assistant in front of customers before it has a support team | M27; REQ-CONS-MKT-027, -028 |
| An announcement pack and a holding statement | a maintainer announces and apologises in person | REQ-CONS-MKT-029, -030 |
| A small survey, checked and reported with its base | twenty honest answers with n printed beat a percentage with no base | REQ-CONS-MKT-033 to -035 |

| Does not make sense at this scale | Why |
|---|---|
| Media buying at volume, programmatic trading desks, retail media networks (O-24, O-28) | the value is buying power and inventory access; the pages cite tens of billions in media investment (OMC-7) |
| Identity graphs and audience data platforms (O-29) | billions of identifiers (OMC-2) are neither needed nor appropriate for one project to hold |
| Production studios, experiential, sponsorship (O-12, O-16) | physical capacity and negotiated rights |
| Contact-centre platforms, field service, managed customer operations (O-61, O-63, O-64) | a seated workforce; the firms describe running the function for the client (CAP-1, ACN-5) |
| Standing panels, brand trackers, audience measurement, mystery shopping, opinion polling (O-72, O-76, O-78, O-81) | continuous human fieldwork on a recruited sample |
| Brand valuation and proprietary trust scores (O-05, O-10) | a benchmark database and an expert's opinion |
| Marketing operating-model transformation, design capability building (O-07, O-53) | change in an organisation of people; one person has no department to reorganise |
| Public affairs and litigation communication (O-67, O-69) | relationships, registration duties and privilege |
| Data monetisation (O-38) | no audience of a size worth selling, and it should not be sold on an agent's judgement |

---

## 9. Cross-department flows

Three scenarios at personal-project scale. An arrow is a hand-off with the contract in brackets.
`[T2]` marks an outward action confirmed by a person through the connector gate.

### 9.1 A solo maintainer adds a paid tier to an open source tool

```
growth: position-project ──[adr.v1]──► A Strategy: define-segments, plan-marketing
                                          │ [plan.v1 → estimate.v1]      ▲ [review.v1 + grades]
                                          ▼                              │
                           economics: business-plan            M Research: design-survey,
                                          │ [estimate.v1]                  report-survey  [T2 invite]
                                          ▼
G Sales: price book v1, plan-promotion ──[change-impact.v1: touches A, B, J, L, accounting, legal]
     │                                         │
     │ [invoice-intent, M18]                   ├─► legal: privacy-review of the data map  [finding.v1]
     ▼                                         │
accounting                                     ▼
                           A Strategy ──[brief.v1]──► B Content: draft-copy
                                                        │  H-3 brief gate, H-2 claim gate,
                                                        │  check-claims (price class → price book v1)
                                                        ▼
                           F Martech: tracking plan, register-lifecycle  (consent basis per message)
                                                        │
                           C Social: plan-social ──[T2 publish]──► public
                           K Comms: prepare-announcement (embargo) ──[T2 publish]
                                                        │
                           J Support: macros cite policy/pricing.md@1; check-assistant → needs-eval
                                                        │ [review.v1: ticket categories, CSAT with n]
                                                        ▼
                           H Experience: map-journey updated ──[requirement.v1]──► I Product: ux-review
                                                        │
                           business: decision-steward records the expected result and the review date
```

What the gates stop in this flow: copy stating a price not in the price book (exit 1); a
lifecycle email with no stop mechanism (exit 1); the assistant going live after the pricing
policy changed (exit 1); an announcement published before its embargo (deny).

### 9.2 A two-person team surveys users before building a feature

```
pmo: write-requirements (open question) ──[handoff.v2]──► M Research: write-brief --for research
                                                             │ [brief.v1]
                                                             ▼
                                         survey-methodologist: review-questionnaire [review.v1]
                                                             │
                                         legal: privacy-engineer on the study data sheet [finding.v1]
                                                             │
                                         send invitations  [T2, irreversible class]
                                                             │ raw responses stay outside the repository
                                                             ▼
                                         report-survey (n and base; synthetic rows excluded)
                                                             │ [review.v1]
                                                             ▼
                                         business: grade-evidence (A to E per claim)
                                                             │
                 ┌───────────────────────────────────────────┼─────────────────────────────┐
                 ▼                                           ▼                             ▼
   A Strategy: segments.json updated          H Experience: journey pain points     pmo: requirement.v1
   (grade recorded per segment)               with graded evidence                  with acceptance criteria
                                                             │ [requirement.v1]            │
                                                             ▼                             ▼
                                              I Product: ux-review, check-ui-states   dev: implementation
```

What the gates stop: a questionnaire with no consent text (exit 1); a percentage from a subgroup
below the configured base (suppressed); a segment justified only by model-generated personas
(exit 1); a response file committed to the repository (exit 1).

### 9.3 A defect reaches users of a small product

```
quality: incident opened, sre-planner assigns roles
     │ [handoff.v2, awaiting-reply: confirmed facts]
     ▼
K Comms: draft-holding-statement --incident <id>
     │  check-statement: known / unknown / next update; no cause without a postmortem
     │ [signal.v1] ──► legal (notification duties belong to M39)
     ▼
named human approves ──[T2 publish]──► status page, C Social
     │
     ├─► J Support: macro for the incident cites the statement file and version
     │        │ [review.v1: ticket counts by category]
     │        ▼
     │   C Social: draft-replies cite the statement; support cases handed to J [handoff.v2]
     │
quality: postmortem published internally
     │ [review.v1]
     ▼
K Comms: prepare-announcement (public summary; each factual sentence in the ledger)
     │
     ├─► L Loyalty: a goodwill credit proposed ──[change-impact.v1: accounting, legal]──[T2 issue]
     ▼
H Experience: journey stage "recover" gains the failure path (blueprint-service)
business: decision-steward records what was promised publicly and when it is reviewed
```

What the gates stop: a statement that names a cause before the postmortem exists (exit 1); a
reply that promises a refund with no policy source (exit 1); a credit issued without confirmation
(ask, with a ledger row).

---

## 10. Risks

| # | Risk | Evidence | Control in this design | Residual |
|---|---|---|---|---|
| R-1 | Roles that are never used. | The brief states that an audit of a real agent fleet on 2026-10-29 found 47 of 121 role files never used. `plugins/emberdoor-business/references/evidence.md` records the same audit as "Declared dormant: 47 of 121", with one of the 47 showing any trace of use. | 11 new agents for 13 departments; two departments get none; each agent names the task only it fits and a counted signal (REQ-CONS-MKT-002); a catalogue task and a check must exist first (REQ-CONS-MKT-001). | The dormancy age is a judgement (Q-MKT-03). A role can be used and still be useless; the count measures use, not value. |
| R-2 | Breadth before validation. | Decision D24 gates Phase 2 behind Track V; the brief says construction starts now. | This document designs and does not schedule. The conflict is Q-MKT-01. | If construction starts now, 3 incubating plugins and 35 requirements enter a tree whose showcase is three plugins (D23). |
| R-3 | One plugin hosting seven departments. | `emberdoor-marketing` in §6.1; the roadmap's R13 for `emberdoor-dev`. | Department boundaries are data (REQ-CONS-MKT-001), so a split is a move. | The plugin's description must stay a usable retrieval key (Q-MKT-14). |
| R-4 | A check that passes is read as "compliant". | `guard-claims.mjs` warns of exactly this; the same holds for consent, disclosure and promotion checks. | Each regulatory requirement checks that evidence exists and exits 2 when the rule for a market is not found. | Users may still read exit 0 as approval; the limits page (M89) must say so per department. |
| R-5 | Evidence for this document is uneven. | 5 of 26 named firms are listing-only; roles, steps and controls are mostly unpublished (§4). | Listing sources are marked and never sole support for a design choice; the department design is derived from Emberdoor's own gates. | A practitioner review (Track E, E1) is still needed for each department. |
| R-6 | Outward actions multiply. | This slice adds replies, mailings, invitations, spend changes, catalogue updates and credits. | Each is a class in data (REQ-CONS-MKT-004) behind the shipped connector gate; spend needs a ceiling (REQ-CONS-MKT-016). | Confirmation fatigue: many prompts per day train a person to approve without reading. Gate telemetry (M100) is where that is measured. |
| R-7 | Synthetic research presented as research. | One firm markets synthetic data (KAN-2). | `origin` is mandatory and synthetic rows are excluded (REQ-CONS-MKT-034). | A user can mislabel rows; the check cannot detect it. |
| R-8 | Names and structures go stale. | Interpublic's address now serves Omnicom's site (§3.4); several slice names differ from the pages. | Each structural statement carries a source id and today's date. | The inventory is a snapshot of 2026-12-08. |
| R-9 | Customer data spreads into the repository. | Exports of tickets, contacts, responses and posts are the Tier 0 input of many checks here. | Counts only (REQ-CONS-MKT-013); row numbers instead of addresses in output (REQ-CONS-MKT-031); responses outside the repository (REQ-CONS-MKT-035). | A user can still commit an export; `secret-hygiene` does not look for personal data. |

---

## 11. Open questions for the maintainer

1. **Q-MKT-01.** The brief says construction starts now for each service line; `ROADMAP.md`
   decision D24 (kept by D26) holds Phase 2 behind the Track V gate. Does this slice's
   construction start before the gate, and if so, is D24 superseded for M24 to M27?
2. **Q-MKT-02.** PwC, McKinsey, Edelman, Infosys and TCS refused automated requests; this
   document uses search listings for them and did not retry under a browser identity. Should
   those pages be read through the maintainer's own browser session, or is listing-level
   coverage accepted?
3. **Q-MKT-03.** What are the defaults of `fleet.usageWindowDays` and `fleet.dormantAfterDays`,
   and does a dormant report ever block anything or only inform?
4. **Q-MKT-04.** Department H (customer experience and service design) is hosted in
   `emberdoor-pmo` here. Is that accepted, or does it get its own plugin?
5. **Q-MKT-05.** Does the storefront catalogue check belong to `emberdoor-sales`, or does commerce
   have a different owner in the maintainer's model?
6. **Q-MKT-06.** Department K (communications) is hosted in `emberdoor-marketing`. Is a separate
   owner wanted at the `enterprise` scale profile?
7. **Q-MKT-07.** `journey.json` is read by four plugins. Is it promoted to a kernel contract
   `journey.v1`, or kept as a plugin-local file until usage is observed?
8. **Q-MKT-08.** Spend ceilings: is there a default tolerance for `marketing.spend.tolerance`,
   and under the `solo` profile may the preparer and the approver be the same person?
9. **Q-MKT-09.** Is the promotion price floor a value per product, or a rule (for example, a
   share of the price-book price), and who sets it?
10. **Q-MKT-10.** What is the default of `support.assistant.maxTurnsBeforeHuman`?
11. **Q-MKT-11.** What are the defaults of `support.experience.minResponses` and
    `research.survey.minBase`? The roadmap's Q80 asks the same of experiments; one answer could
    serve both.
12. **Q-MKT-12.** `brief.v1` adds a file to the kernel's schema directory, which `1.0.0` freezes.
    Is a new contract accepted, or is the brief kept plugin-local?
13. **Q-MKT-13.** Should the sibling consulting slices treat Interpublic as part of Omnicom, as
    §3.4 does on the evidence of the redirect?
14. **Q-MKT-14.** `emberdoor-marketing` would host seven departments. Is that accepted, with a
    re-test at the same gate as R13?
15. **Q-MKT-15.** Should Emberdoor ever generate synthetic respondents (labelled and excluded from
    figures), or refuse the task? This document specifies exclusion and does not specify
    generation.
16. **Q-MKT-16.** The AMEC page read today presents "Barcelona Principles 2.0" material; the
    current edition was not established. Is communications measurement worth a research task?
17. **Q-MKT-17.** Seven requirements are `must` (001, 002, 004, 005, 016, 028, 034). Is that set
    accepted as the minimum without which no department of this slice is released?
18. **Q-MKT-18.** The overlap of REQ-CONS-MKT-005, -012, -018, -020, -029, -033 and -034 with
    REQ-K410B-015 to -022 and REQ-ECCS-021 to -023 was checked against their requirement
    paragraphs, not their acceptance criteria. Should the two sets be merged into one numbered
    list per milestone before construction?
19. **Q-MKT-19.** REQ-CONS-MKT-004 and -016 need two additions to the planned connector
    catalogue entry: the `irreversible` list per connector, and a `spend` field map. Is the
    catalogue (M70) the accepted place for both?
20. **Q-MKT-20.** The maintainer chose a complete department per service line, with its own role
    agents. Departments I (product and UX/UI) and L (loyalty and retention) are designed here
    with checks, skills and reused agents, and no agent of their own, because no catalogue task
    was found that a check or an existing agent cannot do (§6.8). Is that accepted, or does each
    department get a role agent regardless?

---

## 12. Checks run on this document

Run on 2026-12-08 in the worktree, with `D=docs/research/consulting/market-customers.md` and
`grep` meaning `/usr/bin/grep`. Outputs are pasted as printed.

| # | What | Command | Output |
|---|---|---|---|
| 1 | source rows of §3.1: total, retrieved, not retrieved | over the lines between the §3.1 and §3.2 headings: `grep -cE '^\| [A-Z]+-[0-9]+ \|'` ; `grep -c '\| retrieved \| 2026'` ; `grep -c '\| not retrieved ('` | `116` ; `76` ; `40` |
| 2 | inventory rows | `grep -c '^\| O-[0-9]' $D` | `82` |
| 3 | verdict totals | `for v in EXISTS PLANNED GAP OUT-OF-REACH; do grep -c "^\| O-[0-9].*\| $v \|" $D; done` | `13` `20` `30` `19` (sum 82) |
| 4 | each source id used in the inventory has a row in §3.1 or §3.2 | ids extracted with `grep -oE '\b[A-Z]{2,5}-(S\|[0-9]+)\b'` from the inventory rows, requirement ids removed, each looked up as `^\| <id> \|` | no id missing |
| 5 | requirement headings and index rows | `grep -c '^#### REQ-CONS-MKT-' $D` ; `grep -cE '^\| 0[0-9]{2} \|' $D` | `35` ; `35` |
| 6 | priorities | index rows ending in `must`, `should`, `could` | `7` `19` `9` (must = 20%) |
| 7 | kinds | index rows by kind | functional `30`, constraint `1`, regulatory `4` |
| 8 | each requirement cited in the inventory is defined; each defined requirement is cited at least once outside its own heading | lookup of each `REQ-CONS-MKT-NNN` | none undefined; none uncited |
| 9 | new agents, new skills | rows of the two tables in §6.2 and §6.3 | `11` ; `28` |
| 10 | hooks and checks | `grep -c '^\| H-[0-9]' $D` ; `grep -c '^\| C-[0-9]' $D` ; checks marked `new:` and `planned:` | `3` ; `31` ; `27` and `4` |
| 11 | blocked-word scan of §7 | the first-pass expression of `write-requirements` step 5 | zero hits |
| 12 | "support", "handle", "manage" in §7 | same section, department nouns filtered out | 3 lines: "handle" twice as the noun for a social account name, "support" once as the department. None is a verb standing for an unspecified behaviour |
| 13 | "all", "any", "every" in §7 | same section | 4 lines: "any law or code" inside a negation; "all" twice as the value of the Line column (the 13 lines of §6.1, a closed set); "All" once as an inventory reference. None is an unbounded quantifier in a criterion |
| 14 | compound titles | titles containing "and" | 9 (002, 014, 015, 018, 025, 027, 029, 033, 034). Each names one data file and one check; they were kept whole. 015, 027 and 033 are the candidates to split when the work is groomed |
| 15 | traceability | `grep -rEo '@REQ-CONS-MKT-[0-9]{3}' --include='*.test.*' --include='*.spec.*' plugins scripts \| wc -l` | `0`. Coverage gaps: 35 of 35, 7 of them `must`. No test exists because nothing is built; orphan tests: 0 |
| 16 | repository validator after adding this file | `node scripts/validate-assets.mjs` | "All assets conform to AUTHORING.md." |

**What was not checked.** Contradiction with `docs/requirements/` was not checked beyond the
`REQ-K410B-*` ids the roadmap cites. `gh` was not consulted, so nothing here says whether an item
is already tracked as an issue. No artefact was written to the blackboard or to project memory:
this document is the only output. The requirements were not validated against
`requirement.v1`, because they are written in the document form the parity analyses use, with the
`REQ-CONS-MKT` prefix the brief assigns; rendering them as `requirement.v1` is a step for the
milestone that adopts them.
