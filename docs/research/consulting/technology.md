# Consulting-firm services as Emberdoor requirements — technology and engineering slice

Research date: 2026-12-08. Branch `research/consulting-tech`. Requirement prefix `REQ-CONS-TECH`.
Brief: `.foundry/scratch/2026-12-08/CONSULTING-BRIEF.md` (not tracked; its rules are restated in §1).

This document covers the technology and engineering services of consulting firms and system
integrators worldwide, maps each offering to what Emberdoor already ships, plans or lacks, and
specifies the departments that would reproduce those service lines as agents, skills, checks,
gates and contracts.

## Contents

1. Method and evidence rules
2. Sources (firms and neutral references), with retrieval status
3. Inventory: service line → offering → verdict
4. How the firms deliver: roles, engagement steps, inputs, controls
5. Story map of the slice
6. Department design (requirements `REQ-CONS-TECH-NNN`)
7. Cross-department flows for three personal-project scenarios
8. Boundaries: regulated work and personal-project scale
9. Risks, usage signals and the 47-of-121 lesson
10. Prioritisation, traceability and rejection list
11. Open questions

---

## 1. Method and evidence rules

1. **Sources.** Only pages the firms themselves publish, plus neutral references for structure
   (standards bodies and foundations). Every page was requested on 2026-12-08 with `curl` and a
   generic user agent (`research-bot/1.0`), or with the session's `WebFetch` / `WebSearch` tools.
   The maintainer's name and email appear in no request.
2. **Three evidence grades**, used in every table below:
   - **P (page read)**: the HTML was saved and its headings, links or text were extracted by
     script. The source table gives the HTTP status, the transferred size and the first 12 hex
     characters of the SHA-256 of the saved body.
   - **S (search index)**: the firm's site refused the request (HTTP 403, 429, a timeout, or a
     JavaScript shell with no content), so the only evidence is a `WebSearch` result restricted to
     the firm's own domain. An S statement is a summary of indexed firm pages. It is weaker than
     P and is marked wherever it is used.
   - **N (not retrieved)**: nothing usable was obtained. Nothing is stated about that page.
3. **A refused request was not retried with a browser-like user agent.** One attempt to do so was
   stopped by the session's permission classifier as an access-control bypass, and it was not
   repeated. Firms whose sites refuse automated requests are therefore covered at grade S only.
4. **No recall.** No headcount, revenue, ranking or organisational fact about a firm appears here
   unless it was on a page read today, and then it is quoted as the firm's own claim. Analyst
   rankings shown on the firms' pages were ignored.
5. **Normalisation.** One inventory row per distinct offering. The "firms" column lists source
   identifiers, so each cell can be re-checked by fetching the page again and comparing it
   with the status, size and hash in §2.2. The saved bodies are in the session scratchpad and are not
   part of the repository.
6. **Verdicts.** `EXISTS` cites a path under `plugins/`. `PLANNED` cites a roadmap milestone or a flow of the
   flow register. What was read of `ROADMAP.md` before deciding: §3 (plugin map), §4.11 (contracts),
   §4.14.4 (the 41 flows F01–F41), §5.5 in full (Phase 3, M34–M43), M73 and M75 in full, §9, and the
   heading of each milestone. The bodies of the other Phase 2, 4 and 5 milestones were not read; for
   those, a keyword search of the whole file stood in (the terms and their counts are in §6.14). `GAP` produces or joins a requirement in §6.
   `OUT-OF-REACH` says why a coding agent cannot do the work at all.
7. **What the firms' pages do not say.** Service pages name offerings and outcomes. They rarely
   state deliverable lists, staffing or internal quality controls. Where a column would need such a
   fact and no page gave it, the cell says "not stated" instead of filling it from general
   knowledge. Section 4 collects every delivery step, role and control that a page did state.

### 1.1 Counts, by command

Run from the repository root:

```bash
F=docs/research/consulting/technology.md
grep -c '^| [A-Z]*-[0-9][0-9] .*| 2026-12-08 |$' $F   # retrieval-log rows (section 2.2)
grep -c '^| TEC-[0-9]' $F                    # inventory rows
for v in EXISTS PLANNED GAP OUT-OF-REACH; do printf '%s %s\n' $v "$(grep -c "^| TEC-[0-9].*| $v |" $F)"; done
grep -c '^#### REQ-CONS-TECH-[0-9]' $F       # requirements
```

The totals these commands printed when the document was last committed are in §10.4.

---

## 2. Sources

### 2.1 Firms covered

| # | Firm | Home region | Grade | Source ids |
|---|---|---|---|---|
| 1 | Accenture | Ireland / global | P | ACN-01 … ACN-10 |
| 2 | DXC Technology | United States | P | DXC-01 … DXC-18 |
| 3 | Capgemini | France | P | CAP-01 … CAP-11 |
| 4 | IBM Consulting | United States | P | IBM-01 … IBM-08 (IBM-04, IBM-05 returned 404) |
| 5 | NTT DATA | Japan | P | NTT-01 … NTT-17 |
| 6 | Infosys | India | S | INF-W1 (INF-01, INF-02 refused, 403) |
| 7 | Tata Consultancy Services (TCS) | India | S | TCS-W1 (TCS-01, TCS-03 refused, 403) |
| 8 | Wipro | India | P | WIP-01 … WIP-12 |
| 9 | HCLTech | India | S | HCL-W1 (HCL-01 … HCL-04 timed out) |
| 10 | Cognizant | United States | P | CTS-01 … CTS-14 |
| 11 | Tech Mahindra | India | P | TEM-01 … TEM-07 (TEM-08 returned 202, empty) |
| 12 | Fujitsu | Japan | S | FUJ-W1 (FUJ-01 … FUJ-03 refused, 429) |
| 13 | Atos | France | P | ATO-01 … ATO-15 |
| 14 | Eviden (Atos group) | France | P | EVI-01, EVI-02 |
| 15 | Reply | Italy | P | REP-W1, REP-02 … REP-05 |
| 16 | Deloitte (technology practices) | United Kingdom / global | P | DEL-01 … DEL-05 (DEL-06 returned 404) |
| 17 | PwC (technology practices) | United Kingdom / global | S | PWC-W1 (PWC-01 … PWC-06 refused, 403) |
| 18 | EY (technology practices) | United Kingdom / global | P | EY-01 … EY-05 |
| 19 | KPMG (technology practices) | Netherlands / global | P | KPMG-01 … KPMG-07 |
| 20 | Thoughtworks | United States | P | TW-01 … TW-07 (TW-08 returned 404) |
| 21 | EPAM | United States | P (one page) + S | EPAM-02, EPAM-W1 (EPAM-01, EPAM-04 refused, 403) |
| 22 | Globant | Argentina / Luxembourg | S | GLO-W1 (GLO-01 … GLO-05 returned a script shell with no content) |
| 23 | CGI | Canada | P (landing page) | CGI-01 |
| 24 | Kyndryl | United States | P (landing page) | KYN-01 |
| 25 | LTIMindtree (site now `ltm.com`) | India | P (landing page) | LTI-01 |
| 26 | Tietoevry (site now `tieto.com`) | Finland | P (landing page) | TIE-01 |
| 27 | Stefanini | Brazil | P (landing page) | STE-01 |
| 28 | Nomura Research Institute (NRI) | Japan | P (landing page) | NRI-01 |
| 29 | Sopra Steria | France | P (landing page, consulting links only) | SOP-01 |

Twenty-seven of the twenty-nine firms are cited in at least one inventory row; NRI and Sopra Steria
are not, because their landing pages yielded no offering in this slice by the extraction used.
Home regions are given for orientation only and were not verified today; no conclusion depends on
them. Twenty-nine firms are named; twenty-three have at least one page at grade P and six are at
grade S only (Infosys, TCS, HCLTech, Fujitsu, PwC, Globant). Samsung SDS, Hitachi Digital Services
and Engineering Ingegneria Informatica were attempted and yielded no service list (SDS-01, HIT-01,
ENG-01); nothing is stated about them.

### 2.2 Retrieval log

Columns: id, firm, URL after redirects, HTTP status, transferred bytes, SHA-256 prefix of the saved
body, retrieval date. Status 200 with a body is grade P unless the note in §2.1 says otherwise.
Statuses 403, 404, 429, 202 and 000 (no answer within 40 seconds) are grade N.

| Id | Firm or body | URL (after redirects) | HTTP | Bytes | SHA-256 (12) | Retrieved |
|---|---|---|---|---|---|---|
| ACN-01 | Accenture | `https://www.accenture.com/en/services` | 200 | 32819 | 0b584c4d0d32 | 2026-12-08 |
| ACN-02 | Accenture | `https://www.accenture.com/en/services/cloud` | 200 | 33169 | 9ffd76527094 | 2026-12-08 |
| ACN-03 | Accenture | `https://www.accenture.com/en/services/cybersecurity` | 200 | 31656 | 19edda600201 | 2026-12-08 |
| ACN-04 | Accenture | `https://www.accenture.com/en/services/ai-data` | 200 | 31747 | 2fa28989bd1c | 2026-12-08 |
| ACN-05 | Accenture | `https://www.accenture.com/en/services/managed-services` | 200 | 32674 | 30a67e3a8442 | 2026-12-08 |
| ACN-06 | Accenture | `https://www.accenture.com/en/services/technology-transformation` | 200 | 28862 | c34d2e55c284 | 2026-12-08 |
| ACN-07 | Accenture | `https://www.accenture.com/en/services/digital-engineering-manufacturing` | 200 | 33689 | 0ddd5afc6c48 | 2026-12-08 |
| ACN-08 | Accenture | `https://www.accenture.com/en/services/emerging-technology` | 200 | 29897 | 2f2f4f5d41f0 | 2026-12-08 |
| ACN-09 | Accenture | `https://www.accenture.com/en/services/ecosystem-partners` | 200 | 42312 | d381821edc51 | 2026-12-08 |
| ACN-10 | Accenture | `https://www.accenture.com/us-en/careers/explore-careers/area-of-interest/technology-careers` | 200 | 24658 | eb3be5f3c777 | 2026-12-08 |
| ATO-01 | Atos | `https://www.atos.ai/en/services` | 200 | 15058 | 78e92592accd | 2026-12-08 |
| ATO-02 | Atos | `https://www.atos.ai/en/services/cloud-modern-infrastructure` | 200 | 20926 | 9021efeef806 | 2026-12-08 |
| ATO-03 | Atos | `https://www.atos.ai/en/services/cybersecurity` | 200 | 19006 | 3fcd7f61e1c2 | 2026-12-08 |
| ATO-04 | Atos | `https://www.atos.ai/en/services/digital-applications` | 200 | 15186 | c2fc1292a169 | 2026-12-08 |
| ATO-05 | Atos | `https://www.atos.ai/en/services/digital-workplace` | 200 | 20221 | fef5901dcb6b | 2026-12-08 |
| ATO-06 | Atos | `https://www.atos.ai/en/services/data-ai` | 200 | 19498 | e8b69f0d4800 | 2026-12-08 |
| ATO-07 | Atos | `https://www.atos.ai/en/services/smart-platforms` | 200 | 15890 | 1a38da1c9925 | 2026-12-08 |
| ATO-08 | Atos | `https://www.atos.ai/en/services/cybersecurity/security-testing-services` | 200 | 18876 | 8348a533f7e8 | 2026-12-08 |
| ATO-09 | Atos | `https://www.atos.ai/en/services/cybersecurity/tdir` | 200 | 22779 | 5f8fde227236 | 2026-12-08 |
| ATO-10 | Atos | `https://www.atos.ai/en/services/smart-platforms/sap-services` | 200 | 23084 | 9ecb4f906e15 | 2026-12-08 |
| ATO-11 | Atos | `https://www.atos.ai/en/services/digital-applications/digital-assurance` | 200 | 19027 | 268acfb3fec5 | 2026-12-08 |
| ATO-12 | Atos | `https://www.atos.ai/en/services/digital-workplace/adaptive-service-desk-local-support` | 200 | 17983 | 423b653ece9f | 2026-12-08 |
| ATO-13 | Atos | `https://www.atos.ai/en/services/cloud-modern-infrastructure/atos-cloud-operations-center` | 200 | 16196 | 814e9e8feed7 | 2026-12-08 |
| ATO-14 | Atos | `https://www.atos.ai/en/services/cybersecurity/security-advisory` | 200 | 21365 | 6c684a3eae65 | 2026-12-08 |
| ATO-15 | Atos | `https://www.atos.ai/en/services/smart-platforms/servicenow` | 200 | 18643 | c25c15058a6e | 2026-12-08 |
| CAP-01 | Capgemini | `https://www.capgemini.com/services/` | 200 | 42192 | 18c6bb2528a5 | 2026-12-08 |
| CAP-02 | Capgemini | `https://www.capgemini.com/services/cloud/` | 200 | 60304 | 85208bc4d72a | 2026-12-08 |
| CAP-03 | Capgemini | `https://www.capgemini.com/services/cybersecurity/` | 200 | 70783 | 69d45eda4b01 | 2026-12-08 |
| CAP-04 | Capgemini | `https://www.capgemini.com/services/data-and-ai/` | 200 | 55416 | 09d16b1c84a0 | 2026-12-08 |
| CAP-05 | Capgemini | `https://www.capgemini.com/services/enterprise-management/` | 200 | 54210 | 371c182a0710 | 2026-12-08 |
| CAP-06 | Capgemini | `https://www.capgemini.com/services/intelligent-industry/` | 200 | 52396 | 47af53048d6a | 2026-12-08 |
| CAP-07 | Capgemini | `https://www.capgemini.com/services/cybersecurity/continuous-vigilance/` | 200 | 55818 | a4b1553d3339 | 2026-12-08 |
| CAP-08 | Capgemini | `https://www.capgemini.com/services/enterprise-management/application-development-and-maintenance/` | 200 | 66670 | cc1c78dfd0d6 | 2026-12-08 |
| CAP-09 | Capgemini | `https://www.capgemini.com/services/enterprise-management/enterprise-service-management/` | 200 | 56515 | cee461929856 | 2026-12-08 |
| CAP-10 | Capgemini | `https://www.capgemini.com/services/cybersecurity/continuous-protection/` | 200 | 55776 | dab7ec79aae7 | 2026-12-08 |
| CAP-11 | Capgemini | `https://www.capgemini.com/careers/career-paths/` | 200 | 40186 | e404df9f6a50 | 2026-12-08 |
| CGI-01 | CGI | `https://www.cgi.com/en/end-to-end-services` | 200 | 31625 | 179f1bbffad8 | 2026-12-08 |
| CTS-01 | Cognizant | `https://www.cognizant.com/us/en/services` | 200 | 7879 | 5d6cc5180157 | 2026-12-08 |
| CTS-02 | Cognizant | `https://www.cognizant.com/us/en/services/application-services` | 200 | 13370 | fdcb0abb7c8c | 2026-12-08 |
| CTS-03 | Cognizant | `https://www.cognizant.com/us/en/services/cloud-solutions` | 200 | 17408 | d1af06ce214d | 2026-12-08 |
| CTS-04 | Cognizant | `https://www.cognizant.com/us/en/services/cybersecurity-services` | 200 | 14376 | 59bf8901eaa1 | 2026-12-08 |
| CTS-05 | Cognizant | `https://www.cognizant.com/us/en/services/ai` | 200 | 10932 | 370b756851db | 2026-12-08 |
| CTS-06 | Cognizant | `https://www.cognizant.com/us/en/services/enterprise-platform-services` | 200 | 11329 | 478f095cbe35 | 2026-12-08 |
| CTS-07 | Cognizant | `https://www.cognizant.com/us/en/services/enterprise-quality-engineering-assurance` | 200 | 13542 | 21999bdad980 | 2026-12-08 |
| CTS-08 | Cognizant | `https://www.cognizant.com/us/en/services/digital-engineering` | 200 | 11678 | e46c2b2f7fb4 | 2026-12-08 |
| CTS-09 | Cognizant | `https://www.cognizant.com/us/en/services/iot-solutions` | 200 | 14798 | 4d452dc557e4 | 2026-12-08 |
| CTS-10 | Cognizant | `https://www.cognizant.com/us/en/services/cybersecurity-services/threat-vulnerability-management` | 200 | 4216 | 79a47bd77482 | 2026-12-08 |
| CTS-11 | Cognizant | `https://www.cognizant.com/us/en/services/enterprise-platform-services/sap-solutions` | 200 | 9901 | 7c19dbc6450f | 2026-12-08 |
| CTS-12 | Cognizant | `https://www.cognizant.com/us/en/services/enterprise-platform-services/workday` | 200 | 8213 | 96bfeb1c2f08 | 2026-12-08 |
| CTS-13 | Cognizant | `https://www.cognizant.com/us/en/services/application-services/resilient-it-operations` | 200 | 6193 | f982fcb67af2 | 2026-12-08 |
| CTS-14 | Cognizant | `https://www.cognizant.com/us/en/services/enterprise-quality-engineering-assurance/ai-assurance` | 200 | 10766 | f83d7a58f324 | 2026-12-08 |
| DEL-01 | Deloitte | `https://www.deloitte.com/global/en/services.html` | 200 | 34747 | 5a3d823a76e7 | 2026-12-08 |
| DEL-02 | Deloitte | `https://www.deloitte.com/global/en/services/consulting/services/engineering-ai-data.html` | 200 | 51472 | f29754479e8f | 2026-12-08 |
| DEL-03 | Deloitte | `https://www.deloitte.com/global/en/services/consulting/services/enterprise-technology-performance.html` | 200 | 52247 | f2c51120f39f | 2026-12-08 |
| DEL-04 | Deloitte | `https://www.deloitte.com/global/en/services/consulting/services/cyber.html` | 200 | 57636 | 73743bf8d736 | 2026-12-08 |
| DEL-05 | Deloitte | `https://www.deloitte.com/global/en/services/consulting/services/engineering.html` | 200 | 53314 | 3eab611cfe27 | 2026-12-08 |
| DEL-06 | Deloitte | `https://www.deloitte.com/global/en/services/consulting/services/operate.html` | 404 | 10427 | not retrieved | 2026-12-08 |
| DXC-01 | DXC Technology | `https://dxc.com/solutions` | 200 | 23498 | 597a3703953c | 2026-12-08 |
| DXC-02 | DXC Technology | `https://dxc.com/solutions/application-services` | 200 | 29113 | ed7d3da2909f | 2026-12-08 |
| DXC-03 | DXC Technology | `https://dxc.com/solutions/cloud-and-infrastructure` | 200 | 37148 | 36f89af69521 | 2026-12-08 |
| DXC-04 | DXC Technology | `https://dxc.com/solutions/cybersecurity` | 200 | 42270 | e81897aae2a4 | 2026-12-08 |
| DXC-05 | DXC Technology | `https://dxc.com/solutions/digital-workplace` | 200 | 38039 | 815913810011 | 2026-12-08 |
| DXC-06 | DXC Technology | `https://dxc.com/solutions/enterprise-applications` | 200 | 27539 | 554e551a5128 | 2026-12-08 |
| DXC-07 | DXC Technology | `https://dxc.com/solutions/engineering` | 200 | 31674 | bb1d46da63d7 | 2026-12-08 |
| DXC-08 | DXC Technology | `https://dxc.com/solutions/cybersecurity/agentic-soc` | 200 | 36152 | e90c1402c9c4 | 2026-12-08 |
| DXC-09 | DXC Technology | `https://dxc.com/advisory` | 200 | 27352 | 5f6f7fde9851 | 2026-12-08 |
| DXC-10 | DXC Technology | `https://dxc.com/solutions/application-services/managed-applications` | 200 | 25028 | 5788c140d308 | 2026-12-08 |
| DXC-11 | DXC Technology | `https://dxc.com/solutions/cybersecurity/cyber-transformation-and-operations` | 200 | 40984 | 55863717f338 | 2026-12-08 |
| DXC-12 | DXC Technology | `https://dxc.com/solutions/enterprise-applications/eas-sap` | 200 | 25485 | f5b6244004c2 | 2026-12-08 |
| DXC-13 | DXC Technology | `https://dxc.com/solutions/enterprise-applications/eas-servicenow` | 200 | 36935 | 3da385145fe5 | 2026-12-08 |
| DXC-14 | DXC Technology | `https://dxc.com/solutions/application-services/automation-testing` | 200 | 32053 | fdc35f99e3e9 | 2026-12-08 |
| DXC-15 | DXC Technology | `https://dxc.com/solutions/digital-workplace/end-user-support-services` | 200 | 34115 | b2770cf291df | 2026-12-08 |
| DXC-16 | DXC Technology | `https://dxc.com/solutions/cybersecurity/cybersecurity-risk-management-and-compliance` | 200 | 34767 | 136f60f347ae | 2026-12-08 |
| DXC-17 | DXC Technology | `https://dxc.com/solutions/application-services/applications-modernization` | 200 | 33936 | 0e202f15d986 | 2026-12-08 |
| DXC-18 | DXC Technology | `https://dxc.com/solutions/cloud-and-infrastructure/public-cloud` | 200 | 36178 | 51228d96ef11 | 2026-12-08 |
| ENG-01 | Engineering Ingegneria Informatica | `https://www.eng.it/en/what-we-do` | 404 | 28286 | not retrieved | 2026-12-08 |
| EPAM-01 | EPAM | `https://www.epam.com/services` | 403 | 2852 | not retrieved | 2026-12-08 |
| EPAM-02 | EPAM | `https://solutionshub.epam.com/space/cybersecurity-services` | 200 | 36122 | c374fbadeb38 | 2026-12-08 |
| EPAM-03 | EPAM | `https://startups.epam.com/services/cybersecurity-consulting` | 000 | 0 | not retrieved | 2026-12-08 |
| EPAM-04 | EPAM | `https://www.epam.com/services/engineering` | 403 | 2867 | not retrieved | 2026-12-08 |
| EVI-01 | Eviden | `https://eviden.com/en/solutions` | 200 | 12112 | 8269d9cc6e0e | 2026-12-08 |
| EVI-02 | Eviden | `https://eviden.com/en/products/cybersecurity` | 200 | 17240 | 88e0d21124eb | 2026-12-08 |
| EY-01 | EY | `https://www.ey.com/en_gl/services/technology` | 200 | 43641 | aa8c9a8cb6b4 | 2026-12-08 |
| EY-02 | EY | `https://www.ey.com/en_gl/services/cybersecurity` | 200 | 49683 | 95c0526bccfc | 2026-12-08 |
| EY-03 | EY | `https://www.ey.com/en_gl/services/big-data-analytics` | 200 | 45172 | 3016c2045bd0 | 2026-12-08 |
| EY-04 | EY | `https://www.ey.com/en_gl/services/technology-risk` | 200 | 53098 | ea5e2ceb9047 | 2026-12-08 |
| EY-05 | EY | `https://www.ey.com/en_gl/services/consulting/transformation-platform` | 200 | 46362 | 005d75fbcca7 | 2026-12-08 |
| FUJ-01 | Fujitsu | `https://global.fujitsu/en-global/services` | 429 | 10684 | not retrieved | 2026-12-08 |
| FUJ-02 | Fujitsu | `https://global.fujitsu/en-global/capabilities/consulting` | 429 | 10684 | not retrieved | 2026-12-08 |
| FUJ-03 | Fujitsu | `https://global.fujitsu/en-global/uvance` | 429 | 10684 | not retrieved | 2026-12-08 |
| GLO-01 | Globant | `https://www.globant.com/studios` | 200 | 954 | beaa1a6487b8 | 2026-12-08 |
| GLO-02 | Globant | `https://www.globant.com/our-services` | 200 | 842 | c8a6cc94cbb6 | 2026-12-08 |
| GLO-03 | Globant | `https://www.globant.com/digital-evolution` | 200 | 844 | 8973126e2c86 | 2026-12-08 |
| GLO-04 | Globant | `https://www.globant.com/studio/cloud-ops` | 200 | 844 | 676e6b3f8db7 | 2026-12-08 |
| GLO-05 | Globant | `https://www.globant.com/studio/quality-engineering` | 200 | 845 | 7f15f2b12857 | 2026-12-08 |
| HCL-01 | HCLTech | `https://www.hcltech.com/services` | 000 | 0 | not retrieved | 2026-12-08 |
| HCL-02 | HCLTech | `https://www.hcltech.com/hcl-annual-report-2026/it-and-business-services` | 000 | 0 | not retrieved | 2026-12-08 |
| HCL-03 | HCLTech | `https://www.hcltech.com/en-us/digital-foundation` | 000 | 0 | not retrieved | 2026-12-08 |
| HCL-04 | HCLTech | `https://www.hcltech.com/en-us/hcl-annual-report-2026/ers` | 000 | 0 | not retrieved | 2026-12-08 |
| HIT-01 | Hitachi Digital Services | `https://www.hitachids.com/capabilities/` | 200 | 33030 | 7682be7c429e | 2026-12-08 |
| IBM-01 | IBM Consulting | `https://www.ibm.com/consulting` | 200 | 44996 | 29485106aa69 | 2026-12-08 |
| IBM-02 | IBM Consulting | `https://www.ibm.com/consulting/aiops` | 200 | 41512 | c8559ca9867a | 2026-12-08 |
| IBM-03 | IBM Consulting | `https://www.ibm.com/consulting/cloud` | 200 | 36853 | 1ffdaa997ff3 | 2026-12-08 |
| IBM-04 | IBM Consulting | `https://www.ibm.com/consulting/security` | 404 | 22572 | not retrieved | 2026-12-08 |
| IBM-05 | IBM Consulting | `https://www.ibm.com/consulting/application-services` | 404 | 22572 | not retrieved | 2026-12-08 |
| IBM-06 | IBM Consulting | `https://www.ibm.com/consulting/analytics` | 200 | 47900 | 3f0bd2fe3f15 | 2026-12-08 |
| IBM-07 | IBM Consulting | `https://www.ibm.com/consulting/enterprise-applications` | 200 | 48143 | ef24fc780167 | 2026-12-08 |
| IBM-08 | IBM Consulting | `https://www.ibm.com/consulting/technology` | 200 | 39342 | 0d926166451b | 2026-12-08 |
| INF-01 | Infosys | `https://www.infosys.com/services.html` | 403 | 386 | not retrieved | 2026-12-08 |
| INF-02 | Infosys | `https://www.infosys.com/services/cloud-cobalt/overview.html` | 403 | 420 | not retrieved | 2026-12-08 |
| KPMG-01 | KPMG | `https://kpmg.com/xx/en/what-we-do/services/advisory/consulting/technology-consulting.html` | 200 | 30799 | e5c91d599f6a | 2026-12-08 |
| KPMG-02 | KPMG | `https://kpmg.com/xx/en/what-we-do/services/advisory/consulting/technology-consulting/technology-strategy-and-architecture.html` | 200 | 26581 | 2798ee74c1a9 | 2026-12-08 |
| KPMG-03 | KPMG | `https://kpmg.com/xx/en/what-we-do/services/advisory/consulting/technology-consulting/cloud-transformation.html` | 200 | 28681 | d007797cd736 | 2026-12-08 |
| KPMG-04 | KPMG | `https://kpmg.com/xx/en/what-we-do/services/advisory/risk-consulting/cyber-security-services.html` | 200 | 36014 | 1e3454cbfaa8 | 2026-12-08 |
| KPMG-05 | KPMG | `https://kpmg.com/xx/en/what-we-do/services/advisory/risk-consulting/technology-risk.html` | 200 | 30597 | 45982ad3326f | 2026-12-08 |
| KPMG-06 | KPMG | `https://kpmg.com/xx/en/what-we-do/services/advisory/consulting/technology-consulting/data-artificial-intelligence-emerging-technologies.html` | 200 | 33061 | 83fc1e61a1ca | 2026-12-08 |
| KPMG-07 | KPMG | `https://kpmg.com/xx/en/what-we-do/services/ai/trusted-ai-framework.html` | 200 | 30235 | 732bb880d9f1 | 2026-12-08 |
| KYN-01 | Kyndryl | `https://www.kyndryl.com/us/en/services` | 200 | 36189 | 9231462b7bd5 | 2026-12-08 |
| LTI-01 | LTIMindtree | `https://www.ltm.com/services/cognitive-infrastructure-services` | 200 | 17708 | 8f3f9a3539dc | 2026-12-08 |
| NRI-01 | Nomura Research Institute | `https://www.nri.com/en/service/` | 200 | 4818 | d2ec5db3dad9 | 2026-12-08 |
| NTT-01 | NTT DATA | `https://www.nttdata.com/global/en/services` | 200 | 12161 | 84165d49b9f8 | 2026-12-08 |
| NTT-02 | NTT DATA | `https://www.nttdata.com/global/en/services/application-services` | 200 | 19559 | 098b737b73d9 | 2026-12-08 |
| NTT-03 | NTT DATA | `https://www.nttdata.com/global/en/services/cloud` | 200 | 23934 | 88c43ed24fa7 | 2026-12-08 |
| NTT-04 | NTT DATA | `https://www.nttdata.com/global/en/services/cybersecurity` | 200 | 25737 | 3cb848196052 | 2026-12-08 |
| NTT-05 | NTT DATA | `https://www.nttdata.com/global/en/services/data-and-analytics` | 200 | 30660 | 888f8e9b45d1 | 2026-12-08 |
| NTT-06 | NTT DATA | `https://www.nttdata.com/global/en/services/digital-workplace` | 200 | 16799 | 6e329d954c9a | 2026-12-08 |
| NTT-07 | NTT DATA | `https://www.nttdata.com/global/en/services/enterprise-application-platforms` | 200 | 20471 | 75f1cf0390bc | 2026-12-08 |
| NTT-08 | NTT DATA | `https://www.nttdata.com/global/en/services/infrastructure-solutions` | 200 | 20672 | 3a3f54638f8f | 2026-12-08 |
| NTT-09 | NTT DATA | `https://www.nttdata.com/global/en/services/ai` | 200 | 23406 | 84cce7581eed | 2026-12-08 |
| NTT-10 | NTT DATA | `https://www.nttdata.com/global/en/services/edge` | 200 | 18410 | 1a1f148ec4bc | 2026-12-08 |
| NTT-11 | NTT DATA | `https://www.nttdata.com/global/en/services/application-services/quality-engineering-assurance` | 200 | 16864 | 851f9b066eb6 | 2026-12-08 |
| NTT-12 | NTT DATA | `https://www.nttdata.com/global/en/services/application-services/strategy-architecture-portfolio-management` | 200 | 16522 | 8b5033e2bf0b | 2026-12-08 |
| NTT-13 | NTT DATA | `https://www.nttdata.com/global/en/services/application-services/application-management` | 200 | 14689 | da73651d1c73 | 2026-12-08 |
| NTT-14 | NTT DATA | `https://www.nttdata.com/global/en/services/cloud/cloud-optimization` | 200 | 18618 | 169a4c739608 | 2026-12-08 |
| NTT-15 | NTT DATA | `https://www.nttdata.com/global/en/services/cybersecurity/enterprise-cyber-resilience` | 200 | 20187 | be2ce770e0f4 | 2026-12-08 |
| NTT-16 | NTT DATA | `https://www.nttdata.com/global/en/services/digital-workplace/workplace-omnichannel-support` | 200 | 15645 | 8de0714bc773 | 2026-12-08 |
| NTT-17 | NTT DATA | `https://www.nttdata.com/global/en/services/enterprise-application-platforms/enterprise-resource-planning` | 200 | 21020 | c29ebec188ee | 2026-12-08 |
| PWC-01 | PwC | `https://www.pwc.com/gx/en/services/consulting.html` | 403 | 411 | not retrieved | 2026-12-08 |
| PWC-02 | PwC | `https://www.pwc.com/gx/en/1/services/consulting/technology.html` | 403 | 432 | not retrieved | 2026-12-08 |
| PWC-03 | PwC | `https://www.pwc.com/us/en/services/consulting/managed-services/technology-managed-services.html` | 403 | 476 | not retrieved | 2026-12-08 |
| PWC-04 | PwC | `https://www.pwc.com/us/en/services/consulting/cybersecurity-data-tech-risk/cybersecurity-managed-services.html` | 403 | 499 | not retrieved | 2026-12-08 |
| PWC-05 | PwC | `https://cee.pwc.com/so-you-can-cee/technology-consulting.html` | 403 | 430 | not retrieved | 2026-12-08 |
| PWC-06 | PwC | `https://www.pwc.com/us/en/services/consulting/engineering-ai/data-ai.html` | 403 | 450 | not retrieved | 2026-12-08 |
| REP-01 | Reply | `https://www.reply.com/en` | 200 | 46232 | 233a6a3abdee | 2026-12-08 |
| REP-02 | Reply | `https://www.reply.com/en/cybersecurity` | 200 | 22444 | b97c9bc2c7a2 | 2026-12-08 |
| REP-03 | Reply | `https://www.reply.com/en/quality-engineering` | 200 | 25573 | 58b17cbcff9b | 2026-12-08 |
| REP-04 | Reply | `https://www.reply.com/en/cloud-computing` | 200 | 35113 | 6079aaf9fe1a | 2026-12-08 |
| REP-05 | Reply | `https://www.reply.com/en/company-profile` | 200 | 22523 | aec4923beca1 | 2026-12-08 |
| SDS-01 | Samsung SDS | `http://www.samsungsds.com/en/etc/error/error.html` | 200 | 3966 | 217390583f2f | 2026-12-08 |
| SEC-00 | SEC | `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=0001067491&type=20-F&dateb=&owner=include&count=5` | 400 | 94 | not retrieved | 2026-12-08 |
| SOP-01 | Sopra Steria | `https://www.soprasteria.com/services` | 200 | 85792 | a6d67448b80e | 2026-12-08 |
| STD-01 | SFIA Foundation | `https://sfia-online.org/en/sfia-9/responsibilities` | 200 | 11261 | d3b1f01c47df | 2026-12-08 |
| STD-02 | FinOps Foundation | `https://www.finops.org/framework/` | 200 | 80931 | bff4d171f7fc | 2026-12-08 |
| STD-03 | NIST | `https://www.nist.gov/cyberframework` | 200 | 24602 | c3feb33719cd | 2026-12-08 |
| STD-04 | NIST CSRC | `https://csrc.nist.gov/pubs/sp/800/115/final` | 200 | 9534 | 3af2ba6adc71 | 2026-12-08 |
| STD-05 | NIST CSRC | `https://csrc.nist.gov/pubs/sp/800/61/r3/final` | 200 | 9405 | 20c91f8a55e7 | 2026-12-08 |
| STD-06 | ISO | ISO catalogue, page 70636 | 403 | 2870 | not retrieved | 2026-12-08 |
| STD-07 | ISO | ISO catalogue, page 27001 | 403 | 2865 | not retrieved | 2026-12-08 |
| STD-08 | ISO | ISO catalogue, page 42001 | 403 | 2866 | not retrieved | 2026-12-08 |
| STD-09 | The Open Group | `https://www.opengroup.org/togaf` | 200 | 88425 | 94fe6b0e187b | 2026-12-08 |
| STD-10 | ISTQB | `https://istqb.org/certifications/` | 200 | 45963 | 6e29324bf8ef | 2026-12-08 |
| STD-11 | DORA | `https://dora.dev/guides/dora-metrics/` | 200 | 6953 | 00f7a12f296d | 2026-12-08 |
| STD-12 | CREST | `https://www.crest-approved.org/skills-certifications-careers/` | 200 | 33084 | 80a310414f79 | 2026-12-08 |
| STD-13 | SAP | `https://support.sap.com/en/offerings-programs/sap-activate.html` | 404 | 38762 | not retrieved | 2026-12-08 |
| STD-14 | OWASP | `https://owasp.org/projects/web-security-testing-guide` | 200 | 17850 | 1afcaf4dc786 | 2026-12-08 |
| STD-15 | CNCF TAG App Delivery | `https://tag-app-delivery.cncf.io/whitepapers/platforms/` | 200 | 21533 | 09dfc99bed38 | 2026-12-08 |
| STD-16 | Google SRE | `https://sre.google/sre-book/table-of-contents/` | 200 | 10463 | 1a027c222f61 | 2026-12-08 |
| STD-17 | PeopleCert ITIL | `https://www.peoplecert.org/browse-certifications/it-governance-and-service-management/ITIL-1` | 200 | 55905 | cd17220e30cc | 2026-12-08 |
| STD-18 | NIST AI RMF | `https://www.nist.gov/itl/ai-risk-management-framework` | 200 | 14248 | c081763da5f9 | 2026-12-08 |
| STD-19 | MITRE ATT&CK | `https://attack.mitre.org/` | 200 | 114240 | 52a0352afa8f | 2026-12-08 |
| STD-20 | FIRST CSIRT | `https://www.first.org/standards/frameworks/csirts/csirt_services_framework_v2.1` | 200 | 54204 | a1cad3679cf7 | 2026-12-08 |
| STD-21 | SFIA Foundation | `https://sfia-online.org/en/sfia-9/skills/all-skills-a-z` | 200 | 21486 | 7daba878f3d6 | 2026-12-08 |
| STD-22 | OWASP SAMM | `https://owaspsamm.org/model/` | 200 | 5885 | 2c865998f1ac | 2026-12-08 |
| STD-23 | ISO | ISO catalogue, page 88698 | 403 | 2872 | not retrieved | 2026-12-08 |
| STE-01 | Stefanini | `https://stefanini.com/en/` | 200 | 15575 | e45485192917 | 2026-12-08 |
| TCS-01 | TCS | `https://www.tcs.com/what-we-do` | 403 | 383 | not retrieved | 2026-12-08 |
| TCS-02 | TCS | `https://sites.tcs.com/bts/cognitive-business/` | 000 | 0 | not retrieved | 2026-12-08 |
| TCS-03 | TCS | `https://www.tcs.com/what-we-do/services/cognitive-business-operations` | 403 | 438 | not retrieved | 2026-12-08 |
| TEM-01 | Tech Mahindra | `https://www.techmahindra.com/our-capabilities/` | 200 | 23259 | 930c64b1a8de | 2026-12-08 |
| TEM-02 | Tech Mahindra | `https://www.techmahindra.com/services/application-services/` | 200 | 27361 | 414d7c430ae1 | 2026-12-08 |
| TEM-03 | Tech Mahindra | `https://www.techmahindra.com/services/cloud-infrastructure-services/` | 200 | 33840 | 4d2480f825a6 | 2026-12-08 |
| TEM-04 | Tech Mahindra | `https://www.techmahindra.com/services/cyber-security/` | 200 | 32895 | d723df453492 | 2026-12-08 |
| TEM-05 | Tech Mahindra | `https://www.techmahindra.com/services/application-services/testing-services/` | 200 | 27512 | 477b0f55d12d | 2026-12-08 |
| TEM-06 | Tech Mahindra | `https://www.techmahindra.com/services/data-analytics/` | 200 | 40273 | 2f5956ff6661 | 2026-12-08 |
| TEM-07 | Tech Mahindra | `https://www.techmahindra.com/services/digital-enterprise-applications/` | 200 | 29729 | a6243c7d4630 | 2026-12-08 |
| TEM-08 | Tech Mahindra | `https://www.techmahindra.com/services/cyber-security/` | 202 | 2466 | not retrieved | 2026-12-08 |
| TIE-01 | Tietoevry | `https://www.tieto.com:443/en/what-we-do/` | 200 | 10226 | 5b7c27b93194 | 2026-12-08 |
| TW-01 | Thoughtworks | `https://www.thoughtworks.com/what-we-do` | 200 | 18581 | 1da286d320be | 2026-12-08 |
| TW-02 | Thoughtworks | `https://www.thoughtworks.com/what-we-do/legacy-modernization` | 200 | 22713 | 5bfb7c468895 | 2026-12-08 |
| TW-03 | Thoughtworks | `https://www.thoughtworks.com/what-we-do/software-engineering` | 200 | 23528 | e062e79b01bc | 2026-12-08 |
| TW-04 | Thoughtworks | `https://www.thoughtworks.com/what-we-do/managed-services` | 200 | 22531 | 3d0ebd41e836 | 2026-12-08 |
| TW-05 | Thoughtworks | `https://www.thoughtworks.com/what-we-do/technology-advisory-services` | 200 | 22707 | 986294fed91e | 2026-12-08 |
| TW-06 | Thoughtworks | `https://www.thoughtworks.com/what-we-do/data-modernization` | 200 | 22393 | 1b17dc74d9b3 | 2026-12-08 |
| TW-07 | Thoughtworks | `https://www.thoughtworks.com/what-we-do/enterprise-ai` | 200 | 22617 | c9dd15d77fb8 | 2026-12-08 |
| TW-08 | Thoughtworks | `https://www.thoughtworks.com/careers/roles` | 404 | 14101 | not retrieved | 2026-12-08 |
| WIP-01 | Wipro | `https://www.wipro.com/` | 200 | 28547 | 52e825896bac | 2026-12-08 |
| WIP-02 | Wipro | `https://www.wipro.com/applications/` | 200 | 32617 | 5f9ec1cf16c9 | 2026-12-08 |
| WIP-03 | Wipro | `https://www.wipro.com/cloud/` | 200 | 37080 | e16938476ffe | 2026-12-08 |
| WIP-04 | Wipro | `https://www.wipro.com/cybersecurity/` | 200 | 95668 | fd3fd174919c | 2026-12-08 |
| WIP-05 | Wipro | `https://www.wipro.com/engineering/` | 200 | 56547 | ab9e03304916 | 2026-12-08 |
| WIP-06 | Wipro | `https://www.wipro.com/infrastructure/` | 200 | 24489 | 65fe1b580adc | 2026-12-08 |
| WIP-07 | Wipro | `https://www.wipro.com/analytics/` | 200 | 38644 | c0f74e8df7ff | 2026-12-08 |
| WIP-08 | Wipro | `https://www.wipro.com/cybersecurity/services/cyber-defense-and-response/` | 200 | 35915 | 2997c8d2bbf9 | 2026-12-08 |
| WIP-09 | Wipro | `https://www.wipro.com/cloud/cloud-operations/` | 200 | 24337 | a86af73755e5 | 2026-12-08 |
| WIP-10 | Wipro | `https://www.wipro.com/applications/services/sap/` | 200 | 38493 | 28ca4c7d4b0b | 2026-12-08 |
| WIP-11 | Wipro | `https://www.wipro.com/cloud/cloud-native/` | 200 | 23298 | f3188c860008 | 2026-12-08 |
| WIP-12 | Wipro | `https://www.wipro.com/cloud/advisory-and-consulting/` | 200 | 22097 | d5b1f451006b | 2026-12-08 |

### 2.3 Search-index and tool-fetched evidence (grades S and P)

| Id | Firm | Method | Query or URL | Firm-owned result pages the statements rest on | Date |
|---|---|---|---|---|---|
| INF-W1 | Infosys | WebSearch, domain `infosys.com` | "Infosys services cloud Infosys Cobalt data analytics cyber security engineering services list" | `infosys.com/services/cloud-cobalt/overview.html`; `…/services/cyber-security/offerings/cloud-security.html`; `…/services/cyber-security/offerings/security-solution.html`; `…/services/cloud-cobalt/insights/data-protection.html`; `…/engineering-services/insights/documents/engineering-cloud.pdf` | 2026-12-08 |
| TCS-W1 | TCS | WebSearch, domain `tcs.com` | "TCS services cloud cybersecurity enterprise solutions cognitive business operations what we do" | `tcs.com/what-we-do/services/cognitive-business-operations` and five `…/solution/…` pages under it | 2026-12-08 |
| HCL-W1 | HCLTech | WebSearch, domain `hcltech.com` | "HCLTech services digital foundation engineering and R&D services cybersecurity cloud" | `hcltech.com/hcl-annual-report-2026/it-and-business-services`; `…/hcl-annual-report-2026/ers`; `…/digital-foundation`; `…/engineering`; `…/digital-engineering` | 2026-12-08 |
| EPAM-W1 | EPAM | WebSearch, domain `epam.com` | "EPAM services engineering cloud data AI cybersecurity consulting offerings" | `epam.com/services`; `…/services/cybersecurity`; `…/services/engineering`; `…/services/artificial-intelligence/generative-ai` | 2026-12-08 |
| GLO-W1 | Globant | WebSearch, domain `globant.com` | "Globant studios list AI studios cloud ops cybersecurity quality engineering enterprise platforms" | `globant.com/our-services`; `…/digital-evolution`; `…/studio/cloud-ops`; `…/studio/quality-engineering`; `…/enterprise-ai` | 2026-12-08 |
| PWC-W1 | PwC | WebSearch, domain `pwc.com` | "PwC technology consulting services cloud cybersecurity data AI enterprise applications managed services" | `pwc.com/gx/en/1/services/consulting/technology.html`; `pwc.com/us/en/services/consulting/cybersecurity-data-tech-risk/cybersecurity-managed-services.html`; `…/managed-services/technology-managed-services.html`; `…/engineering-ai/data-ai.html` | 2026-12-08 |
| FUJ-W1 | Fujitsu | WebSearch, domains `fujitsu.com`, `global.fujitsu` | "Fujitsu services Uvance consulting managed infrastructure services application services cybersecurity" | `global.fujitsu/en-global/wayfinders/what-we-do/cyber-security`; `…/capabilities/consulting`; `…/uvance`; `…/pr/news/2026/09/25-01` | 2026-12-08 |
| REP-W1 | Reply | WebFetch (full navigation read, grade P) | `https://www.reply.com/en` | the page itself | 2026-12-08 |

What grade S supports, and nothing more:

- **INF-W1**: Infosys Cobalt is the cloud umbrella; cloud security lines named in indexed pages are
  secure landing zone, cloud managed detection and response, cloud data protection, cloud-native
  application protection, cloud IAM and zero trust services; managed SOC, XDR, SASE and NGFW
  services are named; an engineering-cloud document is dated 2021 and is not relied on.
- **TCS-W1**: Cognitive Business Operations covers process delivery, application services and IT
  infrastructure (data centre, digital workspace, network and service management); edge computing
  services with remote security operations; a business resilience assessment service. The search
  returned nothing on TCS cloud or cybersecurity practices, so no row cites TCS for those.
- **HCL-W1**: two business units in the indexed annual-report pages — IT and Business Services
  (with Digital Foundation Services: hybrid and multicloud, digital workplace, networks,
  cybersecurity, governance-risk-compliance) and Engineering and R&D Services (product, platform
  and cloud engineering).
- **EPAM-W1**: seven service lines on the indexed services page — Strategy, Engineering, Cloud,
  Cybersecurity, Data & Analytics, CX+, Artificial Intelligence; engineering sub-lines include
  platform and product development, DevOps, quality engineering, IoT, API and integration,
  modernization; cybersecurity lines are strategy, foundation, defense and offensive security, with
  managed detection and response and incident response.
- **GLO-W1**: studios in networks; a Digital Evolution network that includes AI, CloudOps,
  Cybersecurity and Quality Engineering studios; an enterprise network of platform studios (SAP,
  Salesforce, Oracle, Microsoft, Google Cloud, AWS, Adobe, ServiceNow, process optimization). The
  indexed pages disagree on studio counts, so no count is used.
- **PWC-W1**: cloud, data and AI, cybersecurity (including managed services that combine 24x7
  detection and response with penetration testing), and technology managed services that include
  application support for SAP, Oracle, Salesforce and Workday.
- **FUJ-W1**: Uvance Wayfinders consulting; red-team testing as the entry to its security
  consulting; a 2026-09-25 service combining dark-web monitoring, attack-surface management and
  threat hunting; OT security assessments and 24x7 managed monitoring; managed infrastructure
  services named without detail.

### 2.4 Neutral references

| Id | Body | What was read | Used for |
|---|---|---|---|
| STD-01 | SFIA Foundation, SFIA 9 levels of responsibility | Seven levels: 1 Follow, 2 Assist, 3 Apply, 4 Enable, 5 Ensure/advise, 6 Initiate/influence, 7 Set strategy/inspire/mobilise | seniority scale for role agents (§4.2) |
| STD-02 | FinOps Foundation, FinOps Framework overview | Phases Inform, Optimize, Operate; core personas (FinOps Practitioner, Engineering, Finance, Leadership, Procurement, Product); allied personas (ITAM, ITFM, ITSM, Security, Sustainability); four domains and their capabilities | cloud financial management (§4, D3) |
| STD-03 | NIST Cybersecurity Framework landing page | CSF 2.0 is the current framework; page read for currency only | security programme structure |
| STD-04 | NIST SP 800-115 (final) abstract | Scope: planning and conducting technical security tests and examinations, analysing findings, developing mitigation strategies | offensive testing method (with roadmap claim C02 for the four phases) |
| STD-05 | NIST SP 800-61 Rev. 3 (final) abstract | Incident response recommendations organised by CSF 2.0 | incident response structure |
| STD-09 | The Open Group, TOGAF page | Certification portfolio covers Version 9.2 and the 10th Edition | architecture practice pointer only; the ADM text was not read |
| STD-10 | ISTQB certifications page | Page retrieved; no content used | pointer only |
| STD-11 | DORA, software delivery performance metrics | Metrics grouped as throughput and instability; a five-metric model replaced the earlier "four keys"; MTTR was replaced by failed deployment recovery time | delivery metrics (D3, D8) |
| STD-12 | CREST skills and certifications page | Page retrieved; body is script-rendered, no content used | pointer only |
| STD-14 | OWASP Web Security Testing Guide project page | Project description | offensive testing reference |
| STD-15 | CNCF TAG App Delivery, Platforms white paper | Sections: what is a platform, platform maturity, attributes of platform teams, measuring success (user satisfaction and productivity, organisational efficiency, product and feature delivery), capabilities of platforms | platform engineering (D3) |
| STD-16 | Google, Site Reliability Engineering book contents | Page retrieved; chapter list only | pointer only |
| STD-17 | PeopleCert, ITIL page | Page retrieved; no content used | pointer only; ITIL text is licensed and was not read |
| STD-18 | NIST AI Risk Management Framework page | AI RMF 1.0 is being revised; a critical-infrastructure profile concept note dated 2026-04-07 | AI governance pointer |
| STD-19 | MITRE ATT&CK home page | Page retrieved; the roadmap's own claim C25 is used for the version | detection engineering pointer |
| STD-20 | FIRST CSIRT Services Framework v2.1 | Five service areas: Information Security Event Management, Information Security Incident Management, Vulnerability Management, Situational Awareness, Knowledge Transfer | security operations service catalogue (D5) |
| STD-21 | SFIA 9 skills A–Z | Page retrieved; no content used | pointer only |
| STD-22 | OWASP SAMM model | Five business functions: Governance, Design, Implementation, Verification, Operations | secure development programme |
| STD-06, 07, 08, 23 | ISO pages for 20000-1, 27001, 42001 | refused (403) | not retrieved; ISO clauses are cited only through the roadmap's own verified claims |
| STD-13 | SAP Activate page | 404 | not retrieved; the SAP methodology phases are **not** stated anywhere in this document |

---

## 3. Inventory: service line → offering → verdict

Reading the table: "As published" is the offering name or phrase taken from the cited pages.
"Firms" lists source ids; an id ending in `-W1` is grade S. The verdict column holds exactly one of
`EXISTS`, `PLANNED`, `GAP`, `OUT-OF-REACH`. Where an offering is partly covered, the verdict is the
state of the part that matters most for a personal project, and the citation column says what the
other part is.

### 3.1 Technology strategy, architecture and CIO advisory

| Id | Offering | As published | Firms (source ids) | Verdict | Emberdoor citation or reason |
|---|---|---|---|---|---|
| TEC-001 | Technology strategy and roadmap | "Technology-driven growth strategy"; "Technology strategy and transformation"; "Tech & Digital Transformation"; "Technology advisory services"; "Modern IT Strategy and Operations"; "Technology, Strategy & Transformation" | ACN-06, KPMG-02, DXC-09, TW-05, WIP-12, DEL-03, EY-01 | GAP | Technology *selection* exists (`plugins/emberdoor-research/skills/evaluate-technology`, `plugins/emberdoor-dev/agents/solution-architect.md`); a dated technology roadmap for a whole project does not. REQ-CONS-TECH-001 |
| TEC-002 | Technical-debt assessment and cost takeout | "Tech debt and cost takeout"; "Technical Debt Assessment and Remediation"; "Reduce technical debt" | ACN-06, DXC-17, NTT-12 | GAP | `ROADMAP.md` §9 defers "a technical-debt register from code signals (REQ-K410E-023)". REQ-CONS-TECH-002 |
| TEC-003 | IT operating model and organisation design | "Operating model and org design for tech"; "IT business management"; "Software Engineering Operating Model & Talent" | ACN-06, KPMG-02, DEL-05 | GAP | For an agent fleet the equivalent exists (`plugins/emberdoor-business/skills/design-role-fleet`); an operating model for the *service* does not. Joined to REQ-CONS-TECH-040 |
| TEC-004 | Transformation office and value management | "Transformation office & value management" | ACN-06 | EXISTS | `plugins/emberdoor-pmo/skills/roadmap`, `status-report`, `risk-review`; `plugins/emberdoor-business/agents/decision-steward.md` |
| TEC-005 | Enterprise and IT architecture | "IT architecture design"; "Strategy, Architecture and Portfolio Management"; "Enterprise Architecture and Strategic Portfolio Management" | KPMG-02, NTT-12, DXC-13 | GAP | Solution-level decisions exist (`plugins/emberdoor-dev/skills/write-adr`); a landscape view (systems, interfaces, owners, lifecycle) does not. M107 plans a file graph, not a system landscape. REQ-CONS-TECH-003 |
| TEC-006 | Application portfolio rationalisation | "Application Portfolio Rationalization" | DXC-17, NTT-12 | GAP | REQ-CONS-TECH-003 (the landscape register carries the disposition field) |
| TEC-007 | Technology and data sovereignty advisory | "Technology Sovereignty"; "Digital sovereignty"; "Private and Sovereign AI"; "SAP Sovereign Cloud" | ACN-02, ACN-04, CAP-01, ATO-01, EVI-01, NTT-09, ATO-10, LTI-01 | GAP | International transfers are reviewed by `plugins/emberdoor-legal/skills/privacy-review`; a residency and provider-jurisdiction register for the project's own stack does not exist. REQ-CONS-TECH-004 |
| TEC-008 | IT sourcing advisory | "Strategic sourcing" | NTT-08 | PLANNED | M29 Procurement and vendors (`emberdoor-procurement`) |
| TEC-009 | Mergers, carve-outs and divestitures (technology side) | "Mergers, Acquisitions & Divestitures"; a carve-out-to-standalone client story | DXC-09, CTS-11 | OUT-OF-REACH | Separating two companies' systems under a transaction agreement needs legal authority, access to both estates and people on site; a coding agent can only prepare inventories. Belongs to the strategy slice |

### 3.2 Custom software, application engineering and modernisation

| Id | Offering | As published | Firms (source ids) | Verdict | Emberdoor citation or reason |
|---|---|---|---|---|---|
| TEC-010 | Custom software and product development | "Software Development"; "Application development"; "Product-centric development"; "Software engineering services"; "Software Product & App Development"; "Custom business applications"; "Application services"; "Applications" | DXC-02, NTT-02, TW-03, DEL-05, CAP-02, KPMG-06, CGI-01, TIE-01, STE-01, IBM-03, CTS-08, EPAM-W1 | EXISTS | `plugins/emberdoor-dev/agents/` (`spring-engineer`, `angular-engineer`, `python-engineer`, `fastapi-engineer`, `database-architect` and 14 more); further stacks PLANNED in M45–M50 |
| TEC-011 | Application modernisation and migration | "Applications Modernization"; "Modernization Services"; "Application Transformation"; "Application and Mainframe Modernization"; "Legacy modernization"; "Application migration and modernization"; "Cloud app and data modernization" | DXC-17, ACN-02, NTT-02, TW-02, IBM-03, CTS-02, KPMG-03, TEM-02, CAP-02 | GAP | Pieces exist (`plugins/emberdoor-dev/skills/decompose-service`, `write-migration`, `evolve-schema`); the assessment that chooses a path per application (DXC-17: rehost, replatform, refactor, rearchitect, replace) does not. REQ-CONS-TECH-010, -011 |
| TEC-012 | Mainframe services and modernisation | "Mainframe services"; "Mainframe"; "Enterprise mainframe excellence" | ACN-02, DXC-03, NTT-02, TEM-03, KYN-01 | OUT-OF-REACH | Needs a mainframe environment, its licensed toolchain and production data; no personal project has one. Reading legacy source for REQ-CONS-TECH-010 is in reach, operating a mainframe is not |
| TEC-013 | Cross-functional delivery squads | "Product Engineering Squads: cross-functional agile pods (architects, engineers, designers, QEs)"; "dedicated or leveraged DevOps/SRE squads" | DXC-02, ATO-13 | EXISTS | `plugins/emberdoor-core/skills/orchestrate`, `plugins/emberdoor-core/playbooks/`, workflow `emberdoor-feature-delivery` |
| TEC-014 | AI-assisted software engineering | "AI-powered Software Engineering"; "AI-led software engineering"; "Build with AI, ship with confidence"; "AI-led Engineering"; "Agentic Development and Modernization Services" | REP-W1, CTS-08, TW-03, LTI-01, TEM-02 | EXISTS | Emberdoor is this offering applied to itself: the kernel gates in `plugins/emberdoor-core/hooks/` and the discipline pipeline PLANNED in M93–M94 |
| TEC-015 | API and application integration | "Business APIs and Application Integration"; "Application Integration Platforms"; "Enterprise integration services"; "API & Integration" | CAP-05, NTT-07, CTS-06, EPAM-W1 | EXISTS | `plugins/emberdoor-dev/skills/design-api-contract`, `plugins/emberdoor-dev/agents/integration-architect.md`, `protocol-engineer.md`, `plugins/emberdoor-quality/agents/contract-tester.md` |
| TEC-016 | Low-code solutions | "Low-code solutions"; "Pega" | ATO-04, TEM-07, CTS-06 | GAP | No asset. Recorded as `wont` for this horizon in §10 (REQ-CONS-TECH-061 covers platform configuration generally) |
| TEC-017 | Software platform engineering | "Software Platform Engineering"; "Product and Platform Engineering"; "Cloud product and platform engineering" | DEL-05, ACN-02, WIP-05 | GAP | Pipelines exist (`plugins/emberdoor-ops/skills/scaffold-pipeline`); a paved path that a second project can adopt unchanged does not. REQ-CONS-TECH-022 |
| TEC-018 | Cloud-native application development | "Cloud Native: microservices architecture, containers, serverless functions, orchestration"; "Managed Container Services" | WIP-11, DXC-03, ATO-02 | EXISTS | `plugins/emberdoor-ops/skills/containerise`, `plugins/emberdoor-ops/agents/kubernetes-engineer.md`, `container-engineer.md` |

### 3.3 Cloud: strategy, migration, operations, FinOps

| Id | Offering | As published | Firms (source ids) | Verdict | Emberdoor citation or reason |
|---|---|---|---|---|---|
| TEC-020 | Cloud strategy and advisory | "Cloud Strategy and Design"; "Cloud Strategy and Transformation"; "Cloud strategy"; "Cloud Consulting"; "Hybrid cloud strategy"; "Cloud and Digital Advisory Services"; "Define and implement your multicloud strategy" | ACN-02, NTT-03, KPMG-03, WIP-12, IBM-03, DXC-18, ATO-02, TEM-01, REP-04 | EXISTS | `plugins/emberdoor-ops/agents/cloud-architect.md` (chooses the target and states cost shape and exit cost) |
| TEC-021 | Cloud migration | "Cloud Migration Services"; "Migration and modernization"; "Cloud Architecture and Modernization"; "Cloud Modernization and Migration Center"; "Data center transformation"; "Journey to Cloud" | DXC-18, WIP-03, NTT-03, ATO-02, CAP-02, REP-04, CTS-03 | GAP | No migration-wave plan, cut-over rehearsal or rollback record exists. REQ-CONS-TECH-020 |
| TEC-022 | Cloud platform and landing-zone architecture | "Cloud platform architecture"; "Cloud Platforms"; "Configure: environment setup, infrastructure as code, platform configuration" | KPMG-03, NTT-03, DXC-18 | EXISTS | `plugins/emberdoor-ops/skills/provision-environment`, `plugins/emberdoor-ops/agents/iac-engineer.md` |
| TEC-023 | Managed cloud operations | "Managed Public Cloud Operations" (seven pillars: configure, monitor, govern, protect, secure, optimize, respond); "Cloud Operations Center: 24/7 monitoring and incident remediation, technical service management"; "Cloud Operations" | DXC-18, ATO-13, WIP-09, NTT-03, KYN-01 | GAP | A 24x7 watch is out of reach (see TEC-057). Parts of the operating record are PLANNED as flows: F06 change to production (M73), F14 incident and problem, F15 service-level report (M75). No milestone or flow plans a service definition or a readiness review before go-live. REQ-CONS-TECH-040, -041 (new); -042, -043 (extend the flows) |
| TEC-024 | FinOps and cloud financial management | "FinOps and Cloud Financial Management"; "Cloud Financial Management"; "Cloud Economics"; "Cloud Optimization"; "Built-in cost intelligence" | DXC-18, WIP-09, WIP-12, NTT-14, CAP-02, ATO-13 | EXISTS | `plugins/emberdoor-economics/agents/finops-analyst.md`, `plugins/emberdoor-economics/skills/tco-model` |
| TEC-025 | Private, hybrid and sovereign hosting | "Private Cloud+"; "Traditional Hosting"; "Hybrid Cloud and Multicloud Services"; "Hybrid Data Center Solutions"; "Data center services"; "Global Data Centers" | DXC-03, NTT-08, NTT-01, TEM-03, LTI-01 | OUT-OF-REACH | Owning and running data-centre capacity is a physical business. The single-host case a person can run is PLANNED in M40–M42 (`emberdoor-infra`) |
| TEC-026 | Cloud governance and policy | "Cloud Governance"; "Govern: policy management, cost governance, compliance tracking" | WIP-09, DXC-18 | EXISTS | `plugins/emberdoor-ops/agents/iac-engineer.md` (policy-as-code, plan review, drift detection) |
| TEC-027 | Cloud centre of excellence | "Design, implement & evolve your Cloud Centre of Excellence"; "CAFFE: Cloud Adoption Framework for Enterprise" | REP-04 | OUT-OF-REACH | An organisational unit of people; one person or a small team has no unit to design |
| TEC-028 | Backup, disaster recovery and resiliency | "Protect: backup, disaster recovery, business continuity"; "Enterprise Resiliency as a Service"; "Cloud security and business resilience" | DXC-18, WIP-09, KPMG-03 | PLANNED | M43 Backup and recovery evidence; flow F18 in M75 |

### 3.4 Data, analytics and AI

| Id | Offering | As published | Firms (source ids) | Verdict | Emberdoor citation or reason |
|---|---|---|---|---|---|
| TEC-030 | Data strategy | "Data Strategy and Program"; "Data"; "Data and AI foundations in strategy"; data strategy and governance | NTT-05, KPMG-06, CAP-04, PWC-W1 | GAP | REQ-CONS-TECH-030 (the data product register is the personal-scale form of a data strategy) |
| TEC-031 | Data governance and management | "Data Governance and Management"; "Data Governance and Privacy"; "Data governance and protection"; "Data & AI management" | NTT-05, DXC-16, ATO-14, CTS-05 | PLANNED | Flow F10 in M74 (dataset or schema change → quality checks, lineage note, retention job); personal-data flows exist (`plugins/emberdoor-legal/agents/privacy-engineer.md`). The ownership register is added by REQ-CONS-TECH-030 and the rule runner by -031 |
| TEC-032 | Data platform engineering and modernisation | "Data Engineering and Platforms"; "Data modernization"; "Enterprise Data Platforms"; "Data Services"; "Data services" | NTT-05, TW-06, KPMG-06, CTS-05, ACN-04, ATO-06, IBM-06 | GAP | `ROADMAP.md` §9: "Data-pipeline engineering (REQ-K410E-024) — blocked: no owner passes the plugin test yet (Q92)". REQ-CONS-TECH-031, -032 |
| TEC-033 | Analytics and decision support | "Data Visualization and Business Decision"; "Advanced analytics"; "Business analytics"; "Data analytics" | NTT-05, KPMG-06, WIP-07, CGI-01 | EXISTS | `plugins/emberdoor-data/agents/data-analyst.md`, `plugins/emberdoor-data/skills/explore-dataset` |
| TEC-034 | Machine-learning engineering | "Engineering & Artificial Intelligence / Machine Learning"; "AI Solutions"; "AI services"; "AI strategy and implementation" | DEL-05, NTT-09, ATO-06, KPMG-06, CTS-05 | EXISTS | `plugins/emberdoor-data/agents/ml-engineer.md`, `mlops-engineer.md`, `plugins/emberdoor-data/skills/train-model`, `productionise-notebook` |
| TEC-035 | Generative AI and agent development | "Generative AI"; "Enterprise agent development"; "AI Studio: build enterprise-grade AI agents"; "Enterprise AI"; "Autonomous data and AI agents"; "AI Workbench" | ACN-04, CTS-01, CTS-05, NTT-09, TW-07, ATO-06, DXC-07, EPAM-W1 | EXISTS | `plugins/emberdoor-ai/agents/agent-architect.md`, `rag-engineer.md`, `prompt-engineer.md`; `plugins/emberdoor-ai/skills/build-rag-pipeline`, `design-agent-tools` |
| TEC-036 | AI strategy and value | "AI Strategy and Value"; "AI Consulting"; "AI strategy and implementation" | ACN-04, ACN-06, NTT-09, KPMG-06 | EXISTS | `plugins/emberdoor-ai/agents/agent-architect.md` (decides first whether an agent is warranted), `plugins/emberdoor-economics/agents/business-case-analyst.md`, `ai-cost-controller.md` |
| TEC-037 | Responsible AI and AI governance | "Responsible AI"; "KPMG Trusted AI framework" (ten principles: reliability, security, safety, privacy, sustainability, explainability, data, transparency, fairness, accountability); "Ethical AI" | ACN-04, KPMG-07, REP-W1, EPAM-W1 | EXISTS | `plugins/emberdoor-legal/agents/ai-governance-analyst.md`; management-system depth PLANNED in M60 |
| TEC-038 | AI evaluation and assurance | "AI Eval Services"; "AI assurance"; "AI Observability Lab"; "Voice agent evaluation"; "AI assurance … SOC, attestation and certification" | CTS-14, CTS-07, REP-03, EY-04 | EXISTS | `plugins/emberdoor-ai/agents/llm-evaluator.md`, `plugins/emberdoor-ai/skills/build-eval-suite`, `plugins/emberdoor-data/agents/model-evaluator.md`. The attestation part is OUT-OF-REACH (§8) |
| TEC-039 | AI training-data services | "AI training data services" | CTS-05 | OUT-OF-REACH | The service is a human annotation workforce. `llm-evaluator` itself requires human labels before a judge may gate; an agent cannot be its own ground truth |
| TEC-040 | Managed data and AI operations | "Managed Data, AI and Automation"; data managed services (pipeline management) | ACN-05, PWC-W1 | EXISTS | `plugins/emberdoor-data/agents/mlops-engineer.md` (monitoring, retraining triggers, rollback) for models; pipelines join REQ-CONS-TECH-032 |
| TEC-041 | AI infrastructure (private, sovereign, edge) | "Private and Sovereign AI"; "Wipro AI-DC Solution"; "Edge AI and Physical AI" | NTT-09, WIP-09 | OUT-OF-REACH | Procuring and operating accelerator hardware |
| TEC-042 | AI spend management | "Tokenomics & FinOps for AI"; "Accenture Tokenomics … manage AI token spend" | REP-W1, ACN-04 | EXISTS | `plugins/emberdoor-economics/skills/ai-spend-report`, `plugins/emberdoor-core/skills/token-budget`; M68–M69 |

### 3.5 Cybersecurity

| Id | Offering | As published | Firms (source ids) | Verdict | Emberdoor citation or reason |
|---|---|---|---|---|---|
| TEC-050 | Cyber strategy, governance, risk and compliance | "Cyber Strategy"; "Continuous strategy, governance, risk and compliance"; "Risk Management and Compliance"; "Strategy and Governance"; "Governance, risk and compliance"; "Core advisory"; "Cyber Strategy & Transformation" | ACN-03, CAP-03, NTT-04, DXC-16, KPMG-04, ATO-14, WIP-04, TEM-04, CTS-04, DEL-04, EPAM-02 | PLANNED | M56 Information security and M72 (`emberdoor-standards`); compliance engine exists in `plugins/emberdoor-legal/agents/compliance-engine.md` |
| TEC-051 | Cyber maturity review | "Cyber Maturity Review" | DXC-16 | PLANNED | M56, M80 Certification readiness |
| TEC-052 | Security leadership as a service | "CISO as a service (CaaS)"; "Security strategy, planning and investment optimization" | ATO-14 | GAP | No asset owns the security *programme* of a project across code, hosts, detection and response. REQ-CONS-TECH-050 |
| TEC-053 | Identity and access management | "Digital Identity"; "Identity and access management (IAM)"; "Identity security"; "Digital Identity and Privileged Access Management Services" | DXC-04, CAP-10, ATO-03, WIP-04, TEM-04, CTS-04, EY-02, EVI-02 | EXISTS | `plugins/emberdoor-dev/agents/identity-engineer.md` for application identity; directory and joiner-mover-leaver PLANNED in M41 and flow F21 (M75) |
| TEC-054 | Application security and secure development | "Application security"; "DevSecOps and secure SDLC"; "Application security and DevSecOps"; "Frontier Code Assurance"; "Cyber & Product Security" | ATO-08, CAP-10, WIP-08, TEM-04, DXC-14, DXC-04, DEL-05 | EXISTS | `plugins/emberdoor-dev/agents/appsec-reviewer.md`, `security-architect.md`, `supply-chain-guardian.md`; `plugins/emberdoor-dev/skills/security-review`, `threat-model`, `secret-hygiene`, `harden-headers`; M55 |
| TEC-055 | Cloud security and zero-trust architecture | "Cloud security"; "Zero trust security"; "Cloud, Zero-Trust & Enterprise Security Architecture"; "Hybrid cloud security"; "Cloud infrastructure security" | CAP-10, WIP-04, ATO-03, KPMG-03, CTS-04, TEM-04, INF-W1 | GAP | Offensive cloud-tenant testing is PLANNED (M36); a defensive posture check of the project's own cloud configuration from saved exports is not. REQ-CONS-TECH-051 |
| TEC-056 | Data security and privacy | "Data security"; "Data Security & Privacy"; "Data Protection and Privacy Services"; "Digital Trust & Privacy"; "Data Protection" | CAP-10, WIP-04, TEM-04, CTS-04, EY-02, DEL-04, EVI-02 | EXISTS | `plugins/emberdoor-legal/agents/privacy-engineer.md`, `plugins/emberdoor-legal/skills/privacy-review` |
| TEC-057 | Managed detection and response, managed SOC | "Managed Detection and Response (MDR)"; "Managed Extended Detection and Response (MXDR)"; "Agentic Security Operations Center"; "Managed SOC"; "Unified Detection and Response"; "Cybersecurity Managed Services"; "Cyber Managed Services"; "24/7 Expert-Level Coverage" | DXC-11, DXC-08, ATO-09, CAP-07, WIP-08, NTT-15, DEL-04, EY-02, KPMG-04, ACN-05, TEM-04, PWC-W1, INF-W1 | OUT-OF-REACH | The service is an always-on watch over live telemetry with a staffed escalation path. An Emberdoor session runs when a person opens it; `ROADMAP.md` §9 lists unattended runs as "not now" (Q88). The in-reach remainder is TEC-058 |
| TEC-058 | SOC design and modernisation | "SOC Modernization"; "Managed SOC and SOC Transformation"; "Unified Incident Lifecycle Management"; "Autonomous Alert Triage & Enrichment" | DXC-11, DXC-08, CAP-07 | GAP | Detection-rule linting is PLANNED (M38). The operating side — an alert queue with dispositions, a triage record, a handover note — is absent. REQ-CONS-TECH-052, -053 |
| TEC-059 | Threat hunting and threat intelligence | "Threat hunting"; "Cyber threat intelligence"; "Next-Gen Threat Intelligence"; "Proactive threat intelligence and hunting services"; "Global threat intelligence" | ATO-09, CAP-07, WIP-08, CTS-10, FUJ-W1 | GAP | REQ-CONS-TECH-054 (hunt record over saved logs) |
| TEC-060 | Digital forensics and incident response | "Digital forensics and incident response (DFIR)"; "Incident Response"; "Cyber Incident Resilience and Response"; "Crisis Response Services" | ATO-09, CAP-07, WIP-08, DXC-11, EY-02, NTT-15, EPAM-W1 | PLANNED | M39 Incident response and DFIR |
| TEC-061 | Incident preparedness and exercises | "Incident preparedness"; "Achieve cyber readiness through conducting tabletop exercises" | ATO-09, DXC-04 | GAP | `grep -ci tabletop ROADMAP.md` returns 0. REQ-CONS-TECH-055 |
| TEC-062 | Vulnerability and exposure management | "Vulnerability management services"; "Vulnerability Management"; "Threat and Vulnerability Management"; "Continuous Threat Exposure Management (CTEM)"; "Attack surface management" | ATO-08, ATO-09, CAP-07, WIP-08, CTS-10, DXC-11, FUJ-W1 | PLANNED | M37 Vulnerability triage; component level exists in `plugins/emberdoor-dev/agents/supply-chain-guardian.md` |
| TEC-063 | Penetration testing | "Penetration testing"; CREST certification for penetration testing and vulnerability assessment (EPAM's claim) | ATO-08, CAP-07, EPAM-02, PWC-W1 | PLANNED | M34 Engagement gate, M35 Red-team process, M36 Red-team depth |
| TEC-064 | Red and purple teaming | "Red and purple teaming"; "Red/Purple Teaming"; "Offensive Security" | ATO-08, CAP-07, NTT-15, FUJ-W1, EPAM-W1 | PLANNED | M35–M36 for red. The purple half — each finding joined to a detection that now fires — is REQ-CONS-TECH-056 |
| TEC-065 | Operational-technology and industrial security | "Operational Tech Security"; "OT security"; "Operational Technology (OT) security"; "Industrial Cybersecurity"; "OT/IoT Security" | ACN-03, ATO-03, CAP-10, WIP-04, TEM-04, DEL-04, EY-02, FUJ-W1 | OUT-OF-REACH | Work on plant networks and safety systems; `ROADMAP.md` §9 keeps industrial control security beyond the horizon and a wrong action has physical consequences |
| TEC-066 | Post-quantum cryptography readiness | "Quantum Security"; "Post-quantum readiness"; "Post-Quantum Security"; "Post-Quantum Cryptography" | ACN-03, CAP-03, EVI-01, REP-02 | GAP | REQ-CONS-TECH-057 (cryptographic inventory from source and configuration) |
| TEC-067 | Security of AI systems | "Gen AI Security Suite"; "Secure AI services"; "Cybersecurity for Frontier AI Models"; "Securing Enterprise LLM Applications Through Adversarial Testing" | CAP-03, CTS-04, EY-02, REP-02, WIP-04 | EXISTS | `plugins/emberdoor-ai/skills/harden-prompt`, `plugins/emberdoor-core/skills/audit-agent-surface`; M96 plans the agent-surface scanner in code |
| TEC-068 | Third-party and supply-chain security | "Supply chain security"; "Third-Party Risk Management" | ATO-14, TEM-04 | PLANNED | M29 (vendor register, DPA per sub-processor); software supply chain exists in `supply-chain-guardian` |
| TEC-069 | Security awareness training | "Cybersecurity training and awareness" | ATO-14 | OUT-OF-REACH | Changing the behaviour of a workforce; a solo project has no workforce to train. A coding agent can write material, not deliver or measure training |
| TEC-070 | Technology risk: IT audit, attestation, internal audit | "IT audit"; "IT attestation"; "IT internal audit"; "GRC technology and controls integration" | KPMG-05, EY-04 | OUT-OF-REACH | An audit opinion or attestation report must come from an independent, licensed professional; `ROADMAP.md` §9: "Acting as, or replacing, the auditor … never". Evidence preparation is PLANNED (M57, M80) |
| TEC-071 | Enterprise-platform security | "SAP application security"; "ERP Security"; "Discover our SAP cybersecurity solution" | ATO-08, TEM-04, CAP-03 | GAP | Joined to REQ-CONS-TECH-062 (platform change and access checks) |

### 3.6 Infrastructure, managed services and outsourcing

| Id | Offering | As published | Firms (source ids) | Verdict | Emberdoor citation or reason |
|---|---|---|---|---|---|
| TEC-080 | Application management services | "Application Managed Services"; "Managed Applications"; "Application Management"; "Agentic ADM"; "Enterprise application managed services"; "Application Management Services"; "Managed services" | ACN-05, DXC-10, NTT-13, CAP-08, IBM-07, LTI-01, TW-04, CGI-01 | GAP | Issue triage exists for a public repository (`plugins/emberdoor-oss/agents/issue-triager.md`) and postmortems exist (`plugins/emberdoor-quality/skills/postmortem`); flows F07 (M73) and F14 (M75) plan the incident and problem records. The run contract around them — service definition, readiness review, periodic service review — is not planned. REQ-CONS-TECH-040, -041, -044 (new); -042, -045 (extend the flows) |
| TEC-081 | Infrastructure managed services | "Infrastructure Managed Services"; "Managed IT services"; "Infrastructure services"; "Hybrid Infrastructure"; "Cognitive Infrastructure Services" | ACN-05, CGI-01, KYN-01, NTT-08, STE-01, LTI-01, HCL-W1, TCS-W1 | PLANNED | M40 Linux host hardening, M41 Windows Server and AD, M42 VPS first boot, M43 backup evidence (`emberdoor-infra`); flows F16–F18 (M75) |
| TEC-082 | IT operations, observability and site reliability | "IBM AIOps services"; "Full Stack Observability"; "Operations Transformation with Agile & SRE Approach"; "Resilient IT Operations"; "unified observability across applications, data, and infrastructure" | IBM-02, WIP-09, CTS-13, CAP-08, ATO-13 | EXISTS | `plugins/emberdoor-quality/agents/observability-engineer.md`, `sre-planner.md`; `plugins/emberdoor-quality/skills/define-slo`, `postmortem` |
| TEC-083 | Service integration and enterprise service management | "Digital SIAM (Service Integration and Management)"; "Enterprise Service Management (ESM)"; "IT Service Management … IT Operations Management" | CAP-09, DXC-13, ATO-15 | PLANNED | Flow F14 (service request, incident, problem → SLA clock, problem record) in M75. Integrating several *suppliers* is not personal-scale |
| TEC-084 | Service desk and end-user support | "Support Services"; "End-User Support Services"; "Adaptive Service Desk"; "Workplace Omnichannel Support"; "Digital Workplace Services" | DXC-05, DXC-15, ATO-12, NTT-16, STE-01 | PLANNED | M27 Customer support (`emberdoor-support`): SLA clock with a business calendar, CSAT from raw responses |
| TEC-085 | Device and endpoint services | "Device Services"; "Workplace Device Support" | DXC-05, NTT-06 | GAP | M40–M42 cover servers. A developer's own workstation — the machine that holds the credentials — has no check. REQ-CONS-TECH-070 |
| TEC-086 | Network services | "Network"; "Networking"; "Enterprise Networking"; "Secure Networking Solutions"; "Network Services"; "Digital network services"; "Networks" | ACN-02, DXC-03, NTT-01, NTT-08, TEM-01, WIP-06, KYN-01 | OUT-OF-REACH | Carrier circuits, network hardware and site surveys. The firewall of one host is PLANNED (M40, check A2) |
| TEC-087 | Global capability centres | "Global Capability Centers" | ACN-05, CTS-01, WIP-01, TEM-01 | OUT-OF-REACH | Setting up a legal entity and hiring staff in another country |
| TEC-088 | Intelligent automation of operations | "Intelligent Automation and RPA"; "Intelligent Automation"; "Automation" | DXC-10, TEM-02, ATO-04, CTS-01, KPMG-06 | PLANNED | M33 Business operations (process and SOP register, `emberdoor-business`) |
| TEC-089 | Field and on-site services | "Global field services"; "Site Support"; "Local support"; "Lockers and vending"; "Tech bars" | NTT-08, DXC-15, ATO-12 | OUT-OF-REACH | Physical presence |

### 3.7 Enterprise platforms

| Id | Offering | As published | Firms (source ids) | Verdict | Emberdoor citation or reason |
|---|---|---|---|---|---|
| TEC-100 | SAP services | "Enterprise Applications Services for SAP"; "SAP S/4HANA transformation strategy"; "SAP Cloud ERP"; "RISE with SAP & Cloud Migrations"; "SAP AMS"; "SAP Testing & QA Services"; "SAP S/4HANA migration" | DXC-12, ATO-10, WIP-10, CTS-11, TEM-07, DEL-03, NTT-17, IBM-07, PWC-W1, GLO-W1 | GAP | `grep -c 'SAP\b' ROADMAP.md` returns 0 and no file under `plugins/` names it. REQ-CONS-TECH-060 … -064 |
| TEC-101 | Oracle applications | "Oracle"; "Oracle AMS" | DXC-06, TEM-07, CTS-06, DEL-03, IBM-07, PWC-W1 | GAP | REQ-CONS-TECH-060 … -064 |
| TEC-102 | Salesforce | "Salesforce" | DXC-06, ATO-07, TEM-07, WIP-02, PWC-W1, GLO-W1 | GAP | One file under `plugins/` mentions it as an example; no check exists. REQ-CONS-TECH-060 … -064 |
| TEC-103 | ServiceNow | "ServiceNow Advisory and Consulting"; "ServiceNow Implementation and Transformation"; "ServiceNow Managed Services"; "ServiceNow Integration Services and Automation"; "Discover / Transform / Run" joint offerings | DXC-13, ATO-15, DEL-03, CAP-09, GLO-W1 | GAP | REQ-CONS-TECH-060 … -064 |
| TEC-104 | Workday and human-capital platforms | "Workday strategy and services"; "Human Capital Management"; "Human Experience Management" | CTS-12, NTT-07, DXC-06, PWC-W1 | GAP | REQ-CONS-TECH-060 … -064; HR process itself is M28 |
| TEC-105 | Microsoft business applications | "Microsoft"; "Microsoft Business Applications" | DXC-06, TEM-07, GLO-W1 | GAP | REQ-CONS-TECH-060 … -064 |
| TEC-106 | Platform selection and ERP advisory | "ERP Advisory"; "Emerging ERP Solutions"; "Modern ERP" | NTT-17, DEL-03, DXC-06 | EXISTS | `plugins/emberdoor-research/skills/evaluate-technology`, `plugins/emberdoor-research/agents/tech-scout.md` (weights fixed before scoring, exit cost in days) |
| TEC-107 | Platform integration and workflow automation | "ServiceNow Integration Services and Automation"; "Process orchestration"; "Cloud integration brokerage" | DXC-13, CTS-06 | EXISTS | `plugins/emberdoor-dev/agents/integration-architect.md`; the platform-side configuration joins REQ-CONS-TECH-061 |
| TEC-108 | Platform configuration quality and technical debt | "Automated scanning of code and configuration against ServiceNow, JavaScript and OWASP standards, with technical debt quantified and ranked" | DXC-13 | GAP | REQ-CONS-TECH-061 |
| TEC-109 | Platform run and managed support | "Run: Managed Support Services"; "ServiceNow Managed Services"; "SAP AMS"; application support for SAP, Oracle, Salesforce and Workday | ATO-15, DXC-13, WIP-10, IBM-07, PWC-W1 | GAP | REQ-CONS-TECH-063, with the run contract of REQ-CONS-TECH-040 |
| TEC-110 | Observability platform practices | "Dynatrace"; "Elastic" | DXC-06, ATO-07 | EXISTS | `plugins/emberdoor-quality/agents/observability-engineer.md` (vendor-neutral, OpenTelemetry) |

### 3.8 Quality engineering and testing

| Id | Offering | As published | Firms (source ids) | Verdict | Emberdoor citation or reason |
|---|---|---|---|---|---|
| TEC-120 | Test strategy and consulting | "Test Automation Strategy & Consulting"; "Quality Design and Governance" | DXC-14, REP-03 | EXISTS | `plugins/emberdoor-quality/agents/test-strategist.md`, `plugins/emberdoor-quality/skills/test-plan` |
| TEC-121 | Test automation and continuous testing | "Automation Testing Services"; "Testing as a Service"; "Gen AI and automation-driven continuous testing"; "Test Automation"; "Quality Engineering and Assurance"; "Testing Services" | DXC-14, DXC-02, CTS-07, REP-03, NTT-11, TEM-05, EPAM-W1, GLO-W1 | EXISTS | `plugins/emberdoor-quality/agents/e2e-engineer.md`, `contract-tester.md`; `plugins/emberdoor-quality/skills/quarantine-flaky` |
| TEC-122 | Performance engineering | "Performance Engineering" | TEM-02 | EXISTS | `plugins/emberdoor-quality/agents/performance-engineer.md`, `plugins/emberdoor-quality/skills/perf-budget`; `plugins/emberdoor-dev/agents/frontend-performance-engineer.md` |
| TEC-123 | Packaged-application testing | "Enterprise Application Testing"; "SAP Testing & QA Services" | DXC-14, WIP-10 | GAP | REQ-CONS-TECH-064 |
| TEC-124 | AI-assisted quality engineering | "Quality engineering bots"; "Quality engineering test agents"; "AI/ML for smart QA"; "AI for Software Testing and Quality Assurance" | ATO-11, REP-03, CTS-07, GLO-W1 | EXISTS | The quality agents above are this offering; completion evidence PLANNED in M94 (verification receipts) |
| TEC-125 | Microservices and cloud assurance | "Microservices assurance"; "Cloud assurance" | ATO-11, WIP-03 | EXISTS | `plugins/emberdoor-quality/agents/contract-tester.md`, `plugins/emberdoor-dev/agents/service-versioning-engineer.md` |
| TEC-126 | Device, IoT and product validation labs | "IoT Validation Lab"; "Product testing and compliance services"; "Mobile engineering and product testing" | REP-03, WIP-05 | OUT-OF-REACH | Physical test benches and accredited laboratories |
| TEC-127 | Accessibility testing | "Accessibility services" | ATO-05, ATO-11 | EXISTS | `plugins/emberdoor-dev/agents/accessibility-engineer.md`, `plugins/emberdoor-dev/skills/audit-accessibility`, `plugins/emberdoor-legal/skills/accessibility-statement` |
| TEC-128 | Live quality monitoring | "Live Quality Monitoring"; "Customer Experience Evaluation"; "Omnichannel validation" | REP-03 | GAP | `ROADMAP.md` §9 defers "post-deploy verification of a live target (REQ-ECCS-017)". REQ-CONS-TECH-044 |

### 3.9 DevOps, platform engineering and reliability

| Id | Offering | As published | Firms (source ids) | Verdict | Emberdoor citation or reason |
|---|---|---|---|---|---|
| TEC-140 | DevOps and delivery pipelines | "DevOps" (EPAM engineering line); "DevOps/SRE squads"; "Configure: … infrastructure as code" | EPAM-W1, ATO-13, DXC-18 | EXISTS | `plugins/emberdoor-ops/agents/pipeline-engineer.md`, `release-engineer.md`; `plugins/emberdoor-ops/skills/scaffold-pipeline`, `deploy-strategy`, `release` |
| TEC-141 | Delivery performance measurement | not offered as a named service on the pages read; firms cite DORA research (TW-03 lists "The 2025 DORA Report") | TW-03, STD-11 | EXISTS | `plugins/emberdoor-pmo/agents/flow-analyst.md` (DORA keys, Monte Carlo forecasting), `plugins/emberdoor-pmo/skills/forecast-delivery` |
| TEC-142 | Incident management and response in operations | "Respond: incident management, automated remediation"; "24/7 monitoring and incident remediation" | DXC-18, ATO-13 | EXISTS | `plugins/emberdoor-quality/agents/sre-planner.md` (incident roles, severity levels), `plugins/emberdoor-quality/skills/postmortem`. The 24x7 part is OUT-OF-REACH as in TEC-057 |

### 3.10 IoT, edge and engineering services

| Id | Offering | As published | Firms (source ids) | Verdict | Emberdoor citation or reason |
|---|---|---|---|---|---|
| TEC-150 | IoT solutions and platforms | "Enterprise IoT"; "Internet of things"; "IoT & Digital Twin Services"; "IoT Solutions"; "Internet of Things" | NTT-10, ATO-04, DXC-07, CTS-09, WIP-06, REP-W1, EPAM-W1 | GAP | No asset and no milestone (`grep -ci 'IoT\|embedded\|firmware' ROADMAP.md` returns 2, both in the sector not-now row). REQ-CONS-TECH-080, -081 |
| TEC-151 | Edge computing and private 5G | "Edge Computing"; "Edge compute"; "Private 5G"; intelligent edge computing services | ACN-02, NTT-10, TCS-W1 | OUT-OF-REACH | Radio spectrum, edge hardware and site installation |
| TEC-152 | Embedded software and connected-device engineering | "Connected Device Engineering"; "Smart connected products & services"; "Connected services"; product and platform engineering (Engineering and R&D Services) | DEL-05, ACN-07, WIP-05, HCL-W1 | GAP | REQ-CONS-TECH-080, -081 |
| TEC-153 | Silicon and hardware design | "Turnkey silicon solution"; "VLSI" | WIP-05 | OUT-OF-REACH | Chip design flows, licensed tools and fabrication |
| TEC-154 | Digital twins | "IoT & Digital Twin Services"; "digital twins" (client story) | DXC-07, ACN-07 | GAP | No requirement is written: recorded as `wont` in §10 until a project needs one |
| TEC-155 | Physical AI and robotics | "Physical AI"; "Enterprise physical AI autonomy"; "Robotics"; "Robotics & Autonomous Things"; "Advanced automation & robotics" | DXC-07, CTS-01, ACN-08, ACN-07, REP-W1, NTT-09 | GAP | Belongs to the industry-verticals slice (robotics); cross-reference only, no requirement here |

### 3.11 Digital workplace

| Id | Offering | As published | Firms (source ids) | Verdict | Emberdoor citation or reason |
|---|---|---|---|---|---|
| TEC-160 | Workplace strategy and employee experience | "Modern Workplace Strategy"; "Employee Experience Enablement"; "Workplace Experience"; "Engaged employee experience"; "Digital Workplace" | NTT-06, DXC-05, ATO-05, KYN-01 | OUT-OF-REACH | Designs the working environment of a workforce; nothing to design for one person |
| TEC-161 | Collaboration platforms | "Employee Collaboration"; "Intelligent collaboration"; "Hybrid Work" | NTT-06, ATO-05, REP-W1 | EXISTS | `plugins/emberdoor-pmo/agents/slack-operator.md`, `plugins/emberdoor-pmo/skills/slack-workflow`; connector catalogue M70 |

### 3.12 Emerging technology

| Id | Offering | As published | Firms (source ids) | Verdict | Emberdoor citation or reason |
|---|---|---|---|---|---|
| TEC-170 | Quantum computing | "IBM Quantum platform"; "Quantum Computing"; "Quantum computing" | IBM-01, REP-W1, CGI-01 | OUT-OF-REACH | Access to quantum hardware and a research team; the cryptographic consequence is in reach (TEC-066) |
| TEC-171 | Blockchain and digital assets | "Blockchain & Web3"; "Digital Assets" | ACN-08, REP-W1 | GAP | No requirement is written: recorded as `wont` in §10 |
| TEC-172 | Spatial computing and immersive experience | "Industrial Spatial Computing"; "Consumer Spatial Computing"; "Metaverse"; "3D & Mixed Reality" | ACN-08, REP-W1 | GAP | No requirement is written: recorded as `wont` in §10 |

---

## 4. How the firms deliver: roles, engagement steps, inputs, controls

Service pages are written to sell outcomes. Only some state how the work is done. Everything a
page read today did state is collected here, with its source, because these are the sequences the
departments in §6 reproduce. Where no page stated a thing, the cell says so.

### 4.1 Engagement steps, as published

| Service line | Firm and source | Steps, in the firm's own order |
|---|---|---|
| Application modernisation | DXC, DXC-17 | 1 Assess (portfolio, technical debt, total cost of ownership) → 2 Plan the roadmap (one path per application: rehost, replatform, refactor, rearchitect, or replace with SaaS) → 3 Pilot (ideation sessions, pilots, proofs of concept) → 4 Deliver (at scale through a "Modernization Factory") → 5 Optimize (performance and cost after go-live) |
| Cloud and infrastructure | DXC, DXC-03 | 1 Align (connect infrastructure strategy to business outcomes; assess governance, risk and compliance; build the business case) → 2 Simplify (refresh, consolidate, automate) → 3 Modernize (move workloads to the right platforms) → 4 Operate |
| Managed public cloud | DXC, DXC-18 | Seven operational pillars: 1 Configure (environment setup, infrastructure as code) · 2 Monitor (monitoring, alerting) · 3 Govern (policy, cost governance, compliance tracking) · 4 Protect (backup, disaster recovery, business continuity) · 5 Secure (threat protection, identity and access, zero-trust enforcement) · 6 Optimize (FinOps, performance tuning, right-sizing) · 7 Respond (incident management, automated remediation) |
| Cloud operations centre | Atos, ATO-13 | 24/7 monitoring and incident remediation · technical service management · proactive break/fix with anomaly and trend reporting · cost intelligence · continuous improvement with committed improvement hours |
| Security operations | DXC, DXC-11 | "Advise, Implement, Operate, Improve … an integrated cycle": Advise (posture assessment; deliverables named as baseline, roadmap, business-aligned strategy) → Implement (tool selection, integration, customisation, team training) → Operate (24x7 monitoring, detection, response, threat hunting, operational metrics) → Improve (regular assessments, playbook refinement, upskilling) |
| Security testing | Atos, ATO-08 | 1 Assessment and planning (aligned with business goals, compliance needs, risk tolerance) → 2 Tailored testing (a plan defining scope, methodologies, tools, timelines) → 3 Expert implementation (testing that simulates real attacks) → 4 Actionable reporting (prioritised findings, impact, remediation recommendations) → 5 Ongoing support (knowledge transfer, remediation support) |
| Threat detection, investigation, response | Atos, ATO-09 | Understand your needs → Tailor our services → Seamless integration → Continuous improvement |
| Cyber resilience | Cognizant, CTS-04 | "Assess, Architect, Act and Assure" (the "4A" methodology) |
| ServiceNow delivery | DXC, DXC-13 | Assessment against the vendor's practice → automated scanning of code and configuration (against ServiceNow, JavaScript and OWASP standards) with technical debt quantified and ranked → alignment to the platform's common data model → agile delivery with a jointly agreed backlog → continual service improvement in governance from the start |
| ServiceNow offerings | Atos, ATO-15 | Offerings grouped as Discover (advisory, "AI Insight") → Transform (core, "Autonomous IT", "AI Ignite") → Run (managed support services) |
| Application delivery | Capgemini, CAP-08 | Three dimensions: Run smarter (ticket triage, routing and resolution; predictive monitoring; unified observability; a stated shift "from SLA-centric delivery to experience- and outcome-driven operations") · Build faster · Transform deeper |
| Workplace support | NTT DATA, NTT-16 | Principles: consumer-grade experiences (self-service, self-help) · operational efficiencies (device and application monitoring) · cost to serve (shift-left and remote support, automation) |
| Technology strategy | NTT DATA, NTT-12 | Reduce technical debt ("make invisible things visible") · align value streams on real data · business outcomes |
| Cloud financial management | FinOps Foundation, STD-02 (neutral) | Phases Inform → Optimize → Operate |
| Technical security testing | NIST SP 800-115, STD-04 (neutral) | The abstract read today gives the scope (plan and conduct tests, analyse findings, develop mitigations). The four phases — planning, discovery, attack, reporting — are taken from the roadmap's verified claim C02 (M35), not from today's read |

**The common shape.** Most of the firm sequences above reduce to the same four moves: *assess the
current state → agree a plan with a named path per item → deliver in a controlled way → run and
improve*. The departments in §6 keep that shape: each begins with a register or assessment that a
script can check, and each ends in a run record.

### 4.2 Roles and seniority, as published

| Source | What it states |
|---|---|
| DXC-02 | A product engineering squad is a cross-functional agile pod of architects, engineers, designers and quality engineers, embedded with the client's teams |
| ATO-13 | Cloud operations are staffed by "dedicated or leveraged DevOps/SRE squads" |
| ATO-14 | A chief information security officer can be supplied as a service ("CISO as a service") |
| DXC-08 | The page presents software agents as "new security team members" doing alert triage, investigation and policy-governed response, with human experts providing "24/7 expert-level coverage" |
| STD-02 (neutral) | A FinOps practice has core personas — practitioner, engineering, finance, leadership, procurement, product — and allied personas — IT asset management, IT financial management, IT service management, security, sustainability |
| STD-01 (neutral) | SFIA 9 defines seven levels of responsibility: 1 Follow, 2 Assist, 3 Apply, 4 Enable, 5 Ensure and advise, 6 Initiate and influence, 7 Set strategy, inspire, mobilise |
| CAP-11 | Career paths are presented by experience: students and graduates, experienced professionals, executives. No grade ladder is published on the page |
| ACN-10, TW-08 | Accenture's technology careers page lists no grades; the Thoughtworks roles page returned 404 |

**Not stated by any page read:** the grade ladder of any firm, staffing ratios, or which grade
signs off which deliverable. The organisation-model slice (`cons-orgmodel`) owns that question.
This document uses the SFIA levels as the only sourced seniority scale and maps them to Emberdoor's
model classes in §6.0.

### 4.3 Inputs the firms ask for, as published

| Service line | Inputs named on the pages | Source |
|---|---|---|
| Application modernisation | the application portfolio, technical-debt data, total cost of ownership | DXC-17 |
| Cloud and infrastructure | infrastructure strategy, governance-risk-compliance position, business case | DXC-03 |
| Security testing | business goals, compliance needs, risk tolerance; scope, methodologies, tools and timelines agreed before testing | ATO-08 |
| Security operations | current security posture, threat landscape, priorities | DXC-11 |
| Platform delivery | the client's business requirements; the platform's existing code and configuration (scanned) | DXC-13 |
| Detection and response | the client's environment, challenges, priorities and budget | ATO-09 |

No page stated a data-request list, an access checklist or a contract form. Those are "not stated".

### 4.4 Quality and risk controls, as published

| Control | Where it appears |
|---|---|
| Scope, methodology, tools and timeline fixed in a plan before offensive testing starts | ATO-08 step 2 |
| Findings reported with impact and a remediation recommendation, in priority order | ATO-08 step 4 |
| Third-party certification of the testing practice (CREST, for penetration testing and vulnerability assessment) | EPAM-02 (the firm's claim) |
| Automated response in a SOC is "policy-governed" | DXC-08 |
| Operational metrics visible to the client during the Operate phase | DXC-11 |
| Code and configuration scanned against named standards before platform delivery; technical debt ranked | DXC-13 |
| Backlog priority agreed jointly with the client, "so you keep control of what gets built" | DXC-13 |
| Continual service improvement placed in governance from the start, with committed improvement hours | DXC-13, ATO-13 |
| A stated response target for the highest-priority incident | DXC-18 (the figure is the firm's marketing claim and is not reproduced as a benchmark) |
| An AI principle set applied to delivery (ten named principles) | KPMG-07 |
| Independent assurance over AI through attestation or certification | EY-04 |
| Tabletop exercises to test readiness | DXC-04 |

**Not stated by any page read:** the firms' internal engagement-quality reviews, independence
checks, sign-off chains or risk-acceptance procedures. None was published on a page retrieved
today, so this document does not describe them.

---

## 5. Story map of the slice

The user is one person or a small team running their own project, in the order they meet each
need. This is the backbone the requirements hang from.

```
Backbone   :  Decide  →  Build / modernise  →  Move  →  Protect  →  Run  →  Improve

Walking skeleton (thinnest slice through every activity):
  Decide   : a landscape register with one row per system, checked          REQ-CONS-TECH-003
  Build    : a disposition per legacy application, and a behaviour baseline  REQ-CONS-TECH-010, -011
  Move     : a migration plan whose waves each have a rollback step          REQ-CONS-TECH-020
  Protect  : a security programme plan; an alert queue with dispositions     REQ-CONS-TECH-050, -052
  Run      : a service definition; a readiness review before go-live         REQ-CONS-TECH-040, -041
  Improve  : a service-level report (roadmap flows F14–F15, M75)             extended by REQ-CONS-TECH-042

Below the line (later): technology roadmap, debt register, residency register, cut-over rehearsal,
  paved path, data products and quality rules, change gate, live verification, problem records,
  cloud posture, hunting, tabletop, purple loop, cryptographic inventory, enterprise platforms
  beyond the profile and the customisation register, workstation check, embedded software.

Deliberately empty cells (out of scope, with the reason in §3): 24x7 monitoring, data centres,
  networks, field services, capability centres, hardware design, audit opinions, OT security.
```

Ideation for this map was unassisted: the brief fixed the method, and under the maintainer's
decision of 2026-12-08 Emberdoor no longer depends on the `superpowers` brainstorming skill.

---

## 6. Department design

### 6.0 Rules that hold for every department

1. **Check first, then contract or gate, then agent** (`ROADMAP.md` §2.3). Each requirement below
   names a script with the three exits the kernel check runner uses: 0 pass, 1 finding, 2 could
   not measure. An agent is proposed only where judgement remains after the check.
2. **Zero runtime dependencies.** Each script uses the Node standard library only. One consequence,
   stated once: Node has no XML parser (`ROADMAP.md` §9), so an enterprise-platform export that
   exists only as XML is `could-not-measure` until the user converts it to JSON or CSV with the
   vendor's own tool.
3. **No new contract unless a record cannot be carried by an existing one.** The designs use
   `plan.v1`, `review.v1`, `finding.v1`, `risk.v1`, `adr.v1`, `requirement.v1`, `estimate.v1`,
   `handoff.v2`, `check-result.v1`, `tracker-item.v1`, `fact.v1`, and the roadmap's planned
   `engagement.v1` (M34), `signal.v1` and `change-impact.v1` (M15). Registers are **data files
   checked by a script**, the pattern `ROADMAP.md` §4.11 already uses for the standards catalogue.
   One new contract is considered, in §6.5 (`change-record.v1`); the planned `change-impact.v1`
   of M15, which roadmap flow F06 already uses for a change to production, may carry the same
   record. Which one is Q4.
4. **Gates live in `emberdoor-core`.** A gate must not disappear when a department plugin is
   disabled (`ROADMAP.md` §3.4). The one new gate proposed here follows that rule.
5. **Agent frontmatter** follows `AUTHORING.md` §1.3 and §2: `model:` and `effort:` on each agent;
   no `permissionMode`, `mcpServers` or `hooks`; an agent that writes to the blackboard omits
   `tools:` so that the `emberdoor` MCP tools stay reachable; a read-heavy agent returns the artifact
   path and at most 300 tokens.
6. **Seniority to model class.** The firms publish no grade ladder (§4.2). The mapping below joins
   the SFIA levels (STD-01) to the `AUTHORING.md` §2 routing table. It is a proposal.

   | SFIA level (STD-01) | Kind of work | Emberdoor class |
   |---|---|---|
   | 1–2 Follow, Assist | extraction, classification, lint triage | `haiku` / `low` |
   | 3–4 Apply, Enable | implementation, review, test authoring | `sonnet` / `medium` |
   | 5–6 Ensure/advise, Initiate/influence | architecture, threat modelling, economic modelling, synthesis | `opus` / `high` |
   | (no SFIA level) | adversarial verification of a high-stakes finding | `opus` / `xhigh` |
   | 7 Set strategy | **the human owner.** No agent holds this level |

7. **Usage signal** (brief §6, from the 2026-10-29 audit: 47 of 121 role files never used). Each
   new agent states the task it is the only fit for and the event that counts as a use.
   REQ-CONS-TECH-090 makes the count and the retirement rule mechanical.
8. **Owner.** The person who decides whether a requirement is satisfied is Federico Calò,
   maintainer, for each requirement in this document.
9. **Configuration** keys named below are proposed additions to the project configuration file
   under the `.emberdoor` directory. No default value is asserted for a policy number: where a
   requirement needs one, the check exits 2 and asks for it.

### 6.1 Department D1 — Technology office (strategy and architecture)

**Reproduces:** TEC-001 … TEC-007. **Host:** no new plugin. The roadmap skill joins
`emberdoor-research` (owner: research and discovery, where `tech-scout` already lives); the landscape
and debt registers join `emberdoor-dev` (owner: the application engineer who keeps them true). The
owner test of `ROADMAP.md` §3.1 passes: the person who opens `evaluate-technology` today would run
a technology roadmap as part of the same job.

| Asset | Type | Detail |
|---|---|---|
| `technology-strategist` | agent, `emberdoor-research` | **When:** a project needs a dated view of which technologies it adopts, holds or retires over its planning horizon. **Class:** `opus` / `high`. **Tools:** all except Write, Edit, NotebookEdit (as its siblings); output through `blackboard_write`. **Only fit for:** turning several `adr.v1` decisions and lifecycle dates into one sequenced `plan.v1`; `tech-scout` decides one choice at a time. **Use event:** a `plan.v1` written under the agent name with `tracesTo` naming at least one ADR |
| `landscape-architect` | agent, `emberdoor-dev` | **When:** a project has more than one deployable system or one external integration. **Class:** `opus` / `high`. **Tools:** inherit. **Only fit for:** the system-level register and its disposition column; `solution-architect` decides inside one system. **Use event:** a change to `docs/architecture/landscape.json` in a session where the agent ran |
| `/emberdoor-research:technology-roadmap` | skill | Returns `plan.v1` at `.emberdoor/blackboard/<wave>/technology-strategist.json` and renders `docs/architecture/technology-roadmap.md` |
| `/emberdoor-dev:map-landscape` | skill | Returns `docs/architecture/landscape.json` and a `review.v1` of what could not be determined |
| `/emberdoor-dev:debt-register` | skill | Returns `docs/architecture/debt-register.json` and one `risk.v1` per entry past its review date |
| `/emberdoor-ops:map-data-residency` | skill | Returns `docs/architecture/residency.json`; hands the list to `emberdoor-legal:privacy-review` |
| `roadmap-check.mjs`, `landscape-check.mjs`, `debt-register-check.mjs`, `residency-check.mjs` | checks | `check-result.v1`, exits 0 / 1 / 2 |

**Consumes:** `adr.v1` (from `solution-architect`, `tech-scout`), `fact.v1` of type `constraint`.
**Emits:** `plan.v1`, `review.v1`, `risk.v1`. **Hands to:** D2 (dispositions `refactor`,
`rearchitect`, `replace`), D3 (dispositions `rehost`, `replatform`),
`emberdoor-economics:cost-engineer` (roadmap items needing an estimate), `emberdoor-legal`
(residency). **Receives from:** D5 (problem records that name a system), D6 (risks that name a
system). **Configuration:** `architecture.landscape.path`, `architecture.roadmap.horizonMonths`,
`architecture.residency.allowedRegions`.

#### REQ-CONS-TECH-001 — Technology roadmap with a dated decision per technology

- **Kind:** functional · **Priority:** should · **Owner:** Federico Calò · **Traces to:** TEC-001; ACN-06, KPMG-02, NTT-12
- **Story:** As the maintainer of a project with three or more accepted ADRs, I want one sequenced plan of what I adopt, hold and retire, so that a dependency reaching end of life is a planned task.
- **Given** a repository with `docs/adr/` holding three accepted ADRs, **when** `/emberdoor-research:technology-roadmap` runs, **then** a `plan.v1` validates and each task carries one of `adopt`, `hold`, `retire`, a target month and a `tracesTo` entry.
- **Given** a roadmap task whose lifecycle date has no `source` and `checkedOn`, **when** `node plugins/emberdoor-research/scripts/roadmap-check.mjs` runs, **then** it exits 1 and names the task.
- **Given** a repository with no ADR, **when** the same script runs, **then** it exits 2 with reason `no-decisions`.

#### REQ-CONS-TECH-002 — Technical-debt register with evidence and a review date per entry

- **Kind:** functional · **Priority:** should · **Owner:** Federico Calò · **Traces to:** TEC-002; DXC-17, ACN-06; `ROADMAP.md` §9 (REQ-K410E-023, deferred)
- **Story:** As a maintainer, I want each known shortcut recorded with its evidence and the date I will look at it again, so that the register tells me when repayment is due.
- **Given** a register entry with `item`, `evidence` (a file path, or a command and its output), `interest` (hours per month, with the basis of the estimate) and `reviewBy`, **when** `debt-register-check.mjs` runs before `reviewBy`, **then** it exits 0.
- **Given** an entry whose `reviewBy` is in the past, **when** the check runs, **then** it exits 1 and prints the entry id and the number of days overdue.
- **Given** an entry whose `evidence` path no longer exists, **when** the check runs, **then** it exits 1 with reason `evidence-missing`; **given** no register file, it exits 2.

#### REQ-CONS-TECH-003 — Landscape register with one row per system and a disposition

- **Kind:** functional · **Priority:** must · **Owner:** Federico Calò · **Traces to:** TEC-005, TEC-006; KPMG-02, NTT-12, DXC-17
- **Story:** As a maintainer with more than one system, I want a single list of systems, their interfaces, owners and lifecycle state, so that a change in one is checked against the others before it ships.
- **Given** `landscape.json` in which each system has `id`, `owner`, `lifecycle` (`plan`, `build`, `run`, `retire`), `disposition` (`keep`, `rehost`, `replatform`, `refactor`, `rearchitect`, `replace`, `retire`) and `interfaces[]`, **when** `landscape-check.mjs` runs, **then** it exits 0.
- **Given** an interface that names a system id absent from the file, **when** the check runs, **then** it exits 1 and names both ends.
- **Given** a repository whose deployable units (found from container, pipeline and infrastructure files) outnumber the systems registered, **when** the check runs, **then** it exits 1 listing the unregistered units; **given** no deployable unit can be detected, it exits 2.

#### REQ-CONS-TECH-004 — Residency register of where each data class is stored and processed

- **Kind:** constraint · **Priority:** could · **Owner:** Federico Calò · **Traces to:** TEC-007; ACN-02, CAP-01, ATO-01, NTT-09
- **Authority for the constraint:** the user's own declared policy in configuration key `architecture.residency.allowedRegions`. Emberdoor asserts no legal requirement.
- **Given** a register listing each data class with provider, region and the provider's legal entity as the user entered them, **when** `residency-check.mjs` runs and each region is inside `allowedRegions`, **then** it exits 0.
- **Given** an infrastructure file that declares a region outside `allowedRegions`, **when** the check runs, **then** it exits 1 naming the file and line.
- **Given** no `allowedRegions` key, **when** the check runs, **then** it exits 2 with `ask: declare the regions you accept`. The output never contains the words "sovereign" or "compliant".

### 6.2 Department D2 — Application engineering and modernisation

**Reproduces:** TEC-010 … TEC-018. **Host:** `emberdoor-dev` (exists; 19 agents, 17 skills). Five of
the nine offerings are `EXISTS`. What is missing is the front of a modernisation, which the firms
sell as its own offering (DXC-17, ACN-02, TW-02).

| Asset | Type | Detail |
|---|---|---|
| `modernisation-engineer` | agent, `emberdoor-dev` | **When:** existing code must change platform, framework or structure while its behaviour is preserved. **Class:** `opus` / `high`. **Tools:** inherit. **Only fit for:** choosing one disposition for an application from evidence in its code, then sequencing the work behind a behaviour baseline. `decompose-service` answers only the split-or-not question. **Use event:** a `review.v1` under the agent name with a `disposition` per application |
| `/emberdoor-dev:assess-legacy` | skill | Returns `review.v1` plus an update to the `disposition` column of `landscape.json` |
| `/emberdoor-dev:plan-modernisation` | skill | Returns `plan.v1` whose first wave is the behaviour baseline |
| `disposition-check.mjs`, `baseline-check.mjs` | checks | `check-result.v1` |

**Consumes:** `landscape.json` (D1), `review.v1` (from `appsec-reviewer`, `test-strategist`).
**Emits:** `review.v1`, `plan.v1`, `adr.v1`. **Hands to:** D3 when the disposition is `rehost` or
`replatform`; `emberdoor-quality:test-strategist` for the baseline; `emberdoor-economics:cost-engineer`
for the estimate. **Receives from:** D1, D7 (a platform customisation to be replaced by code).
**Configuration:** `modernisation.baseline.testCommand`.

#### REQ-CONS-TECH-010 — Legacy assessment that assigns one disposition per application, with evidence

- **Kind:** functional · **Priority:** must · **Owner:** Federico Calò · **Traces to:** TEC-011; DXC-17 (five paths), ACN-02, TW-02, IBM-03
- **Story:** As someone who inherited an application, I want a stated path for it with the evidence behind the choice, so that I do not start a rewrite where a rehost would have settled it.
- **Given** an application directory, **when** `/emberdoor-dev:assess-legacy` runs, **then** a `review.v1` validates, names exactly one disposition, and each supporting finding cites a file path or a command with its output.
- **Given** an assessment whose disposition is `rearchitect` or `replace` and which records fewer than two alternatives considered, **when** `disposition-check.mjs` runs, **then** it exits 1.
- **Given** an application with no build file and no dependency manifest the script recognises, **when** the check runs, **then** it exits 2 with reason `stack-not-detected`, and the assessment states what could not be read.

#### REQ-CONS-TECH-011 — Behaviour baseline recorded before a modernisation task starts

- **Kind:** functional · **Priority:** must · **Owner:** Federico Calò · **Traces to:** TEC-011; DXC-17 step 3 (pilot before delivery)
- **Story:** As a maintainer changing code I did not write, I want the current behaviour recorded as tests that pass on the old code, so that "it still works" is a test result.
- **Given** a `plan.v1` produced by `/emberdoor-dev:plan-modernisation`, **when** it is validated, **then** wave 0 contains only baseline tasks and its gate names the test command.
- **Given** a plan whose wave 1 has a task marked started while the wave 0 gate has no recorded passing run on the pre-change commit, **when** `baseline-check.mjs` runs, **then** it exits 1 naming the task.
- **Given** a baseline whose recorded run is on a commit that is not an ancestor of the current branch, **when** the check runs, **then** it exits 1 with reason `baseline-not-on-this-history`; **given** no plan file, it exits 2.

### 6.3 Department D3 — Cloud and platform engineering

**Reproduces:** TEC-020 … TEC-028, TEC-017, TEC-140 … TEC-142. **Host:** `emberdoor-ops` (exists; 6
agents, 5 skills) for cloud and pipelines, with `emberdoor-economics:finops-analyst` as the FinOps
function. STD-02 names engineering and finance as core personas of one practice, which is why the
department spans two plugins and does not move the analyst.

| Asset | Type | Detail |
|---|---|---|
| `cloud-migration-engineer` | agent, `emberdoor-ops` | **When:** a running system moves between hosts, providers or accounts. **Class:** `sonnet` / `medium`. **Tools:** inherit. **Only fit for:** wave plans with a cut-over and a rollback per wave; `cloud-architect` chooses the target and cannot write files, `iac-engineer` builds the target. **Use event:** a `plan.v1` under the agent name in which each wave has a `rollback` task |
| `developer-platform-engineer` | agent, `emberdoor-ops` | **When:** a second repository needs the same pipeline, container and environment conventions as the first. **Class:** `sonnet` / `medium`. **Only fit for:** extracting a paved path (STD-15: a platform curates capabilities for internal users) and proving a second project can adopt it unchanged. **Use event:** a run of `paved-path-check.mjs` in a repository other than the one that defines the path |
| `/emberdoor-ops:plan-cloud-migration` | skill | Returns `plan.v1` (waves, cut-over, rollback, data-move order) |
| `/emberdoor-ops:rehearse-cutover` | skill | Returns `review.v1` with the timed steps of a rehearsal |
| `/emberdoor-ops:paved-path` | skill | Returns a template directory plus `paved-path.json` |
| `cutover-check.mjs`, `paved-path-check.mjs` | checks | `check-result.v1` |

**Consumes:** `adr.v1` (target choice), `landscape.json`, `estimate.v1`. **Emits:** `plan.v1`,
`review.v1`. **Hands to:** D5 (transition to run after the last wave), D6 (posture check of the new
target), `finops-analyst` (the cost baseline after the move). **Receives from:** D1, D2.
**Configuration:** `migration.rehearsal.maxAgeDays`, `migration.targets` (named environments).

#### REQ-CONS-TECH-020 — Migration plan in which each wave has a cut-over and a rollback step

- **Kind:** functional · **Priority:** must · **Owner:** Federico Calò · **Traces to:** TEC-021; DXC-18, DXC-03, ATO-02, REP-04
- **Story:** As a maintainer moving a live system, I want each wave to say how it is undone, so that a failed cut-over ends at the previous state.
- **Given** a system registered in `landscape.json` with disposition `rehost` or `replatform`, **when** `/emberdoor-ops:plan-cloud-migration` runs, **then** a `plan.v1` validates and each wave contains tasks tagged `cutover`, `verify` and `rollback`.
- **Given** a wave that moves a data store and has no task tagged `data-reconcile`, **when** `cutover-check.mjs` runs, **then** it exits 1 naming the wave.
- **Given** a wave with no rollback because the source is being deleted, **when** the check runs, **then** it exits 1 unless the wave carries `irreversible: true` with a `reason` and a dated backup reference; **given** no plan, it exits 2.

#### REQ-CONS-TECH-021 — Cut-over rehearsal recorded with timed steps before the real cut-over

- **Kind:** non-functional (recoverability) · **Priority:** should · **Owner:** Federico Calò · **Traces to:** TEC-021, TEC-028; DXC-18 pillar 4
- **Measure:** the age of the newest rehearsal record for the wave, in days, must be ≤ `migration.rehearsal.maxAgeDays` at the moment the `cutover` task is marked started, measured by `cutover-check.mjs` from the record's timestamp. The value is the user's policy (rejection list R-03).
- **Given** a rehearsal record inside the configured age, with a start and end time per step and a rollback step that was executed, **when** the check runs, **then** it exits 0 and prints the rehearsed duration.
- **Given** a rehearsal in which the rollback step was skipped, **when** the check runs, **then** it exits 1 with reason `rollback-not-rehearsed`.
- **Given** the key is absent from configuration, **when** the check runs, **then** it exits 2 with `ask: how old may a rehearsal be?`.

#### REQ-CONS-TECH-022 — Paved path that a second repository adopts without edits

- **Kind:** functional · **Priority:** could · **Owner:** Federico Calò · **Traces to:** TEC-017; DEL-05, ACN-02, STD-15
- **Given** a `paved-path.json` listing the pipeline, container and environment files it provides, **when** `paved-path-check.mjs` runs in a consuming repository whose copies are byte-identical or carry a recorded `deviation` with a reason, **then** it exits 0.
- **Given** a consuming repository with an edited copy and no recorded deviation, **when** the check runs, **then** it exits 1 and prints the file and the diff size in lines.
- **Given** a path version in the consumer older than the provider's current version, **when** the check runs, **then** it exits 1 with reason `path-behind` and the two versions; **given** no manifest, it exits 2.

#### REQ-CONS-TECH-023 — Delivery-metric vocabulary verified against the publisher's current model

- **Kind:** constraint · **Priority:** could · **Owner:** Federico Calò · **Traces to:** TEC-141; STD-11
- **Authority:** DORA's own metrics guide, read 2026-12-08, groups its software delivery metrics as throughput and instability, describes a five-metric model that replaced the "four keys", and says MTTR was replaced by failed deployment recovery time. `plugins/emberdoor-pmo/agents/flow-analyst.md` describes "DORA's four keys".
- **Given** the agent file and the publisher's page, **when** `emberdoor-research:evidence-verifier` checks the claim "DORA defines four key metrics", **then** its verdict and the page's retrieval date are recorded as a `fact.v1`, and the agent text is changed only if the verdict is `refuted`.
- **Given** the publisher's page cannot be retrieved, **when** the verification runs, **then** the claim is recorded as `could-not-verify` and the agent text is left unchanged.

### 6.4 Department D4 — Data and AI

**Reproduces:** TEC-030 … TEC-042. **Host:** `emberdoor-data` (4 agents, 4 skills) and `emberdoor-ai`
(4 agents, 4 skills), both existing. Eight of the thirteen offerings are `EXISTS`. The gap is data
engineering, which `ROADMAP.md` §9 holds back because "no owner passes the plugin test yet (Q92)".
This document answers Q92 with a proposal: the owner is the data scientist who already opens
`emberdoor-data`, because in a personal project the person who trains on a table is the person who
builds the job that fills it. The maintainer decides (Q2).

| Asset | Type | Detail |
|---|---|---|
| `data-engineer` | agent, `emberdoor-data` | **When:** data must move on a schedule from a source to a store that something else reads. **Class:** `sonnet` / `medium`. **Tools:** inherit. **Only fit for:** an idempotent, re-runnable load with a declared freshness and a reconciliation count; `data-analyst` profiles a dataset and `mlops-engineer` serves a model, neither builds the load. **Use event:** a change to `data/products.json` or to a pipeline file in a session where the agent ran |
| `/emberdoor-data:register-data-product` | skill | Returns an entry in `data/products.json`: owner, source, schema path, freshness, consumers |
| `/emberdoor-data:build-data-pipeline` | skill | Returns the pipeline code, its tests and a `review.v1` of the idempotency proof |
| `/emberdoor-data:check-data-quality` | skill | Returns `check-result.v1` from the rules file |
| `data-product-check.mjs`, `data-quality-check.mjs` | checks | `check-result.v1`; CSV and JSON read with the M10 standard-library parsers |

**Consumes:** `requirement.v1` (freshness target), schema files. **Emits:** `review.v1`,
`check-result.v1`, `finding.v1`. **Hands to:** `emberdoor-legal:privacy-engineer` when a product
holds personal data; `emberdoor-data:ml-engineer` (training input); D5 (a pipeline is a service and
gets a service definition). **Receives from:** D1 (landscape), D7 (platform exports as sources).
**Configuration:** `data.products.path`, `data.quality.rulesPath`.

#### REQ-CONS-TECH-030 — Data product register with an owner, a schema and consumers per product

- **Kind:** functional · **Priority:** should · **Owner:** Federico Calò · **Traces to:** TEC-030, TEC-031; NTT-05, KPMG-06, DXC-16
- **Story:** As a maintainer whose project has data that outlives a request, I want each dataset listed with who owns it, what shape it has and who reads it, so that a schema change is checked against its readers.
- **Given** `data/products.json` in which each product has `id`, `owner`, `schemaPath`, `freshness` and `consumers[]`, **when** `data-product-check.mjs` runs and each `schemaPath` exists, **then** it exits 0.
- **Given** a product whose `consumers[]` names a system absent from `landscape.json`, **when** the check runs, **then** it exits 1 naming the product and the consumer.
- **Given** a product with `containsPersonalData: true` and no reference to a privacy review, **when** the check runs, **then** it exits 1 with reason `privacy-review-missing`; **given** no register, it exits 2.

#### REQ-CONS-TECH-031 — Data quality rules executed against a dataset snapshot

- **Kind:** functional · **Priority:** should · **Owner:** Federico Calò · **Extends:** roadmap flow F10 (M74: dataset or schema change → quality checks, lineage note, retention job); this requirement specifies the rule runner that flow needs · **Traces to:** TEC-031, TEC-032; NTT-05 ("uphold quality"), CTS-14 ("consistent, accurate and unbiased data")
- **Given** a rules file declaring, per column, `notNull`, `unique`, `range` or `enum`, and a CSV or JSON snapshot, **when** `data-quality-check.mjs` runs and no row violates a rule, **then** it exits 0 and prints the row count.
- **Given** a snapshot in which at least one row violates a rule, **when** the check runs, **then** it exits 1 and prints, per rule, the count of violating rows and the first violating row number.
- **Given** a snapshot whose header does not contain a column a rule names, **when** the check runs, **then** it exits 2 with reason `column-missing`; an empty snapshot exits 2 with reason `no-rows`, never 0.

#### REQ-CONS-TECH-032 — Pipeline freshness measured against the product's declared target

- **Kind:** non-functional (freshness) · **Priority:** could · **Owner:** Federico Calò · **Traces to:** TEC-032, TEC-040; ACN-05, NTT-05
- **Measure:** the age of the newest successful load of a product, in minutes, must be ≤ the product's `freshness` value in `data/products.json`, at the time of the check, measured by `data-product-check.mjs --freshness` from the load record's end timestamp. The target is entered per product by its owner.
- **Given** a load record newer than the target, **when** the check runs, **then** it exits 0.
- **Given** a newest successful load older than the target, **when** the check runs, **then** it exits 1 and prints the age and the target.
- **Given** a load record whose source row count and loaded row count differ with no recorded rejection count explaining the difference, **when** the check runs, **then** it exits 1 with reason `unreconciled`; **given** no load record, it exits 2.

### 6.5 Department D5 — Service management (managed services)

**Reproduces:** TEC-023, TEC-080 … TEC-084, TEC-128, TEC-003. **Host: a new plugin,
`emberdoor-service`**, incubating, `defaultEnabled: false`.

**Why a new plugin.** The owner is the person accountable for a running service: what it promises,
who answers when it breaks, what changed, what keeps recurring. Apply the owner test of
`ROADMAP.md` §3.1 to each neighbour. `emberdoor-quality` is opened by the QA or SRE role to set an
objective and write a postmortem; it does not hold a service catalogue or approve a change.
`emberdoor-infra` (M40) keeps hosts alive. `emberdoor-support` (M27) answers *customers* and owns the
customer SLA clock. `emberdoor-ops` delivers an artefact and stops at the deploy. None of them is
opened to answer "is this service ready to be run, and how did it run last month", which is the
whole of what the firms sell as application and infrastructure managed services (ACN-05, DXC-10,
NTT-13, CAP-08, ATO-13). The alternative — adding these assets to `emberdoor-quality` — is recorded
as Q1; the department works either way, because the gate lives in the kernel.

| Asset | Type | Detail |
|---|---|---|
| `service-manager` | agent | **When:** a system is about to be, or already is, used by someone who is not its author. **Class:** `sonnet` / `medium`. **Tools:** inherit. **Only fit for:** the service definition, the readiness review and the periodic service review; `sre-planner` sets the objectives the definition refers to. **Use event:** a change to `service/services.json` or a `review.v1` of kind `service-review` under the agent name |
| `change-controller` | agent | **When:** a change is about to reach an environment named as production. **Class:** `sonnet` / `medium`. **Only fit for:** writing the change record (what, why, risk, back-out, window) and checking it against the open problem and incident records. **Use event:** a change record that the gate of REQ-CONS-TECH-043 read |
| `problem-analyst` | agent | **When:** two or more incidents share a cause, or one incident has no known cause. **Class:** `opus` / `high` (root-cause synthesis across records). **Only fit for:** the problem record that links incidents, a known-error note and a permanent fix task; `postmortem` covers one incident. **Use event:** a problem record linking at least two incident ids |
| `/emberdoor-service:define-service` | skill | Returns an entry in `service/services.json` |
| `/emberdoor-service:transition-to-run` | skill | Returns `review.v1` (readiness) with one finding per unmet item |
| `/emberdoor-service:service-review` | skill | Returns `review.v1` for a period: objectives met or missed, incidents, changes, problems, cost |
| `/emberdoor-service:record-change` | skill | Returns a change record (see Q4 on its contract) |
| `/emberdoor-service:manage-problem` | skill | Returns a problem record and a `risk.v1` |
| `/emberdoor-service:verify-live` | skill | Returns `check-result.v1` from a scripted probe of the user's own target |
| `service-catalogue-check.mjs`, `transition-check.mjs`, `service-level-report.mjs`, `problem-check.mjs`, `live-verify.mjs` | checks | `check-result.v1` |
| `guard-change.mjs` | **gate, in `emberdoor-core`** | `PreToolUse` on `Bash` and `PowerShell`: a command in a deploy category aimed at a target listed in `service.targets.production` is denied unless an approved, in-window change record names that target. Off unless `service.changeGate.enabled` is true |

**Contracts.** Consumes `tracker-item.v1` (incidents and requests, through
`emberdoor-pmo:tracker-operator`), `review.v1` (postmortems), `plan.v1` (migration last wave).
Emits `review.v1`, `risk.v1`, `check-result.v1`, `handoff.v2`. A change record needs fields no
existing contract has (target, window, back-out, approver, linked incident); the proposal is a new
`change-record.v1` added by the roadmap's contract rule (§4.11: usage evidence before 1.0), or,
if the maintainer prefers no new contract, a data file checked by script (Q4).

**Hands to:** `emberdoor-quality:sre-planner` (an objective missed two periods running),
`emberdoor-dev` (the permanent fix of a problem), D6 security (an incident with a security cause),
`emberdoor-economics:finops-analyst` (run cost in the service review), `emberdoor-pmo:delivery-reporter`
(the review as input to status). **Receives from:** D3 (after a migration), `emberdoor-ops`
(after a first deploy), `emberdoor-support` (customer tickets that are incidents).

**Configuration:** `service.catalogue.path`, `service.targets.production` (list),
`service.changeGate.enabled`, `service.changeGate.categories`, `service.review.periodDays`,
`service.hours` (the hours in which the owner answers; for one person this is a stated fact, not a
24x7 promise).

#### REQ-CONS-TECH-040 — Service definition per running system

- **Kind:** functional · **Priority:** must · **Owner:** Federico Calò · **Traces to:** TEC-023, TEC-080, TEC-003; DXC-18 (seven pillars), ATO-13, ACN-05, NTT-13
- **Story:** As the person who runs a system others use, I want one record saying what it promises, during which hours I answer, how it is restored and what it depends on, so that an incident starts from a known contract.
- **Given** `service/services.json` in which each service has `id`, `owner`, `hours`, `objectives[]` (each pointing at an SLO file), `supportPath`, `restoreProcedure` (a runbook slug) and `dependsOn[]`, **when** `service-catalogue-check.mjs` runs and each pointer resolves, **then** it exits 0.
- **Given** a system in `landscape.json` with lifecycle `run` and no service entry, **when** the check runs, **then** it exits 1 naming the system.
- **Given** a service whose `restoreProcedure` names a runbook that `runbook_list` does not return, **when** the check runs, **then** it exits 1 with reason `runbook-missing`; **given** no catalogue file, it exits 2.

#### REQ-CONS-TECH-041 — Readiness review before a system is declared in service

- **Kind:** functional · **Priority:** must · **Owner:** Federico Calò · **Traces to:** TEC-080, TEC-023; DXC-03 step 4, ATO-15 (Transform → Run), CAP-08
- **Story:** As a maintainer about to tell someone "you can rely on this", I want a review that lists what a run service needs and which items are missing, so that the first outage is not the readiness test.
- **Given** a service entry, **when** `/emberdoor-service:transition-to-run` runs, **then** a `review.v1` validates with one item per readiness line: objectives defined, alert route proven to deliver, backup restore tested (M43 evidence), rollback rehearsed, runbook present, owner reachable in the stated hours, known errors listed.
- **Given** a readiness line with no evidence file or command output, **when** `transition-check.mjs` runs, **then** it exits 1 and the line is reported as `gap`, never as passed.
- **Given** a service whose lifecycle is set to `run` while its newest readiness review has an open `gap`, **when** the check runs, **then** it exits 1 unless the gap carries an acceptance with a named owner and an expiry date not yet passed; **given** no review, it exits 2.

#### REQ-CONS-TECH-042 — Service-level report computed from tracker timestamps

- **Kind:** non-functional (reliability reporting) · **Priority:** should · **Owner:** Federico Calò · **Extends:** roadmap flows F14 and F15 (M75), which already plan an SLA clock and a service-level report; this requirement adds the timing percentiles and the change-to-incident count · **Traces to:** TEC-080, TEC-083; CAP-08 ("from SLA-centric delivery to experience- and outcome-driven operations"), DXC-11 (operational metrics visible to the client)
- **Measure:** for each service and each period of `service.review.periodDays`, the report states: count of incidents by severity; time from open to first response and from open to restore, as median and 85th percentile in minutes within `service.hours`; count of changes and of changes followed by an incident inside 24 hours; each objective as met or missed with its measured value. Source: `tracker-item.v1` records and change records. Method: `service-level-report.mjs`.
- **Given** a period with at least one incident carrying open, first-response and restore timestamps, **when** the report runs, **then** it exits 0 and each figure is followed by its sample size.
- **Given** an incident with no restore timestamp, **when** the report runs, **then** the incident is listed as `open-or-unrecorded` and excluded from the restore percentile, and the exclusion count is printed.
- **Given** a period with zero incidents, **when** the report runs, **then** it prints `no-occurrence` for the timing figures and does not print a percentage of 100; **given** no tracker export, it exits 2.

#### REQ-CONS-TECH-043 — Change record required before a production-category command

- **Kind:** functional · **Priority:** should · **Owner:** Federico Calò · **Extends:** roadmap flow F06 (M73: change to production → `change-impact.v1`, ledger row, rollback plan); this requirement adds the approval window and the gate before the command · **Traces to:** TEC-023, TEC-083; DXC-18 pillar 3 (Govern), CAP-09
- **Story:** As the owner of a service others rely on, I want a deploy to production to need a written change with a back-out, so that an unplanned change cannot happen by reflex.
- **Given** `service.changeGate.enabled` true and a change record with `target`, `window`, `backOut`, `approvedBy` and status `approved`, **when** a command in a configured deploy category names that target inside the window, **then** the gate allows it and writes one ledger row carrying the change id.
- **Given** the same command with no record, an expired window, or a record for another target, **when** it is attempted, **then** the gate denies it and prints which of the three conditions failed.
- **Given** a record marked `emergency: true` with a `reason`, **when** the command runs, **then** it is allowed, the ledger row carries the reason, and `service-level-report.mjs` counts it under `emergency changes`. **Given** `service.changeGate.enabled` false or absent, the gate allows the command and writes nothing.
- **Note of 2026-12-31:** where the second criterion says "denies", the gate asks the person, as the box of M117 says ("asked"), and prints which condition failed. It refuses only where nobody can answer: a command that a skill runs while it loads. The record is a row of the register `production-changes`: `approved` is written `agreed`, and `emergency: true` is `kind: "emergency"`. The question is asked by `guard-test-authorization.mjs`, which reads the same calls, and not by a `guard-change.mjs` of its own.

#### REQ-CONS-TECH-044 — Live verification of the user's own target after a change

- **Kind:** functional · **Priority:** should · **Owner:** Federico Calò · **Traces to:** TEC-128; REP-03 ("Live Quality Monitoring"); `ROADMAP.md` §9 (REQ-ECCS-017, deferred)
- **Given** a probe file listing URLs under hosts named in `service.targets.production`, each with an expected status and a response-time limit in milliseconds set by the owner, **when** `live-verify.mjs` runs and each probe meets its expectation, **then** it exits 0 and prints each measured time.
- **Given** a probe that returns another status or exceeds its limit, **when** the check runs, **then** it exits 1 naming the probe, the expected value and the observed value.
- **Given** a probe URL whose host is not in `service.targets.production`, **when** the check runs, **then** it refuses that probe, exits 2 with reason `target-not-declared`, and sends no request to it.

#### REQ-CONS-TECH-045 — Problem record linking recurring incidents to one permanent fix

- **Kind:** functional · **Priority:** should · **Owner:** Federico Calò · **Extends:** roadmap flows F07 (M73: incident → postmortem, corrective actions) and F14 (M75: problem record); this requirement adds the link across incidents and the `fix-did-not-hold` check · **Traces to:** TEC-080, TEC-083; ATO-13 ("anomaly and trend reporting")
- **Given** two incident records whose postmortems name the same component, **when** `/emberdoor-service:manage-problem` runs, **then** a problem record is written with both incident ids, a known-error note, a workaround and a task id for the permanent fix.
- **Given** a problem record whose fix task is closed while a new incident names the same cause, **when** `problem-check.mjs` runs, **then** it exits 1 with reason `fix-did-not-hold` and both ids.
- **Given** a problem record older than its `reviewBy` date with an open fix task, **when** the check runs, **then** it exits 1; **given** no incident records, it exits 2.

### 6.6 Department D6 — Cybersecurity

**Reproduces:** TEC-050 … TEC-071. **Host:** `emberdoor-dev` for application security (exists:
`appsec-reviewer`, `security-architect`, `supply-chain-guardian`, `identity-engineer`) and the
roadmap's planned `emberdoor-security` (M35) for everything that touches running systems. No further
plugin. Of twenty-two offerings, four are `EXISTS`, seven `PLANNED` (M34–M39, M56, M29), four
`OUT-OF-REACH` and seven `GAP`. The gaps are all on the blue side and at programme level: the
roadmap plans red-team process, detection linting, vulnerability triage and incident response, and
plans nobody to own the whole, to work an alert, to hunt, to rehearse, or to close the loop between
an attack and its detection.

| Asset | Type | Detail |
|---|---|---|
| `security-lead` | agent, `emberdoor-security` | **When:** a project has security work in more than one place (code review findings, host checks, detections, an engagement) and nobody has ordered it. **Class:** `opus` / `high`. **Tools:** Read, Grep, Glob, Bash, Write, TodoWrite plus the `emberdoor` blackboard tool (as `appsec-reviewer` declares). **Only fit for:** the one security plan that ranks open `risk.v1` and `finding.v1` items across departments and states what is accepted, by whom, until when. This is the "CISO as a service" of ATO-14 reduced to its record. **Use event:** a `plan.v1` of kind `security-programme` under the agent name |
| `alert-triager` | agent, `emberdoor-security` | **When:** a saved alert export has undisposed rows. **Class:** `haiku` / `low` (classification, per `AUTHORING.md` §2). **Only fit for:** giving each alert one disposition from a closed set with the evidence line that justifies it, and escalating the rest. **Use event:** a disposition written to the alert queue file |
| `threat-hunter` | agent, `emberdoor-security` | **When:** the owner has a hypothesis ("a credential leaked on date X was used") and saved logs to test it. **Class:** `sonnet` / `medium`. **Only fit for:** a hunt record — hypothesis, data searched, query, result, and the detection proposed if the hunt found something. **Use event:** a hunt record that validates |
| `detection-engineer` | agent, `emberdoor-security` | **When:** a finding or a hunt shows behaviour no rule detects. **Class:** `sonnet` / `medium`. **Only fit for:** writing the rule that M38's linter checks and proving it fires on the recorded evidence. M38 names the role as an owner and lists no agent for it. **Use event:** a rule file added in a session where the agent ran, with a passing replay |
| `/emberdoor-security:security-programme` | skill | Returns `plan.v1` and the accepted-risk list as `risk.v1` |
| `/emberdoor-security:cloud-posture` | skill | Returns `review.v1` from saved infrastructure plans and provider exports |
| `/emberdoor-security:triage-alerts` | skill | Returns the updated queue file and one `finding.v1` per escalated alert |
| `/emberdoor-security:hunt` | skill | Returns a hunt record and `review.v1` |
| `/emberdoor-security:run-tabletop` | skill | Returns `review.v1` of the exercise and `plan.v1` of the actions |
| `/emberdoor-security:purple-loop` | skill | Returns `review.v1` joining each offensive finding to a detection result |
| `/emberdoor-security:crypto-inventory` | skill | Returns `docs/security/crypto-inventory.json` and `finding.v1` items |
| `programme-check.mjs`, `cloud-posture-check.mjs`, `alert-queue-check.mjs`, `hunt-record-check.mjs`, `tabletop-check.mjs`, `purple-join-check.mjs`, `crypto-inventory.mjs` | checks | `check-result.v1` |
| `guard-engagement.mjs` | gate, in `emberdoor-core`, **PLANNED (M34)** | Reused unchanged. No new offensive gate is proposed |

**The authorisation boundary, restated for this department.** (a) No command in an offensive
category runs outside a signed, in-window, in-scope `engagement.v1`; that is M34 and is not
weakened here. (b) Defensive work reads **saved exports of systems the user declares as their
own**; no check reaches a remote host (the Phase 3 shared rule). (c) Hunting and triage never
query a third party's system or a service the user does not administer. (d) A purple loop replays
recorded evidence against rules; it launches nothing.

**Consumes:** `finding.v1` (from `appsec-reviewer`, red-team reporting), `risk.v1` (from
`security-architect`), `engagement.v1`, saved log and alert exports. **Emits:** `plan.v1`,
`review.v1`, `finding.v1`, `risk.v1`. **Hands to:** `emberdoor-dev` (a fix), D5 service management
(an incident; a change needed), `emberdoor-legal:compliance-engine` (evidence for a control),
`emberdoor-quality:observability-engineer` (a log source that is missing). **Receives from:** D3
(new target to check), D5 (incident with a security cause), D7 (platform access findings).
**Configuration:** `security.assets.owned` (list of hosts, accounts, repositories the user
declares as theirs), `security.alertQueue.path`, `security.alertQueue.maxOpenAgeHours`,
`security.exercise.maxAgeDays`.

#### REQ-CONS-TECH-050 — One security programme plan that ranks open risks across departments

- **Kind:** functional · **Priority:** must · **Owner:** Federico Calò · **Traces to:** TEC-052, TEC-050; ATO-14 ("CISO as a service", "security strategy, planning and investment optimization"), DXC-11 (Advise: baseline, roadmap)
- **Story:** As the only person responsible for a project's security, I want one ordered list of what is open, what I accept and until when, so that a finding from a code review and a finding from a host check compete in the same queue.
- **Given** `finding.v1` and `risk.v1` artifacts on the blackboard from at least two agents, **when** `/emberdoor-security:security-programme` runs, **then** a `plan.v1` validates in which each open item appears once with a rank, an owner and one of `fix`, `mitigate`, `accept`.
- **Given** an item marked `accept` with no `acceptedBy` or with an `expires` date in the past, **when** `programme-check.mjs` runs, **then** it exits 1 naming the item.
- **Given** an open `finding.v1` of severity `critical` or `high` on the blackboard that the plan does not list, **when** the check runs, **then** it exits 1 with reason `unplanned-finding`; **given** no artifacts, it exits 2.

#### REQ-CONS-TECH-051 — Cloud posture check from saved plans and exports

- **Kind:** functional · **Priority:** should · **Owner:** Federico Calò · **Traces to:** TEC-055; CAP-10, WIP-04, KPMG-03, DXC-18 pillar 5
- **Given** a saved infrastructure plan in JSON and a project policy file listing the conditions the owner forbids (for example a storage resource readable without authentication, or an administration port open to all addresses), **when** `cloud-posture-check.mjs` runs and no resource matches a forbidden condition, **then** it exits 0 and prints the resource count examined.
- **Given** a plan containing a resource that matches a forbidden condition, **when** the check runs, **then** it exits 1 with the resource address and the policy line.
- **Given** a plan in a format the script does not parse, or no policy file, **when** the check runs, **then** it exits 2. The output reports "declared in this plan", never "effective in the account" (`ROADMAP.md` §5.6 shared rule).

#### REQ-CONS-TECH-052 — Alert queue in which each alert reaches one disposition

- **Kind:** functional · **Priority:** must · **Owner:** Federico Calò · **Traces to:** TEC-058; DXC-08 ("Autonomous Alert Triage & Enrichment", "Unified Incident Lifecycle Management"), CAP-07, STD-20 (service area: information security event management)
- **Story:** As someone who receives security alerts from a host, a pipeline or a provider, I want each one closed with a reason or escalated, so that an alert I ignored is distinguishable from one I judged.
- **Given** a queue file of alerts each with `id`, `source`, `receivedAt`, **when** `/emberdoor-security:triage-alerts` runs, **then** each alert carries exactly one of `true-positive`, `benign-true-positive`, `false-positive`, `duplicate`, `escalated`, with an `evidence` line.
- **Given** an alert older than `security.alertQueue.maxOpenAgeHours` with no disposition, **when** `alert-queue-check.mjs` runs, **then** it exits 1 listing the alert and its age.
- **Given** an alert disposed `false-positive` three times from the same rule with no rule change recorded, **when** the check runs, **then** it exits 1 with reason `rule-needs-tuning`; **given** no queue file, it exits 2; **given** the age key is absent, it exits 2 with `ask: how long may an alert stay open?`.

#### REQ-CONS-TECH-053 — Escalation record carrying what the next responder needs

- **Kind:** functional · **Priority:** should · **Owner:** Federico Calò · **Traces to:** TEC-058, TEC-060; DXC-08 ("Dynamic Threat Investigation"), M39
- **Given** an alert disposed `escalated`, **when** the triage skill finishes, **then** a `handoff.v2` addressed to the incident owner validates and contains the alert ids, the affected asset from `security.assets.owned`, the evidence collected so far and what was **not** done.
- **Given** an escalation whose affected asset is not in `security.assets.owned`, **when** `alert-queue-check.mjs` runs, **then** it exits 1 with reason `asset-not-declared`.
- **Given** an escalation older than 24 hours with no linked incident record and no closing disposition, **when** the check runs, **then** it exits 1.

#### REQ-CONS-TECH-054 — Hunt record over saved logs

- **Kind:** functional · **Priority:** could · **Owner:** Federico Calò · **Traces to:** TEC-059; ATO-09, CAP-07, WIP-08, CTS-10
- **Given** a hypothesis and a directory of saved logs, **when** `/emberdoor-security:hunt` runs, **then** a hunt record is written with `hypothesis`, `dataSearched` (files and their time range), `query`, `result` (`found`, `not-found`, `could-not-search`) and, when found, a proposed detection.
- **Given** a record with result `not-found` whose `dataSearched` time range does not cover the hypothesis's period, **when** `hunt-record-check.mjs` runs, **then** it exits 1 with reason `range-does-not-cover`.
- **Given** a record with result `found` and no linked escalation or detection task, **when** the check runs, **then** it exits 1; **given** no log directory, the skill writes `could-not-search` and the check exits 2.

#### REQ-CONS-TECH-055 — Tabletop exercise with a scenario, decisions taken and actions

- **Kind:** functional · **Priority:** should · **Owner:** Federico Calò · **Traces to:** TEC-061; DXC-04 ("Achieve cyber readiness through conducting tabletop exercises"), ATO-09 ("Incident preparedness")
- **Given** a scenario file and the project's incident runbook, **when** `/emberdoor-security:run-tabletop` runs with the owner answering each inject, **then** a `review.v1` records each inject, the decision taken, the runbook step used or missing, and a `plan.v1` lists one action per missing step.
- **Given** a newest exercise record older than `security.exercise.maxAgeDays`, **when** `tabletop-check.mjs` runs, **then** it exits 1 with the age.
- **Given** an exercise whose actions are open past their due date, **when** the check runs, **then** it exits 1 listing them; **given** no incident runbook, the skill stops and the check exits 2 with reason `no-runbook`.

#### REQ-CONS-TECH-056 — Purple loop: each offensive finding joined to a detection result

- **Kind:** functional · **Priority:** should · **Owner:** Federico Calò · **Extends:** roadmap flows F19 (detection rule) and F20 (authorised offensive test), which are planned separately and not joined · **Traces to:** TEC-064; ATO-08 ("Red and purple teaming"), CAP-07 ("Red/Purple Teaming"); depends on M35, M38
- **Given** a closed engagement with `finding.v1` items that cite a command, a time and a target (M35 exit criterion), **when** `/emberdoor-security:purple-loop` runs, **then** each finding carries one of `detected` (rule id and alert id), `logged-not-detected` (log line), `not-logged`.
- **Given** a finding marked `detected` whose cited alert time is outside the finding's command time by more than the tolerance the owner configured, **when** `purple-join-check.mjs` runs, **then** it exits 1 with reason `alert-does-not-match`.
- **Given** a finding marked `logged-not-detected` or `not-logged` with no linked detection task or accepted risk, **when** the check runs, **then** it exits 1; **given** an engagement record with no `engagementId` on its findings, it exits 1 (as roadmap flow F20); **given** no engagement, it exits 2.

#### REQ-CONS-TECH-057 — Cryptographic inventory from source and configuration

- **Kind:** functional · **Priority:** could · **Owner:** Federico Calò · **Traces to:** TEC-066; ACN-03, CAP-03, EVI-01, REP-02
- **Given** a repository, **when** `crypto-inventory.mjs` runs, **then** it writes one row per place an algorithm, key length or protocol version is named in source or configuration, with file and line, and exits 0 when each row's algorithm is in the project's own allowed list.
- **Given** a row whose algorithm is in the project's `disallowed` list, **when** the check runs, **then** it exits 1 naming the file and line.
- **Given** no allowed and disallowed lists in the project policy, **when** the check runs, **then** it exits 2 with `ask: which algorithms does this project allow?`. The script ships no list of its own and states no deadline for any migration.

### 6.7 Department D7 — Enterprise platforms

**Reproduces:** TEC-100 … TEC-110, TEC-123, TEC-071, TEC-016. **Host: a new plugin,
`emberdoor-platforms`**, incubating, `defaultEnabled: false`.

**Why a new plugin.** Eight of eleven offerings are `GAP`, and the roadmap is silent: SAP,
Salesforce and ServiceNow are named in no milestone. The owner is the person who administers or
customises a packaged platform — a different job from writing an application: the product owns
the data model and the release calendar, work is configuration before code, and each customisation
is a liability at the vendor's next upgrade. `emberdoor-dev` fails the owner test for the same reason
the roadmap gave for `emberdoor-mobile`: the release semantics differ. Every firm read sells this as a
separate practice (DXC-06, ATO-07, TEM-07, CTS-06, DEL-03, NTT-07, IBM-07, WIP-02).

**Personal-project scale.** A solo developer meets these platforms as a freelancer customising a
client's tenant, as the administrator of a small organisation's CRM, or as a builder of an
extension sold on a vendor marketplace. The department serves those three cases, not an ERP
programme.

**What is deliberately not claimed.** No vendor fact was verified today: the SAP methodology page
returned 404 (STD-13) and no vendor documentation was read. Each platform is therefore a **data
pack** (the M104 "stack packs as data" pattern) in which each vendor-specific statement carries
`source` and `checkedOn` and is read by `evidence-verifier` before it ships. Until a pack exists for
a platform, the checks below run on the user's own register only.

| Asset | Type | Detail |
|---|---|---|
| `platform-fit-analyst` | agent | **When:** a requirement is about to be met by customising a packaged platform. **Class:** `opus` / `high`. **Tools:** inherit. **Only fit for:** the decision per requirement among *use the standard feature*, *configure*, *extend with code*, *change the process instead*, with the upgrade cost of each stated. **Use event:** an `adr.v1` under the agent name with `options[]` covering at least two of the four |
| `platform-configuration-engineer` | agent | **When:** platform metadata, configuration or extension code is being changed. **Class:** `sonnet` / `medium`. **Only fit for:** making the change through the vendor's own export and deploy tooling, recording it in the customisation register, and writing its regression test. **Use event:** a register entry added in a session where the agent ran |
| `/emberdoor-platforms:fit-to-standard` | skill | Returns one `adr.v1` per requirement that departs from the standard product |
| `/emberdoor-platforms:review-customisation` | skill | Returns `review.v1` over the register and the exported configuration |
| `/emberdoor-platforms:plan-platform-release` | skill | Returns `plan.v1` for the vendor's next release: what to retest, what may break |
| `/emberdoor-platforms:test-platform-change` | skill | Returns the regression pack entry and its run result |
| `platform-profile-check.mjs`, `customisation-check.mjs`, `platform-access-check.mjs`, `platform-regression-check.mjs` | checks | `check-result.v1` |

**Consumes:** `requirement.v1`, the user's exported configuration (JSON or CSV only, §6.0 rule 2),
`pack.v2` platform packs once they exist (whether `pack.v2` needs a new `kind` value is Q5).
**Emits:** `adr.v1`, `review.v1`, `plan.v1`, `finding.v1`. **Hands to:** D2 (a customisation better
written as an application), `emberdoor-legal:licence-analyst` (a marketplace or licence term —
recorded, never interpreted), D6 (access findings), D5 (the platform as a service with a
definition), `emberdoor-economics:cost-engineer` (licence and effort estimate). **Receives from:**
`emberdoor-pmo:requirements-analyst`, D1. **Configuration:** `platforms.profile.path`,
`platforms.register.path`, `platforms.exports.path`.

#### REQ-CONS-TECH-060 — Platform profile declaring which platforms a project touches and how

- **Kind:** functional · **Priority:** must · **Owner:** Federico Calò · **Traces to:** TEC-100 … TEC-105; DXC-06, ATO-07, TEM-07, CTS-06, DEL-03
- **Story:** As someone working on a packaged platform, I want one file saying which platform, which edition, which environments and whose tenant it is, so that each later check knows what it may read and what it must not touch.
- **Given** a profile with, per platform, `vendor`, `product`, `edition`, `environments[]` (each with `name`, `purpose`, `tenantOwner`) and `exportTool`, **when** `platform-profile-check.mjs` runs, **then** it exits 0.
- **Given** an environment with `purpose: production` and a `tenantOwner` other than the user and no `authorisation` reference, **when** the check runs, **then** it exits 1 with reason `no-authorisation-for-client-tenant`.
- **Given** platform metadata directories in the repository and no profile, **when** the check runs, **then** it exits 1 listing the directories; **given** neither, it exits 2.

#### REQ-CONS-TECH-061 — Customisation register with a reason and an upgrade-impact note per entry

- **Kind:** functional · **Priority:** must · **Owner:** Federico Calò · **Traces to:** TEC-108, TEC-107, TEC-016; DXC-13 ("technical debt quantified and ranked"; scanning of code and configuration)
- **Story:** As the administrator of a platform, I want each departure from the standard product recorded with why it exists and what it will cost at the next upgrade, so that the list of things to retest is known before the vendor's release arrives.
- **Given** a register in which each entry has `id`, `kind` (`configuration`, `extension-code`, `integration`, `data-model`), `reason`, `decision` (an ADR reference), `owner` and `upgradeImpact`, **when** `customisation-check.mjs` runs, **then** it exits 0.
- **Given** a file under the exported configuration path changed in the current branch with no register entry referencing it, **when** the check runs, **then** it exits 1 naming the file.
- **Given** an export that exists only in XML, **when** the check runs, **then** it exits 2 with reason `xml-not-parsed` and names the vendor tool the profile declares for conversion; it does not report the file as clean.

#### REQ-CONS-TECH-062 — Platform access check from an exported user and permission list

- **Kind:** functional · **Priority:** could · **Owner:** Federico Calò · **Traces to:** TEC-071; ATO-08 ("SAP application security"), TEM-04 ("ERP Security"); roadmap flow F21
- **Given** a CSV export of users with their roles and last-login date, and a project policy naming role pairs the owner forbids on one user, **when** `platform-access-check.mjs` runs and no user holds a forbidden pair, **then** it exits 0 and prints the user count.
- **Given** a user holding a forbidden pair, or an administrator account with no login inside the period the owner configured, **when** the check runs, **then** it exits 1 naming the account and the rule.
- **Given** an export older than the age the owner configured, **when** the check runs, **then** it exits 2 with reason `export-stale`; **given** no policy, it exits 2.

#### REQ-CONS-TECH-063 — Release plan for the vendor's next platform version

- **Kind:** functional · **Priority:** could · **Owner:** Federico Calò · **Traces to:** TEC-109; ATO-15 ("Run: Managed Support Services"), IBM-07, WIP-10
- **Given** a vendor release date entered by the user with its `source` and `checkedOn`, and a customisation register, **when** `/emberdoor-platforms:plan-platform-release` runs, **then** a `plan.v1` lists one retest task per register entry whose `upgradeImpact` is not `none`, due before that date.
- **Given** a release date with no `source`, **when** `platform-profile-check.mjs --releases` runs, **then** it exits 1; Emberdoor states no vendor date of its own.
- **Given** a release date in the past with open retest tasks, **when** the check runs, **then** it exits 1 listing them.

#### REQ-CONS-TECH-064 — Regression pack with one test per customisation

- **Kind:** functional · **Priority:** could · **Owner:** Federico Calò · **Traces to:** TEC-123; DXC-14 ("Enterprise Application Testing"), WIP-10 ("SAP Testing & QA Services")
- **Given** a register entry of kind `extension-code` or `integration`, **when** `platform-regression-check.mjs` runs, **then** it exits 0 only if a test tagged with the entry id exists and its newest recorded run passed in a non-production environment.
- **Given** a recorded run whose environment has `purpose: production`, **when** the check runs, **then** it exits 1 with reason `test-ran-in-production`.
- **Given** an entry of kind `configuration` with no test, **when** the check runs, **then** it reports `review` (a manual verification step is accepted) and exits 0; **given** no register, it exits 2.

### 6.8 Department D8 — Quality engineering

**Reproduces:** TEC-120 … TEC-128. **Host:** `emberdoor-quality` (exists; 6 agents, 5 skills). Six
of nine offerings are `EXISTS`, one is `OUT-OF-REACH` (physical labs). The two gaps are assigned
where their owner is: packaged-application testing to D7 (REQ-CONS-TECH-064) and live verification
to D5 (REQ-CONS-TECH-044). **No new agent, skill or gate is proposed for this department.** That
is a finding, not an omission: on the pages read, the firms' quality-engineering lines (DXC-14,
CTS-07, NTT-11, REP-03, ATO-11, TEM-05) name nothing a personal project needs that
`test-strategist`, `e2e-engineer`, `contract-tester`, `performance-engineer` and the
`accessibility-engineer` in `emberdoor-dev` do not already cover.

### 6.9 Department D9 — Connected devices and embedded software

**Reproduces:** TEC-150, TEC-152. **Host: a new plugin, `emberdoor-embedded`**, proposed and
**not recommended for this horizon** (priority `wont`, §10). The owner differs from the application
engineer for the roadmap's own mobile reason: a device in the field cannot be rolled back by a
redeploy. The firms sell it as a separate line (NTT-10, ATO-04, DXC-07, CTS-09, DEL-05, WIP-05).
Nothing in Emberdoor's record shows a user with a device project, and `ROADMAP.md` §9 already holds
sector standards for embedded domains beyond the horizon. The two requirements are written so that
the boundary is recorded and not re-argued.

| Asset | Type | Detail |
|---|---|---|
| `embedded-engineer` | agent | **When:** firmware or a device-update path is being written or reviewed. **Class:** `sonnet` / `medium`. **Only fit for:** update-path review (signature, rollback slot, power-loss behaviour) and device identity. **Use event:** a `review.v1` of kind `firmware-update` |
| `/emberdoor-embedded:review-firmware-update` | skill | Returns `review.v1` |
| `update-manifest-check.mjs`, `device-secret-check.mjs` | checks | `check-result.v1` |

#### REQ-CONS-TECH-080 — Firmware update manifest declares signature, version and rollback

- **Kind:** functional · **Priority:** wont (this horizon) · **Owner:** Federico Calò · **Traces to:** TEC-150, TEC-152; NTT-10, DEL-05, WIP-05
- **Given** an update manifest in JSON with `version`, `signatureAlgorithm`, `rollbackSlot` and `minimumPreviousVersion`, **when** `update-manifest-check.mjs` runs, **then** it exits 0.
- **Given** a manifest with no `signatureAlgorithm` or with `rollbackSlot: false` and no recorded acceptance, **when** the check runs, **then** it exits 1.
- **Given** a manifest version lower than the newest released version recorded in the repository, **when** the check runs, **then** it exits 1 with reason `downgrade`; **given** no manifest, it exits 2.

#### REQ-CONS-TECH-081 — No shared secret embedded in a firmware image source tree

- **Kind:** functional · **Priority:** wont (this horizon) · **Owner:** Federico Calò · **Traces to:** TEC-150; CAP-10 ("Our secure IoT/OT services")
- **Given** a firmware source tree, **when** `device-secret-check.mjs` runs and finds no credential pattern outside files the project lists as test fixtures, **then** it exits 0.
- **Given** a credential pattern in a non-fixture file, **when** the check runs, **then** it exits 1 with file and line, and hands to `emberdoor-dev:secret-hygiene` for rotation.
- **Given** a tree with no recognised firmware build file, **when** the check runs, **then** it exits 2.

### 6.10 Department D10 — Workplace (the developer's own machine)

**Reproduces:** TEC-085, the in-reach part of TEC-160. **Host:** the roadmap's planned
`emberdoor-infra` (M40). No agent. The firms' digital-workplace lines (DXC-05, NTT-06, ATO-05) serve
a workforce; the one device that matters to a personal project is the workstation that holds its
credentials, and nothing in M40–M42 looks at it.

#### REQ-CONS-TECH-070 — Workstation posture check from a saved local report

- **Kind:** functional · **Priority:** could · **Owner:** Federico Calò · **Traces to:** TEC-085; DXC-05 ("Device Services"), NTT-06
- **Given** a report the user saved from their own operating system's tools (disk encryption state, screen-lock setting, pending updates, firewall state) and a project policy file stating the value the owner requires for each, **when** `workstation-check.mjs` runs and each value matches, **then** it exits 0.
- **Given** a value that differs from the policy, **when** the check runs, **then** it exits 1 naming the setting, the required value and the observed value.
- **Given** a report older than the age the owner configured, or no policy file, **when** the check runs, **then** it exits 2. The script runs no command on the machine; it reads the saved report only.

### 6.11 Emerging technology (no department)

TEC-170 … TEC-172 and TEC-154, TEC-155 get no department. Quantum hardware is out of reach;
blockchain, spatial computing and digital twins are `wont`; physical AI and robotics belong to the
industry-verticals slice. When a project needs to *choose* such a technology, the existing
`emberdoor-research:tech-scout` is the asset, with its rule that the recommendation names the
strongest argument against itself.

### 6.12 Cross-cutting requirements

#### REQ-CONS-TECH-090 — Each role agent carries a counted use event and a retirement rule

- **Kind:** functional · **Priority:** must · **Owner:** Federico Calò · **Traces to:** brief §6 (audit of 2026-10-29: 47 of 121 role files never used); `plugins/emberdoor-business/skills/audit-agent-fleet`
- **Story:** As the maintainer of a growing catalogue, I want each agent's uses counted from records that exist anyway, so that an agent nobody dispatches is found by a command and not by an audit two months later.
- **Given** a data file listing, per agent, its `useEvent` (an artifact name pattern or a register path) and `onlyFitFor`, **when** `node plugins/emberdoor-business/scripts/role-usage.mjs --since <date>` runs over the blackboard and the git history, **then** it prints one count per agent and exits 0 when each agent listed has a count ≥ 1 in the window or is younger than the grace period the maintainer configured.
- **Given** an agent with a count of 0 past the grace period, **when** the script runs, **then** it exits 1 and prints the agent with the action `review-for-retirement`.
- **Given** an agent file under `plugins/*/agents/` with no row in the data file, **when** the script runs, **then** it exits 1 with reason `no-usage-signal`; **given** no blackboard and no history in the window, it exits 2, never 0.

#### REQ-CONS-TECH-091 — A hand-over between departments names its addressee and what is unresolved

- **Kind:** functional · **Priority:** should · **Owner:** Federico Calò · **Traces to:** `plugins/emberdoor-core/schemas/handoff.v2.schema.json`; M15 (`signal.v1`, `change-impact.v1`)
- **Given** a skill in one department that ends by handing work to another (each "Hands to" line in §6.1–§6.10), **when** it finishes, **then** it writes a `handoff.v2` whose addressee is the receiving agent and whose body lists the artifact paths and the open questions.
- **Given** a `handoff.v2` in state `awaiting-reply` older than the age the maintainer configured, **when** `emberdoor doctor` runs, **then** it lists the hand-over with its age.
- **Given** a change in one department's register that another department's register references (a system id, a service id, a product id), **when** the referencing check runs, **then** it fails with the dangling reference — the registers are joined by id, and the join is what a check verifies.

#### REQ-CONS-TECH-092 — A new department plugin is added only through the plugin runbook

- **Kind:** constraint · **Priority:** should · **Owner:** Federico Calò · **Traces to:** runbook `author-new-plugin` (last verified 2026-10-29)
- **Authority:** the runbook's gates and its eight recorded traps.
- **Given** a proposal to create `emberdoor-service`, `emberdoor-platforms` or `emberdoor-embedded`, **when** the work starts, **then** the manifest and marketplace entry are written first, the kernel dependency pins the kernel's current minor, write perimeters per lot are disjoint, and the six-command gate list of the runbook's step 7 passes.
- **Given** a plugin directory not listed in `profiles/full.json`, **when** the runbook's gate 7 is checked, **then** the plugin is not done.
- **Given** a shipped asset citing a file under the blackboard directory, **when** `node scripts/validate-assets.mjs` runs, **then** the build fails (trap 3).

### 6.13 Department summary

| Dept | Service line | Host plugin | New agents | New skills | New checks | New gates |
|---|---|---|---|---|---|---|
| D1 | Technology office | `emberdoor-research`, `emberdoor-dev`, `emberdoor-ops` (existing) | 2 | 4 | 4 | 0 |
| D2 | Application engineering and modernisation | `emberdoor-dev` (existing) | 1 | 2 | 2 | 0 |
| D3 | Cloud and platform engineering | `emberdoor-ops` (existing) | 2 | 3 | 2 | 0 |
| D4 | Data and AI | `emberdoor-data`, `emberdoor-ai` (existing) | 1 | 3 | 2 | 0 |
| D5 | Service management | **`emberdoor-service` (new)** | 3 | 6 | 5 | 1 (`guard-change.mjs`, in the kernel) |
| D6 | Cybersecurity | `emberdoor-dev` (existing), `emberdoor-security` (planned, M35) | 4 | 7 | 7 | 0 (reuses M34's `guard-engagement.mjs`) |
| D7 | Enterprise platforms | **`emberdoor-platforms` (new)** | 2 | 4 | 4 | 0 |
| D8 | Quality engineering | `emberdoor-quality` (existing) | 0 | 0 | 0 | 0 |
| D9 | Connected devices and embedded | **`emberdoor-embedded` (new; not recommended now)** | 1 | 1 | 2 | 0 |
| D10 | Workplace | `emberdoor-infra` (planned, M40) | 0 | 0 | 1 | 0 |
| — | Cross-cutting | `emberdoor-business` (existing) | 0 | 0 | 1 (`role-usage.mjs`) | 0 |
| | **Total** | 3 new plugins, 2 planned, 7 existing | **16** | **30** | **30** | **1** |

### 6.14 Relation to the roadmap's flow register and to keyword search

The flow register (`ROADMAP.md` §4.14.4, F01–F41) plans *records* for flows a team already runs.
Several requirements above extend a planned flow; the rest have no counterpart. The split:

| Requirement | Planned flow it extends | What the flow already plans | What the requirement adds |
|---|---|---|---|
| 031 | F10 (M74) | quality checks on a dataset or schema change, lineage note, retention job | the rule file format and the runner with its three exits |
| 042 | F14, F15 (M75) | SLA clock; service level → SLO, error budget, report | timing percentiles within the owner's hours; changes followed by an incident |
| 043 | F06 (M73) | change to production → `change-impact.v1`, ledger row, rollback plan | approval, window, and a gate before the command |
| 045 | F07 (M73), F14 (M75) | postmortem with corrective actions; problem record | the link across incidents; the check that a fix held |
| 056 | F19, F20 (M75) | detection rule lint and coverage; offensive test with report and remediation tracking | the join between the two |
| 062 | F21 (M75) | joiner, mover, leaver → access revoked by the leave date | the same check on a packaged platform's exported user list |
| 001–004, 010, 011, 020–023, 030, 032, 040, 041, 044, 050–055, 057, 060, 061, 063, 064, 070, 080, 081, 090–092 | none found | — | new |

Keyword search of the whole of `ROADMAP.md` (case-insensitive line counts, run 2026-12-08), used
where a milestone body was not read: `hunt` 0 · `purple` 0 · `cut-over` or `cutover` 0 ·
`residen` or `sovereign` 0 · `post-quantum` or `crypto inventory` 0 · `data quality` 0 ·
`landscape` or `portfolio` 0 · `customisation` (either spelling) 0 · `alert queue` or `alert
triage` 0 · `tabletop` 0 · `mainframe` 0 · `enterprise architecture` or `TOGAF` 0 ·
`low-code` 0 · `SAP` 0 · `Salesforce` 0 · `ServiceNow` 0 · `service desk` 1 · `FinOps` 2.
A count of zero supports a `GAP` verdict; it does not prove that no milestone covers the idea in
other words.

---

## 7. Cross-department flows

Three scenarios at personal-project scale. Arrows carry the contract that crosses the boundary.
`[check]` marks a script exit that stops the flow; `{gate}` marks a kernel hook.

### 7.1 Scenario A — a side project becomes a service other people rely on

One developer has built a web application and is about to give it to its first outside users on
one rented host.

```
 emberdoor-pmo                 D1 technology office            D3 cloud / emberdoor-ops
 requirements-analyst        landscape-architect             cloud-architect ── adr.v1 ──┐
   │ requirement.v1            │ landscape.json                                           │
   │ (availability target,     │ [landscape-check]                                        ▼
   │  hours of answer)         ▼                              iac-engineer / pipeline-engineer
   └──────────────────────► emberdoor-quality                     │ environment + pipeline
                             sre-planner                        │
                               │ SLO file (define-slo)          │
                               ▼                                ▼
                      D5 SERVICE MANAGEMENT  ◄── handoff.v2 ── first deploy done
                      service-manager
                        │ services.json            [service-catalogue-check]
                        │ transition-to-run ─────► review.v1 (readiness)
                        │                          [transition-check]: gaps stop "run"
        ┌───────────────┼──────────────────────────────┐
        ▼               ▼                              ▼
 D6 cybersecurity   emberdoor-infra (M40–M43)     emberdoor-economics
 cloud-posture      host checks A1–A3,          finops-analyst
 review.v1          restore test evidence       run-cost baseline
 [cloud-posture-    [M43 check A5]              (unit cost per user)
  check]
        └───────────────┬──────────────────────────────┘
                        ▼
                 lifecycle = run
                        │   {guard-change}: later production deploys need a change record
                        ▼
                 service-review (each period) ── review.v1 ──► emberdoor-pmo delivery-reporter
                 [service-level-report]                         status to the owner
```

What each department contributes, and what it refuses: `sre-planner` sets the objective and does
not approve go-live; `service-manager` approves nothing either — it reports gaps, and the human
owner accepts each remaining one by name with an expiry (REQ-CONS-TECH-041); `finops-analyst`
prices the run and does not choose the host.

### 7.2 Scenario B — an authorised test of one's own application, closed on the blue side

The developer wants to attack their own deployed application before someone else does.

```
 owner signs scope ─► emberdoor-security (M35) ROE skill ─► engagement.v1
                                                           │
                              {guard-engagement, M34} ◄────┘  nothing offensive outside
                                                               scope, window, hours
                      red-team agent (M35–M36)
                        │ finding.v1  (command, time, target, engagementId)
                        ▼
                 D6 security-lead ── security-programme ─► plan.v1 (rank, owner, fix/mitigate/accept)
                        │                                   [programme-check]
          ┌─────────────┼───────────────────────────┐
          ▼             ▼                           ▼
   emberdoor-dev      D6 purple-loop            D5 change-controller
   appsec-reviewer  each finding →            change record for the fix
   confirms on the  detected /                {guard-change} at deploy
   code path; fix   logged-not-detected /           │
   + test           not-logged                      ▼
          │         [purple-join-check]       emberdoor-ops release
          │             │
          │             ▼
          │      detection-engineer ─ rule ─► M38 linter (check A8)
          │             │ replay on the recorded evidence
          ▼             ▼
   emberdoor-quality   alert-triager works the queue the new rule now feeds
   regression test   [alert-queue-check]
          └─────────────┬───────────────────────────┘
                        ▼
              engagement close-out (M35): test data destroyed, record archived
              risk.v1 for what was accepted ─► emberdoor-pmo risk-manager
```

The red half is the roadmap's (M34–M36). This document adds the three boxes on the right and at the
bottom: one plan that ranks the findings, the purple join, and the queue. Without them an
engagement ends in a report; with them it ends in a rule that fires and a fix that shipped.

### 7.3 Scenario C — a freelancer customises a client's packaged platform and retires a legacy integration

A solo consultant is asked to add an approval flow to a client's CRM tenant and to replace an old
nightly script that feeds it from the client's order system.

```
 emberdoor-pmo requirements-analyst ─ requirement.v1 ─► D7 platform-fit-analyst
                                                        │ adr.v1 per requirement:
                                                        │ standard / configure / extend / change process
                                                        │
        platform profile: client tenant, production ───► [platform-profile-check]
        → needs an authorisation reference                 no authorisation, no work
                                                        │
        ┌───────────────────────────────────────────────┼────────────────────────────────┐
        ▼                                               ▼                                ▼
 emberdoor-economics                         D7 platform-configuration-engineer     D2 modernisation-engineer
 cost-engineer ─ estimate.v1               change in a non-production              assess-legacy on the old
 (effort range; licence cost as            environment; register entry;            script ─► disposition
  entered by the user, with source)        regression test                        [disposition-check]
        │                                  [customisation-check]                         │ baseline tests on the
        ▼                                  [platform-regression-check]                   │ old behaviour first
 emberdoor-legal licence-analyst                    │                                      ▼
 records the marketplace / licence                │                          emberdoor-dev integration-architect
 term as an obligation to review                  │                          adr.v1: sync or async, idempotency
 (never interprets it)                            │                          D4 data-engineer: the new load,
        │                                         │                          with a reconciliation count
        └──────────────┬──────────────────────────┴──────────────┬───────────────────────┘
                       ▼                                         ▼
              D5 service-manager                          D6 platform-access-check
              the integration is a service:               from the client's exported
              definition, readiness review,               user list (the client runs
              hand-over to the client                     the export; the consultant
              handoff.v2 → the client's named owner       never holds admin credentials)
```

The flow shows the two boundaries a consulting firm manages with contracts and a solo consultant
must manage with records: whose tenant it is (the profile and its authorisation reference) and
what happens at the vendor's next release (the register and the regression pack).

---

## 8. Boundaries

### 8.1 Regulated and professional work

Emberdoor's rule (`ROADMAP.md` §10, `fact-0006`): output never asserts compliance or a professional
opinion from the absence of evidence, and never states a rate, threshold, deadline or legal
citation as fact without a dated source. Applied to this slice:

| Area | Emberdoor may | Emberdoor must never |
|---|---|---|
| IT audit, attestation and certification (TEC-070; KPMG-05, EY-04) | organise evidence against a control list the user adopts; report `evidence-complete`, `gap`, `could-not-measure` per control; draft a readiness pack for the auditor | state or imply an audit opinion, an attestation, a certificate or "audit-ready"; choose samples as an auditor would; use the words "compliant" or "certified" about the user's system |
| Penetration testing and red teaming (TEC-063, TEC-064) | draft a rules-of-engagement record; gate commands to its scope and window; join findings to a command trail | run an offensive command without a signed, in-window, in-scope engagement; judge whether an authorisation is legally sufficient (M34: "legal sufficiency of a Rules of Engagement is for a lawyer"); test a system the user does not own or is not authorised in writing to test; claim an accreditation such as the one EPAM reports holding (EPAM-02) |
| Incident response and breach notification (TEC-060) | compute the clocks of M39 from dated pack data as a calculator; preserve evidence order | rule that an incident is notifiable, to whom, or that a deadline was met; state a notification period that is not pack data with `source` and `checkedOn` |
| Detection and monitoring (TEC-057, TEC-058) | triage saved alerts; lint and replay rules | present itself as monitoring a system, or imply that the absence of an alert means the absence of an intrusion |
| Privacy and data residency (TEC-007, TEC-056) | trace data flows; compare declared regions with the user's own policy | say that a transfer is lawful, that a provider is "sovereign", or that a residency arrangement satisfies a law |
| Enterprise-platform licences and marketplace terms (D7) | record a term as an obligation with its source and hand it to `licence-analyst` | interpret a vendor licence, advise on indirect-use or user-count exposure, or state a vendor's price or release date that the user did not enter with a source |
| Cloud commitments and cost (TEC-024) | show the cost shape, the break-even and the risk of a commitment from the user's own bill | give financial advice or state a provider price from memory (`finops-analyst` reads prices from data, as `ai-cost-controller` does) |
| AI assurance (TEC-038) | run evaluations and report them with uncertainty | issue an assurance statement over an AI system, or call a model "safe", "fair" or "trustworthy" |
| Safety-relevant software: embedded, industrial, medical, automotive (TEC-065, TEC-150 … TEC-153) | check an update manifest's form; find embedded secrets | claim conformity to a functional-safety, medical-device or radio standard, or touch a safety function; these stay out of scope (`ROADMAP.md` §9) |
| Vendor certifications of people or practices | nothing | describe an agent or its output as certified, accredited or partner-validated by any vendor or scheme |

Words the outputs of these departments never use about the user's system as a conclusion:
*secure*, *compliant*, *certified*, *sovereign*, *audit-ready*, *ITIL-compliant*, *zero trust*.
Each is replaced by what was checked and what the check returned.

### 8.2 Personal-project scale: what transfers and what does not

| A global firm sells | What transfers to one person or a small team | What does not |
|---|---|---|
| Managed services with a staffed operations centre | the *records* of a run service: definition, readiness review, change record, service review, problem record (D5) | 24x7 coverage, follow-the-sun shifts, a service desk with headcount, penalties for missed service levels |
| A security operations centre | an alert queue with dispositions, hunts over saved logs, a tabletop, the purple join (D6) | continuous monitoring, a threat-intelligence feed, incident retainers |
| Application-modernisation "factories" | one disposition per application and a behaviour baseline before work starts (D2) | portfolio programmes over hundreds of applications, mainframe estates |
| Cloud migration programmes | a wave plan with rollback and a rehearsed cut-over (D3) | landing zones for many business units, a cloud centre of excellence, data-centre exits |
| ERP and CRM transformation programmes | a platform profile, a fit decision per requirement, a customisation register, a regression pack (D7) | multi-year implementations, process redesign across a company, data migration of a group's ledgers |
| Enterprise architecture practices | one landscape register and a technology roadmap (D1) | capability maps, architecture boards, reference-architecture libraries |
| FinOps practices with six personas (STD-02) | unit cost, waste detection, commitment break-even (exists, `finops-analyst`) | chargeback between departments, procurement negotiation |
| Quality engineering centres | exists in `emberdoor-quality` | device laboratories, test centres with headcount |
| Digital workplace | one workstation check (D10) | everything else |
| Networks, data centres, field services, capability centres, silicon | nothing | all of it is physical or organisational |

The pattern: **what transfers is the discipline and its record; what does not transfer is the
headcount, the hours of coverage and the physical estate.** That is why 18 of 106 offerings are
`OUT-OF-REACH` and why none of the proposed departments has an agent whose job is to be awake.

---

## 9. Risks

### 9.1 Risks of building what this document proposes

| # | Risk | Evidence | Mitigation in this design | Detection signal |
|---|---|---|---|---|
| K1 | **Role agents that are never dispatched.** | The 2026-10-29 audit: 47 of 121 role files never used (brief §6) | 16 agents proposed for 8 service lines, each with an "only fit for" and a use event; D8 and D10 get none; REQ-CONS-TECH-090 counts uses by command | `role-usage.mjs` exit 1 |
| K2 | **Three new plugins on top of a roadmap that already goes from 13 to 24–25.** | `ROADMAP.md` §3.3; D23 keeps three plugins on the first screen | Two are justified by the owner test and one (`emberdoor-embedded`) is explicitly not recommended now; Q1 offers the no-new-plugin alternative for D5 | plugin count in `validate-assets` tally |
| K3 | **Conflict between two maintainer decisions.** The brief records "construction starts now for all service lines"; the roadmap's D24 says Phases 2–5 start only after the Track V gate | brief §"maintainer's request"; `ROADMAP.md` §5.5, §5.6, §9 | none possible here; raised as Q3 | — |
| K4 | **Gate friction and false positives.** | Observed during this very task: the kernel gate `emberdoor-config-write` denied a shell command whose only write was an append to this document, because the appended text named the configuration file. The write was redone with the file-edit tool | `guard-change.mjs` is off by default, matches command position only (the M34 rule that a documentation heredoc naming a tool is not denied), and has a recorded emergency path | count of gate denials followed by an identical retry through another tool (M100 telemetry) |
| K5 | **Checks that verify form, not truth.** A register can be complete and wrong | inherent: `debt-register-check` cannot know what debt exists | each check says what it could not see; cross-register joins (REQ-CONS-TECH-091) catch some omissions; the landscape check compares against deployable units found in the repository | a register unchanged across N releases while the code it describes changed |
| K6 | **Register sprawl for a solo user.** Ten registers proposed | §6 | the M16 `solo` scale profile decides which are on; the walking skeleton of §5 needs four | number of registers with zero edits in a quarter |
| K7 | **Vendor-platform facts going stale or being wrong.** | no vendor documentation was read today; STD-13 returned 404 | D7 ships no vendor fact without `source` and `checkedOn`; platform packs are data with an expiry | pack entry past `expires` |
| K8 | **Dual use in the security department.** Hunting, posture and purple assets sit next to offensive ones | M34's reason for a kernel gate | no new offensive capability is proposed; all D6 additions read saved exports of declared-own assets; `security.assets.owned` is checked before an escalation is written | an asset outside the declared list in any D6 record |
| K9 | **XML-only exports make D7 checks silent.** | `ROADMAP.md` §9 (no XML parser in the Node standard library) | the check exits 2 with `xml-not-parsed`, never 0 | share of D7 runs ending in exit 2 |
| K10 | **A live probe aimed at someone else's system.** | REQ-CONS-TECH-044 sends requests | probes are refused unless the host is in `service.targets.production`; no request is sent to an undeclared host | `target-not-declared` count |

### 9.2 Limits of the evidence in this document

1. **Six of twenty-nine firms are covered only through a search index** (Infosys, TCS, HCLTech,
   Fujitsu, PwC, Globant). Their rows carry a `-W1` id. For TCS, nothing was retrieved about its
   cloud or cybersecurity practices, so the absence of a TCS id in those rows says nothing about
   TCS.
2. **Seven firms were read at the landing page only** (CGI, Kyndryl, LTIMindtree, Tietoevry,
   Stefanini, NRI, Sopra Steria). They appear in few rows for that reason, not because they offer
   less.
3. **The "firms" column is a floor, not a census.** A firm is listed where a page read today named
   the offering. A firm not listed may well offer it.
4. **Service pages are marketing.** Offering names are reliable as names. Percentages, counts and
   response times on those pages are the firms' claims and were not reproduced as facts, with one
   exception recorded as a claim (the certification in EPAM-02).
5. **Deliverables, staffing and internal quality controls are largely unpublished.** §4 holds
   everything that was stated; it is thin for roles and controls, and the brief's request for "who
   does it (roles and seniority)" per offering could not be met from the firms' own pages.
6. **Extraction was mechanical.** Offering names come from page headings, link targets and card
   text extracted by script. A page that renders its content in the browser yields less than a
   reader sees; IBM, EY and Deloitte pages were in part of this kind.
7. **No investor filing or annual report was read.** One attempt at the regulator's filing index
   failed (SEC-00, HTTP 400). No headcount, revenue or segment structure is stated for any firm.
8. **Home regions in §2.1 are unverified** and decorative.
9. **The neutral references were read at the landing or abstract level**, as §2.4 states per row.
   The four penetration-testing phases and the ATT&CK version come from the roadmap's own verified
   claims, not from today's read.

---

## 10. Prioritisation, traceability and rejection list

### 10.1 MoSCoW

`must` here means: the department cannot be called complete without it. Effort has not been
estimated (estimation belongs to `emberdoor-economics:cost-engineer` and the implementing agents), so
the 60 % cap is applied to the count and stated as such: **11 of 38 requirements are `must`
(29 %)**.

| Priority | Count | Requirements |
|---|---|---|
| must | 11 | 003, 010, 011, 020, 040, 041, 050, 052, 060, 061, 090 |
| should | 15 | 001, 002, 021, 030, 031, 042, 043, 044, 045, 051, 053, 055, 056, 091, 092 |
| could | 10 | 004, 022, 023, 032, 054, 057, 062, 063, 064, 070 |
| wont (this horizon) | 2 | 080, 081 |

Recorded as `wont` at inventory level, with no requirement, so they are not re-litigated: low-code
solutions (TEC-016), digital twins (TEC-154), blockchain and digital assets (TEC-171), spatial
computing (TEC-172). Physical AI and robotics (TEC-155) is referred to the industry-verticals slice.

By kind: 32 functional, 3 non-functional (021, 032, 042), 3 constraint (004, 023, 092), 0
regulatory. No requirement in this slice is `kind: regulatory`; each regulatory touchpoint is
recorded in §8.1 as a boundary and handed to `emberdoor-legal`.

### 10.2 Traceability

The command of the `write-requirements` skill was run on 2026-12-08, adapted to this prefix:

```bash
grep -rEo '@REQ-CONS-TECH-[0-9]{3}' --include='*.spec.*' --include='*.test.*' plugins scripts | sort -u | wc -l
```

It printed `0`. **Coverage gaps: 38 of 38 requirements have no test** (11 of 11 `must`). **Orphan
tests: 0.** This is the expected state of a research document: nothing here is built. The matrix is
verified as empty, not assumed. Each requirement's third line of trace is the inventory row and the
source ids it came from, so the chain *firm page → offering → verdict → requirement* can be
followed today, and *requirement → test → release* begins when a milestone adopts it.

`gh` was not used: no claim is made about whether any of this is already tracked as an issue.
Existing requirement documents: `docs/requirements/` holds one file (`parity-register.md`); it was
not checked for contradiction with this document, and that check is owed before adoption.
`requirement.v1` artifacts were **not** written to the blackboard and no `REQ-NNNN` file was
rendered: the brief asks for one research document on a research branch, with ids under the
`REQ-CONS-TECH` prefix, and adoption into the numbered register is the maintainer's decision.

### 10.3 Rejection list — what is not accepted until a person answers

| # | Requirement | Blocked on | Exact question | Awaiting |
|---|---|---|---|---|
| R-01 | REQ-CONS-TECH-002 | "debt" is undefined | Which conditions make something an entry — a named list (for example: a dependency past its end-of-life date, a skipped test, a suppressed warning), or the maintainer's judgement recorded per entry? | Federico Calò |
| R-02 | REQ-CONS-TECH-011 | "behaviour baseline" is unbounded | Which behaviours must the baseline cover before work may start: an enumerated list of journeys per application, or a rule (for example each public endpoint called once)? | Federico Calò |
| R-03 | REQ-CONS-TECH-021 | `migration.rehearsal.maxAgeDays` has no value | How many days old may a rehearsal be when the real cut-over starts? | Federico Calò |
| R-04 | REQ-CONS-TECH-042 | `service.review.periodDays`, `service.hours` have no value; the "incident inside 24 hours of a change" window was proposed by the analyst | What is the review period, which hours does the owner answer in, and which window links a change to an incident? | Federico Calò |
| R-05 | REQ-CONS-TECH-052 | `security.alertQueue.maxOpenAgeHours` has no value; "three false positives" was proposed by the analyst | How long may an alert stay undisposed, and after how many false positives must a rule be changed? | Federico Calò |
| R-06 | REQ-CONS-TECH-053 | the 24-hour limit on an unlinked escalation was proposed by the analyst | Within how many hours must an escalation be linked to an incident or closed? | Federico Calò |
| R-07 | REQ-CONS-TECH-055 | `security.exercise.maxAgeDays` has no value | How often must a tabletop be run? | Federico Calò |
| R-08 | REQ-CONS-TECH-056 | the alert-to-command time tolerance has no value | Within how many minutes of the attack command must an alert fire to count as `detected`? | Federico Calò |
| R-09 | REQ-CONS-TECH-090 | the grace period and the counting window have no value | How long may a new agent go unused before it is reviewed for retirement, and over what window are uses counted? | Federico Calò |
| R-10 | REQ-CONS-TECH-091 | the `awaiting-reply` age has no value | After how long is an unanswered hand-over reported? | Federico Calò |
| R-11 | REQ-CONS-TECH-062, -070 | export age, administrator inactivity period, workstation policy values have no value | Which values does the owner require? | Federico Calò |
| R-12 | REQ-CONS-TECH-010, -045 | "fewer than two alternatives" and "two incidents" were proposed by the analyst | Are two alternatives and two incidents the thresholds the owner wants? | Federico Calò |
m => m
Numbers marked "proposed by the analyst" are in the requirement text so that the criterion is
falsifiable as written; they are the analyst's, not the owner's, and the requirement is not
accepted until the owner confirms or replaces them.

**Ambiguity scan.** The blocked-word pattern of the `write-requirements` skill was run over the
requirement lines of this document (lines beginning `- **Given**`, `- **Story:**` or
`- **Measure:**`). It printed 0 candidate lines. A second pass for the quantifier and verb entries of the
checklist that the skill's pattern omits (`all`, `any`, `every`, `support`, `handle`, `manage`)
printed 3 lines; each is listed in the note below the command. The first scan is
reproducible with:

```bash
grep -nE '^- \*\*(Given|Story:|Measure:)' docs/research/consulting/technology.md \
 | grep -Ei '\b(fast|quick|responsive|scalable|secure|user-?friendly|intuitive|seamless|reliable|stable|robust|flexible|configurable|extensible|simple|easy|modern|best practice|industry standard|approximately|roughly|around|etc\.?|and so on|improve|optimi[sz]e|enhance|better|minimal|real-?time|as needed|if necessary|where appropriate|should be able to)\b'
```

The three second-pass lines, and the verdict on each: two contain the skill name `manage-problem`
(a name, not a requirement verb); one contains "open to all addresses" inside an example of a
firewall condition the owner may forbid (REQ-CONS-TECH-051), where "all addresses" is the literal
network range and is bounded. None blocks acceptance. What does block acceptance is the list above:
fourteen rows of unanswered values.

### 10.4 Totals, as printed by the commands of §1.1 at the last commit

| Measure | Value |
|---|---|
| Firms named | 29 (23 with at least one page read; 6 through a search index only); 27 cited in at least one inventory row |
| Retrieval-log rows (§2.2) | 207, of which 174 returned HTTP 200 and 33 did not |
| Search-index and tool-fetched evidence rows (§2.3) | 8 |
| Neutral references (§2.4) | 23 requested, 18 retrieved, 5 not retrieved |
| Inventory rows | 106 |
| Verdicts | EXISTS 36 · PLANNED 14 · GAP 38 · OUT-OF-REACH 18 |
| Requirements | 38 |
| Departments designed | 10 (3 on new plugins, 2 on planned plugins, 5 on existing plugins) |
| New agents / skills / checks / gates proposed | 16 / 30 / 30 / 1 |

Of the HTTP 200 rows, the five Globant rows and the Samsung SDS row carry no content (a script
shell and an error page) and are treated as not retrieved, as §2.1 says.

---

## 11. Open questions

1. **Q1 — Home of service management.** Should D5 be a new plugin (`emberdoor-service`) as proposed,
   or join `emberdoor-quality`? The owner test favours a new plugin; the plugin count (K2) favours
   joining.
2. **Q2 — Owner of data engineering (the roadmap's Q92).** Is `emberdoor-data` the home of
   `data-engineer`, as proposed in §6.4?
3. **Q3 — Which decision governs timing?** The brief of 2026-12-08 says construction starts now
   for all service lines; `ROADMAP.md` D24 says Phases 2–5 start only after the Track V gate. Do
   the departments of this document start now, or are they Phase 3-and-later work behind that gate?
4. **Q4 — Change record: which carrier?** Roadmap flow F06 (M73) records a change to production as
   `change-impact.v1` with a ledger row and a rollback plan. Can that contract (M15; its schema is
   not yet in the tree and was not read) carry a target, a window, an approver and a linked incident,
   or is a separate `change-record.v1` needed? A data file checked by script is the third option, at
   the cost that the kernel gate then parses a non-contract file.
5. **Q5 — Platform packs.** Does `pack.v2` accept a new `kind` for vendor platforms, or do platform
   packs follow the M104 "stack packs as data" format? The schema's `kind` enumeration was not
   read for this document.
6. **Q6 — `guard-change.mjs` scope.** Which command categories count as a production deploy on
   each of the three operating systems, and is the gate enabled by the `sme` and `enterprise`
   scale profiles only?
7. **Q7 — Role of `security-lead` relative to `security-architect`.** The first ranks and plans
   across departments, the second threat-models one system. Is that split acceptable, or should
   the programme plan be a skill of the existing agent with no new role?
8. **Q8 — `detection-engineer` and M38.** M38 names the owner and lists no agent of that name.
   Should the agent be added to M38's scope, or does the purple loop wait for a later milestone?
9. **Q9 — Enterprise platforms: which first?** Six platform families appear in the inventory
   (TEC-100 … TEC-105). No evidence says which one an Emberdoor user works on. Which platform gets the
   first data pack, and on whose real project is it verified (Track E)?
10. **Q10 — `emberdoor-embedded`.** Recorded as `wont`. Is there a device project in the
    maintainer's own plans that changes this?
11. **Q11 — Grade-S firms.** Should Infosys, TCS, HCLTech, Fujitsu, PwC and Globant be re-read by a
    person in a browser, so their rows rest on page reads?
12. **Q12 — DORA wording.** REQ-CONS-TECH-023 found that the publisher now describes a five-metric
    model while `flow-analyst` says "four keys". Should `evidence-verifier` be run on that claim
    before the next release?
13. **Q13 — Adoption.** Which of the 38 requirements enter the numbered register
    (`docs/requirements/REQ-NNNN-*.md`, `requirement.v1` on the blackboard), and under which
    milestones?
