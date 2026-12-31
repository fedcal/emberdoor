# Industry verticals — consulting-firm offerings as Emberdoor requirements

Slice: INDUSTRY VERTICALS (shared brief `.foundry/scratch/2026-12-08/CONSULTING-BRIEF.md`).
Requirement prefix: `REQ-CONS-IND`. Branch `research/consulting-industries`. Retrieval date for
every source in this document: **2026-12-08** (the date each fetch command wrote into the ledger).

### Counts (taken by command, §12)

| Item | Count |
|---|---|
| Firms with at least one page retrieved | 24 of 32 firms listed |
| Firm-page sources | 149 rows: 121 retrieved, 28 not retrieved or discarded; plus 4 pages read through WebFetch |
| Standards, regulator and regulation-text sources | 137 rows: 93 retrieved, 44 not retrieved or discarded; plus 21 FDA database queries |
| Offerings inventoried | 106 |
| Verdicts | EXISTS 11 · PLANNED 9 · GAP 30 · OUT OF REACH 56 |
| Requirements written | 70 (`REQ-CONS-IND-001` … `-071`, with gaps in the numbering between groups) |
| By priority | must 25 · should 20 · could 25 (must share 36 % of 70) |
| Departments designed | 2 new plugins (`emberdoor-industry`: 3 agents, 6 skills, 0 hooks; `emberdoor-robotics`: 2 agents, 4 skills, 0 hooks), 5 kernel gates and checks, 14 industry packs (2 in depth, 12 in outline) |
| Open questions | 16 |

## 1. Method and sources

### 1.1 Rules applied

- A firm's service, structure or offering is stated here only when it was read on 2026-12-08 on a
  page that firm publishes. Each statement carries a source id from §1.3. Nothing about a firm
  comes from recall.
- A standard or regulation is named with its designation and publisher. An **edition, date,
  class or threshold is given only where it was read on 2026-12-08** on the publisher's page, in
  the regulation text or in a regulator's database; the source id follows it. Everywhere else the
  designation stands alone and is marked "edition not read".
- Role names, engagement steps, inputs and controls are **not published** on most of the offering
  pages retrieved. Where a page states them, the row cites it. Where it does not, the cell is the
  analyst's normalisation and is marked *(norm.)*; it is a reading aid, not a claim about a firm.
- Retrieval used `curl` with a browser-style User-Agent string carrying no personal identifier, and
  the WebFetch tool as a second route. A host that answered 403, a bot challenge or no data was
  **not** approached through an archive or another route; it is recorded as "not retrieved".
- Counts in this document are taken by command; the commands are in §12.

### 1.2 Firms covered

Twenty-four firms have at least one page retrieved (Tata Elxsi by its home page only, so it is absent from the matrix of §2.2); four firms the brief names could not be
retrieved at all and are listed so that nobody reads their absence as "no offering".

| Firm | Home region *(analyst's classification, not read)* | Type *(analyst's classification, not read)* | Pages retrieved | Status |
|---|---|---|---|---|
| Accenture | Ireland / global | consulting and SI | ACN-IND, ACN-HEALTH, ACN-LS, ACN-INDEQ, ACN-IX, ACN-BANK, ACN-PUB, ACN-AUTO, ACN-AD, ACN-UTIL, ACN-RETAIL, ACN-CM, ACN-INS, ACN-CAPM, ACN-TRAVEL, ACN-ENERGY, ACN-CGS | retrieved |
| Deloitte | UK / global network | professional services | DEL-IND, DEL-HC, DEL-LS, DEL-IPC, DEL-RE | retrieved |
| EY | UK / global network | professional services | EY-IND, EY-HEALTH, EY-LS, EY-IP | retrieved |
| KPMG | UK-NL / global network | professional services | KPMG-IND, KPMG-HC, KPMG-LS, KPMG-IM | retrieved |
| BCG | USA | strategy | BCG-IND (WebFetch) | retrieved (index only) |
| Bain & Company | USA | strategy | BAIN-IND, BAIN-HC, BAIN-IME, BAIN-AGRI, BAIN-CONS | retrieved |
| Capgemini, incl. Capgemini Engineering | France | consulting, SI, engineering | CAP-IND, CAP-HC, CAP-LS, CAP-MFG, CAP-II, CAP-PUB, CAP-AUTO, CAP-AD, CAP-EU, CAP-TEL, CAP-BANK, CAPE-BRAND (WebFetch) | retrieved |
| IBM (industry solutions, IBM Consulting) | USA | technology and consulting | IBM-IND, IBM-HC, IBM-MFG | retrieved |
| DXC Technology | USA | SI | DXC-IND, DXC-HC, DXC-LS, DXC-MFG, DXC-INS, DXC-BANK, DXC-PUB, DXC-AUTO, DXC-TT | retrieved |
| NTT DATA | Japan | SI | NTT-IND, NTT-HC, NTT-LS, NTT-MFG | retrieved |
| Wipro | India | SI and engineering | WIP-IND, WIP-HC, WIP-MD, WIP-LS, WIP-ENG, WIP-MFG | retrieved |
| HCLTech | India | SI and engineering | HCL-HOME, HCL-LSH, HCL-ENG, HCL-MFG, HCL-PHYS | retrieved (industries index 404; taxonomy read from the home navigation) |
| Cognizant | USA | SI | CTS-IND, CTS-HC, CTS-LS, CTS-MFG | retrieved |
| CGI | Canada | SI | CGI-IND, CGI-HEALTH, CGI-LS, CGI-MFG, CGI-BANK, CGI-GOV, CGI-SPACE, CGI-UTIL | retrieved |
| Atos | France | SI | ATOS-IND, ATOS-HLS, ATOS-MFG | retrieved |
| Sopra Steria | France | SI | SOPRA-IND | retrieved (index only) |
| IQVIA | USA | life-sciences specialist | IQV-SOL, IQV-RD, IQV-COMP, IQV-REG, IQV-QUAL, IQV-RWE | retrieved |
| Bertrandt | Germany | engineering services | BER-IND, BER-ROBO, BER-MED, BER-SMART, BER-AUTO, BER-CAREERS | retrieved |
| Akkodis | Switzerland (its pages mention the Adecco Group, AKK-IND) | engineering services | AKK-IND, AKK-LSH, AKK-MFG, AKK-ROBO | retrieved |
| L&T Technology Services (LTTS) | India | engineering services | LTTS-IND, LTTS-MED, LTTS-I40, LTTS-IM, LTTS-AUTO | retrieved |
| Cyient | India | engineering services | CYI-IND, CYI-HLS, CYI-AD, CYI-RAIL | retrieved |
| Expleo | France | engineering services | EXPLEO-IND, EXPLEO-LS, EXPLEO-AERO | retrieved |
| Reply | Italy | SI | REPLY-HOME, REPLY-ROBO (WebFetch) | retrieved (robotics practice and home page; industries index 404) |
| Tata Elxsi | India | engineering services | ELXSI-HOME | home page headlines only; no offering row rests on it alone |
| **PwC** | UK / global network | professional services | PWC-IND, PWC-US-IND, PWC-UK-IND | **not retrieved** (HTTP 403 on three hosts, curl and WebFetch) |
| **McKinsey & Company** | USA | strategy | MCK-IND | **not retrieved** (no response, curl and WebFetch, three attempts) |
| **Infosys** | India | SI | INFY-IND | **not retrieved** (HTTP 403, curl and WebFetch) |
| **TCS** | India | SI | TCS-IND | **not retrieved** (HTTP 403, curl and WebFetch) |
| Alten | France | engineering services | ALT-SEC | not retrieved (HTTP 403) |
| Tech Mahindra | India | SI | TM-IND, TM-HOME | not retrieved (HTTP 202 challenge page) |
| EPAM | USA | engineering services | EPAM-IND | not retrieved (HTTP 403) |
| Fujitsu | Japan | SI | FUJ-IND | not retrieved (HTTP 429) |

The four firms in bold are named in the brief. Apart from the two classification columns above,
which are the analyst's and were not read anywhere, no statement in this document describes them.
Open question Q1 asks the maintainer how to close that gap.

### 1.3 Source ledger — firm pages

Generated from the fetch ledgers (`id`, URL, HTTP status, bytes, date). "retrieved" means HTTP 200
with a body over 12 000 bytes; a 200 with a shorter body is flagged, because several hosts answer
200 with a challenge or an error page.

| Id | URL | HTTP | Bytes | Date | Status |
|---|---|---|--:|---|---|
| ACN-IND | https://www.accenture.com/us-en/industries | 200 | 241020 | 2026-12-08 | retrieved |
| AKK-IND | https://www.akkodis.com/en/industries | 200 | 1078269 | 2026-12-08 | retrieved |
| ALT-SEC | https://www.alten.com/sectors/ | 403 | 1355 | 2026-12-08 | not retrieved |
| ATOS-IND | https://atos.net/en/industries | 200 | 91889 | 2026-12-08 | retrieved |
| BAIN-IND | https://www.bain.com/industry-expertise/ | 200 | 179731 | 2026-12-08 | retrieved |
| BCG-IND | https://www.bcg.com/industries | 403 | 375 | 2026-12-08 | not retrieved |
| BER-IND | https://www.bertrandt.com/en/industries | 200 | 69656 | 2026-12-08 | retrieved |
| CAP-IND | https://www.capgemini.com/industries/ | 200 | 270140 | 2026-12-08 | retrieved |
| CAPE-ENG | https://www.capgemini.com/services/engineering/ | 404 | 212680 | 2026-12-08 | not retrieved |
| CGI-IND | https://www.cgi.com/en/industries | 200 | 102731 | 2026-12-08 | retrieved |
| CTS-IND | https://www.cognizant.com/us/en/industries | 200 | 43053 | 2026-12-08 | retrieved |
| CYI-IND | https://www.cyient.com/industries | 200 | 89269 | 2026-12-08 | retrieved |
| DEL-IND | https://www.deloitte.com/global/en/Industries.html | 200 | 314640 | 2026-12-08 | retrieved |
| DXC-IND | https://dxc.com/us/en/industries | 200 | 250071 | 2026-12-08 | retrieved |
| ELXSI-IND | https://www.tataelxsi.com/industries | 404 | 6603 | 2026-12-08 | not retrieved |
| EPAM-IND | https://www.epam.com/industries | 403 | 5206 | 2026-12-08 | not retrieved |
| EXPLEO-IND | https://expleo.com/global/en/industries/ | 200 | 942971 | 2026-12-08 | retrieved |
| EY-IND | https://www.ey.com/en_gl/industries | 200 | 410116 | 2026-12-08 | retrieved |
| FUJ-IND | https://global.fujitsu/en-global/industries | 429 | 25117 | 2026-12-08 | not retrieved |
| HCL-IND | https://www.hcltech.com/industries | 404 | 154771 | 2026-12-08 | not retrieved |
| IBM-IND | https://www.ibm.com/industries | 200 | 229060 | 2026-12-08 | retrieved |
| INFY-IND | https://www.infosys.com/industries.html | 403 | 388 | 2026-12-08 | not retrieved |
| IQV-SOL | https://www.iqvia.com/solutions | 200 | 556657 | 2026-12-08 | retrieved |
| KPMG-IND | https://kpmg.com/xx/en/what-we-do/industries.html | 200 | 200841 | 2026-12-08 | retrieved |
| LTTS-IND | https://www.ltts.com/industry | 200 | 164939 | 2026-12-08 | retrieved |
| MCK-IND | https://www.mckinsey.com/industries | no response | 0 | 2026-12-08 | not retrieved |
| NTT-IND | https://www.nttdata.com/global/en/industries | 200 | 63585 | 2026-12-08 | retrieved |
| PWC-IND | https://www.pwc.com/gx/en/industries.html | 403 | 398 | 2026-12-08 | not retrieved |
| REPLY-IND | https://www.reply.com/en/industries | 404 | 73816 | 2026-12-08 | not retrieved |
| SOPRA-IND | https://www.soprasteria.com/industries | 200 | 113610 | 2026-12-08 | retrieved |
| TCS-IND | https://www.tcs.com/what-we-do/industries | 403 | 398 | 2026-12-08 | not retrieved |
| TM-IND | https://www.techmahindra.com/industries/ | 202 | 2466 | 2026-12-08 | not retrieved (challenge page) |
| WIP-IND | https://www.wipro.com/industries/ | 200 | 219240 | 2026-12-08 | retrieved |
| AKK-ROBO | https://www.akkodis.com/en/services | 200 | 1070433 | 2026-12-08 | retrieved |
| ALT-SITEMAP | https://www.alten.com/sitemap_index.xml | 403 | 1400 | 2026-12-08 | not retrieved |
| ELXSI-HOME | https://www.tataelxsi.com/ | 200 | 105657 | 2026-12-08 | retrieved |
| EPAM-SITEMAP | https://www.epam.com/sitemap.xml | 403 | 5216 | 2026-12-08 | not retrieved |
| FUJ-HOME | https://global.fujitsu/en-global | 429 | 25117 | 2026-12-08 | not retrieved |
| HCL-HOME | https://www.hcltech.com/ | 200 | 196896 | 2026-12-08 | retrieved |
| INFY-SITEMAP | https://www.infosys.com/sitemap.xml | 403 | 384 | 2026-12-08 | not retrieved |
| PWC-SITEMAP | https://www.pwc.com/gx/en/sitemap.xml | 403 | 394 | 2026-12-08 | not retrieved |
| PWC-UK-IND | https://www.pwc.co.uk/industries.html | 403 | 390 | 2026-12-08 | not retrieved |
| PWC-US-IND | https://www.pwc.com/us/en/industries.html | 403 | 398 | 2026-12-08 | not retrieved |
| REPLY-HOME | https://www.reply.com/en | 200 | 288438 | 2026-12-08 | retrieved |
| TCS-SITEMAP | https://www.tcs.com/sitemap.xml | 403 | 380 | 2026-12-08 | not retrieved |
| TM-HOME | https://www.techmahindra.com/ | 202 | 2466 | 2026-12-08 | not retrieved (challenge page) |
| ACN-BANK | https://www.accenture.com/us-en/industries/banking | 200 | 316542 | 2026-12-08 | retrieved |
| ACN-HEALTH | https://www.accenture.com/us-en/industries/health | 200 | 279207 | 2026-12-08 | retrieved |
| ACN-INDEQ | https://www.accenture.com/us-en/industries/industrial-equipment | 200 | 279030 | 2026-12-08 | retrieved |
| ACN-IX | https://www.accenture.com/us-en/services/industry-x | 200 | 304599 | 2026-12-08 | retrieved |
| ACN-LS | https://www.accenture.com/us-en/industries/life-sciences | 200 | 275292 | 2026-12-08 | retrieved |
| ACN-PUB | https://www.accenture.com/us-en/industries/public-service | 200 | 315281 | 2026-12-08 | retrieved |
| AKK-LSH | https://www.akkodis.com/en/industries/life-science-healthcare | 200 | 2324061 | 2026-12-08 | retrieved |
| AKK-MFG | https://www.akkodis.com/en/industries/manufacturing-logistics | 200 | 2332281 | 2026-12-08 | retrieved |
| ATOS-HLS | https://atos.net/en/industries/healthcare-life-sciences | 200 | 155551 | 2026-12-08 | retrieved |
| ATOS-MFG | https://atos.net/en/industries/manufacturing | 200 | 149195 | 2026-12-08 | retrieved |
| BAIN-HC | https://www.bain.com/industry-expertise/healthcare/ | 200 | 225337 | 2026-12-08 | retrieved |
| BAIN-IME | https://www.bain.com/industry-expertise/industrial-machinery-equipment/ | 200 | 230109 | 2026-12-08 | retrieved |
| BER-MED | https://www.bertrandt.com/en/industries/medical-technology | 200 | 82535 | 2026-12-08 | retrieved |
| BER-ROBO | https://www.bertrandt.com/en/industries/robotics | 200 | 73470 | 2026-12-08 | retrieved |
| BER-SMART | https://www.bertrandt.com/en/smart-industry | 200 | 80285 | 2026-12-08 | retrieved |
| CAP-HC | https://www.capgemini.com/industries/healthcare/ | 200 | 292482 | 2026-12-08 | retrieved |
| CAP-II | https://www.capgemini.com/services/intelligent-industry/ | 200 | 334555 | 2026-12-08 | retrieved |
| CAP-LS | https://www.capgemini.com/industries/life-sciences/ | 200 | 510361 | 2026-12-08 | retrieved |
| CAP-MFG | https://www.capgemini.com/industries/manufacturing/ | 200 | 285671 | 2026-12-08 | retrieved |
| CAPE-EMB | https://www.capgemini.com/services/capgemini-engineering/embedded-systems-engineering/ | 404 | 213452 | 2026-12-08 | not retrieved |
| CAPE-MIO | https://www.capgemini.com/services/capgemini-engineering/manufacturing-and-industrial-operations/ | 404 | 213474 | 2026-12-08 | not retrieved |
| CGI-HEALTH | https://www.cgi.com/en/health | 200 | 121043 | 2026-12-08 | retrieved |
| CGI-LS | https://www.cgi.com/en/life-sciences | 200 | 122990 | 2026-12-08 | retrieved |
| CGI-MFG | https://www.cgi.com/en/manufacturing | 200 | 125498 | 2026-12-08 | retrieved |
| CTS-HC | https://www.cognizant.com/us/en/industries/healthcare-technology-solutions | 200 | 75946 | 2026-12-08 | retrieved |
| CTS-LS | https://www.cognizant.com/us/en/industries/life-sciences-technology-solutions | 200 | 94027 | 2026-12-08 | retrieved |
| CTS-MFG | https://www.cognizant.com/us/en/industries/manufacturing-technology-solutions | 200 | 46790 | 2026-12-08 | retrieved |
| CYI-HLS | https://www.cyient.com/healthcare-life-sciences | 200 | 53452 | 2026-12-08 | retrieved |
| DEL-HC | https://www.deloitte.com/global/en/Industries/health-care/about.html | 200 | 335030 | 2026-12-08 | retrieved |
| DEL-IPC | https://www.deloitte.com/global/en/Industries/industrial-construction/about.html | 200 | 331392 | 2026-12-08 | retrieved |
| DEL-LS | https://www.deloitte.com/global/en/Industries/life-sciences/about.html | 200 | 313276 | 2026-12-08 | retrieved |
| DXC-HC | https://dxc.com/us/en/industries/healthcare-solutions | 200 | 288383 | 2026-12-08 | retrieved |
| DXC-LS | https://dxc.com/us/en/industries/life-sciences-solutions | 200 | 283680 | 2026-12-08 | retrieved |
| DXC-MFG | https://dxc.com/us/en/industries/manufacturing | 200 | 257349 | 2026-12-08 | retrieved |
| EXPLEO-LS | https://expleo.com/global/en/industries/life-sciences/ | 200 | 1175226 | 2026-12-08 | retrieved |
| EY-HEALTH | https://www.ey.com/en_gl/industries/health | 200 | 416263 | 2026-12-08 | retrieved |
| EY-IP | https://www.ey.com/en_gl/industries/industrial-products | 200 | 445978 | 2026-12-08 | retrieved |
| EY-LS | https://www.ey.com/en_gl/industries/life-sciences | 200 | 467544 | 2026-12-08 | retrieved |
| HCL-ENG | https://www.hcltech.com/engineering | 200 | 374084 | 2026-12-08 | retrieved |
| HCL-LSH | https://www.hcltech.com/life-sciences-healthcare-services | 200 | 218520 | 2026-12-08 | retrieved |
| HCL-MFG | https://www.hcltech.com/manufacturing-services | 200 | 224089 | 2026-12-08 | retrieved |
| IBM-HC | https://www.ibm.com/industries/healthcare | 200 | 236684 | 2026-12-08 | retrieved |
| IBM-MFG | https://www.ibm.com/industries/manufacturing | 200 | 194613 | 2026-12-08 | retrieved |
| IQV-COMP | https://www.iqvia.com/solutions/safety-regulatory-compliance | 200 | 563791 | 2026-12-08 | retrieved |
| IQV-QUAL | https://www.iqvia.com/solutions/safety-regulatory-compliance/quality-compliance | 200 | 544646 | 2026-12-08 | retrieved |
| IQV-RD | https://www.iqvia.com/solutions/research-and-development | 200 | 570535 | 2026-12-08 | retrieved |
| IQV-REG | https://www.iqvia.com/solutions/safety-regulatory-compliance/regulatory-compliance | 200 | 571080 | 2026-12-08 | retrieved |
| IQV-RWE | https://www.iqvia.com/solutions/real-world-evidence | 200 | 603644 | 2026-12-08 | retrieved |
| KPMG-HC | https://kpmg.com/xx/en/what-we-do/industries/healthcare.html | 200 | 360064 | 2026-12-08 | retrieved |
| KPMG-IM | https://kpmg.com/xx/en/what-we-do/industries/industrial-manufacturing.html | 200 | 238355 | 2026-12-08 | retrieved |
| KPMG-LS | https://kpmg.com/xx/en/what-we-do/industries/life-sciences.html | 200 | 226016 | 2026-12-08 | retrieved |
| LTTS-I40 | https://www.ltts.com/services/industry-4dot0 | 200 | 137828 | 2026-12-08 | retrieved |
| LTTS-IM | https://www.ltts.com/industry/industrial-products/manufacturing-material-handling | 200 | 159321 | 2026-12-08 | retrieved |
| LTTS-MED | https://www.ltts.com/industry/medical-devices | 200 | 200299 | 2026-12-08 | retrieved |
| NTT-HC | https://www.nttdata.com/global/en/industries/healthcare | 200 | 77863 | 2026-12-08 | retrieved |
| NTT-LS | https://www.nttdata.com/global/en/industries/life-sciences | 200 | 86131 | 2026-12-08 | retrieved |
| NTT-MFG | https://www.nttdata.com/global/en/industries/manufacturing | 200 | 92760 | 2026-12-08 | retrieved |
| WIP-ENG | https://www.wipro.com/engineering/ | 200 | 389503 | 2026-12-08 | retrieved |
| WIP-HC | https://www.wipro.com/healthcare/ | 200 | 209939 | 2026-12-08 | retrieved |
| WIP-LS | https://www.wipro.com/pharmaceutical-and-life-sciences/ | 200 | 249951 | 2026-12-08 | retrieved |
| WIP-MD | https://www.wipro.com/medical-devices/ | 200 | 152197 | 2026-12-08 | retrieved |
| WIP-MFG | https://www.wipro.com/process-and-industrial-manufacturing/ | 200 | 542359 | 2026-12-08 | retrieved |
| ACN-AD | https://www.accenture.com/us-en/industries/aerospace-defense | 200 | 288767 | 2026-12-08 | retrieved |
| ACN-AUTO | https://www.accenture.com/us-en/industries/automotive | 200 | 268075 | 2026-12-08 | retrieved |
| ACN-CAPM | https://www.accenture.com/us-en/industries/capital-markets | 200 | 285068 | 2026-12-08 | retrieved |
| ACN-CGS | https://www.accenture.com/us-en/industries/consumer-goods-services | 200 | 292897 | 2026-12-08 | retrieved |
| ACN-CM | https://www.accenture.com/us-en/industries/communications-media | 200 | 256417 | 2026-12-08 | retrieved |
| ACN-ENERGY | https://www.accenture.com/us-en/industries/energy | 200 | 327067 | 2026-12-08 | retrieved |
| ACN-INS | https://www.accenture.com/us-en/industries/insurance | 200 | 273240 | 2026-12-08 | retrieved |
| ACN-RETAIL | https://www.accenture.com/us-en/industries/retail | 200 | 318805 | 2026-12-08 | retrieved |
| ACN-TRAVEL | https://www.accenture.com/us-en/industries/travel | 200 | 264073 | 2026-12-08 | retrieved |
| ACN-UTIL | https://www.accenture.com/us-en/industries/utilities | 200 | 301461 | 2026-12-08 | retrieved |
| BAIN-AGRI | https://www.bain.com/industry-expertise/agribusiness/ | 200 | 215422 | 2026-12-08 | retrieved |
| BAIN-CONS | https://www.bain.com/industry-expertise/construction-infrastructure/ | 200 | 233086 | 2026-12-08 | retrieved |
| BER-AUTO | https://www.bertrandt.com/en/industries/automotive-industry | 200 | 82830 | 2026-12-08 | retrieved |
| CAP-AD | https://www.capgemini.com/industries/aerospace-and-defense/ | 200 | 452924 | 2026-12-08 | retrieved |
| CAP-AUTO | https://www.capgemini.com/industries/automotive/ | 200 | 585019 | 2026-12-08 | retrieved |
| CAP-BANK | https://www.capgemini.com/industries/banking-and-capital-markets/ | 200 | 478647 | 2026-12-08 | retrieved |
| CAP-EU | https://www.capgemini.com/industries/energy-and-utilities/ | 200 | 388809 | 2026-12-08 | retrieved |
| CAP-PUB | https://www.capgemini.com/industries/public-sector/ | 200 | 307157 | 2026-12-08 | retrieved |
| CAP-TEL | https://www.capgemini.com/industries/telecommunications/ | 200 | 330269 | 2026-12-08 | retrieved |
| CGI-BANK | https://www.cgi.com/en/banking-capital-markets | 200 | 145396 | 2026-12-08 | retrieved |
| CGI-GOV | https://www.cgi.com/en/government | 200 | 124399 | 2026-12-08 | retrieved |
| CGI-SPACE | https://www.cgi.com/en/space | 200 | 120303 | 2026-12-08 | retrieved |
| CGI-UTIL | https://www.cgi.com/en/utilities | 200 | 124025 | 2026-12-08 | retrieved |
| CYI-AD | https://www.cyient.com/aerospace-defense | 200 | 54523 | 2026-12-08 | retrieved |
| CYI-RAIL | https://www.cyient.com/rail-transportation | 200 | 37377 | 2026-12-08 | retrieved |
| DEL-RE | https://www.deloitte.com/global/en/Industries/real-estate/about.html | 200 | 308322 | 2026-12-08 | retrieved |
| DXC-AUTO | https://dxc.com/us/en/industries/automotive | 200 | 295511 | 2026-12-08 | retrieved |
| DXC-BANK | https://dxc.com/us/en/industries/financial-services/banking | 200 | 293544 | 2026-12-08 | retrieved |
| DXC-INS | https://dxc.com/us/en/industries/insurance | 200 | 313017 | 2026-12-08 | retrieved |
| DXC-PUB | https://dxc.com/us/en/industries/public-sector | 200 | 287570 | 2026-12-08 | retrieved |
| DXC-TT | https://dxc.com/us/en/industries/travel-transportation | 200 | 257026 | 2026-12-08 | retrieved |
| EXPLEO-AERO | https://expleo.com/global/en/industries/aerospace/ | 200 | 1018684 | 2026-12-08 | retrieved |
| HCL-PHYS | https://www.hcltech.com/physical-ai-aiot | 200 | 344203 | 2026-12-08 | retrieved |
| LTTS-AUTO | https://www.ltts.com/industry/mobility/automotive | 200 | 205278 | 2026-12-08 | retrieved |
| NTT-EDU | https://www.nttdata.com/global/en/industries/education-and-research | 404 | 51130 | 2026-12-08 | not retrieved |
| NTT-TTL | https://www.nttdata.com/global/en/industries/travel-transportation-and-logistics | 404 | 51130 | 2026-12-08 | not retrieved |
| BER-CAREERS | https://www.bertrandt.com/en/career | 200 | 94727 | 2026-12-08 | retrieved |
| CYI-CAREERS | https://www.cyient.com/careers | 200 | 41391 | 2026-12-08 | retrieved |
| EXPLEO-CAREERS | https://expleo.com/global/en/careers/ | 200 | 235478 | 2026-12-08 | retrieved |
| IQV-CAREERS | https://jobs.iqvia.com/en/our-teams | 404 | 1841147 | 2026-12-08 | not retrieved |

Sources read through WebFetch (no byte count is returned by that tool):

| Id | URL | Date | Status |
|---|---|---|---|
| BCG-IND | https://www.bcg.com/industries | 2026-12-08 | retrieved; verbatim industry list (curl had returned 403) |
| CAPE-BRAND | https://www.capgemini.com/about-us/who-we-are/our-brands/capgemini-engineering/ | 2026-12-08 | retrieved; verbatim capability list |
| SOPRA-IND | https://www.soprasteria.com/industries | 2026-12-08 | retrieved; verbatim industry list |
| REPLY-ROBO | https://www.reply.com/en/robotics-and-autonomous-things | 2026-12-08 | retrieved; verbatim capability and case list |
| PWC-IND | https://www.pwc.com/gx/en/industries.html | 2026-12-08 | not retrieved (HTTP 403) |
| MCK-IND | https://www.mckinsey.com/industries | 2026-12-08 | not retrieved (no data for 30 s, twice) |
| INFY-IND | https://www.infosys.com/industries.html | 2026-12-08 | not retrieved (HTTP 403) |
| TCS-IND | https://www.tcs.com/what-we-do/industries | 2026-12-08 | not retrieved (HTTP 403) |
| ALT-SEC | https://www.alten.com/sectors/ | 2026-12-08 | not retrieved (HTTP 403) |
| TM-IND | https://www.techmahindra.com/industries/ | 2026-12-08 | not retrieved (page did not load) |
| HCL-IND | https://www.hcltech.com/industries | 2026-12-08 | not retrieved (HTTP 404 by curl, no data by WebFetch) |
| HCL-PHYS | https://www.hcltech.com/physical-ai-aiot | 2026-12-08 | WebFetch timed out; the curl copy in the table above was read instead |

### 1.4 Source ledger — standards bodies, regulators and regulation texts

| Id | URL | HTTP | Bytes | Date | Status |
|---|---|---|--:|---|---|
| STD-1EDTECH | https://www.1edtech.org/standards | 200 | 96071 | 2026-12-08 | retrieved |
| STD-3GPP | https://www.3gpp.org/specifications-technologies/releases | 200 | 368958 | 2026-12-08 | retrieved |
| STD-A3-SAFETY | https://www.automate.org/robotics/safety/robot-safety-standards | 403 | 5328 | 2026-12-08 | not retrieved |
| STD-ADL-XAPI | https://adlnet.gov/projects/xapi/ | no response | 0 | 2026-12-08 | not retrieved |
| STD-AEF | https://www.aef-online.org/the-aef/isobus.html | 404 | 0 | 2026-12-08 | not retrieved |
| STD-AUTOSAR | https://www.autosar.org/standards | 200 | 46744 | 2026-12-08 | retrieved |
| STD-BIS-BASEL | https://www.bis.org/basel_framework/ | 200 | 262098 | 2026-12-08 | retrieved |
| STD-BSMART | https://www.buildingsmart.org/standards/bsi-standards/industry-foundation-classes/ | 403 | 5406 | 2026-12-08 | not retrieved |
| STD-C2PA | https://c2pa.org/specifications/specifications/2.2/index.html | 200 | 13200 | 2026-12-08 | retrieved |
| STD-CELLAR-MDR | http://publications.europa.eu/resource/celex/32017R0745 | 200 | 1708372 | 2026-12-08 | retrieved |
| STD-CENELEC-RAIL | https://www.cencenelec.eu/areas-of-work/cenelec-sectors/transport-and-packaging-cenelec/railways/ | 200 | 3746 | 2026-12-08 | not retrieved (error page) |
| STD-CMMC | https://dodcio.defense.gov/CMMC/ | 403 | 381 | 2026-12-08 | not retrieved |
| STD-CODEX | https://www.fao.org/fao-who-codexalimentarius/codex-texts/codes-of-practice/en/ | 200 | 176246 | 2026-12-08 | retrieved |
| STD-DICOM | https://www.dicomstandard.org/current | 200 | 84857 | 2026-12-08 | retrieved |
| STD-EASA-DRONES | https://www.easa.europa.eu/en/domains/drones-air-mobility | 200 | 3038 | 2026-12-08 | not retrieved (challenge page) |
| STD-EASA-SW | https://www.easa.europa.eu/en/domains/aircraft-products/airborne-software | 200 | 3038 | 2026-12-08 | not retrieved (challenge page) |
| STD-EBA-DORA | https://www.eba.europa.eu/regulation-and-policy/operational-resilience/digital-operational-resilience-act | 404 | 10517 | 2026-12-08 | not retrieved |
| STD-EC-AIACT | https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai | 200 | 96905 | 2026-12-08 | retrieved |
| STD-EC-AVMSD | https://digital-strategy.ec.europa.eu/en/policies/audiovisual-and-media-services | 200 | 67199 | 2026-12-08 | retrieved |
| STD-EC-CRA | https://digital-strategy.ec.europa.eu/en/policies/cyber-resilience-act | 200 | 61949 | 2026-12-08 | retrieved |
| STD-EC-DSA | https://digital-strategy.ec.europa.eu/en/policies/digital-services-act-package | 200 | 78163 | 2026-12-08 | retrieved |
| STD-EC-EFTI | https://transport.ec.europa.eu/transport-themes/digital-transport-and-logistics-forum-dtlf/efti-regulation_en | 404 | 58955 | 2026-12-08 | not retrieved |
| STD-EC-EHDS | https://health.ec.europa.eu/ehealth-digital-health-and-care/european-health-data-space-regulation-ehds_en | 200 | 96148 | 2026-12-08 | retrieved |
| STD-EC-EIDAS | https://digital-strategy.ec.europa.eu/en/policies/eidas-regulation | 200 | 60671 | 2026-12-08 | retrieved |
| STD-EC-EPBD | https://energy.ec.europa.eu/topics/energy-efficiency/energy-efficient-buildings/energy-performance-buildings-directive_en | 200 | 126980 | 2026-12-08 | retrieved |
| STD-EC-ESPR | https://commission.europa.eu/energy-climate-change-environment/standards-tools-and-labels/products-labelling-rules-and-requirements/ecodesign-sustainable-products-regulation_en | 404 | 116978 | 2026-12-08 | not retrieved |
| STD-EC-EUDRALEX4 | https://health.ec.europa.eu/medicinal-products/eudralex/eudralex-volume-4_en | 200 | 94132 | 2026-12-08 | retrieved |
| STD-EC-FOODLAW | https://food.ec.europa.eu/horizontal-topics/general-food-law_en | 200 | 97799 | 2026-12-08 | retrieved |
| STD-EC-GPSR | https://commission.europa.eu/business-economy-euro/product-safety-and-requirements/product-safety/general-product-safety-regulation_en | 404 | 116924 | 2026-12-08 | not retrieved |
| STD-EC-MACH | https://single-market-economy.ec.europa.eu/sectors/mechanical-engineering/machinery_en | 200 | 109446 | 2026-12-08 | retrieved |
| STD-EC-MDCG | https://health.ec.europa.eu/medical-devices-sector/new-regulations/guidance-mdcg-endorsed-documents-and-other-guidance_en | 200 | 164427 | 2026-12-08 | retrieved |
| STD-EC-MDR | https://health.ec.europa.eu/medical-devices-sector/new-regulations_en | 200 | 86081 | 2026-12-08 | retrieved |
| STD-EC-NIS2 | https://digital-strategy.ec.europa.eu/en/policies/nis2-directive | 200 | 66832 | 2026-12-08 | retrieved |
| STD-ECFR-21-11 | https://www.ecfr.gov/api/versioner/v1/structure/current/title-21.json | 200 | 2687321 | 2026-12-08 | retrieved |
| STD-ECFR-TITLES | https://www.ecfr.gov/api/versioner/v1/titles.json | 200 | 8033 | 2026-12-08 | retrieved (short body, read in full) |
| STD-ECSS | https://ecss.nl/standards/active-standards/ | 200 | 98828 | 2026-12-08 | retrieved |
| STD-EIOPA-S2 | https://www.eiopa.europa.eu/browse/regulation-and-policy/solvency-ii_en | 200 | 101492 | 2026-12-08 | retrieved |
| STD-EMA-GMP | https://www.ema.europa.eu/en/human-regulatory-overview/research-development/compliance-research-development/good-manufacturing-practice | 200 | 93607 | 2026-12-08 | retrieved |
| STD-ENTSOE-NC | https://www.entsoe.eu/network_codes/ | 200 | 29973 | 2026-12-08 | retrieved |
| STD-ENX-TISAX | https://enx.com/en-US/TISAX/ | 200 | 41406 | 2026-12-08 | retrieved |
| STD-ERA | https://www.era.europa.eu/domains/safety-management_en | 404 | 46653 | 2026-12-08 | not retrieved |
| STD-ESMA-MIFID | https://www.esma.europa.eu/publications-and-data/interactive-single-rulebook/mifid-ii | 200 | 261011 | 2026-12-08 | retrieved |
| STD-ETSI | https://www.etsi.org/standards | 200 | 201151 | 2026-12-08 | retrieved |
| STD-FATF | https://www.fatf-gafi.org/en/topics/fatf-recommendations.html | 403 | 5332 | 2026-12-08 | not retrieved |
| STD-FDA-DHCOE | https://www.fda.gov/medical-devices/digital-health-center-excellence | 404 | 10 | 2026-12-08 | not retrieved |
| STD-FDA-FSMA | https://www.fda.gov/food/guidance-regulation-food-and-dietary-supplements/food-safety-modernization-act-fsma | 404 | 10 | 2026-12-08 | not retrieved |
| STD-FDA-RCS | https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfStandards/search.cfm | 200 | 51999 | 2026-12-08 | retrieved |
| STD-FDA-SAMD | https://www.fda.gov/medical-devices/digital-health-center-excellence/software-medical-device-samd | 404 | 10 | 2026-12-08 | not retrieved |
| STD-FEDRAMP | https://www.fedramp.gov/ | 200 | 5760390 | 2026-12-08 | retrieved |
| STD-FERPA | https://studentprivacy.ed.gov/ferpa | 200 | 131591 | 2026-12-08 | retrieved |
| STD-FTC-COPPA | https://www.ftc.gov/legal-library/browse/rules/childrens-online-privacy-protection-rule-coppa | 404 | 1301 | 2026-12-08 | not retrieved |
| STD-GLOBALGAP | https://www.globalgap.org/what-we-offer/solutions/ifa-v6/ | 404 | 100979 | 2026-12-08 | not retrieved |
| STD-GS1 | https://www.gs1.org/standards | 200 | 99564 | 2026-12-08 | retrieved |
| STD-GSMA-SEC | https://www.gsma.com/solutions-and-impact/technologies/security/ | 403 | 5350 | 2026-12-08 | not retrieved |
| STD-HHS-HIPAA | https://www.hhs.gov/hipaa/for-professionals/index.html | 403 | 415 | 2026-12-08 | not retrieved |
| STD-HHS-SEC | https://www.hhs.gov/hipaa/for-professionals/security/index.html | 403 | 428 | 2026-12-08 | not retrieved |
| STD-HL7-FHIR | https://hl7.org/fhir/ | 200 | 23342 | 2026-12-08 | retrieved |
| STD-HL7-FHIR-DIR | https://hl7.org/fhir/directory.html | 200 | 16463 | 2026-12-08 | retrieved |
| STD-IAQG | https://iaqg.org/standards/ | 403 | 5193 | 2026-12-08 | not retrieved |
| STD-IATA | https://www.iata.org/en/programs/cargo/e/one-record/ | 200 | 111263 | 2026-12-08 | retrieved |
| STD-IATF | https://www.iatfglobaloversight.org/iatf-169492016/about/ | no response | 0 | 2026-12-08 | not retrieved |
| STD-ICH-E | https://www.ich.org/page/efficacy-guidelines | 200 | 262105 | 2026-12-08 | retrieved |
| STD-ICH-Q | https://www.ich.org/page/quality-guidelines | 200 | 262105 | 2026-12-08 | retrieved |
| STD-IEC-CYBER | https://www.iec.ch/cyber-security | 202 | 2049 | 2026-12-08 | not retrieved |
| STD-IEC-FS | https://www.iec.ch/functional-safety | 202 | 2049 | 2026-12-08 | not retrieved |
| STD-IEC61850 | https://iec61850.dvl.iec.ch/ | 200 | 212343 | 2026-12-08 | retrieved |
| STD-IEC62304 | https://webstore.iec.ch/en/publication/22794 | 200 | 439717 | 2026-12-08 | retrieved |
| STD-IFRS17 | https://www.ifrs.org/issued-standards/list-of-standards/ifrs-17-insurance-contracts/ | 200 | 117319 | 2026-12-08 | retrieved |
| STD-IHE | https://www.ihe.net/resources/profiles/ | 200 | 70957 | 2026-12-08 | retrieved |
| STD-IMDRF-DOCS | https://www.imdrf.org/documents | no response | 0 | 2026-12-08 | not retrieved |
| STD-IMDRF-SAMD | https://www.imdrf.org/working-groups/software-medical-device-samd | no response | 0 | 2026-12-08 | not retrieved |
| STD-IMO | https://www.imo.org/en/OurWork/Safety/Pages/default.aspx | 200 | 64607 | 2026-12-08 | retrieved |
| STD-ISA-62443 | https://www.isa.org/standards-and-publications/isa-standards/isa-iec-62443-series-of-standards | 200 | 92739 | 2026-12-08 | retrieved |
| STD-ISO-TC299 | ISO catalogue, page of ISO/TC 299 | 403 | 5266 | 2026-12-08 | not retrieved |
| STD-ISO20022 | https://www.iso20022.org/ | 403 | 5287 | 2026-12-08 | not retrieved |
| STD-ISPE-GAMP5 | https://ispe.org/publications/guidance-documents/gamp-5-guide-2nd-edition | 200 | 209017 | 2026-12-08 | retrieved |
| STD-LOINC | https://loinc.org/ | 403 | 5155 | 2026-12-08 | not retrieved |
| STD-MHRA-SAMD | https://www.gov.uk/government/publications/software-and-ai-as-a-medical-device-change-programme | 200 | 72593 | 2026-12-08 | retrieved |
| STD-MISRA | https://misra.org.uk/ | 200 | 96712 | 2026-12-08 | retrieved |
| STD-NERC | https://www.nerc.com/standards/reliability-standards | 200 | 53322 | 2026-12-08 | retrieved |
| STD-NHS-DTAC | https://transform.england.nhs.uk/key-tools-and-info/digital-technology-assessment-criteria-dtac/ | no response | 0 | 2026-12-08 | not retrieved |
| STD-NIST-171 | https://csrc.nist.gov/pubs/sp/800/171/r3/final | 200 | 51817 | 2026-12-08 | retrieved |
| STD-OPCUA | https://opcfoundation.org/about/opc-technologies/opc-ua/ | 200 | 75534 | 2026-12-08 | retrieved |
| STD-OSHA-ROBOT | https://www.osha.gov/robotics | 200 | 101768 | 2026-12-08 | retrieved |
| STD-PCI-DOCS | https://www.pcisecuritystandards.org/standards/pci-dss/ | 200 | 723435 | 2026-12-08 | retrieved |
| STD-ROS-REP2004 | https://www.ros.org/reps/rep-2004.html | 200 | 7519 | 2026-12-08 | not retrieved (bot-check page) |
| STD-ROS2 | https://docs.ros.org/en/rolling/index.html | 200 | 8392 | 2026-12-08 | not retrieved (bot-check page) |
| STD-RTCA | https://www.rtca.org/do-178/ | 200 | 126235 | 2026-12-08 | retrieved |
| STD-SNOMED | https://www.snomed.org/what-is-snomed-ct | 200 | 1500372 | 2026-12-08 | retrieved |
| STD-TMF-ODA | https://www.tmforum.org/oda/ | 403 | 5174 | 2026-12-08 | not retrieved |
| STD-UKBIM | https://www.ukbimframework.org/standards/ | 200 | 125597 | 2026-12-08 | retrieved |
| STD-UNECE-WP29 | https://unece.org/transport/vehicle-regulations | 403 | 4904 | 2026-12-08 | not retrieved |
| STD-VDA-ASPICE | https://vda-qmc.de/en/automotive-spice/ | 200 | 76437 | 2026-12-08 | retrieved |
| STD-WHO-ICD | https://www.who.int/standards/classifications/classification-of-diseases | 200 | 239029 | 2026-12-08 | retrieved |
| STD-CELLAR-AIACT | http://publications.europa.eu/resource/celex/32024R1689 | 200 | 1262391 | 2026-12-08 | retrieved |
| STD-CELLAR-EHDS | http://publications.europa.eu/resource/celex/32025R0327 | 200 | 884421 | 2026-12-08 | retrieved |
| STD-CELLAR-GDPR | http://publications.europa.eu/resource/celex/32016R0679 | 200 | 806864 | 2026-12-08 | retrieved |
| STD-CELLAR-IVDR | http://publications.europa.eu/resource/celex/32017R0746 | 200 | 1560758 | 2026-12-08 | retrieved |
| STD-CELLAR-MACH | http://publications.europa.eu/resource/celex/32023R1230 | 200 | 860932 | 2026-12-08 | retrieved |
| STD-CELLAR-MACH-R1 | http://publications.europa.eu/resource/celex/32023R1230R%2801%29 | 200 | 12878 | 2026-12-31 | retrieved |
| STD-CMS-INTEROP | https://www.cms.gov/priorities/key-initiatives/burden-reduction/interoperability | 200 | 198822 | 2026-12-08 | retrieved |
| STD-EC-MACH-HS | https://single-market-economy.ec.europa.eu/single-market/goods/european-standards/harmonised-standards/machinery-md_en | 200 | 102021 | 2026-12-08 | retrieved |
| STD-ECFR-11 | https://www.ecfr.gov/api/versioner/v1/full/2026-12-04/title-21.xml?part=11 | 200 | 20474 | 2026-12-08 | retrieved |
| STD-ECFR-45-164 | https://www.ecfr.gov/api/versioner/v1/structure/current/title-45.json | 200 | 1928298 | 2026-12-08 | retrieved |
| STD-ECFR-820 | https://www.ecfr.gov/api/versioner/v1/full/2026-12-04/title-21.xml?part=820 | 200 | 21545 | 2026-12-08 | retrieved |
| STD-EDPB | https://www.edpb.europa.eu/our-work-tools/general-guidance/guidelines-recommendations-best-practices_en | 200 | 62625 | 2026-12-08 | retrieved |
| STD-EU-DRONES | https://transport.ec.europa.eu/transport-modes/air/aviation-safety/unmanned-aircraft_en | 404 | 60170 | 2026-12-08 | not retrieved |
| STD-FDA-AIML | https://www.fda.gov/medical-devices/software-medical-device-samd/artificial-intelligence-software-medical-device | 404 | 10 | 2026-12-08 | not retrieved |
| STD-FDA-CSA | https://www.fda.gov/regulatory-information/search-fda-guidance-documents/computer-software-assurance-production-and-quality-management-system-software | 404 | 10 | 2026-12-08 | not retrieved |
| STD-FDA-CYBER | https://www.fda.gov/medical-devices/digital-health-center-excellence/cybersecurity | 404 | 10 | 2026-12-08 | not retrieved |
| STD-IEC-60204-1 | https://webstore.iec.ch/en/publication/26037 | 200 | 473648 | 2026-12-08 | retrieved |
| STD-IEC-61131-3 | https://webstore.iec.ch/en/publication/68533 | 200 | 451489 | 2026-12-08 | retrieved |
| STD-IEC-61508-1 | https://webstore.iec.ch/en/publication/5515 | 200 | 452548 | 2026-12-08 | retrieved |
| STD-IEC-61508-3 | https://webstore.iec.ch/en/publication/5517 | 200 | 449412 | 2026-12-08 | retrieved |
| STD-IEC-61511-1 | https://webstore.iec.ch/en/publication/24241 | 200 | 447407 | 2026-12-08 | retrieved |
| STD-IEC-62061 | https://webstore.iec.ch/en/publication/59927 | 200 | 462270 | 2026-12-08 | retrieved |
| STD-IEC-62443-3-3 | https://webstore.iec.ch/en/publication/7033 | 200 | 445625 | 2026-12-08 | retrieved |
| STD-IEC-62443-4-1 | https://webstore.iec.ch/en/publication/33615 | 200 | 443115 | 2026-12-08 | retrieved |
| STD-IEC-80001-1 | https://webstore.iec.ch/en/publication/34263 | 200 | 432215 | 2026-12-08 | retrieved |
| STD-IEC-81001-5-1 | https://webstore.iec.ch/en/publication/28683 | 404 | 352999 | 2026-12-08 | not retrieved |
| STD-IEC-82304-1 | https://webstore.iec.ch/en/publication/59543 | 200 | 434703 | 2026-12-08 | discarded (wrong publication) |
| STD-ISO-TC299-C | ISO, committee page of ISO/TC 299 | 400 | 2510 | 2026-12-08 | not retrieved |
| STD-MHRA-ROADMAP | https://www.gov.uk/government/publications/software-and-ai-as-a-medical-device-change-programme/software-and-ai-as-a-medical-device-change-programme-roadmap | 200 | 180277 | 2026-12-08 | retrieved |
| STD-NHS-DCB0129 | https://digital.nhs.uk/data-and-information/information-standards/governance/latest-activity/standards-and-collections/dcb0129-clinical-risk-management-its-application-in-the-manufacture-of-health-it-systems | 403 | 5953 | 2026-12-08 | not retrieved |
| STD-NIST-ROBOT | https://www.nist.gov/programs-projects/performance-collaborative-robot-systems | 200 | 96155 | 2026-12-08 | retrieved |
| STD-ONC-CERT | https://www.healthit.gov/topic/certification-ehrs/certification-health-it | 200 | 421533 | 2026-12-08 | retrieved |
| STD-OSHA-ROBOT-STD | https://www.osha.gov/robotics/standards | 200 | 113882 | 2026-12-08 | retrieved |
| STD-PLCOPEN | https://plcopen.org/iec-61131-3 | 200 | 21868 | 2026-12-08 | retrieved |
| STD-ROS-REP2004-GH | https://raw.githubusercontent.com/ros-infrastructure/rep/master/rep-2004.rst | 200 | 32236 | 2026-12-08 | retrieved |
| STD-ROS2-GH | https://raw.githubusercontent.com/ros2/ros2_documentation/rolling/source/index.rst | 200 | 7867 | 2026-12-08 | retrieved (short body, read in full) |
| STD-ROS2-REL-GH | https://raw.githubusercontent.com/ros2/ros2_documentation/rolling/source/Releases.rst | 200 | 9010 | 2026-12-08 | retrieved (short body, read in full) |
| STD-UL4600 | https://ulse.org/ul-standards-engagement/autonomous-vehicle-technology | 200 | 309510 | 2026-12-08 | retrieved |
| STD-WHO-AI | https://www.who.int/publications/i/item/9789240029200 | 200 | 192370 | 2026-12-08 | retrieved |
| STD-ECFR-45-164X | https://www.ecfr.gov/api/versioner/v1/full/2026-12-04/title-45.xml?part=164 | 200 | 284050 | 2026-12-08 | retrieved |
| STD-ECFR-45-170 | https://www.ecfr.gov/api/versioner/v1/full/2026-12-04/title-45.xml?part=170&section=170.215 | 200 | 6241 | 2026-12-08 | retrieved (short body, read in full) |
| STD-FHIR-HIST | https://hl7.org/fhir/history.html | 200 | 104282 | 2026-12-08 | retrieved |
| STD-PCI-DSS | https://www.pcisecuritystandards.org/document_library/ | 200 | 669333 | 2026-12-08 | retrieved |

Corrections to the mechanical status above, from reading the bodies:

| Id | What the body actually was |
|---|---|
| STD-IEC-82304-1 | the publication id was wrong: the page is IEC 62471-6:2022. **Discarded.** IEC 82304-1 is cited from the FDA database instead (FDA-RCS) |
| STD-EASA-SW, STD-EASA-DRONES | a "Client Challenge" page. Not retrieved |
| STD-ROS2, STD-ROS-REP2004 | a bot-check page. The same documents were read from the project's public source files (STD-ROS2-GH, STD-ROS2-REL-GH, STD-ROS-REP2004-GH) |
| STD-CENELEC-RAIL | body says "Page not found". Not retrieved |
| STD-IEC-FS, STD-IEC-CYBER | HTTP 202 challenge. Not retrieved |
| STD-ECFR-21-11, STD-ECFR-TITLES, STD-ECFR-820, STD-ECFR-11, STD-ECFR-45-164, STD-ECFR-45-164X, STD-ECFR-45-170 | eCFR API responses (JSON or XML, no HTML title). Retrieved; Title 21 reported `up_to_date_as_of` 2026-12-04 |
| STD-CELLAR-MDR, -IVDR, -MACH, -AIACT, -EHDS, -GDPR | Official Journal texts served by the EU Publications Office (Cellar) for the CELEX number in the URL. These are the texts **as published**, not consolidated versions; a later corrigendum or amendment is not in them |

One more regulator source was read by query rather than by page:

| Id | Source | What was read |
|---|---|---|
| FDA-RCS | FDA "Recognized Consensus Standards: Medical Devices" database, `https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfStandards/results.cfm?start_search=1&referencenumber=<n>`, page last updated 09/28/2026 as shown on the result page | 21 queries on 2026-12-08, one per reference number: 13485, 14971, 62366, 81001-5-1, 82304, 60601-1, 34971, 80001, 80002-1, 29119, 30111, 29147, 10993-1, 14155, 15223-1, 20417, TIR57, TIR45, 2900-1, 11073, 27799. Rows quoted in §4.1 |

ISO's own catalogue answered HTTP 403 and its committee pages HTTP 400 on
2026-12-08, as the roadmap already records for the ISO site (ROADMAP §4.14.5). **No ISO edition in
this document was read on ISO's page.** Where an ISO edition appears, it is the edition a regulator
recognises, read in FDA-RCS or in a regulation text, and it is labelled that way.

## 2. How the firms organise by industry

### 2.1 Each firm's own taxonomy (verbatim group and sector names)

| Firm | Industry structure as published | Source |
|---|---|---|
| Accenture | Twenty industries in one flat list: Aerospace and Defense; Automotive; Banking; Capital Markets; Chemicals; Communications and Media; Consumer Goods and Services; Energy; Health; High Tech; Industrial; Insurance; Life Sciences; Natural Resources; Private Equity; Public Service; Retail; Software and Platforms; Travel; Utilities. Each industry page has a "Segments we support" block (Health: Health Providers, Health Payers, Public Health; Industrial: Business services, Consumer durables, Engineering, construction and real estate services, Freight and logistics; Insurance: Property & Casualty, Life & Annuity, Group & Voluntary Benefits; Automotive: Industrial and Automotive Suppliers, Rail and transit, Tolling) | ACN-IND, ACN-HEALTH, ACN-INDEQ, ACN-INS, ACN-AUTO |
| Deloitte | Six industry groups, each with sectors. Consumer: Automotive; Consumer Products; Retail, Wholesale & Distribution; Transportation, Hospitality & Services; Airlines & Aviation; Fashion & Luxury; Future of Food. Energy, Resources & Industrials: Industrial Products & Construction; Mining & Metals; Energy & Chemicals; Power, Utilities & Renewables. Financial Services: Banking & Capital Markets; Insurance; Investment Management & Private Equity; Real Estate. Government & Public Services: Central Government; Defense, Security & Justice; Health & Human Services; Infrastructure, Transport & Regional Government. Life Sciences & Health Care: Health Care; Life Sciences. Technology, Media & Telecommunications: Technology; Semiconductor; Telecommunications; Media & Entertainment; Sports | DEL-IND |
| EY | Groups: Consumer & Health (Consumer Products; Health; Life Sciences; Retail); Financial Services (Banking & Capital Markets; Insurance; Wealth & Asset Management); Government & Infrastructure (Government & Public Sector); Industrials & Energy (Aerospace, Defense & Mobility; Industrial Products; Mining & Metals; Oil & Gas and Chemicals; Power & Utilities); Private Equity; Technology, Media & Entertainment, Telecommunications | EY-IND |
| KPMG | Asset Management; Automotive; Banking and Capital Markets; Consumer, Retail & Leisure; Energy, Natural Resources and Chemicals; Financial Services; Government & Public Sector; Healthcare; Industrial Manufacturing (with Aerospace & Defense and Space Capabilities beneath it); Insurance; Life Sciences; Technology, Media & Telecommunications; Infrastructure & Transport; Private Equity; Private Enterprise | KPMG-IND, KPMG-IM |
| BCG | Eighteen top-level industries with sub-industries, among them: Health Care Industry (Biopharma; Health Care Services Industry; Medical Devices and Technology; Global Health; Value-Based Health Care; Oncology Solutions); Industrial Goods (Metals and Mining; Building Materials; Agribusiness; Chemical; **Machinery and Industrial Automation**; Forest Products, Paper, and Packaging); Financial Institutions (Banking; Payments and Transaction Banking; Wealth Management; Asset Management; Fintech); Insurance (Property and Casualty; Life; Reinsurance; Insurtech; Bancassurance); Public Sector (Economic Development; Defense and Security; Digital Government; Mobility; Space Sector); Education (Higher Education; K-12 Education); Transportation and Logistics (Shipping Industry and Marine Ports; Logistics; Rail; Postal and Parcel); Travel and Tourism; Infrastructure; Real Estate; Retail; TMT; Energy; Aerospace and Defense; Automotive; Consumer Products; Principal Investors and Private Equity | BCG-IND |
| Bain | Twenty-two entries in one list, including Agribusiness; Construction & Infrastructure; Healthcare & Life Sciences (sector expertise: Pharma; Medical Technology; Healthcare Payers; Healthcare Providers and Services); Industrial Machinery & Equipment; Paper & Packaging; Social Impact | BAIN-IND, BAIN-HC |
| Capgemini | Fifteen industries: Aerospace and defense; Automotive; Banking and capital markets; Consumer products; Energy and utilities; Healthcare; High-tech; Hospitality and travel; Insurance; Life sciences; Manufacturing; Media and entertainment; Public sector; Retail; Telecoms. A cross-industry service line, "Intelligent industry", sits beside them. **Capgemini Engineering** is presented as a brand with seven capabilities: AI engineering; Embedded systems engineering; Digital software product engineering; Manufacturing and industrial operations; Network engineering and product sustenance; Products and systems engineering; Product lifecycle management | CAP-IND, CAP-II, CAPE-BRAND |
| IBM | Aerospace and defense; Automotive; Banking and financial markets; Consumer goods; Defense; Energy; Federal; Financial services; Government; Healthcare (page title: "Healthcare and life sciences technology solutions and services"); Insurance; Manufacturing; Natural resources; Oil and gas; Power and utilities; Retail; Space; Telecommunication; Travel and transportation | IBM-IND, IBM-HC |
| DXC | Aerospace & Defense; Automotive; Consumer & Retail; Energy (Oil & Gas; Renewable Energy; Utilities); Financial Services (Asset Management; Banking; Capital Markets; Corporate Treasury; Wealth Management); Healthcare; Insurance (Broking; Commercial & Speciality; Life & Wealth; Property & Casualty; Reinsurance; Self-insurance); Life sciences; Manufacturing; Mining; Public Sector; Technology, Media & Telecommunications; Travel & Transportation (Airports) | DXC-IND |
| NTT DATA | Automotive; Banking and Financial Services; Education and Research; Energy, Utilities and Natural Resources; Healthcare; Insurance; Life Sciences; Manufacturing; Private Equity; Public Sector and Education; Retail and Consumer Packaged Goods; Telco, Media and Technology; Travel, Transportation and Logistics | NTT-IND |
| Wipro | Banking; Capital Markets; Insurance; Communications; Consumer Packaged Goods; Public Sector; Retail; Travel, Transportation, Hospitality and Services; Aerospace & Defense; Automotive; Engineering Construction Operations; Natural Resources; Utilities; Network & Edge Providers; Healthcare; Hi-Tech; Life Sciences & Pharma; **Medical Devices** (its own line); Platforms, Software Products and Gaming; Industrial & Process Manufacturing; plus "Engineering" as a service line | WIP-IND, WIP-ENG |
| HCLTech | Aerospace and Defense; Automotive; Consumer Goods; Energy and Utilities; Financial Services (Banking; Capital Markets; Fintech; Insurance); Life Sciences and Healthcare; Manufacturing; Mining and Natural Resources; Oil and Gas; Private Equity; Public Sector; Retail; Telecom, Media and Tech (Telecom; High Tech; Media and Entertainment; Semiconductor); Travel, Transport, Logistics and Hospitality. "Engineering and R&D Services" and "Physical AI" are service lines in the same navigation | HCL-HOME |
| Cognizant | Aerospace & Defense; Automotive; Banking; Blue Economy; Capital Markets; Communications, Media & Technology; Consumer Goods; Education; Healthcare; Information Services; Insurance; Life Sciences; Manufacturing; Oil & Gas; Retail; Transportation & Logistics; Travel & Hospitality; Utilities | CTS-IND |
| CGI | Banking & capital markets; Communications & media; Energy & utilities (Oil & gas; Utilities); Government; Health; Insurance; Life sciences; Manufacturing; Retail, consumer & services; Space; Transportation & logistics. Named solutions in the same menu: CGI Credit Studio; CGI Trade360; CGI All Payments; CGI Wealth360 | CGI-IND |
| Atos | Energy and Utilities; Financial Services and Insurance; Healthcare and Life Sciences; Manufacturing; Public Sector and Defense; Retail, Transport and Logistics; Sports and Major Events; Telecom, Media and Technology | ATOS-IND |
| Sopra Steria | Aeronautics; Defence & Security; Energy & Utilities; Financial Services; Insurance & Social; Government; Retail; Telecommunication, Media & Entertainment; Transport; Space | SOPRA-IND |
| IQVIA | Organised by **customer segment and by function**, not by industry: segments (Consumer Health; Emerging Biopharma; Generics; Pharmaceutical Manufacturers; Financial Institutions; Government; Patient Associations; Payers; Providers), therapeutic areas, and solution families (Research & Development; Commercialization; Real World Evidence; Safety & Regulatory Compliance; Patient Centricity; Technologies; IQVIA AI) | IQV-SOL |
| Bertrandt | "Bertrandt Cluster Industries": Automotive Industry; Electrical Industry; Energy; Aerospace; Medical Technology; Rail; **Robotics**; Smart Industry; Space; Telecommunication | BER-IND |
| Akkodis | Automotive & Transportation; Aerospace & Defense; Energy & Clean Technology; Banking & Financial Services; Information & Communication Technology; Life Sciences & Healthcare (Med-Tech; Pharmaceuticals & BioTech; Healthcare); Manufacturing & Logistics (Electronics & Semiconductors; Industrial Manufacturing; Logistics); Public Sector. Four service lines: Talent; Consulting; Solutions; Academy | AKK-IND, AKK-LSH, AKK-MFG, AKK-ROBO |
| LTTS | Three segments. Mobility: Automotive; Aerospace; Railway; Commercial & Recreational Vehicles; Off-Highway Vehicles. Sustainability: Discrete Manufacturing & Industrial Products; Building Technology & Smart Infrastructure; Electrical Power and Controls; Industrial Machinery; Process Manufacturing; Oil & Gas; Chemicals; FMCG. Tech: Data Centers; Consumer Electronics; Media & Entertainment; NexGen Comms; Semiconductors; MedTech; Public Infrastructure & Smart Cities; Software & Platforms | LTTS-IND |
| Cyient | Aerospace and defense; Automotive and mobility; Connectivity; Energy; Healthcare and life sciences; Mining and minerals; Rail transportation; Utilities and spatial intelligence | CYI-IND |
| Expleo | Aerospace; Automotive; Banking & financial services; Defence; Energy & utilities; Insurance; Life sciences; Marine; Rail & transportation; Retail & logistics; Space | EXPLEO-IND |
| Reply | Industries index not retrieved. A practice named "Robotics & Autonomous Things" is published | REPLY-HOME, REPLY-ROBO |

### 2.2 Normalised coverage matrix

One `x` means the firm's own taxonomy in §2.1 names the industry (or a sector inside it). An empty
cell means the name was not on the pages read; it does not mean the firm has no such practice.

| Industry (normalised) | Accenture | Deloitte | EY | KPMG | BCG | Bain | Capgemini | IBM | DXC Technology | NTT DATA | Wipro | HCLTech | Cognizant | CGI | Atos | Sopra Steria | IQVIA | Bertrandt | Akkodis | L&T Technology Services | Cyient | Expleo | Reply | Firms |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|--:|
| Healthcare (providers, payers, public health) | x | x | x | x | x | x | x | x | x | x | x | x | x | x | x |  | x |  | x |  | x |  |  | 18 |
| Life sciences (pharma, biotech, medtech) | x | x | x | x | x | x | x | x | x | x | x | x | x | x | x |  | x | x | x | x | x | x |  | 21 |
| Manufacturing, industrial, robotics | x | x | x | x | x | x | x | x | x | x | x | x | x | x | x |  |  | x | x | x |  | x | x | 20 |
| Financial services / banking | x | x | x | x | x | x | x | x | x | x | x | x | x | x | x | x |  |  | x |  |  | x |  | 18 |
| Insurance | x | x | x | x | x |  | x | x | x | x | x | x | x | x | x | x |  |  |  |  |  | x |  | 16 |
| Capital markets, asset and wealth management | x | x | x | x | x |  | x | x | x |  | x | x | x | x |  |  |  |  |  |  |  |  |  | 12 |
| Payments (named as its own line) |  |  |  |  | x |  |  |  |  |  |  |  |  | x |  |  |  |  |  |  |  |  |  | 2 |
| Public sector | x | x | x | x | x | x | x | x | x | x | x | x |  | x | x | x | x |  | x | x |  |  |  | 18 |
| Defence and security | x | x | x | x | x | x | x | x | x |  | x | x | x |  | x | x |  |  | x |  | x | x |  | 17 |
| Energy, oil and gas | x | x | x | x | x | x | x | x | x | x |  | x | x | x | x | x |  | x | x | x | x | x |  | 20 |
| Utilities | x | x | x |  | x | x | x | x | x | x | x | x | x | x | x | x |  |  |  |  | x | x |  | 17 |
| Resources: mining, metals, chemicals | x | x | x | x | x | x |  | x | x | x | x | x |  |  |  |  |  |  |  | x | x |  |  | 13 |
| Retail | x | x | x | x | x | x | x | x | x | x | x | x | x | x | x | x |  |  |  |  |  | x |  | 17 |
| Consumer goods | x | x | x | x | x | x | x | x | x | x | x | x | x | x |  |  |  |  |  | x |  |  |  | 15 |
| Telecommunications | x | x | x | x | x | x | x | x | x | x | x | x | x | x | x | x |  | x |  | x | x |  |  | 19 |
| Media and entertainment | x | x | x | x | x | x | x |  | x | x |  | x | x | x | x | x |  |  |  | x |  |  |  | 15 |
| Automotive and mobility | x | x |  | x | x | x | x | x | x | x | x | x | x |  |  |  |  | x | x | x | x | x |  | 17 |
| Aerospace | x |  | x | x | x | x | x | x | x |  | x | x | x |  |  | x |  | x | x | x | x | x |  | 17 |
| Space |  |  |  | x | x |  |  | x |  |  |  |  |  | x |  | x |  | x |  |  |  | x |  | 7 |
| Transport, logistics, travel | x | x |  | x | x | x | x | x | x | x | x | x | x | x | x | x |  | x | x | x | x | x |  | 20 |
| Real estate | x | x |  |  | x |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | 3 |
| Construction and infrastructure | x | x | x | x | x | x |  |  |  |  | x |  |  |  |  |  |  |  |  | x |  |  |  | 8 |
| Education |  |  |  |  | x |  |  |  |  | x |  |  | x |  |  |  |  |  |  |  |  |  |  | 3 |
| Agriculture and food |  | x |  |  | x | x |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | 3 |
| High tech, software, semiconductors | x | x | x | x | x | x | x |  | x | x | x | x | x |  | x |  |  |  | x | x |  |  |  | 15 |

### 2.3 What the structures have in common

1. **Industry is a second axis, never the only one.** Every generalist firm publishes industries
   beside a list of services (Capgemini: "Cloud", "Customer first", "Cybersecurity", "Data and
   artificial intelligence", "Enterprise management", "Intelligent industry", "Sustainable
   business" beside fifteen industries — CAPE-BRAND; CGI: six service types beside eleven
   industries — CGI-IND). The industry page then re-uses the firm's horizontal services with
   industry content ("How to reinvent health" on ACN-HEALTH lists digital core, clinician
   experience, operations and data — the same service lines the firm sells everywhere).
2. **Regulated product engineering is where a separate organisation appears.** Capgemini
   Engineering is a brand of its own (CAPE-BRAND); Wipro and HCLTech publish "Engineering" as a
   service line beside the industries (WIP-ENG, HCL-HOME); Bertrandt, LTTS, Cyient, Expleo and
   Akkodis are engineering-services firms whose whole taxonomy is industries of physical products
   (BER-IND, LTTS-IND, CYI-IND, EXPLEO-IND, AKK-IND).
3. **Life sciences has a specialist whose structure is functional.** IQVIA is organised by
   R&D, real-world evidence, commercialisation, and safety/regulatory/quality compliance
   (IQV-SOL, IQV-COMP), which are the regulated functions of a pharmaceutical company.
4. **The named standards appear on the engineering firms' pages, not on the generalists'.**
   Counting occurrences in the retrieved page text (command in §12): ISO 13485, ISO 14971, IEC 62304,
   IEC 60601, IEC 62366, EU MDR, IVDR and 21 CFR Part 820 occur on LTTS-MED and BER-MED; GxP, CSV
   and CSA on IQV-QUAL; eCTD on IQV-REG and DXC-LS; IATF 16949 on AKK-MFG; ASPICE on ELXSI-HOME;
   ISA-95 on CGI-LS; HIPAA on IBM-HC, NTT-HC, AKK-LSH and HCL-LSH; FHIR on CTS-HC. The strategy
   firms' and Big Four pages read name none of these. For road vehicles, DXC's
   automotive page asks "How do we ensure compliance with ASPICE, ISO 26262 and ISO/SAE 21434?" and
   names SOTIF (DXC-AUTO), and LTTS names AUTOSAR and a "functional safety framework" (LTTS-AUTO).
   **No retrieved firm page names IEC 61508, ISO 10218, ISO 13849, IEC 62061, IEC 62443, DO-178 or
   the EN 5012x rail family** (scan over every firm page retrieved, link text included; §12).
5. **Robotics is published as a practice by few firms.** Bertrandt lists Robotics as an industry
   cluster with a four-step approach (BER-ROBO); Reply publishes "Robotics & Autonomous Things"
   (REPLY-ROBO); Accenture lists "Advanced automation & robotics" under digital engineering and
   manufacturing (ACN-IX); HCLTech publishes "Physical AI and AIoT" and names "Autonomous mobility
   and robotics" (HCL-PHYS, HCL-ENG); Wipro Engineering publishes articles on autonomous robotics
   and a line "Deploy AI for drones, robots, inspection, asset management and operations"
   (WIP-ENG); LTTS names robotics among its Industry 4.0 expertise (LTTS-I40); Akkodis lists
   "Robotics & Automation" (AKK-MFG). BCG has a sector named "Machinery and Industrial Automation"
   (BCG-IND).

## 3. Inventory of industry offerings

One row per distinct offering, normalised across firms. "Firms" lists only firms whose page was
read and names the offering; the source ids follow. Verdicts (§5 explains each class):
**EXISTS** (an asset in `plugins/` covers the work at generic level), **PLANNED** (a roadmap
milestone covers it), **GAP** (new requirement in §7–§8), **OUT OF REACH** (a coding agent cannot
do it; the reason is in the row). *(norm.)* marks a cell that is the analyst's normalisation.

### 3.1 Healthcare — providers, payers, public health

| Id | Offering | What the client receives | Who does it | Firms and sources | Verdict | Anchor or reason |
|---|---|---|---|---|---|---|
| HC-01 | Care-delivery and clinician-experience transformation for providers | operating-model and workflow redesign, workforce programme *(norm.)* | health strategy consultants, clinical change leads *(norm.)* | Accenture (ACN-HEALTH "Equip clinicians to deliver better experiences"), EY (EY-HEALTH), KPMG (KPMG-HC), IBM ("Smarter, connected hospitals", IBM-HC), Atos (ATOS-HLS), Bain (BAIN-HC) | OUT OF REACH | organisational change inside a care provider; there is no repository artefact to check |
| HC-02 | Patient-record and health-data exchange platforms | integrated or exchanged electronic health records, shared medical record integration | health-IT architects, interoperability engineers *(norm.)* | Accenture ("secure, reliable, accessible records", ACN-HEALTH), DXC ("Patient Data Exchange", DXC-HC), Atos (shared medical record integration, ATOS-HLS) | GAP | REQ-CONS-IND-031, -033 (health-data interoperability checks in the healthcare pack) |
| HC-03 | Payer core administration, claims and government-programme operations | core administration platform, claims processing, credentialing, programme compliance operations | payer platform engineers, operations staff *(norm.)* | Accenture (Health Payers, ACN-HEALTH), Cognizant (payer solutions, TriZetto Unify, CTS-HC), DXC ("Modernized Core Administration System", DXC-HC), Wipro (claims processing, Provider Credentialing, Medicaid offerings, WIP-HC) | OUT OF REACH | proprietary payer platforms and outsourced operations run under national programme rules |
| HC-04 | Payer–provider interoperability interfaces, electronic prior authorisation | API-based exchange between payer and provider workflows | integration engineers *(norm.)* | Cognizant ("Electronic Prior Authorization is the first solution to go live", CTS-HC) | GAP | REQ-CONS-IND-033 (interface conformance evidence against the exchange standard the project declares) |
| HC-05 | Clinical-coding automation | machine-learning assisted medical coding | data scientists, coding specialists *(norm.)* | DXC ("Medical Coding ML", DXC-HC) | GAP | REQ-CONS-IND-032 (terminology and code-system provenance checks); model evaluation itself EXISTS (`plugins/emberdoor-data/agents/model-evaluator.md`) |
| HC-06 | Health data, analytics and AI | data platforms, analytics, AI use cases | data engineers, data scientists, AI governance leads *(norm.)* | EY ("Unlocking insights with secure data and responsible AI", EY-HEALTH), KPMG ("Intelligent healthcare", KPMG-HC), IBM (IBM-HC), CGI (CGI-HEALTH), Accenture (ACN-HEALTH) | EXISTS | generic level: `plugins/emberdoor-data/agents/model-evaluator.md`, `plugins/emberdoor-legal/agents/ai-governance-analyst.md`, `plugins/emberdoor-legal/agents/privacy-engineer.md`. Health-specific limits are HC-07 |
| HC-07 | Health-data protection and security compliance | compliant platforms and controls for health information | security and privacy engineers, compliance officers *(norm.)* | IBM (names HIPAA, IBM-HC), NTT DATA (names HIPAA, NTT-HC), DXC ("Security and compliance", DXC-HC), Akkodis (names HIPAA, AKK-LSH), HCLTech (names HIPAA, HCL-LSH) | EXISTS | `eu-gdpr-9-special-category`, `eu-gdpr-35-dpia` (`plugins/emberdoor-legal/packs/eu.json`), `na-hipaa-security-rule`, `na-hipaa-privacy-baa`, `na-hipaa-breach-notification`, `na-state-health-data` (`north-america.json`), each keyed on `data.health` (§5.2); depth is REQ-CONS-IND-030 |
| HC-08 | Public-health and health-and-human-services programmes | programme delivery for national, state and local bodies | public-sector programme teams *(norm.)* | Accenture (Public Health, ACN-HEALTH), Deloitte (Health & Human Services, DEL-IND), Capgemini (Health and social care, CAP-HC, CAP-PUB) | OUT OF REACH | public programme delivery under procurement and statutory duties |
| HC-09 | Provider finance, ERP and operational savings | cash-saving programmes, ERP transformation | finance consultants, ERP teams *(norm.)* | KPMG ("Delivering Rapid Cash Savings", ERP transformation case, KPMG-HC), EY ("Achieving financial sustainability under rising pressures", EY-HEALTH) | OUT OF REACH | hospital finance and vendor ERP programmes |
| HC-10 | Healthcare platform, cloud and infrastructure services | hosted platforms, cloud migration, managed services | cloud architects, platform engineers *(norm.)* | IBM ("Healthcare platform services", IBM-HC), DXC ("Healthcare in the cloud", DXC-HC), Capgemini (public-cloud case, CAP-HC) | EXISTS | generic level: `plugins/emberdoor-ops/agents/cloud-architect.md`, `plugins/emberdoor-ops/skills/provision-environment` |
| HC-11 | Digital patient engagement and digital-health applications | patient apps, connected-health platforms, engagement programmes | product teams, UX, mobile engineers *(norm.)* | NTT DATA ("Digital Patient Engagement", NTT-LS), Cognizant ("Digital health", CTS-LS), LTTS ("Digital Health", LTTS-MED), Capgemini (connected health research, CAP-HC) | GAP | REQ-CONS-IND-034 (intended-purpose record and device-qualification question before a health app ships) |

### 3.2 Life sciences — pharma, biotech, medical devices, regulatory and clinical affairs

| Id | Offering | What the client receives | Who does it | Firms and sources | Verdict | Anchor or reason |
|---|---|---|---|---|---|---|
| LS-01 | Research, discovery and preclinical informatics | discovery informatics, lab automation, portfolio and target work | scientists, informatics engineers *(norm.)* | Accenture ("Advance R&D with intelligent technology and scientific innovation", ACN-LS), Cognizant ("Discovery and preclinical", CTS-LS), NTT DATA ("Discovery and Preclinical Studies", NTT-LS), Capgemini ("Intelligent research and development", CAP-LS) | OUT OF REACH | laboratory operations and proprietary scientific data; the software parts use existing dev and data assets |
| LS-02 | Clinical development and trial operations | trial start-up, recruitment, execution, clinical data management, site and patient technology | clinical operations, data managers, biostatisticians *(norm.)* | IQVIA (Predictive Clinical Development; Data Management; Laboratories; site and patient suites, IQV-RD, IQV-SOL), Cognizant (Clinical Systems Connector, CTS-LS), DXC (ClinicalWorks, DXC-LS), NTT DATA ("Clinical Drug Development", NTT-LS), Capgemini ("Connecting patients, sites, and data", CAP-LS) | OUT OF REACH | conducting a trial is a sponsor and investigator duty with real patients |
| LS-03 | Regulatory affairs and submissions | regulatory strategy, labelling, publishing, submission processes, regulatory information management, regulatory intelligence | regulatory affairs specialists, publishers *(norm.)* | IQVIA ("regulatory strategy, labeling, publishing, and intelligence solutions … from early drug development through submissions and post-registration", SmartSolve RIM, IQV-REG), DXC ("Regulatory Submission Services", readiness for eCTD 4.0, FirstPoint RIM.AI, DXC-LS), HCLTech (Intelligent Regulatory Platform case, HCL-LSH), Cyient ("Quality and regulatory affairs", CYI-HLS), LTTS ("Quality & Regulatory Assurance (QARA)", LTTS-MED), Bertrandt ("Quality Management & Regulatory Affairs", BER-MED) | GAP | REQ-CONS-IND-040 (evidence index for a submission file; Emberdoor never authors or files a submission) |
| LS-04 | Quality compliance and quality management systems | eQMS deployment, quality process improvement, audit readiness, establishment of a QMS | quality managers, QA engineers *(norm.)* | IQVIA (SmartSolve eQMS, "Quality Process Improvement", IQV-QUAL), Cyient ("integrated QMS … automated compliance checks", CYI-HLS), NTT DATA ("Quality and Regulatory Assurance", NTT-LS), Bertrandt ("ISO 13485-certified development service provider", BER-MED) | PLANNED | M72 (integrated management system core) supplies the shared management-system records; the medical-device QMS delta is REQ-CONS-IND-041 |
| LS-05 | Computer system validation and computer software assurance | validation approach, validation evidence, system design and implementation, training | validation engineers, QA *(norm.)* | IQVIA ("Computer System Validation (CSV) and Computer Software Assurance (CSA)", IQV-QUAL), Expleo ("regulatory compliance, quality, engineering, software quality", EXPLEO-LS), Wipro (article on GxP impact in ticket prioritisation, WIP-LS) | GAP | REQ-CONS-IND-042 (validation evidence pack for a computerised system the project declares GxP-relevant) |
| LS-06 | Drug safety and pharmacovigilance | case processing, safety operations, vigilance platform | safety physicians, case processors *(norm.)* | IQVIA ("DRUG SAFETY AND PHARMACOVIGILANCE", Vigilance Platform, IQV-COMP), DXC (DXC-LS), Akkodis (AKK-LSH), HCLTech (HCL-LSH), Wipro (WIP-LS) | OUT OF REACH | a marketing-authorisation holder's legal duty, exercised on real patient reports |
| LS-07 | Real-world evidence and health-data assets | study design, evidence generation, access to data networks | epidemiologists, data scientists *(norm.)* | IQVIA ("RWE that answers crucial clinical, regulatory and commercial questions", IQV-RWE) | OUT OF REACH | rests on proprietary data networks and scientific study conduct |
| LS-08 | Commercial, HCP engagement and market access | launch strategy, pricing and market access, HCP engagement, commercial compliance | commercial consultants, medical affairs *(norm.)* | Accenture ("Modernize your commercial model", ACN-LS), Capgemini ("Healthcare professional (HCP) engagement", CAP-LS), IQVIA (Commercialization family, Commercial Compliance, IQV-SOL), DXC ("Commercial Operations Optimization", DXC-LS) | PLANNED | M24 (sales), M25 (marketing) at generic level. Promotion rules for medicines are not in any pack: Q6 |
| LS-09 | Pharmaceutical manufacturing and supply chain | manufacturing systems, digitised manufacturing methods, supply-chain redesign | manufacturing engineers, MES teams *(norm.)* | Accenture ("Upgrade your supply chain", ACN-LS), EY ("Configure adaptive manufacturing and supply chains", EY-LS), NTT DATA ("Manufacturing for Life Sciences", NTT-LS), Cognizant (names MES and GMP, CTS-LS), Atos (CPI pharmaceutical manufacturing case, ATOS-HLS), Expleo (EXPLEO-LS) | OUT OF REACH | physical production under manufacturing-practice rules; software parts fall under MR rows |
| LS-10 | Medical-device hardware and mechanical development | electronics, sensors, firmware integration, mechanical design, prototypes, production lines | hardware, mechanical and manufacturing engineers *(norm.)* | Bertrandt (Hardware Development; Mechanical Design; Manufacturing Technology & Production Lines, BER-MED), LTTS ("Device and Sustenance Engineering", "Digital Manufacturing", LTTS-MED), Wipro ("software, mechanical and electronic engineering to design, develop and validate … connected products", WIP-MD), Akkodis (Med-Tech, AKK-LSH) | OUT OF REACH | physical design, prototyping and production |
| LS-11 | Medical-device and health software engineering | device software and apps developed under a quality system, with lifecycle records | software engineers, software quality engineers *(norm.)* | Bertrandt ("Software & Apps", "Development in accordance with ISO 13485", BER-MED; names IEC 62304), LTTS (names IEC 62304, SaMD, LTTS-MED), Cyient (platform engineering, CyBUILD.AI, CYI-HLS), HCLTech (MedTech, HCL-ENG, HCL-LSH), Capgemini ("Building the future of connected MedTech", CAP-LS) | GAP | REQ-CONS-IND-035 to -039 (software lifecycle evidence in the healthcare pack) |
| LS-12 | Verification, validation and laboratory testing | system testing, endurance and software testing, accredited physical testing, DQ/IQ/OQ/PQ qualification, test-method validation | test engineers, laboratory staff *(norm.)* | Bertrandt ("System Testing", "Testing & Analysis (V&V)", "Accredited Testing Laboratory", "Qualification of devices and systems in accordance with DQ, IQ, OQ, and PQ", BER-MED), Cyient (CyFAST automated testing framework, CYI-HLS) | OUT OF REACH | accredited physical testing. The software verification records are LS-11 |
| LS-13 | Risk management, audits and gap analyses for devices | risk analyses, audits, gap analyses | risk managers, auditors *(norm.)* | Bertrandt ("Conducting risk analyses in accordance with ISO 14971, as well as audits and GAP analyses", BER-MED), LTTS (names ISO 14971, LTTS-MED) | GAP | REQ-CONS-IND-036 (hazard-to-control-to-verification trace check; the hazards and their acceptability are a named human's) |
| LS-14 | Technical documentation and design-history traceability | technical documentation for the regulation, traceable design history file | technical writers, systems engineers *(norm.)* | Bertrandt ("Technical documentation in accordance with MDR and ISO 13485"; "Preparation and adaptation of technical documentation in accordance with EU regulations and the MDR", BER-MED), Cyient ("Integrated ALM-PLM for traceable DHF", CYI-HLS) | GAP | REQ-CONS-IND-037 (requirement → design → test → release trace as a check) |
| LS-15 | Clinical evaluation support | clinical evaluation report process support, literature reporting | clinical and medical writers *(norm.)* | LTTS ("Solution optimizes the Clinical Evaluation Report (CER) process by automating literature reporting", LTTS-MED) | OUT OF REACH | clinical judgement. Emberdoor may list the documents a named evaluator supplied (REQ-CONS-IND-040) |
| LS-16 | AI-enabled diagnostics and software as a medical device | AI imaging and diagnostic products, decision-support platforms | ML engineers, clinical specialists *(norm.)* | LTTS (Chest-rAi; Software Defined Endoscopy; names SaMD, LTTS-MED), Cyient (MediQWorks.AI; "AI pathology for faster detection", CYI-HLS), HCLTech ("The new MedTech imperative: From insights to autonomy", HCL-ENG) | GAP | REQ-CONS-IND-038 (change record and evaluation evidence for a learning component); clinical performance stays OUT OF REACH (§9) |
| LS-17 | Device cybersecurity and post-market digital enablement | security activities in the product lifecycle, post-market monitoring tooling | product security engineers *(norm.)* | LTTS ("Post-market Digital Enablement", "How do I future-proof quality and compliance for FDA QMSR and EU MDR?", LTTS-MED), Wipro ("Remote Healthcare Device Monitoring and Analytics", WIP-MD) | GAP | REQ-CONS-IND-039; generic review EXISTS (`plugins/emberdoor-dev/skills/threat-model`, `plugins/emberdoor-dev/agents/supply-chain-guardian.md`) |

### 3.3 Robotics, industrial automation and manufacturing

| Id | Offering | What the client receives | Who does it | Firms and sources | Verdict | Anchor or reason |
|---|---|---|---|---|---|---|
| MR-01 | Smart-factory and Industry 4.0 programmes | roadmap, plant digitalisation programme, operating model | manufacturing consultants, OT and IT architects *(norm.)* | Accenture (ACN-IX, ACN-INDEQ "Drive hyper-automation"), Capgemini ("Intelligent industry", CAP-II, CAP-MFG), DXC ("Smart Manufacturing", "Manufacturing Operations Consulting", DXC-MFG), LTTS (LTTS-I40), Atos ("Smart factory", ATOS-MFG), HCLTech ("Embrace Industry 4.0", HCL-MFG), KPMG ("Intelligent manufacturing", KPMG-IM), Expleo (EXPLEO-IND), Bertrandt (Smart Industry: Retrofit; Digital Solutions; Smart Apps, BER-SMART) | OUT OF REACH | a plant programme; no hook can observe or gate a shop floor |
| MR-02 | Manufacturing execution and operations systems | MES/MOM rollout and integration | MES consultants, integration engineers *(norm.)* | LTTS (names MES/MOM, LTTS-I40), DXC (names MES, DXC-MFG), HCLTech (HCL-MFG), Atos (ATOS-MFG), CGI (CGI-MFG; ISA-95 named on CGI-LS), Akkodis (AKK-MFG) | OUT OF REACH | vendor product rollout on site. Integration contract design EXISTS (`plugins/emberdoor-dev/agents/integration-architect.md`) |
| MR-03 | Product lifecycle management and digital continuity | PLM rollout, ALM–PLM integration, digital thread | PLM consultants *(norm.)* | Capgemini Engineering ("Product lifecycle management", CAPE-BRAND), HCLTech ("Digital Continuity and Manufacturing", "Lifecycle Management Services", HCL-HOME, HCL-MFG), DXC (DXC-MFG), Atos (ATOS-MFG), Cyient (CYI-HLS), Sopra Steria (SOPRA-IND page text), Akkodis (AKK-MFG) | OUT OF REACH | vendor PLM programmes. The traceability idea is reused in REQ-CONS-IND-037 and -053 |
| MR-04 | Digital twin and simulation | virtual validation of a use case, simulation models, twin platforms | simulation engineers *(norm.)* | Bertrandt ("Use cases are virtually validated using simulation and digital twin technology", BER-ROBO), HCLTech (SmarTwin, HCL-PHYS), Reply ("Scaling Otto Group's logistics with a digital twin"; NVIDIA Physical AI Specialization news, REPLY-ROBO, REPLY-HOME), LTTS (LTwin, LTTS-IND), Atos, Cyient, Akkodis, Expleo (page text) | GAP | REQ-CONS-IND-052 (simulation-before-hardware evidence gate) |
| MR-05 | Robotics use-case assessment and proof of concept | use-case shortlist, potential assessment, digital PoC, physical PoC, rollout plan, KPI-based results | robotics consultants, process analysts | Bertrandt — the only page read that publishes its **steps**: "1. Robotics Assessment", "2. Digital Robotics PoC", "3. Physical Robotics PoC", "4. Rollout & Scaling" (BER-ROBO); Accenture ("Advanced automation & robotics", ACN-IX) | GAP | REQ-CONS-IND-050 (`assess-robot-use-case` skill and its artifact) |
| MR-06 | Robot software engineering | perception, path planning and motion prediction, fleet management, edge software, mission configuration, integration | robotics software engineers, ML engineers *(norm.)* | Reply ("Cloud robotics", "fleet management for the Internet of Robotic Things", "Computer vision and deep learning … path planning and motion prediction", names ROS 2, REPLY-ROBO), HCLTech ("Autonomous mobility and robotics", HCL-ENG; Physical AI Solution Stack, HCL-PHYS), Wipro ("Deploy AI for drones, robots, inspection, asset management and operations", WIP-ENG) | GAP | REQ-CONS-IND-051, -053, -054 (robotics pack); the pack-as-data mechanism for stacks is PLANNED (M104) |
| MR-07 | Embedded systems and firmware engineering | embedded software, firmware integration and maintenance, electronics | embedded engineers *(norm.)* | Capgemini Engineering ("Embedded systems engineering", CAPE-BRAND), Bertrandt ("Integration and customization of firmware", BER-MED), Wipro (WIP-ENG), HCLTech ("From silicon to software to the shop floor", HCL-ENG), LTTS (LTTS-IND), Tata Elxsi (ELXSI-HOME headlines) | GAP | REQ-CONS-IND-055 (embedded profile of the robotics pack). No embedded stack appears among the Phase 4 stack milestones M45–M53 |
| MR-08 | Regulatory-compliance and product-safety engineering for machinery and plants | compliance engineering, worker-safety solutions | compliance and safety engineers *(norm.)* | LTTS ("Regulatory Compliance Engineering"; "AI-powered Worker Safety"; SafeX, LTTS-IND) | GAP | REQ-CONS-IND-056 (machinery-safety evidence index); no retrieved firm page names a machinery functional-safety standard (§2.3 item 4) |
| MR-09 | Industrial IoT, asset health and predictive maintenance | connected-asset platforms, condition models | IoT and data engineers *(norm.)* | LTTS (Asset Health Framework; Asset Reliability Center, LTTS-IND), Wipro (Industrial Asset AI, WIP-ENG), Cognizant ("How industrial IoT is transforming manufacturing", CTS-MFG), Atos ("Connected products and services", ATOS-MFG), Reply ("Predictive Maintenance with SPOT", REPLY-ROBO) | EXISTS | generic level: `plugins/emberdoor-data/agents/ml-engineer.md`, `plugins/emberdoor-data/agents/mlops-engineer.md`, `plugins/emberdoor-quality/agents/observability-engineer.md` |
| MR-10 | Automated visual inspection and quality AI | inspection models, quality analytics | ML engineers *(norm.)* | HCLTech (VisionX; Kinetic AI.Inspect; Kinetic AI.QA, HCL-PHYS), Reply ("Automated Visual Inspection", REPLY-ROBO), LTTS ("Predictive Quality", LTTS-MED) | EXISTS | generic level: `plugins/emberdoor-data/skills/evaluate-model`, `plugins/emberdoor-data/agents/model-evaluator.md` |
| MR-11 | Industrial and operational-technology cybersecurity | security for plants and connected machines | OT security engineers *(norm.)* | Atos ("End-to-end Cyber Security for Manufacturing", ATOS-MFG), Reply ("Physical AI Cybersecurity", REPLY-ROBO), LTTS (Connected Security; CySAF, LTTS-IND), DXC ("Who do you trust? In manufacturing, the answer is no one", DXC-MFG) | GAP | REQ-CONS-IND-057. ROADMAP §9 lists "industrial control security" as not now: Q2 |
| MR-12 | Manufacturing ERP and business-IT modernisation | ERP consolidation and migration | ERP teams *(norm.)* | DXC ("Business IT & Modernization"; ERP cases, DXC-MFG), EY (finance transformation, EY-IP), Wipro (WIP-MFG cases) | OUT OF REACH | vendor ERP programmes |
| MR-13 | Supply-chain network redesign | supply-chain strategy and operations | supply-chain consultants *(norm.)* | Accenture ("Supply Chain", ACN-IX), Atos ("Intelligent supply chain", ATOS-MFG), HCLTech (Supply Chain, HCL-HOME) | OUT OF REACH | organisational and physical network change |
| MR-14 | Connected products, servitisation and after-sales | "as-a-service" models, connected-product platforms, aftermarket platforms | product and platform teams *(norm.)* | Accenture ("Turn connected products into 'as-a-service' models", ACN-INDEQ), Capgemini (servitisation, CAP-II), Atos (ATOS-MFG), HCLTech (Aftermarket Cloud, HCL-HOME) | EXISTS | the software is ordinary platform engineering: `plugins/emberdoor-dev/agents/solution-architect.md`, `plugins/emberdoor-dev/agents/integration-architect.md`. The business model is other slices' work |
| MR-15 | Plant engineering and capital-project services | plant design, CAPEX project services, plant sustenance | plant engineers *(norm.)* | LTTS (Plant Engineering; CAPEX Project E/EPCM Services; Plant Sustenance & Management; PSM, LTTS-IND), Accenture (capital projects, ACN-IX) | OUT OF REACH | physical plant engineering |
| MR-16 | Semiconductor and silicon engineering | chip design services | silicon engineers *(norm.)* | Wipro (Turnkey Silicon Solution, WIP-ENG), HCLTech ("The strategic shift towards custom silicon", HCL-ENG), LTTS (Semiconductors, LTTS-IND) | OUT OF REACH | chip design tool chains and fabrication |
| MR-17 | Drones and autonomous inspection | autonomous inspection missions, drone logistics | robotics and aviation engineers *(norm.)* | Reply ("Autonomous industrial inspections", "Automated 24/7 inspection of a solar park", "LEA Reply Drone", REPLY-ROBO), Wipro (drones, WIP-ENG) | GAP | REQ-CONS-IND-058 (aerial profile: the airspace rule is a link to law, never a check) |
| MR-18 | Physical robot validation environments, humanoids | validation under real-world conditions in a robotics facility | robotics lab staff | Bertrandt ("Validation under real-world conditions in cooperation with the NEURA Gym", BER-ROBO), Reply (humanoid robots, REPLY-ROBO) | OUT OF REACH | a physical facility and physical robots |

### 3.4 Financial services — banking, insurance, capital markets, payments

| Id | Offering | What the client receives | Who does it | Firms and sources | Verdict | Anchor or reason |
|---|---|---|---|---|---|---|
| FS-01 | Core banking modernisation | core platform modernisation, mainframe modernisation | banking architects *(norm.)* | DXC ("Core banking modernization", "Hogan services", DXC-BANK), Capgemini ("Composable approach unlocks scalable mainframe modernization", CAP-BANK), CGI (CGI-BANK) | OUT OF REACH | a bank's core platform under prudential supervision |
| FS-02 | Payments | payments platforms and strategy | payments specialists *(norm.)* | BCG ("Payments and Transaction Banking", BCG-IND), CGI (CGI All Payments, CGI-IND), Capgemini (World Payments Report, CAP-BANK) | PLANNED | M57 carries the PCI DSS pack; the payments outline pack is REQ-CONS-IND-061 |
| FS-03 | Open-banking interfaces | open-banking solutions | API engineers *(norm.)* | DXC ("Open banking solutions", DXC-BANK) | GAP | REQ-CONS-IND-061 (financial-services outline pack) |
| FS-04 | Capital-markets trading and post-trade, distributed ledger | trading transformation, market infrastructure | capital-markets consultants *(norm.)* | Accenture ("Transform Trading", "Use distributed ledger technologies to transform infrastructures", ACN-CAPM), DXC (Capital Markets; Corporate Treasury, DXC-IND) | OUT OF REACH | licensed market participants and infrastructures |
| FS-05 | Wealth and asset-management technology | wealth platforms | wealth-tech teams *(norm.)* | DXC ("Wealth management technology", DXC-BANK), CGI (CGI Wealth360, CGI-IND), EY (Wealth & Asset Management, EY-IND) | OUT OF REACH | regulated investment services; any output would touch financial advice |
| FS-06 | Insurance core platforms, underwriting and claims | policy administration modernisation, underwriting AI, claims | insurance platform teams, actuaries *(norm.)* | Accenture ("AI is the transformative technology for underwriting", ACN-INS), DXC (DXC Assure, London Market, DXC-INS), Capgemini (Insurance, CAP-IND) | OUT OF REACH | licensed insurers' platforms and actuarial judgement |
| FS-07 | Credit and trade-finance platforms | lending and trade platforms | banking product teams *(norm.)* | CGI (CGI Credit Studio; CGI Trade360, CGI-IND) | OUT OF REACH | proprietary bank platforms |
| FS-08 | Risk, regulation and operational resilience | compliance and resilience programmes | risk and compliance consultants *(norm.)* | Capgemini ("Digital sovereignty enables organizations to protect data, ensure compliance", CAP-BANK), Deloitte (Financial Services group, DEL-IND), EY (EY-IND) | EXISTS | `eu-dora-ict-risk`, `eu-dora-third-party`, `eu-dora-resilience-testing` (`plugins/emberdoor-legal/packs/eu.json`, keyed on `sector.finance`, `sector.insurance`, `org.financial-entity`) and `na-glba-safeguards` (`north-america.json`); re-read PLANNED in M62 |
| FS-09 | Sustainable finance | sustainability services for financial institutions | ESG specialists *(norm.)* | EY ("Sustainable finance", EY-IND) | PLANNED | M61 (ESG and integrity) |
| FS-10 | Fintech and insurtech builds | new digital financial products | product engineering teams *(norm.)* | BCG (Fintech; Insurtech, BCG-IND), HCLTech (Fintech, HCL-HOME) | GAP | REQ-CONS-IND-061; the licensing question is §9 |

### 3.5 Public sector and defence

| Id | Offering | What the client receives | Who does it | Firms and sources | Verdict | Anchor or reason |
|---|---|---|---|---|---|---|
| PS-01 | Digital government services and platforms | citizen services, government platforms | public-sector delivery teams *(norm.)* | Capgemini ("Public administration", eGovernment Benchmark, CAP-PUB), DXC ("Government-as-a-Platform", "Agentic Government Transformation", DXC-PUB), CGI (CGI-GOV), BCG (Digital Government, BCG-IND), EY (EY-IND) | GAP | REQ-CONS-IND-062 (public-sector outline pack); accessibility EXISTS (`plugins/emberdoor-dev/skills/audit-accessibility`, `plugins/emberdoor-legal/skills/accessibility-statement`) |
| PS-02 | Tax, customs and welfare systems | administration systems | public-sector SI teams *(norm.)* | Capgemini ("Tax and customs", "Welfare", CAP-PUB) | OUT OF REACH | statutory systems of an authority |
| PS-03 | Defence and intelligence | defence systems and services | cleared staff | IBM (Defense, IBM-IND), Capgemini (Defense, CAP-PUB), Deloitte (Defense, Security & Justice, DEL-IND), Sopra Steria (Defence & Security, SOPRA-IND), Atos (Public Sector and Defense, ATOS-IND) | OUT OF REACH | personnel clearance and export-control regimes; also outside Emberdoor's mission (personal projects) |
| PS-04 | Sovereign cloud and sovereign AI | sovereign platforms | cloud and security architects *(norm.)* | DXC ("Secure Sovereign AI", DXC-PUB), Capgemini ("Digital sovereignty in the public sector", CAP-PUB) | GAP | REQ-CONS-IND-062 (data-location facts in the public-sector outline pack) |
| PS-05 | Public security, safety and justice | security and justice systems | public-sector SI teams *(norm.)* | Capgemini ("Public security and safety", CAP-PUB), Deloitte (DEL-IND) | OUT OF REACH | law-enforcement systems |
| PS-06 | Space | mission-critical ground and data systems | space engineers *(norm.)* | CGI ("Providing secure mission-critical solutions", CGI-SPACE), IBM (Space, IBM-IND), KPMG (Space Capabilities, KPMG-IM), Sopra Steria (SOPRA-IND), Bertrandt (Space, BER-IND), Expleo (Space, EXPLEO-IND) | OUT OF REACH | mission systems under agency standards; listed in the aerospace outline (§8.3) |

### 3.6 Energy, utilities and resources

| Id | Offering | What the client receives | Who does it | Firms and sources | Verdict | Anchor or reason |
|---|---|---|---|---|---|---|
| EU-01 | Grid and utility operations | smart-grid programmes, grid data platforms, operations transformation | utility engineers, OT architects *(norm.)* | Capgemini ("Smart grid – technologies for the future", CAP-EU), CGI (CGI OpenGrid360, CGI-UTIL), Accenture ("Transform end-to-end utility operations with agentic industrial AI", ACN-UTIL) | OUT OF REACH | operation of critical infrastructure |
| EU-02 | Utility customer and billing platforms | customer platforms | utility IT teams *(norm.)* | Capgemini (customer cases, CAP-EU), Accenture ("Reinvent customer and enterprise value", ACN-UTIL) | OUT OF REACH | utility billing systems under sector regulation; the generic software uses dev assets |
| EU-03 | Energy transition and decarbonisation | decarbonisation programmes, carbon data | sustainability consultants *(norm.)* | Accenture ("delivering tangible decarbonization outcomes", ACN-ENERGY), BCG (Energy Transition, BCG-IND), EY (Global renewables, EY-IND) | PLANNED | M61 (ESG and integrity). ROADMAP §9 records energy-management checks as not repository-observable |
| EU-04 | Security of energy assets | protection of digital core and physical assets | OT security engineers *(norm.)* | Accenture ("Secure the digital core and protect your physical assets", ACN-ENERGY) | GAP | REQ-CONS-IND-057 and the energy outline pack REQ-CONS-IND-063 |
| EU-05 | Oil and gas, mining and resources operations | operations digitalisation | domain engineers *(norm.)* | DXC (Oil & Gas; Mining, DXC-IND), Cyient (Energy; Mining and minerals, CYI-IND), LTTS (Oil & Gas, LTTS-IND), Bain (Oil & Gas; Mining; Metals, BAIN-IND) | OUT OF REACH | physical operations |
| EU-06 | Capital projects | project execution | project engineers *(norm.)* | Accenture ("The capital projects execution gap", ACN-IX; "Improve project performance", ACN-UTIL), LTTS (CAPEX services, LTTS-IND) | OUT OF REACH | physical construction programmes |

### 3.7 Retail and consumer goods

| Id | Offering | What the client receives | Who does it | Firms and sources | Verdict | Anchor or reason |
|---|---|---|---|---|---|---|
| RC-01 | Commerce and omnichannel platforms | commerce platforms joining digital and physical retail | commerce engineers *(norm.)* | Accenture ("Bridge digital and physical retail", ACN-RETAIL; commerce strategy, ACN-CGS) | EXISTS | generic level: `plugins/emberdoor-dev` application agents; payments via M57 |
| RC-02 | Loyalty, personalisation and marketing | loyalty and pricing programmes, consumer data | marketing technologists *(norm.)* | Reply (Sainsbury's loyalty case, REPLY-HOME), Accenture ("The future of CPG is in data", ACN-CGS) | PLANNED | M25 (marketing) |
| RC-03 | Store operations and frontline workforce | frontline tools, operations redesign | retail operations consultants *(norm.)* | Accenture ("Empower your frontline workforce", ACN-RETAIL) | OUT OF REACH | store operations |
| RC-04 | Fulfilment and warehouse automation | robot-assisted fulfilment, micro-fulfilment | logistics engineers *(norm.)* | Reply ("Robot-assisted fulfillment", LEA Reply, REPLY-HOME, REPLY-ROBO) | OUT OF REACH | physical warehouses; robot software is MR-06 |
| RC-05 | Product traceability and product passports | traceability platforms | supply-chain data engineers *(norm.)* | Capgemini ("Product Traceability for Automotive … European product passport regulations applying to batteries", CAP-AUTO) | GAP | REQ-CONS-IND-064 (retail and consumer outline pack: product-identifier and traceability data checks) |
| RC-06 | Sustainable products and operations | net-zero programmes | sustainability consultants *(norm.)* | Accenture ("Prioritize net-zero", ACN-CGS) | PLANNED | M61 |

### 3.8 Telecommunications

| Id | Offering | What the client receives | Who does it | Firms and sources | Verdict | Anchor or reason |
|---|---|---|---|---|---|---|
| TE-01 | Network transformation and autonomous networks | network programmes, self-healing network operations | network engineers *(norm.)* | Capgemini ("Network transformation", CAP-TEL), Wipro (Telco Autonomous Network Operations, WIP-ENG), Accenture ("Drive growth with your network transformation", ACN-CM) | OUT OF REACH | operator networks |
| TE-02 | Customer, service and business-support systems | customer experience and service platforms | telecom IT teams *(norm.)* | Accenture ("Engage customers with service and experience", ACN-CM), Capgemini ("Intelligent telecoms", CAP-TEL) | OUT OF REACH | operator platforms |
| TE-03 | Network-equipment and connectivity engineering | product engineering for equipment providers | telecom R&D engineers *(norm.)* | Capgemini ("Network equipment provider (NEP) services", CAP-TEL; "Network engineering and product sustenance", CAPE-BRAND), LTTS (NexGen Comms, LTTS-IND), Cyient (Connectivity, CYI-IND) | OUT OF REACH | equipment R&D with conformance laboratories |
| TE-04 | Telecom risk and regulation | regulatory programmes | compliance consultants *(norm.)* | Capgemini ("Risk and regulation", CAP-TEL) | GAP | REQ-CONS-IND-065 (telecom outline pack); the NIS2 controls of `eu.json` and `it.json` list `sector.telecom` among eight sectors (§5.2) |
| TE-05 | Enterprise services and private networks | services for enterprises, private 5G | telecom solution architects *(norm.)* | Accenture ("Deliver new services to enterprises and SMBs", ACN-CM), Capgemini (5G private networks, CAP-II) | OUT OF REACH | licensed spectrum and operator services |

### 3.9 Media and entertainment

| Id | Offering | What the client receives | Who does it | Firms and sources | Verdict | Anchor or reason |
|---|---|---|---|---|---|---|
| ME-01 | Advertising strategy and ad technology | advertising models | media strategists *(norm.)* | Accenture ("Win the attention game with bold, reimagined ad strategies", ACN-CM) | PLANNED | M25; `product.ad-tech` is an existing profile fact |
| ME-02 | Content and streaming platforms | media platforms and engineering | media engineers *(norm.)* | Capgemini (Media and entertainment, CAP-IND), LTTS (Media & Entertainment, LTTS-IND), BCG (Future of Television, BCG-IND) | EXISTS | generic level: `plugins/emberdoor-dev`, `plugins/emberdoor-ops` |
| ME-03 | Sports and major events | event technology | event delivery teams *(norm.)* | Atos (Sports and Major Events, ATOS-IND), Deloitte (Sports, DEL-IND) | OUT OF REACH | live event operations |

### 3.10 Automotive and mobility

| Id | Offering | What the client receives | Who does it | Firms and sources | Verdict | Anchor or reason |
|---|---|---|---|---|---|---|
| AU-01 | Software-defined vehicle platforms | vehicle software platforms, engineering tool chains | automotive software engineers *(norm.)* | Accenture ("Software Defined Vehicles", ACN-IX), Capgemini ("Software-driven mobility", CAP-AUTO), DXC ("Software Platform", "Automotive's AI-powered Software Systems Integrator", DXC-AUTO), LTTS ("Software Defined Mobility", LTTS-AUTO), HCLTech ("From software-defined to AI-defined vehicles", HCL-ENG), Wipro (AutoCortex, WIP-ENG), Tata Elxsi (ELXSI-HOME) | GAP | REQ-CONS-IND-066 (automotive outline pack: process and safety evidence index). Vehicle integration itself is OUT OF REACH |
| AU-02 | Autonomous-driving development and validation | validation platforms, test data | ADAS engineers *(norm.)* | DXC ("Autonomous Driving", "System Testing and Validation", DXC-AUTO), LTTS ("Autonomous Drive", LTTS-AUTO), Bertrandt (Autonomous vehicles, BER-AUTO), Reply ("Validation and synthetic data for next-gen in-cabin monitoring systems", REPLY-ROBO) | OUT OF REACH | vehicle-level validation on tracks and fleets |
| AU-03 | Connected mobility, cockpit and user experience | connected services, digital cockpit | automotive UX and cloud engineers *(norm.)* | DXC ("Digital Cockpit", "Connected Mobility", "User Experience", DXC-AUTO), LTTS ("Smart & Intelligent Cockpit System", LTTS-AUTO), Accenture ("driving experiences", ACN-AUTO) | EXISTS | cloud and UX side at generic level: `plugins/emberdoor-dev/agents/ux-architect.md`, `plugins/emberdoor-dev/agents/integration-architect.md` |
| AU-04 | Electrification and charging | electrification engineering, charging services | powertrain and energy engineers *(norm.)* | LTTS ("Vehicle Electrification", LTTS-AUTO), Bertrandt (Electric mobility, BER-AUTO), Reply (charging case, REPLY-HOME) | OUT OF REACH | vehicle and charging hardware |
| AU-05 | Vehicle engineering | body, lighting, vehicle dynamics | mechanical engineers | Bertrandt (vehicle lighting; surfacing; body-in-white, BER-AUTO), LTTS ("Body & Vehicle Dynamics", "Vehicle Engineering", LTTS-AUTO) | OUT OF REACH | mechanical engineering |
| AU-06 | Process-conformant automotive software engineering | engineering to the sector's process-assessment model and quality-system standard | software process and quality engineers *(norm.)* | DXC ("DXC embeds ASPICE and ISO 26262 compliance throughout the software development lifecycle, from advisory and test maturity assessments to GenAI-powered validation and traceability", DXC-AUTO), LTTS ("functional safety framework and test scheduler", LTTS-AUTO), Tata Elxsi ("ASPICE-Aligned GenAI Platform to Accelerate Automotive Software Engineering", ELXSI-HOME), Akkodis (names IATF 16949, AKK-MFG) | GAP | REQ-CONS-IND-066 |
| AU-07 | Automotive manufacturing services | plant and manufacturing services | manufacturing engineers *(norm.)* | Capgemini ("Intelligent Manufacturing Services for Automotive", CAP-AUTO), DXC (robotics case, DXC-AUTO) | OUT OF REACH | plant operations |

### 3.11 Aerospace

| Id | Offering | What the client receives | Who does it | Firms and sources | Verdict | Anchor or reason |
|---|---|---|---|---|---|---|
| AE-01 | Aerospace R&D and engineering services | design, build and certification support across the lifecycle | aerospace engineers | Capgemini ("R&D and engineering services", CAP-AD), Cyient ("Design Build Certify", CYI-AD), Expleo ("End-to-end operational excellence at aircraft level", EXPLEO-AERO), LTTS (Aerospace, LTTS-IND), Bertrandt (Aerospace, BER-IND) | OUT OF REACH | airworthiness engineering under an approved organisation |
| AE-02 | Airborne and aerospace software quality | software delivery and quality | avionics software engineers *(norm.)* | Expleo ("Deliver faster and better quality software", EXPLEO-AERO) | GAP | REQ-CONS-IND-067 (aerospace outline pack: evidence index only) |
| AE-03 | Maintenance, repair and aftermarket | aftermarket digitalisation, inspection automation | MRO engineers *(norm.)* | Cyient ("Operate Maintain Optimize", CYI-AD), Capgemini ("aircraft inspection automatization", CAP-AD) | OUT OF REACH | approved maintenance organisations |
| AE-04 | Aerospace and defence supply chain and manufacturing | supply-chain and manufacturing programmes | operations consultants *(norm.)* | Accenture ("Digitize to make your supply chain network more responsive and resilient", ACN-AD), KPMG (Aerospace & Defense, KPMG-IM) | OUT OF REACH | physical supply chains |

### 3.12 Transport and logistics, real estate and construction, education, agriculture and food

| Id | Offering | What the client receives | Who does it | Firms and sources | Verdict | Anchor or reason |
|---|---|---|---|---|---|---|
| TL-01 | Airline and airport systems | passenger, operations and terminal systems | aviation IT teams *(norm.)* | DXC (airport master systems integrator case; airline cases, DXC-TT), Accenture (Aviation companies, ACN-TRAVEL) | OUT OF REACH | operational aviation systems |
| TL-02 | Rail engineering and signalling | rolling stock, signalling and infrastructure engineering | rail engineers | Cyient (Rolling stock; Signaling and infrastructure, CYI-RAIL), LTTS (Railway, LTTS-IND), Expleo (Rail & transportation, EXPLEO-IND), Bertrandt (Rail, BER-IND) | OUT OF REACH | safety-authorised rail systems; standards listed in §4.9 |
| TL-03 | Freight and logistics platforms | logistics platforms and analytics | logistics IT teams *(norm.)* | Accenture (Freight and logistics, ACN-INDEQ; Cargo companies, ACN-TRAVEL), Akkodis (Logistics, AKK-MFG), Reply (logistics cases, REPLY-ROBO) | EXISTS | generic level: `plugins/emberdoor-dev`; identifiers and messages are REQ-CONS-IND-068 |
| TL-04 | Travel and hospitality customer experience | traveller experience programmes | CX teams *(norm.)* | Accenture ("Meet consumer demands with relevant experiences", ACN-TRAVEL), Capgemini (Hospitality and travel, CAP-IND) | PLANNED | M25, M27 |
| RE-01 | Real-estate advisory | outlooks, asset strategy, tokenisation thinking | real-estate advisers | Deloitte ("How tokenized real estate could revolutionize asset management", DEL-RE) | OUT OF REACH | valuation and investment advice |
| RE-02 | Construction and infrastructure programmes | programme strategy and performance | construction consultants | Bain (Construction & Infrastructure, BAIN-CONS), Accenture (Engineering, construction and real estate services, ACN-INDEQ), Deloitte (Industrial Products & Construction, DEL-IPC), Wipro (Engineering Construction Operations, WIP-IND) | OUT OF REACH | physical construction |
| RE-03 | Smart buildings | building management and automation | building-technology engineers *(norm.)* | LTTS (Building Technology & Smart Infrastructure; i-BEMS, LTTS-IND), Reply ("Autonomous mobile robots for smart Building Management", REPLY-ROBO) | OUT OF REACH | installed building systems; a building-data project uses REQ-CONS-IND-069 |
| ED-01 | Education-sector services | strategy and technology for institutions | education consultants *(norm.)* | BCG (Higher Education; K-12 Education, BCG-IND), NTT DATA (Education and Research, NTT-IND), Cognizant (Education, CTS-IND), HCLTech (EdTech, HCL-HOME) | GAP | REQ-CONS-IND-070 (education outline pack) |
| AG-01 | Agribusiness strategy | transformation programmes | strategy consultants | Bain (ECTA approach, BAIN-AGRI), BCG (Agribusiness, BCG-IND) | OUT OF REACH | corporate strategy for agribusiness firms |
| AG-02 | Agricultural and off-highway machinery engineering | machinery engineering | mechanical and embedded engineers | Bertrandt (Agricultural Machinery, BER-AUTO), LTTS (Off-Highway Vehicles, LTTS-IND) | OUT OF REACH | machinery engineering; the embedded software falls under the robotics pack |
| AG-03 | Food-system services | food-sector thinking and programmes | consumer-industry consultants | Deloitte (Future of Food, DEL-IND), Capgemini (sustainable-food client story, CAP-LS) | GAP | REQ-CONS-IND-071 (agriculture and food outline pack: traceability data) |

### 3.13 Cross-industry assets

| Id | Offering | What the client receives | Who does it | Firms and sources | Verdict | Anchor or reason |
|---|---|---|---|---|---|---|
| XI-01 | Proprietary industry platforms and accelerators | licensed products and accelerators | product organisations | IQVIA (SmartSolve; Vigilance Platform; Healthcare-grade AI, IQV-SOL), Cognizant (TriZetto Unify, CTS-HC), DXC (FirstPoint RIM.AI; DXC Assure, DXC-LS, DXC-INS), LTTS (named accelerators, LTTS-IND), HCLTech (VisionX; TraceX; SmarTwin, HCL-PHYS), Cyient (CyBUILD.AI; CyAUDIT.AI, CYI-HLS), CGI (named solutions, CGI-IND) | OUT OF REACH | proprietary products; Emberdoor ships no vendored third-party content (AUTHORING §0 rule 2) |
| XI-02 | Industry business-process outsourcing | operated processes | operations centres | Cognizant ("Business process services", CTS-LS), Wipro (Medicaid as a Service, WIP-HC) | OUT OF REACH | staffed operations |

## 4. Domain standards and regulators, by industry

How to read these tables. "Read on 2026-12-08" holds only what a retrieved page, regulation text
or regulator database showed, with its source id. `[UNVERIFIED]` marks a designation that no page
read today confirmed: it is the analyst's pointer for the pack author, who must read it at the
publisher before it enters a pack (REQ-CONS-IND-013). "Proposed class" uses the roadmap's five
classes (ROADMAP §4.14.1): `law`, `mss`, `req` (requirements), `gui` (guidance), `fwk` (framework);
every class and every "who can attest" value below is the analyst's proposal and is `[UNVERIFIED]`,
exactly as the roadmap treats its own seed rows.

### 4.1 Healthcare and life sciences

| Family | Designation and publisher | Read on 2026-12-08 | Proposed class | Where the current text is published |
|---|---|---|---|---|
| Medical-device software lifecycle | IEC 62304 (IEC) | IEC webstore: "IEC 62304:2006+AMD1:2015 CSV", "Medical device software - Software life cycle processes", Edition 1.1, publication date 2015-06-26, stability date 2028 (STD-IEC62304). FDA recognises "IEC 62304 Edition 1.1 2015-06 CONSOLIDATED VERSION", recognition number 13-79, extent "Complete", entry dated 01/14/2019 (FDA-RCS) | req | webstore.iec.ch (paid text) |
| Health-software product safety | IEC 82304-1 (IEC) | FDA recognises "IEC 82304-1 Edition 1.0 2016-10", "Health software - Part 1: General requirements for product safety", number 13-97, 08/21/2017 (FDA-RCS). IEC page not read | req | webstore.iec.ch |
| Security in the health-software lifecycle | IEC 81001-5-1 (IEC) | FDA recognises "IEC 81001-5-1 Edition 1.0 2021-12", "Health software and health IT systems safety, effectiveness and security - Part 5-1: Security - Activities in the product life cycle", number 13-122, 12/19/2022 (FDA-RCS) | req | webstore.iec.ch |
| Risk management for devices | ISO 14971 (ISO); AAMI CR34971; IEC TR 80002-1 | FDA recognises "ISO 14971 Third Edition 2019-12", number 5-125, 12/23/2019; "AAMI CR34971:2022 Guidance on the Application of ISO 14971 to Artificial Intelligence and Machine Learning", 13-124; "IEC TR 80002-1 Edition 1.0 2009-09 … Guidance on the application of ISO 14971 to medical device software", 13-34 (FDA-RCS). ISO's page not read | req; the two others gui | ISO (403 to this client); aami.org |
| Usability engineering | IEC 62366-1 (IEC) | FDA recognises "IEC 62366-1 Edition 1.1 2020-06 CONSOLIDATED VERSION", 5-129, 07/06/2020 (FDA-RCS) | req | webstore.iec.ch |
| Electrical safety of medical equipment | IEC 60601-1 and collaterals (IEC) | FDA recognises "IEC 60601-1 Edition 3.2 2020-08 CONSOLIDATED VERSION … recognized with relevant US national differences applied", 19-49, 04/03/2023 (FDA-RCS) | req | webstore.iec.ch |
| Quality management system for devices | ISO 13485 (ISO) | The FDA-RCS query for "13485" returned no row. 21 CFR Part 820 is titled "Quality Management System Regulation" (STD-ECFR-21-11) and its text reads "The definitions in ISO 13485 and in Clause 3 of ISO 9000 (incorporated by reference, see § 820.7) apply to this part" (STD-ECFR-820, eCFR as of 2026-12-04). Which edition § 820.7 names was not extracted. ISO's page not read. Bertrandt calls itself "ISO 13485-certified" (BER-MED) | mss; certification | ISO; ecfr.gov for Part 820 |
| EU device law | Regulation (EU) 2017/745 (MDR); Regulation (EU) 2017/746 (IVDR) | MDR text as published (STD-CELLAR-MDR): the definition of "medical device" lists "software"; Annex I section 17 is headed "Electronic programmable systems — devices that incorporate electronic programmable systems and software that are devices in themselves" and 17.2 reads that such software "shall be developed and manufactured in accordance with the state of the art taking into account the principles of development life cycle, risk management, including information security, verification and validation"; the classification rule for software in Annex VIII contains the sentences "Software intended to provide information which is used to take decisions with diagnosis or therapeutic purposes is classified as class IIa, except if such decisions have an impact that may cause:" and "All other software is classified as class I." The text also defines "authorised representative", "notified body", "clinical evaluation" and "post-market surveillance", and a recital names "a person responsible for regulatory compliance". IVDR text retrieved (STD-CELLAR-IVDR); nothing quoted from it. Consolidated versions and later amendments: not read | law | eur-lex.europa.eu (consolidated); Cellar by CELEX number |
| EU device guidance | MDCG endorsed documents (European Commission) | Titles and dates listed on the Commission page (STD-EC-MDCG): "Qualification and classification of software - Regulation (EU) 2017/745 and Regulation (EU) 2017/746" (June 2025); "Is your software a Medical Device?" (March 2021); "Guidance on clinical evaluation (MDR) / Performance evaluation (IVDR) of medical device software" (March 2020); "Guidance on cybersecurity for medical devices" (July 2020); "Medical Device Software (MDSW) – Hardware combinations" (October 2023); "Guidance on the safe making available of medical device software (MDSW) apps on online platforms" (June 2025); "FAQ on Interplay between the Medical Devices Regulation (MDR) & In vitro Diagnostic Medical Devices Regulation (IVDR) and the Artificial Intelligence Act (AIA)" (June 2025); "UDI assignment to medical device software" (October 2018). Document numbers were not captured | gui | health.ec.europa.eu |
| US device and records rules | 21 CFR (FDA) | Part titles read in the eCFR structure (STD-ECFR-21-11): Part 11 "Electronic Records; Electronic Signatures"; Part 50 "Protection of Human Subjects"; Part 56 "Institutional Review Boards"; Part 58 "Good Laboratory Practice for Nonclinical Laboratory Studies"; Parts 210 and 211 (current good manufacturing practice for drugs and finished pharmaceuticals); Part 312; Part 314; Part 803 "Medical Device Reporting"; Part 806; Part 812 "Investigational Device Exemptions"; Part 820; Part 830 "Unique Device Identification". Part 11 § 11.1(b) read: the part "applies to records in electronic form that are created, modified, maintained, archived, retrieved, or transmitted, under any records requirements set forth in agency regulations" (STD-ECFR-11). FDA's guidance pages on software as a medical device, AI, cybersecurity and computer software assurance: **not retrieved** (HTTP 404 on the URLs tried) | law | ecfr.gov; fda.gov |
| UK device regulation for software | MHRA "Software and AI as a Medical Device Change Programme" | Programme page and roadmap retrieved; the roadmap states the programme "includes eleven work packages across two workstreams" (STD-MHRA-SAMD, STD-MHRA-ROADMAP). NHS clinical-risk standard DCB0129 and the DTAC criteria: **not retrieved** (HTTP 403; no response) | gui (programme); law for the regulations themselves, not read | gov.uk; digital.nhs.uk |
| Good practice ("GxP") | ICH guidelines; EudraLex Volume 4; ISPE GAMP; ISO 14155 | ICH guideline index retrieved; "E6(R3) Annex 2" appears on it (STD-ICH-E). EudraLex Volume 4 page retrieved; "Annex 11" is listed (STD-EC-EUDRALEX4). EMA good-manufacturing-practice page retrieved (STD-EMA-GMP). ISPE: "GAMP 5: A Risk-Based Approach to Compliant GxP Computerized Systems (Second Edition)", "Published: July 2022" (STD-ISPE-GAMP5). FDA recognises "ISO 14155 Third edition 2020-07", "Clinical investigation of medical devices for human subjects - Good clinical practice", 2-282 (FDA-RCS) | gui (ICH, GAMP); law (EudraLex is the EU rule book; its legal force per annex was not read) | ich.org; health.ec.europa.eu; ispe.org |
| Health-data protection, EU | Regulation (EU) 2016/679 (GDPR); Regulation (EU) 2025/327 (European Health Data Space) | GDPR text (STD-CELLAR-GDPR): the definition "'data concerning health' means personal data related to the physical or mental health of a natural person, including the provision of health care services, which reveal information about his or her health status", and the sentence that processing of the special categories, "data concerning health" among them, "shall be prohibited" (the exceptions follow it in the text). EHDS: Commission page states the regulation "enters into force on 26 March 2025" and gives "March 2029", "March 2031" and "March 2035" as application steps (STD-EC-EHDS); the text speaks of "a mandatory conformity self-assessment scheme for the harmonised software components of EHR systems" (STD-CELLAR-EHDS) | law | eur-lex.europa.eu; `plugins/emberdoor-legal/packs/eu.json` already carries GDPR controls |
| Health-data protection, US | 45 CFR Parts 160, 162, 164 (HIPAA rules, HHS) | Part titles read (STD-ECFR-45-164): 160 "General Administrative Requirements"; 162 "Administrative Requirements"; 164 "Security and Privacy". Text read in Part 164 (STD-ECFR-45-164X): "Assigned security responsibility. Identify the security official who is responsible for the development and implementation of the policies and procedures required by this subpart for the covered entity or business associate", and the de-identification standard at "§ 164.514(a) and (b)". HHS's own pages: **not retrieved** (HTTP 403) | law | ecfr.gov; hhs.gov |
| Health-IT certification and interoperability, US | 45 CFR Part 170 and 171 (ONC); CMS interoperability rules | Part 170 title: "Health Information Technology Standards, Implementation Specifications, and Certification Criteria and Certification Programs for Health Information Technology"; Part 171 "Information Blocking" (STD-ECFR-45-164). § 170.215 text: "HL7 Fast Healthcare Interoperability Resources (FHIR) Release 4.0.1 (incorporated by reference, see § 170.299)"; "HL7 FHIR US Core Implementation Guide STU 6.1.0"; for STU 3.1.1, "The adoption of this standard expires on January 1, 2026" (STD-ECFR-45-170). ONC certification page and CMS interoperability page retrieved (STD-ONC-CERT, STD-CMS-INTEROP) | law | ecfr.gov; healthit.gov; cms.gov |
| Data-exchange and terminology standards | HL7 FHIR; DICOM; IHE profiles; SNOMED CT; WHO ICD; LOINC; ISO/IEEE 11073 | hl7.org/fhir: "FHIR Specification (v5.0.0: R5 …). This is the current published version" (STD-HL7-FHIR, STD-FHIR-HIST). **The publisher's current version (R5) differs from the version the US rule incorporates (Release 4.0.1)**: a pack must carry the version per regulatory context, never "the latest". DICOM, IHE, SNOMED and WHO ICD pages retrieved, no edition extracted (STD-DICOM, STD-IHE, STD-SNOMED, STD-WHO-ICD). LOINC: not retrieved (403). FDA recognises several ISO/IEEE 11073 parts (FDA-RCS) | req (specifications); terminologies are licensed code systems | hl7.org; dicomstandard.org; ihe.net; snomed.org; who.int; loinc.org |
| Software practice guidance recognised for devices | AAMI TIR45; AAMI TIR57; UL 2900-1; ISO/IEC/IEEE 29119-1; ISO/IEC 30111; ISO/IEC 29147; ISO 20417; ISO 15223-1 | FDA-RCS rows: "AAMI TIR45:2023 Guidance on the use of AGILE practices in the development of medical device software" (13-143, 05/26/2025); "AAMI TIR57:2016 Principles for medical device security - Risk management" (13-83); "UL 2900-1 First Edition 2017" (13-96); "ISO IEC IEEE 29119-1 Second edition 2022-01" (13-129, 10/09/2023); "ISO IEC 30111 First edition 2013-11-01 (R2019)" (13-78); "ISO IEC 29147 First edition 2014-02-15" (13-77); "ISO 20417 Second edition 2026-03" (5-149, 05/25/2026); "ISO 15223-1 Fourth edition 2021-07 [Including AMD1: 2025]" (5-148) | gui / req | as per each publisher |
| AI in health products | Regulation (EU) 2024/1689 (AI Act) | Text as published retrieved (STD-CELLAR-AIACT); its recitals name Regulation (EU) 2017/745 and Directive 2006/42/EC as examples of Union harmonisation legislation applying to the same product. The roadmap records an amendment (Regulation (EU) 2026/1744, ROADMAP §4.14.5) that this text predates, so **no AI Act date is stated here**; M62 owns them | law | eur-lex.europa.eu; `emberdoor-legal` (D21) |

Roles the texts themselves name (each read today, sources as above): manufacturer, authorised
representative, notified body, person responsible for regulatory compliance (MDR); security
official, covered entity, business associate (45 CFR Part 164); institutional review board
(21 CFR Part 56 title). Roles on firm pages: "Quality Management & Regulatory Affairs" as a service
(BER-MED), "Quality & Regulatory Assurance (QARA)" (LTTS-MED), "GLOBAL REGULATORY AFFAIRS",
"DRUG SAFETY AND PHARMACOVIGILANCE", "MEDICAL INFORMATION" (IQV-COMP, IQV-REG).

### 4.2 Robotics, industrial automation and manufacturing

| Family | Designation and publisher | Read on 2026-12-08 | Proposed class | Where the current text is published |
|---|---|---|---|---|
| EU machinery law | Directive 2006/42/EC; Regulation (EU) 2023/1230 | Regulation text as published (STD-CELLAR-MACH): "'safety component' means a physical or digital component, including software, of a product within the scope of this Regulation, which is designed or intended to fulfil a safety function"; an annex lists "Safety components with fully or partially self-evolving behaviour using machine learning approaches ensuring safety functions" and machinery embedding such systems; the risk-assessment text covers hazards arising "as an intended evolution of its fully or partially self-evolving behaviour or logic as a result of the machinery or related product designed to operate with varying levels of autonomy"; a recital limits third-party assessment of safety software to self-evolving systems and excludes "software incapable of learning or evolving". **Application date, two readings:** the text as published says "It shall apply from 14 January 2027" (STD-CELLAR-MACH); the Commission's machinery page says the Regulation "applies on a mandatory basis as of 20 January 2027" and that machinery placed on the market "before 20 January 2027 must comply with the current Machinery Directive 2006/42/EC" (STD-EC-MACH). **Settled on 2026-12-31:** the corrigendum of 4 July 2023 (OJ L 169, p. 35; STD-CELLAR-MACH-R1) replaces 14 with 20 January 2027 in Art. 51(2), 52(1) and 54, and the consolidated text of 27 July 2026 (CELEX 02023R1230-20260727) reads 20 January 2027. Until then Directive 2006/42/EC applies. This is the general date. Under Art. 54 some articles apply earlier: 6(7), 48 and 52 from 19 July 2023; 26 to 42 from 20 January 2024; 6(2) to (6), (8) and (11), 47 and 53(3) from 20 July 2024; 50(1) from 20 October 2026. Regulation (EU) 2026/2810 (OJ L, 29.12.2026) amends the regulation and does not move the date. It is not in the consolidated text yet, so read that text again in 2027. The same page says the application guide for the Regulation is "expected to be fully finalised in the course of 2027" | law | eur-lex.europa.eu; single-market-economy.ec.europa.eu |
| Harmonised standards under machinery law | references published by Commission implementing decisions | "Since 1 December 2018 the references of harmonised standards are published in, and withdrawn from the Official Journal of the European Union by means of 'Commission implementing decisions'" (STD-EC-MACH-HS). The list itself was not read | law (the decisions); req (the standards) | Official Journal, L series |
| US workplace rules for robots | OSHA | "There are currently no specific OSHA standards for the robotics industry." (STD-OSHA-ROBOT). OSHA's standards page lists national consensus standards: "ANSI/ISO 12100-2012, Safety of Machinery – General Principles for Design, RA and Risk Reduction"; "R15.06, Industrial Robots and Robot Systems - Safety Requirements"; RIA TR R15.306 (task-based risk assessment), R15.406 (safeguarding), R15.506, R15.606 ("Collaborative Robot Safety"), R15.706, R15.806 (testing methods for power-and-force-limited collaborative applications); "ANSI/UL1740-2019, Standard for Safety: Robots and Robotic Equipment" (STD-OSHA-ROBOT-STD) | law (29 CFR 1910, general industry); req (the consensus standards) | osha.gov; ansi.org; automate.org (403 to this client) |
| Functional safety, generic | IEC 61508 series (IEC) | "IEC 61508-1:2010", "Functional safety of electrical/electronic/programmable electronic safety-related systems - Part 1: General requirements", Edition 2.0, publication date 2010-04-30, stability date 2027; "IEC 61508-3:2010 … Part 3: Software requirements", same edition and dates (STD-IEC-61508-1, STD-IEC-61508-3) | req | webstore.iec.ch |
| Functional safety of machine control | IEC 62061 (IEC); ISO 13849-1 `[UNVERIFIED]` | "IEC 62061:2021", "Safety of machinery - Functional safety of safety-related control systems", Edition 2.0, 2021-03-22, stability date 2028 (STD-IEC-62061). ISO 13849-1: not read on any page | req | webstore.iec.ch; ISO |
| Electrical equipment of machines | IEC 60204-1 (IEC) | "IEC 60204-1:2016", Edition 6.0, 2016-10-13, stability date 2027 (STD-IEC-60204-1) | req | webstore.iec.ch |
| Process-industry safety systems | IEC 61511-1 (IEC) | "IEC 61511-1:2016", "Functional safety - Safety instrumented systems for the process industry sector - Part 1", Edition 2.0, 2016-02-24, stability date 2029 (STD-IEC-61511-1) | req | webstore.iec.ch |
| Controller programming languages | IEC 61131-3 (IEC); PLCopen | "IEC 61131-3:2025", "Programmable controllers – Part 3: Programming languages", Edition 4.0, 2025-05-22, stability date 2027 (STD-IEC-61131-3). PLCopen page retrieved (STD-PLCOPEN) | req | webstore.iec.ch; plcopen.org |
| Industrial-automation security | IEC 62443 series (IEC, ISA) | "IEC 62443-3-3:2013 … Part 3-3: System security requirements and security levels", Edition 1.0, 2013-08-07; "IEC 62443-4-1:2018 … Part 4-1: Secure product development lifecycle requirements", Edition 1.0, 2018-01-15; both with stability date 2027 (STD-IEC-62443-3-3, STD-IEC-62443-4-1). ISA's series page retrieved (STD-ISA-62443) | req | webstore.iec.ch; isa.org |
| Robot safety, international | ISO 10218-1, ISO 10218-2, ISO/TS 15066 (ISO/TC 299); ISO 3691-4, ISO 13482, ISO 8373 — the last three `[UNVERIFIED]` | **None read at ISO.** ISO's catalogue and the committee page answered 403 and 400 (STD-ISO-TC299, STD-ISO-TC299-C). OSHA's standards page names ISO 10218-1 and ISO 10218-2 and states that "TR 606 is the U.S. National Adoption of the ISO/TS 15066:2016" (STD-OSHA-ROBOT-STD); no edition of ISO 10218 is stated here. ISO 12100 is confirmed only as the US adoption named by OSHA above | req | ISO |
| Robot software platform | ROS 2 (Open Robotics); REP-2004 | Release list in the documentation source names Lyrical Luth, Jazzy Jalisco, Humble Hawksbill and Rolling Ridley (STD-ROS2-REL-GH); support windows were not extracted. "REP: 2004", "Title: Package Quality Categories", "Status: Active", "Created: 17-Dec-2019"; it defines "Quality Level 1" and further levels (STD-ROS-REP2004-GH). Reply names ROS 2 on its practice page (REPLY-ROBO) | fwk (a project's own convention, self-declared) | docs.ros.org (bot wall to this client); github.com/ros2, github.com/ros-infrastructure/rep |
| Industrial interoperability | OPC UA (OPC Foundation); ISA-95 `[UNVERIFIED]` | OPC Foundation page retrieved, no edition extracted (STD-OPCUA). ISA-95 is named on a firm page (CGI-LS); its publisher page was not fetched | req | opcfoundation.org; isa.org |
| Coding rules for critical embedded software | MISRA guidelines; AUTOSAR | Publisher pages retrieved, no edition extracted (STD-MISRA, STD-AUTOSAR) | gui / req | misra.org.uk; autosar.org |
| Autonomous products | UL 4600 (UL Standards & Engagement) | "UL 4600, the Standard for Safety for Evaluation of Autonomous Products, calls for manufacturers to consider various safety case scenarios" (STD-UL4600) | req | ulse.org |
| Collaborative-robot measurement | NIST programme "Performance of Collaborative Robot Systems" | Programme page retrieved (STD-NIST-ROBOT) | fwk | nist.gov |
| Drones | EU and national aviation rules — `[UNVERIFIED]` | **Not retrieved** (EASA answered with a challenge page; the Commission page returned 404) | law | easa.europa.eu |
| Products with digital elements; AI | Regulation (EU) 2024/2847 (CRA); Regulation (EU) 2024/1689 (AI Act) | Commission pages retrieved (STD-EC-CRA, STD-EC-AIACT). Dates: ROADMAP M62 holds the CRA dates it read; none is restated here | law | `emberdoor-legal` (D21) |

Roles named in the texts read: manufacturer, notified body (machinery regulation text); employer
(OSHA's scope). Firm-side role names are not published on the robotics pages read.

### 4.3 Financial services

| Family | Designation and publisher | Read on 2026-12-08 | Proposed class |
|---|---|---|---|
| Card-payment security | PCI DSS (PCI Security Standards Council) | "PCI DSS v4.0.1" appears in the Council's document library (STD-PCI-DSS, STD-PCI-DOCS); the same edition is in ROADMAP §4.14.5 | req; assessment |
| Prudential framework | Basel Framework (BIS) | Framework page retrieved (STD-BIS-BASEL) | fwk / law through national transposition |
| EU digital operational resilience | Regulation (EU) 2022/2554 (DORA) | Not re-read; ROADMAP M62 holds it. The EBA page tried returned 404 (STD-EBA-DORA) | law |
| EU markets and insurance | MiFID II (ESMA interactive single rulebook); Solvency II (EIOPA) | Both pages retrieved (STD-ESMA-MIFID, STD-EIOPA-S2) | law |
| Insurance accounting | IFRS 17 Insurance Contracts (IFRS Foundation) | Standard page retrieved (STD-IFRS17) | req |
| Payment messaging; anti-money-laundering; payment services | ISO 20022; FATF Recommendations; PSD2 — `[UNVERIFIED]` | **Not retrieved** (iso20022.org answered "site off-line", FATF 403; PSD2 not fetched) | req; fwk; law |

Roles *(norm.)*: compliance officer, money-laundering reporting officer, qualified security
assessor, actuary, internal auditor. None was read on a page today.

### 4.4 Public sector and defence

| Family | Designation and publisher | Read on 2026-12-08 | Proposed class |
|---|---|---|---|
| Protecting controlled unclassified information | NIST SP 800-171 Rev. 3 | "SP 800-171 Rev. 3, Protecting Controlled Unclassified Information in Nonfederal Systems and Organizations", "Date Published: May 2024" (STD-NIST-171) | req |
| US federal cloud authorisation | FedRAMP | Site retrieved (STD-FEDRAMP) | fwk; authorisation by the programme |
| US defence supplier maturity | CMMC — `[UNVERIFIED]` | **Not retrieved** (403) | req |
| EU electronic identification and trust services | eIDAS Regulation | Commission page retrieved (STD-EC-EIDAS) | law |
| Accessibility of public services | WCAG 2.2; EN 301 549 | Not re-read; ROADMAP §4.14.5 and M62 | req |
| Network and information security | NIS2 | Commission page retrieved (STD-EC-NIS2); the NIS2 controls of `eu.json` and `it.json` list `sector.public` among eight sectors | law |
| Export control, classified information | national regimes | none read; named only as a reason for OUT OF REACH (PS-03) | law |

### 4.5 Energy, utilities and resources

| Family | Designation and publisher | Read on 2026-12-08 | Proposed class |
|---|---|---|---|
| North American grid reliability | NERC Reliability Standards (the critical-infrastructure-protection family `[UNVERIFIED]`) | Standards page retrieved (STD-NERC); no family name extracted | law (mandatory standards) |
| Substation communication | IEC 61850 | IEC's site for the standard retrieved (STD-IEC61850) | req |
| Control-system security | IEC 62443 | see §4.2 | req |
| EU electricity network codes | ENTSO-E network codes | Page retrieved (STD-ENTSOE-NC) | law |
| Energy management | ISO 50001 | ROADMAP §4.14.5 (2018); not repository-observable (ROADMAP §9) | mss |
| Network and information security | NIS2 | the NIS2 controls of `eu.json` and `it.json` list `sector.energy` and `sector.water` | law |

### 4.6 Retail and consumer goods

| Family | Designation and publisher | Read on 2026-12-08 | Proposed class |
|---|---|---|---|
| Card payments | PCI DSS | see §4.3 | req |
| Product identification and data | GS1 standards | Standards page retrieved (STD-GS1) | req |
| EU product safety; sustainable-product and product-passport rules | General Product Safety Regulation; Ecodesign for Sustainable Products Regulation — `[UNVERIFIED]` | **Not retrieved** (404 on both Commission URLs) | law |
| Consumer contract and commercial-practice law | CRD, UCPD | ROADMAP M30 | law |

### 4.7 Telecommunications, and media and entertainment

| Family | Designation and publisher | Read on 2026-12-08 | Proposed class |
|---|---|---|---|
| Mobile system specifications | 3GPP releases | Release page retrieved; it lists descriptions for Release 15 to Release 19 (STD-3GPP) | req |
| European telecom standards | ETSI | Standards page retrieved (STD-ETSI) | req |
| Operator architecture and security practice | TM Forum Open Digital Architecture; GSMA security — `[UNVERIFIED]` | **Not retrieved** (403 on both) | fwk |
| Network and information security | NIS2 | the NIS2 controls of `eu.json` and `it.json` list `sector.telecom` and `sector.digital-infrastructure` | law |
| Content provenance | C2PA specifications | Specification site retrieved at the 2.2 path (STD-C2PA) | req |
| Online platforms; audiovisual media | Digital Services Act; Audiovisual Media Services Directive | Commission pages retrieved (STD-EC-DSA, STD-EC-AVMSD) | law |

### 4.8 Automotive and mobility, aerospace

| Family | Designation and publisher | Read on 2026-12-08 | Proposed class |
|---|---|---|---|
| Automotive software process assessment | Automotive SPICE (VDA QMC) | "The current version 4.1 including the associated guideline" (STD-VDA-ASPICE). Tata Elxsi names ASPICE (ELXSI-HOME) | fwk; assessment |
| Automotive software architecture | AUTOSAR | Standards page retrieved (STD-AUTOSAR) | req |
| Automotive quality management | IATF 16949 — `[UNVERIFIED]` | **Not retrieved** (no response). Named on a firm page (AKK-MFG) | mss; certification |
| Automotive information-security assessment | TISAX (ENX Association) | Page retrieved (STD-ENX-TISAX) | assessment |
| Road-vehicle functional safety, cybersecurity engineering, safety of the intended functionality | ISO 26262; ISO/SAE 21434; ISO 21448 | **None read at the publisher** (ISO catalogue 403). ISO 26262 and ISO/SAE 21434 are named on a firm page, which also names SOTIF (DXC-AUTO); the designation ISO 21448 is `[UNVERIFIED]` | req |
| Vehicle type-approval rules on cybersecurity and software update | UNECE WP.29 regulations — `[UNVERIFIED]` | **Not retrieved** (403) | law |
| Autonomous products | UL 4600 | see §4.2 | req |
| Airborne software | RTCA DO-178C and supplements | "The current version, DO-178C, was published in 2011"; "DO-331, DO-332 and DO-333 are intended to be used with either DO-178C or DO-278A" (STD-RTCA). EASA pages: not retrieved | req; accepted by aviation authorities as a means of compliance — acceptance text not read |
| European space engineering | ECSS active standards | List page retrieved (STD-ECSS) | req |
| Aerospace quality management | AS9100 series (IAQG) — `[UNVERIFIED]` | **Not retrieved** (403) | mss; certification |

### 4.9 Transport and logistics, real estate and construction, education, agriculture and food

| Industry | Family | Read on 2026-12-08 | Proposed class |
|---|---|---|---|
| Transport | Rail safety and software standards (CENELEC EN 5012x family `[UNVERIFIED]`); EU rail agency safety management | **Not retrieved** (CENELEC body "Page not found"; ERA 404) | req; law |
| Transport | Maritime safety (IMO) | Page retrieved (STD-IMO) | law through flag states |
| Logistics | IATA ONE Record (air-cargo data sharing) | Page retrieved (STD-IATA) | req |
| Logistics | Electronic freight transport information (EU) `[UNVERIFIED]`; GS1 | eFTI page 404; GS1 retrieved | law; req |
| Construction | UK BIM Framework standards | Page retrieved (STD-UKBIM) | req / gui |
| Construction | buildingSMART Industry Foundation Classes `[UNVERIFIED]` | **Not retrieved** (403) | req |
| Real estate | Energy Performance of Buildings Directive | Commission page retrieved (STD-EC-EPBD) | law |
| Education | FERPA (US Department of Education) | Student-privacy page retrieved (STD-FERPA) | law |
| Education | 1EdTech standards | Page retrieved (STD-1EDTECH) | req |
| Education | US children's online privacy rule; xAPI — `[UNVERIFIED]` | **Not retrieved** (404; no response) | law; req |
| Food | Codex Alimentarius codes of practice | Page retrieved (STD-CODEX) | gui (international food code) |
| Food | EU General Food Law | Commission page retrieved (STD-EC-FOODLAW) | law |
| Food | 21 CFR Part 117 | Title read: "Current Good Manufacturing Practice, Hazard Analysis, and Risk-Based Preventive Controls for Human Food" (STD-ECFR-21-11) | law |
| Food | ISO 22000 `[UNVERIFIED]`; GLOBALG.A.P. `[UNVERIFIED]` | **Not retrieved** | mss; scheme |
| Agriculture | Tractor-implement data bus (ISO 11783, "ISOBUS") `[UNVERIFIED]` | **Not retrieved** (404) | req |

## 5. Mapping to Emberdoor

### 5.1 Verdict classes and totals

| Verdict | Meaning in this slice | Rows |
|---|---|--:|
| EXISTS | a tracked asset under `plugins/` does the work at generic level; the industry adds content, not capability | 11 |
| PLANNED | a roadmap milestone covers it | 9 |
| GAP | no asset and no milestone; a requirement in §7 or §8 | 30 |
| OUT OF REACH | a coding agent cannot do it: the work is physical, organisational, performed under a licence or authorisation, or rests on proprietary products or data | 56 |
| **Total** | | **106** |

Counts are taken by the command in §12 over the tables of §3.

### 5.2 What exists today that an industry mechanism must build on

| Existing or planned element | Where | Consequence for this slice |
|---|---|---|
| A `sector.` fact namespace with eleven facts: `health`, `finance`, `insurance`, `public`, `education`, `energy`, `transport`, `telecom`, `water`, `digital-infrastructure`, `manufacturing` | `plugins/emberdoor-legal/packs/PACK-FORMAT.md` §4 | Industry membership is **already** a profile fact. The mechanism extends this vocabulary; it does not invent a parallel one |
| Controls whose predicate names an industry fact, read from the pack files (§12). `eu-nis2-risk-measures` and `eu-nis2-incident-reporting` (`eu.json`) and `it-nis2-transposition` (`it.json`) list eight sectors together: energy, transport, health, water, digital-infrastructure, public, telecom, manufacturing. `eu-dora-ict-risk`, `eu-dora-third-party`, `eu-dora-resilience-testing` name `sector.finance`, `sector.insurance`, `org.financial-entity`. `na-hipaa-security-rule`, `na-hipaa-privacy-baa`, `na-hipaa-breach-notification` name `data.health` and `sector.health`. `na-state-health-data`, `eu-gdpr-9-special-category`, `eu-gdpr-35-dpia`, `gbl-iso27001-a8-12-leakage` name `data.health`. `na-glba-safeguards` names `sector.finance` and `product.payments`. No control names `sector.education` | `plugins/emberdoor-legal/packs/*.json` | Sector law is already loaded by fact: fourteen controls today. **None is specific to one non-financial sector**: the eight sectors share the NIS2 controls, and the health controls are keyed on the data, not on the industry. An industry pack must **link** to these controls (D21), never restate them |
| `pack.v2` with a closed `kind` enum: `jurisdiction`, `tax`, `standard` | `plugins/emberdoor-core/schemas/pack.v2.schema.json` | An industry kind needs a new pack version; `pack.v2` is published and never edited (CLAUDE.md, ROADMAP §4.7) |
| Kernel pack loader, pack rules and check runner | `plugins/emberdoor-core/lib/packs.mjs`, `pack-rules.mjs`, `checks.mjs`; `emberdoor packs list`, `emberdoor packs show` | Any plugin can ship packs; no cross-plugin dependency is needed |
| The compliance engine and its project profile | `plugins/emberdoor-legal/agents/compliance-engine.md`; `.emberdoor/compliance/profile.json` | The profile file is where sector facts live today |
| Standards catalogue, integrated management-system core, flow register, certification readiness, edition watch | ROADMAP M71, M72, M73–M79, M80, M81 (Phase 5; M71, M72 and M74–M81 deferred behind the Track V gate by D24) | Sector standards belong in the catalogue as rows; an industry pack references catalogue ids. The evidence-state rules of §4.14 ("evidence-complete, not compliant"; `attested`, never `pass`) are reused unchanged |
| "Stack packs as data" | ROADMAP M104 (after the Track V gate) | The closest precedent: a new pack version carrying a non-legal kind, with selection proposed by `emberdoor init` from repository evidence and "nothing is enabled without confirmation" |
| Organisation profile with expiry dates | ROADMAP M106 | Where organisation-level industry facts would live for the business departments |
| Sector-specific standards are **"not now"** | ROADMAP §9: "Sector-specific standards: medical-device software, automotive functional safety, industrial control security, food safety, aerospace and medical-device quality systems — beyond planning horizon: none was researched, and each needs a sector practitioner"; §4.14.1 "in §9 until a real user (E1) needs one" | The brief's decision ("construction starts now for all service lines", industry verticals named) conflicts with this row and with D24. This document does not resolve it: Q2 |
| Specialist reviewers for regulated domains are "not now" | ROADMAP §9, row citing REQ-ECCA-014 | Same conflict: Q2 |

### 5.3 Reading of the totals

- The OUT OF REACH share is large because most of what firms sell under an industry name is a
  programme inside a regulated or physical organisation. That is not a weakness of the mapping; it
  is the boundary of a coding agent, and §9 turns it into rules.
- Every EXISTS row is generic. In no industry does an Emberdoor asset today carry domain content.
- The GAP rows cluster in two places: evidence for regulated software products (healthcare,
  robotics, automotive, aerospace) and industry data conventions (health-data exchange, product
  identifiers, education and food data). Both are data-shaped, which is the argument of §6.

## 6. Design decision: is an industry a department, a pack, or both?

### 6.1 The decision

**An industry is a pack. Two departments exist beside the packs, and neither is "an industry".**

1. **Every industry is an industry pack**: a data file that any department loads when the
   project's `sector.*` and `product.*` facts say so. It holds what is specific to the industry
   and belongs to nobody else: the facts and the questions that establish them, the glossary, a
   lens for each existing role, the list of records the industry expects with the role that owns
   each, references to law and standards, the words Emberdoor must never use, and what makes sense
   at personal-project scale.
2. **One department owns the packs and the assurance work they imply**: `emberdoor-industry`
   **(new plugin; proposed name, Q3)**. Its owner is the person accountable for a regulated
   product's quality and regulatory evidence — the function the engineering firms publish as
   "Quality Management & Regulatory Affairs" (BER-MED) and "Quality & Regulatory Assurance"
   (LTTS-MED), and IQVIA as regulatory, quality and safety compliance (IQV-COMP). In a personal
   project it is the maintainer in that role.
3. **One department owns engineering of software that moves physical things**:
   `emberdoor-robotics` **(new plugin; proposed name, Q3)**, for robot and embedded software. Its
   owner is the robotics or embedded engineer.
4. **The remaining twelve industry packs have no department.**

### 6.2 Justification

**Why a pack.**

- *The firms do it this way.* Industry is the second axis over horizontal service lines (§2.3
  item 1). An industry page re-sells the firm's ordinary services with industry content. A
  department per industry would copy each existing Emberdoor department fourteen times.
- *The owner test fails for an industry department* (ROADMAP §3.1: "would the person who opens
  that plugin today run this new check as part of the same job?"). A privacy check on health data
  is run by the person who opens `emberdoor-legal`; a payer-interface contract is designed by the
  person who opens `emberdoor-dev`; a health-app launch is planned by the person who opens
  `emberdoor-growth`. "Healthcare" names no single owner; it changes what each owner must know.
- *The roadmap already treats regulation and stacks as data.* Jurisdiction, tax and standard packs
  (M12), stack packs (M104) and the standards catalogue (M71) all encode "what applies" as dated
  data loaded by facts. `sector.*` facts already gate controls (§5.2). An industry is the same
  shape one level up: it selects which law controls, which standards and which records apply.
- *It bounds the role-file risk.* The 2026-10-29 fleet audit found 47 of 121 role files never
  used. Fourteen industries with even four roles each would add fifty-six files. Packs add zero agents
  per industry; a role's industry knowledge is a lens inside the pack (REQ-CONS-IND-005).

**Why composition and not a pack full of controls.** An industry pack that carried its own copy of
MDR controls or IEC 62304 requirements would duplicate two owners: law stays in `emberdoor-legal`
packs and is only linked (D21), and standards live as `kind: standard` packs or catalogue rows
under `adopts.*` facts with `edition`, `class` and `certifiable` (ROADMAP §4.7, §4.14.1). The
industry pack therefore **references** law controls and catalogue ids and holds none of either
(REQ-CONS-IND-003). The alternative — a self-contained pack — was rejected because two copies of
one control drift, and because the dangerous values (`certifiable`, editions) would then exist in
two places with two review dates.

**Why two departments anyway.** The owner test passes twice:

| Candidate owner | Would an existing plugin's owner do this job? | Result |
|---|---|---|
| The person who keeps a regulated product's evidence: intended-purpose record, hazard-to-control-to-verification trace, lifecycle records, change records, the index of what a submission or a technical file needs | Counsel (`emberdoor-legal`) reviews obligations and does not keep a design history. The quality manager of `emberdoor-standards` (planned, M55) runs a management system across the organisation; this job is per product and per release. The application engineer (`emberdoor-dev`) writes the code and is the party whose work is being evidenced | New owner → `emberdoor-industry`. It also owns the pack data, because pack content is this person's knowledge |
| The engineer of robot and embedded software | The application engineer of `emberdoor-dev` does not cross-compile firmware, launch a robot graph or run a simulation gate; "deploy" here ends in physical motion, which no rollback undoes — the same argument that gave mobile its own plugin (ROADMAP §3.3, `emberdoor-mobile`: "Store release has no rollback") | New owner → `emberdoor-robotics` |
| A "healthcare engineer", a "banking engineer", a "retail engineer" | Yes: health, banking and retail software is written, tested, deployed and reviewed by the existing departments with the pack loaded | No department |

This matches the firms' own structure: regulated product engineering is the one place where a
separate organisation appears (§2.3 item 2), and quality-and-regulatory work is the one function
the specialists publish as its own service.

**Why the gates are in the kernel.** The rule that Emberdoor never claims safety, clinical validity
or clearance must hold when `emberdoor-industry` is disabled. The roadmap's own reasoning applies
("a gate must not disappear when a vertical is disabled", §3.2; the engagement gate, §3.4). The
claim check, the human-decision check, the protected-data rule and the actuation rule class are
therefore proposed for `emberdoor-core`, with their data supplied by packs (REQ-CONS-IND-008 to
-012).

### 6.3 Alternatives considered and rejected

| Alternative | Rejected because |
|---|---|
| One plugin per industry (`emberdoor-health`, `emberdoor-banking`, …) | Fourteen plugins, each re-hosting every department's work; fails the owner test; multiplies role files against the audit finding |
| Industry content inside each existing plugin (a health section in `privacy-engineer`, another in `integration-architect`, …) | The same fact (a standard's edition, a term's definition) would be written in many agent bodies with no single review date; an agent body cannot be loaded by fact |
| Industry packs hosted by `emberdoor-standards` | That plugin does not exist yet and is deferred (D24). Its owner test is adoption of a voluntary standard; an industry is not adopted, it is a fact about the product and its market. An industry pack also references law and stack content, which are not standards |
| Industry packs hosted by `emberdoor-legal` | Counsel does not own a robot's simulation evidence or a glossary of clinical terms |
| Fold robot and embedded software into `emberdoor-dev` | The owner differs, and R13 already records `emberdoor-dev`'s size as a risk |
| A robotics industry pack only, no engineering department | The pack can say which records are expected; it cannot review a launch graph or a firmware build. Without the engineering roles the robotics pack would produce `undetermined` for most of its evidence |
| A healthcare engineering department | Health software is ordinary software plus evidence. The evidence owner is `emberdoor-industry`; no distinct engineering owner was found |

## 7. Requirements — the industry-pack mechanism and the two departments

**Story map.** Backbone, in the order a person with a project in a regulated or physical industry
lives it:

```
Declare        →  Load            →  Work                →  Evidence            →  State             →  Hand over
(what is the      (which pack,       (each department       (which records the     (what Emberdoor may     (to the professional
 product, for      which law and      works with the         industry expects,      say about them)       who decides)
 whom, where)      standards rows)    industry lens)         who owns each)

Walking skeleton (first release, one thin slice through every activity):
Declare : sector and product facts in the profile, unknown stays unknown        REQ-CONS-IND-001, -004
Load    : one industry pack kind, composed of references, loaded by fact         REQ-CONS-IND-002, -003
Work    : the pack's record list reaches the departments as an index             REQ-CONS-IND-007, -024
Evidence: requirement → design → test → release trace; hazard → control → test   REQ-CONS-IND-025, -036, -037
State   : closed state vocabulary; forbidden claims; human-decision fields       REQ-CONS-IND-008, -009, -010
Hand over: the index names the human owner of each open record                   REQ-CONS-IND-026

Later: lenses, glossary, pack authoring, init proposal, limits page, robotics engineering roles,
       the outline packs.
```

**Conventions for every requirement below.**

- Owner: the maintainer, Federico Calò, who decides whether each is satisfied.
- Priority is MoSCoW. `must` means the industry mechanism is not released without it. Share of
  `must`: counted in §12; effort was not estimated (this analyst does not estimate), so the 60 %
  ceiling is applied to the **count**, which is a proxy and is said to be one.
- `tracesTo` lists only documents read for this analysis. No test exists for any requirement here:
  the traceability command of §12 was run and reports the coverage gap as the full set.
- A value the maintainer has not given is a numbered question (§11), never a number in the text.
- New paths are marked **(new)**. "The pack" means an industry pack unless said otherwise.

### 7.A The pack mechanism (kernel and pack format)

#### REQ-CONS-IND-001 · Industry membership is a profile fact in the existing `sector.` and `product.` namespaces

- **Kind / priority:** functional / must. **tracesTo:** `PACK-FORMAT.md` §4; `PACK-FORMAT.v2.md` §4; ROADMAP §4.7.
- **User story:** As a person starting a project in a regulated industry, I want to state once what the product is and which industry it belongs to so that each department loads the same industry content.
- **Requirement:** The profile vocabulary gains these facts, added to the vocabulary table and to the profile section of `compliance-engine.md` in the same change. `sector.`: `life-sciences`, `medical-device`, `robotics`, `automotive`, `aerospace`, `retail`, `consumer-goods`, `media`, `logistics`, `real-estate`, `construction`, `agriculture`, `food`. `product.`: `medical-purpose` (a human has declared an intended medical purpose), `physical-actuation` (the software commands motion or energy in the physical world), `safety-function` (a named human has declared that the software fulfils a safety function), `embedded-firmware`, `autonomous-mobile`, `aerial`, `learning-component` (behaviour changes with data after release). `data.`: `real-patient` (records of identifiable patients are present in the working tree or reachable from it). `users.`: `near-machine` (people other than the developer are within reach of the machine while it runs). `org.`: `gxp-system` (the software creates, changes or keeps records a medicines or device regulator requires; REQ-CONS-IND-042). The eleven existing `sector.` facts are unchanged.
- **Configuration surface:** `.emberdoor/compliance/profile.json`, the existing file.
- **Acceptance criteria:**
  - Given a profile with `sector.medical-device: true`, When `emberdoor packs show industry/healthcare --profile .emberdoor/compliance/profile.json` runs, Then the output states that the pack applies and names the deciding fact.
  - Given a pack that references `sector.medtech`, a fact absent from the vocabulary, When `node scripts/validate-assets.mjs` runs, Then it exits non-zero and names the pack and the fact.
  - Given a profile where `product.safety-function` is absent, When any pack predicate that names it is evaluated, Then the result is `undetermined` and the output lists the question that would settle it; it is not treated as `false`.

#### REQ-CONS-IND-002 · A pack kind for industries in a new pack version, with `pack.v2` unchanged

- **Kind / priority:** constraint / must. **Authority:** CLAUDE.md "Never edit a published contract schema; add `vN+1`"; ROADMAP §4.7. **tracesTo:** `plugins/emberdoor-core/schemas/pack.v2.schema.json`; ROADMAP M104.
- **Requirement:** `pack.v3.schema.json` **(new)** adds `kind: industry` (and reserves the stack kind M104 plans, so that one new version serves both: Q4). An industry pack has, beside the `pack` header fields of `pack.v2`: `appliesWhen` (facts of REQ-CONS-IND-001; `always: true` is rejected), `questions[]`, `references[]` (REQ-CONS-IND-003, -013), `glossary[]` (-006), `lenses[]` (-005), `records[]` (-007), `decisions[]` (-010), `boundary` (-009), `protectedData` (-011), `actuation` (-012), `scale` (-014), `checks[]` in the `pack.v2` check shapes. It has **no** `controls[]`.
- **Acceptance criteria:**
  - Given the tree after the change, When `git diff --stat <base> -- plugins/emberdoor-core/schemas/pack.v2.schema.json` runs, Then it prints nothing.
  - Given an industry fixture pack containing a `controls` key, When the pack is validated, Then validation fails naming the key.
  - Given an industry fixture pack with `appliesWhen: {always: true}`, When it is validated, Then validation fails with the reason that an industry never loads unconditionally.

#### REQ-CONS-IND-003 · An industry pack references law and standards and contains neither

- **Kind / priority:** functional / must. **tracesTo:** ROADMAP §4.14.1 (D21, `legalLinks[]`), §4.7 (`mapsTo`).
- **User story:** As the maintainer of the packs, I want one place per law control and per standard edition so that a correction is made once.
- **Requirement:** Each `references[]` row is one of: `{law: "<packId>#<controlId>"}` pointing at a control in a loaded `emberdoor-legal` pack; `{standard: "<catalogue id>"}` pointing at a standards-catalogue row (M71) or, until the catalogue exists, at a row of the pack's own `pendingStandards[]` list holding designation, publisher, `source`, `checkedOn` and `edition` or `unknown`; `{stack: "<packId>"}` pointing at a stack pack (M104). The pack lint rejects a row whose target does not resolve, and rejects any text field in the pack that restates a control's `requirement` text from a law pack.
- **Acceptance criteria:**
  - Given the healthcare pack with a reference `eu#<id of an existing sector.health control>`, When the pack lint runs, Then it exits 0 and prints the resolved control title.
  - Given a reference to `eu#no-such-control`, When the pack lint runs, Then it exits 1 naming the row.
  - Given `emberdoor-legal` disabled, When the industry pack loads, Then each `law` reference is reported as `unresolved: legal pack not loaded` and no record depending on it is reported in any state other than `undetermined`.

#### REQ-CONS-IND-004 · Unknown industry facts produce questions, not assumptions

- **Kind / priority:** functional / must. **tracesTo:** `PACK-FORMAT.v2.md` §4 ("Unknown never collapses into false").
- **Requirement:** Each fact a pack's `appliesWhen` or record predicate names has one `questions[]` entry: the question text, who can answer it (a role), and what changes with each answer. When a fact is `unknown`, the loader output lists those questions. No agent or skill sets a `sector.`, `product.medical-purpose`, `product.safety-function` or `data.real-patient` fact to `true` or `false` without a `decidedBy` human name recorded beside it in the profile's provenance block **(new key `provenance` in the profile file; Q5)**.
- **Acceptance criteria:**
  - Given a repository with a file importing a FHIR client library and no profile, When `/emberdoor-industry:profile-sector` runs, Then `sector.health` is proposed as `unknown` with the evidence path and the question, and the profile file is unchanged.
  - Given the same run with `--apply` and no human answer recorded, When the skill finishes, Then the profile file is still unchanged and the output says which answers are missing.
  - Given a profile where `product.medical-purpose: false` carries `decidedBy` and `decidedOn`, When the healthcare pack is evaluated, Then device-software records are reported `not-applicable` with that decision cited.

#### REQ-CONS-IND-005 · Role lenses deliver industry knowledge to existing agents

- **Kind / priority:** functional / should. **tracesTo:** AUTHORING.md §2 (context firewall), §9; brief §6 (47 of 121 role files unused).
- **Requirement:** `lenses[]` rows are `{agent, text, glossaryTerms[], records[]}`. `agent` must name an agent that exists in an enabled plugin. When that agent is dispatched in a project where the pack is loaded, its briefing contains the lens text. The lens size limit is a configuration value (Q8). No industry adds an agent file for a role an existing agent can take with a lens.
- **Acceptance criteria:**
  - Given a pack lens naming `privacy-engineer`, When `node scripts/validate-assets.mjs` runs, Then it passes; Given a lens naming an agent that does not exist, Then it fails naming the pack and the agent.
  - Given a lens longer than the configured limit, When the pack lint runs, Then it exits 1 with the measured size.

#### REQ-CONS-IND-006 · The pack's glossary is offered as glossary-fact candidates

- **Kind / priority:** functional / could. **tracesTo:** AUTHORING.md §3; `plugins/emberdoor-core/skills/memory`.
- **Requirement:** `glossary[]` rows carry `term`, `definition` in Emberdoor's own words, `source`, `checkedOn`. A definition taken from a standard obeys the quotation limit (D20). The terms become `fact.v1` candidates of type `glossary` for `memory-curator`; nothing is written to memory without the curator.
- **Acceptance criteria:**
  - Given a glossary row without `source`, When the pack lint runs, Then it exits 1.

#### REQ-CONS-IND-007 · The pack lists the records the industry expects, each with an owner role and an observability class

- **Kind / priority:** functional / must. **tracesTo:** ROADMAP §4.14.3 (evidence by construction), §4.7 (`repoObservable`).
- **User story:** As the person accountable for a product's evidence, I want one list of the records my industry expects and where each one is so that I know what is missing before a professional reviews it.
- **Requirement:** `records[]` rows carry: `id`; `title`; `purpose` in Emberdoor's words; `ownerRole`; `appliesWhen`; `locate` (a `glob`, `json-path` or `ask:`); `repoObservable` (`full`, `partial`, `none`); `freshness` (the event after which the record is stale, expressed as a repository event such as "a commit touching `<glob>` after the record's last change", never as a day count unless the user configures one); `references[]`. `/emberdoor-industry:index-evidence` evaluates the rows into `evidence-index.v1` (REQ-CONS-IND-026).
- **Acceptance criteria:**
  - Given a fixture with a risk file present and a software-release record absent, When the index is built, Then the first row is `present` with its path and the second `missing` with its owner role.
  - Given a record with `repoObservable: none` and no attestation file, When the index is built, Then its state is `undetermined` with the `ask:` text; it is not `missing` and not `present`.
  - Given a record whose `locate` file is unreadable, When the index is built, Then the command exits 2 and the row is `could-not-measure`.

#### REQ-CONS-IND-008 · Record states come from one closed vocabulary that contains no verdict word

- **Kind / priority:** functional / must. **tracesTo:** ROADMAP §4.14 ("evidence-complete, not compliant"; "`attested`, never `pass`"); brief §5.
- **Requirement:** The states of a record are exactly `present`, `missing`, `stale`, `attested`, `undetermined`, `not-applicable`, `could-not-measure`. The roll-up of an index is exactly `evidence-complete` (no row is `missing`, `stale`, `undetermined` or `could-not-measure`) or `evidence-incomplete`. `evidence-index.v1` encodes both as enums. A kernel write guard denies a write under `.emberdoor/industry/` whose JSON holds another value in a `state` or `rollup` field.
- **Acceptance criteria:**
  - Given an agent writing `{"state": "compliant"}` to `.emberdoor/industry/index.json`, When the write is attempted, Then it is denied and the denial names the field and the allowed values.
  - Given an index whose rows are `present` or `attested` or `not-applicable`, When the roll-up is computed, Then it is `evidence-complete` and the output carries the fixed sentence of REQ-CONS-IND-018.
  - Given an index with one `attested` row, When it is rendered, Then that row shows who attested and when, and the roll-up line states the count of attested rows separately from `present` rows.

#### REQ-CONS-IND-009 · Forbidden claims are data, checked mechanically

- **Kind / priority:** functional / must. **tracesTo:** brief §5 and the slice task ("it must never claim safety, clinical validity or regulatory clearance"); ROADMAP §10, `fact-0006` as cited in §4.14.
- **Requirement:** `plugins/emberdoor-core/data/claim-rules.json` **(new)** holds the base list of claim patterns no Emberdoor artefact may assert about the user's product: that it is safe, clinically valid, effective, certified, cleared, approved, compliant, conformant or validated, and that a risk is acceptable. A pack's `boundary.forbiddenClaims[]` adds industry patterns. A check `industry-claims` **(new, script kind, run by the kernel check runner)** scans (a) every file under `.emberdoor/industry/` and `.emberdoor/blackboard/` written in the run and (b) the user-facing paths in `industry.claimScanPaths`. A match is a finding unless it is inside a quotation with an attributed third-party source or inside a human attestation record. The check ships in `emberdoor-core` so that disabling `emberdoor-industry` does not remove it.
- **Configuration surface:** `industry.claimScanPaths[]`; an override needs an entry in `.emberdoor/overrides.json` with reason and expiry, as other gates do.
- **Acceptance criteria:**
  - Given a README under a scanned path containing "clinically validated" with no attributed source, When the check runs, Then it exits 1 and prints file, line and the rule id.
  - Given the same phrase inside a block quote followed by an attribution to a named third-party document, When the check runs, Then it exits 0 and lists the match as `quoted`.
  - Given a scanned path that does not exist, When the check runs, Then it exits 2 with `could-not-measure`.

#### REQ-CONS-IND-010 · Decisions that belong to a human are recorded with a human name, and nothing else satisfies them

- **Kind / priority:** functional / must. **tracesTo:** brief §5; STD-CELLAR-MDR (manufacturer's intended purpose and classification); STD-CELLAR-MACH (risk assessment).
- **Requirement:** `decisions[]` rows in a pack name the decisions Emberdoor never takes: intended purpose; whether the product is a device or a machine in the legal sense; its class; the regulatory route; whether a hazard's residual risk is acceptable; whether a function is a safety function and at what integrity target; release for use on people or near people. Each has a record file under `.emberdoor/industry/decisions/` **(new, tracked in git; new public surface, Q16)** with front matter `decision`, `decidedBy`, `role`, `decidedOn`, `basis[]`. A check `human-decision` fails a record whose `decidedBy` is empty, equals an agent name from an enabled plugin, or equals the literal strings `claude`, `assistant`, `agent` or `emberdoor` in any letter case.
- **Acceptance criteria:**
  - Given a classification record with `decidedBy: product-assurance-engineer`, When the check runs, Then it exits 1 naming the record.
  - Given a record with a person's name and a date not in the future, When the check runs, Then it exits 0.
  - Given a pack decision with no record file, When the evidence index is built, Then every record whose predicate depends on that decision is `undetermined` and the index lists the decision as open with its `ownerRole`.

#### REQ-CONS-IND-011 · Paths declared as real personal health data are not read into context

- **Kind / priority:** functional / must. **tracesTo:** STD-CELLAR-GDPR (special categories); STD-ECFR-45-164X; `plugins/emberdoor-core/hooks/guard-write.mjs`, `guard-bash.mjs`.
- **Requirement:** When `data.real-patient` is `true` or `unknown` and a pack with `protectedData` is loaded, the kernel denies `Read`, and denies `Bash` commands whose arguments name a path, for paths matching `industry.protectedDataPaths`. The denial text says how to work instead: with synthetic or de-identified fixtures whose provenance is recorded. When the fact is `true` and `industry.protectedDataPaths` is empty, session start prints one warning that no path is protected.
- **Configuration surface:** `industry.protectedDataPaths[]` (globs).
- **Acceptance criteria:**
  - Given `industry.protectedDataPaths: ["data/patients/**"]`, When an agent calls `Read` on `data/patients/a.json`, Then the call is denied and the denial names the config key.
  - Given the same configuration, When an agent calls `Read` on `data/synthetic/a.json`, Then the call proceeds.
  - Given `data.real-patient: unknown` and the healthcare pack loaded, When a session starts, Then the question of REQ-CONS-IND-004 for that fact is printed once.

#### REQ-CONS-IND-012 · Commands that can move a physical system are a named rule class that always asks

- **Kind / priority:** functional / must. **tracesTo:** `plugins/emberdoor-core/hooks/guard-bash.mjs`; ROADMAP §4.6 (authorization gate) and §9 ("no hook can gate a physical action").
- **Requirement:** A pack's `actuation.commandPatterns[]` lists command shapes that can energise, move or re-program hardware (flashing a device, launching a robot graph outside a declared simulation, publishing to a command topic, driving a serial or fieldbus port). When `product.physical-actuation` or `product.embedded-firmware` is `true` or `unknown` and such a pack is loaded, `guard-bash` classifies a matching command as `physical-actuation` and escalates to the user on every occurrence; `enforcement` settings cannot lower it to silent allow. The prompt states that Emberdoor cannot observe the physical world and cannot tell a simulator from a machine. The pattern list is pack data with `source` and `checkedOn` per row.
- **Configuration surface:** `industry.actuation`: `ask` (default) or `deny`.
- **Acceptance criteria:**
  - Given the robotics pack loaded and a command matching a flashing pattern, When the agent runs it, Then the user is asked and the prompt carries the fixed statement.
  - Given `industry.actuation: deny`, When the same command runs, Then it is denied.
  - Given a profile with `product.physical-actuation: false` decided by a named human, When the same command runs, Then the class does not fire and the action ledger records the deciding fact.

#### REQ-CONS-IND-013 · Every reference in a pack is dated, and an undated edition is `unknown`

- **Kind / priority:** non-functional / must. **tracesTo:** CLAUDE.md ("Never assert a version number … or legal citation that was not verified"); ROADMAP §4.14.1, M81; §4 of this document.
- **Requirement:** Maintainability of pack data, measured as the count of `references[]` and `pendingStandards[]` rows lacking any of `source` (URL), `checkedOn` (date) and `edition` (a value read at `source`, or the literal `unknown` with `searched[]`), must be 0 in each shipped pack, on every run of `node scripts/validate-assets.mjs`, measured by that script. A row's `expires` date is read by the edition-watch job (M81) when it exists. Where the publisher's current edition and the edition a regulator names differ, the row holds both, each with its own source (the FHIR R5 / Release 4.0.1 case of §4.1 is the fixture).
- **Acceptance criteria:**
  - Given a pack row `{standard: "iec-62304", edition: "1.1"}` without `source`, When the validator runs, Then it fails naming the row.
  - Given a row with `edition: "unknown"` and a non-empty `searched[]`, When the validator runs, Then it passes and the limits page lists the row as unread.
  - Given a row whose `checkedOn` is later than the run date, When the validator runs, Then it fails.

#### REQ-CONS-IND-014 · Each pack says what applies at personal-project scale

- **Kind / priority:** functional / should. **tracesTo:** ROADMAP §4.9 (scale profiles, M16); brief §5.
- **Requirement:** Each `records[]` row carries `scale[]` from `solo`, `sme`, `enterprise`. Under `scale: solo` the index lists only `solo` rows and prints the count of rows hidden by scale with the reason. A pack's `scale.notes` states which parts of the industry's work cannot be done by one person at all (the list in §10).
- **Acceptance criteria:**
  - Given `scale: solo`, When the healthcare index is built, Then no row whose `scale` lacks `solo` appears and the footer states how many were hidden.

#### REQ-CONS-IND-015 · Packs are authored through one skill and one lint

- **Kind / priority:** functional / should. **tracesTo:** `PACK-FORMAT.v2.md` §6; `.foundry/runbooks/author-new-plugin.md`.
- **Requirement:** `/emberdoor-industry:author-industry-pack <industry-id>` produces a pack file and a source ledger in the form of §1.3–§1.4 of this document (id, URL, HTTP status, date). `emberdoor packs lint <file>` **(new subcommand, or an extension of the existing pack validation: Q9)** applies REQ-CONS-IND-002, -003, -005, -006, -013 and the quotation limit D20. A runbook `author-industry-pack` is added after the first pack is written.
- **Acceptance criteria:**
  - Given a pack citing a URL with no ledger row, When the lint runs, Then it exits 1.

#### REQ-CONS-IND-016 · `emberdoor init` proposes industry packs from repository evidence and enables none without confirmation

- **Kind / priority:** functional / should. **tracesTo:** ROADMAP M104 exit criteria.
- **Requirement:** Each pack has `detect[]` hints (file globs, manifest keys, dependency names). `emberdoor init` prints, per proposed pack, the evidence found and the facts it would need; it writes nothing until the user confirms each pack.
- **Acceptance criteria:**
  - Given a fixture repository with a robot-description file and a firmware build manifest, When `emberdoor init` runs non-interactively, Then the robotics pack is proposed with both paths and the profile file is unchanged.

#### REQ-CONS-IND-017 · The limits page lists industries without a pack and standards without a reading

- **Kind / priority:** functional / should. **tracesTo:** ROADMAP M89 (published limits), M104 ("lists every stack with no pack").
- **Requirement:** The limits page is generated from the pack directory and from `plugins/emberdoor-industry/data/industries.json` **(new)**, which holds the normalised industry list of §2.2. It lists, per industry: pack shipped or not; count of `unknown` editions; the OUT OF REACH classes of §5.1.
- **Acceptance criteria:**
  - Given an industry in the list with no pack file, When the site is built, Then the page shows it as "no pack".

#### REQ-CONS-IND-018 · Every artefact generated under an industry pack carries the same fixed statement

- **Kind / priority:** functional / must. **tracesTo:** brief §5; ROADMAP §4.14 ("What it never does").
- **Requirement:** Each `evidence-index.v1`, each rendered index and each trace report carries one fixed statement, kept in `claim-rules.json` and not paraphrased by agents: that the artefact lists records and their presence; that it is not a statement of safety, clinical validity, conformity or clearance; that Emberdoor is not a qualified or validated tool under the lifecycle standards the pack references; and that the named owners decide. `industry-claims` (REQ-CONS-IND-009) fails an artefact of these types that lacks the statement byte for byte.
- **Acceptance criteria:**
  - Given an index file with the statement removed, When `industry-claims` runs, Then it exits 1 naming the file.
  - Given an index file with the statement present, When it runs, Then it exits 0.
  - Given a statement altered by one character, When it runs, Then it exits 1.

#### REQ-CONS-IND-019 · A change of an industry fact is signalled to the departments

- **Kind / priority:** functional / could. **tracesTo:** ROADMAP §4.2 (`signal.v1`, `change-impact.v1`, M15).
- **Requirement:** When a `sector.`, `product.` or `data.real-patient` fact changes value in the profile, a `signal.v1` (M15) is written naming the fact, the old and new value, `decidedBy`, and the departments whose lenses or records change. Until M15 ships, the change is listed in the next evidence index under "facts changed since the last index".
- **Acceptance criteria:**
  - Given a profile change from `product.medical-purpose: unknown` to `true`, When the next index is built, Then the header lists that change with its `decidedBy`.

### 7.B Department `emberdoor-industry` — industry practice and regulated-product assurance

#### REQ-CONS-IND-020 · A plugin `emberdoor-industry` hosts the industry packs and the assurance roles

- **Kind / priority:** functional / must. **tracesTo:** ROADMAP §3.1, §3.3; `.foundry/runbooks/author-new-plugin.md`.
- **Requirement:** `plugins/emberdoor-industry/` **(new)**, `incubating`, `defaultEnabled: false`, listed in `.claude-plugin/marketplace.json` and `profiles/full.json`, depending on the kernel's current minor (runbook trap 7). Contents: `packs/*.json` (industry kind), `data/industries.json`, three agents (REQ-CONS-IND-021 to -023), six skills (-024, -025 and the four named there), tests under `test/*.test.mjs`. It registers **no** hook: its gates are kernel checks and guard rules (REQ-CONS-IND-008 to -012), so that disabling the plugin removes none. The plugin count rises by one and the thirteen places of runbook trap 5 are updated in the same change.
- **Acceptance criteria:**
  - Given the plugin added, When `node scripts/validate-assets.mjs` runs, Then it ends with "All assets conform to AUTHORING.md." and the tally shows the plugin count one higher than the baseline recorded at step 1 of the runbook.
  - Given `emberdoor-industry` disabled in a project with the healthcare facts set, When a write of `{"state":"compliant"}` under `.emberdoor/industry/` is attempted, Then it is still denied.
  - Given the plugin's `hooks/` directory, When it is listed, Then it is absent or holds no `hooks.json` entry.

#### REQ-CONS-IND-021 · Agent `industry-profiler`

- **Kind / priority:** functional / should.
- **Requirement:** `plugins/emberdoor-industry/agents/industry-profiler.md`. *When to use:* a project has no sector or product facts, or a pack reports `unknown` facts. *What it does:* finds repository evidence for each fact (dependencies, file types, documents), states it with paths, writes the open questions, proposes packs; never sets a fact. *Model class:* `sonnet` / `medium` (review). *Tools:* `tools:` omitted so the `emberdoor` MCP tools are inherited; `disallowedTools: Write, Edit`. *Contracts:* consumes the profile file; emits `review.v1` with one `finding.v1` per fact to `.emberdoor/blackboard/<wave>/industry-profiler.json`; returns the path and at most 300 tokens. *Reason to exist:* it is the only role whose task is to keep an industry fact `unknown` until a human decides; `compliance-engine` derives facts for a legal assessment and marks derived facts unknown, but does not own the question list or pack proposal. *Usage signal:* dispatches per project in which at least one industry pack is loaded, per 90 days; **retire rule:** zero dispatches across the measured projects for two consecutive windows moves its task into the `profile-sector` skill body and deletes the agent file (window length: Q10).
- **Acceptance criteria:**
  - Given the agent file, When `emberdoor models audit` runs, Then it exits 0 for this agent.
  - Given a dispatch on a fixture with no profile, When it returns, Then the profile file is byte-identical to before.

#### REQ-CONS-IND-022 · Agent `regulatory-evidence-analyst`

- **Kind / priority:** functional / should.
- **Requirement:** `plugins/emberdoor-industry/agents/regulatory-evidence-analyst.md`. *When to use:* a human has recorded a regulatory route (REQ-CONS-IND-010) and wants to know which records that route expects and which exist. *What it does:* reads the pack's `records[]` and references, evaluates each against the repository, builds `evidence-index.v1`, and lists candidates of `kind: regulatory` for `emberdoor-legal` rather than deciding them. *Model class:* `opus` / `high` (legal analysis). *Tools:* inherited; `disallowedTools: Write, Edit, NotebookEdit`, as the `emberdoor-legal` agents declare. *Contracts:* consumes `requirement.v1`, `compliance-check.v1`, `check-result.v1`; emits `evidence-index.v1`. *Does not:* choose a route, classify a product, or say whether a record's content is adequate. *Reason to exist:* the only role that maps a declared route to expected records; `compliance-engine` assesses law controls one by one and has no notion of a product file. *Usage signal:* `evidence-index.v1` artefacts produced per project with a recorded route, per 90 days; same retire rule, folding into the `index-evidence` skill.
- **Acceptance criteria:**
  - Given a fixture with no route record, When the agent is dispatched, Then it returns the open decision and produces no index.

#### REQ-CONS-IND-023 · Agent `product-assurance-engineer`

- **Kind / priority:** functional / must.
- **Requirement:** `plugins/emberdoor-industry/agents/product-assurance-engineer.md`. *When to use:* before a release of software under a loaded industry pack with `product.medical-purpose`, `product.safety-function` or `product.physical-actuation` true or unknown. *What it does:* builds and checks the two traces — requirement → design decision → test → release, and hazard → control → verification — from `requirement.v1`, `adr.v1`, test identifiers and `risk.v1`; reports each broken link; drafts the change record for the release from the commit range. *Model class:* `sonnet` / `medium`. *Tools:* inherited (it writes trace files under `.emberdoor/industry/`). *Contracts:* consumes `requirement.v1`, `adr.v1`, `risk.v1`, `check-result.v1`; emits `check-result.v1` per trace check and one `review.v1`. *Does not:* judge whether a hazard list is complete, whether a control is sufficient or whether a test proves the requirement. *Reason to exist:* no existing agent owns a cross-artefact trace; `requirements-analyst` reports requirement-to-test gaps only, `risk-manager` owns project risk, not product hazards. *Usage signal:* trace runs per release tag in projects with those facts; a release tag with no trace run in such a project is itself reported by `stop-verify` as a missed use (Q11 asks whether that should gate).
- **Acceptance criteria:**
  - Given a fixture where one requirement has no test identifier, When the agent runs, Then a `check-result.v1` with exit class 1 names the requirement.
  - Given a fixture where every link resolves, When it runs, Then the review states the count of links checked and carries the statement of REQ-CONS-IND-018; it contains none of the patterns of `claim-rules.json`.
  - Given a hazard whose control references a test file that does not exist, When it runs, Then the link is reported broken and the hazard's state is `missing` verification, not `present`.

#### REQ-CONS-IND-024 · Skill `/emberdoor-industry:index-evidence`

- **Kind / priority:** functional / must.
- **Requirement:** Invocation `/emberdoor-industry:index-evidence [<pack-id>] [--route <decision-id>] [--json]`. Returns `evidence-index.v1` at `.emberdoor/industry/index.json` and a rendered table. Exit classes 0 (`evidence-complete`), 1 (`evidence-incomplete`), 2 (`could-not-measure`). With no pack loaded it stops and lists the facts that would load one.
- **Acceptance criteria:**
  - Given the healthcare fixture with two records missing, When the skill runs, Then exit class is 1 and both rows name an `ownerRole`.
  - Given no industry pack loaded, When it runs, Then it produces no index and exits 2 with the fact list.
  - Given a pack with zero applicable records under the current facts, When it runs, Then the roll-up is `evidence-complete` with the note "0 applicable records" and the hidden-by-fact count.

#### REQ-CONS-IND-025 · Skills for traces, decisions and packs

- **Kind / priority:** functional / must.
- **Requirement:** Five further skills, each with its artefact:

  | Invocation | Returns |
  |---|---|
  | `/emberdoor-industry:profile-sector [--apply]` | `review.v1` with a `finding.v1` per fact; with `--apply` and recorded human answers, a patch to the profile file |
  | `/emberdoor-industry:trace-lifecycle [--range <a>..<b>]` | `check-result.v1` per trace check; `review.v1`; `.emberdoor/industry/trace.json` |
  | `/emberdoor-industry:trace-hazards` | `check-result.v1` per hazard link; proposed `risk.v1` entries for hazards with no control, never written without confirmation |
  | `/emberdoor-industry:record-decision <decision-id>` | a decision record file from the template, with empty `decidedBy` for the human to fill |
  | `/emberdoor-industry:author-industry-pack <industry-id>` | a pack file and its source ledger (REQ-CONS-IND-015) |

- **Acceptance criteria:**
  - Given `/emberdoor-industry:record-decision classification`, When it finishes, Then the file exists with `decidedBy:` empty and the `human-decision` check exits 1 on it until a person completes it.
  - Given `/emberdoor-industry:trace-lifecycle` on a repository with no `requirement.v1` artefacts and no `docs/requirements/`, When it runs, Then it exits 2 and names the missing input.
  - Given `/emberdoor-industry:trace-hazards` with a hazard that has a control and a verification, When it runs, Then the link is reported `present` and no `risk.v1` is proposed for it.

#### REQ-CONS-IND-026 · Contract `evidence-index.v1`

- **Kind / priority:** functional / must. **tracesTo:** AUTHORING.md §4, §6 (schema naming); `plugins/emberdoor-core/schemas/`.
- **Requirement:** `plugins/emberdoor-core/schemas/evidence-index.v1.schema.json` **(new)**: `schema`, `producedBy`, `pack`, `packVersion`, `facts` (the values used, with provenance), `openDecisions[]`, `rows[]` (`record`, `state` from REQ-CONS-IND-008, `path` or `ask`, `ownerRole`, `owner` when a person is named, `attestedBy`, `attestedOn`, `references[]`), `rollup`, `hidden` (counts by reason), `statement` (REQ-CONS-IND-018), `generatedOn`. The existing `validate-contract` hook validates it on write.
- **Acceptance criteria:**
  - Given a row with `state: attested` and no `attestedBy`, When the artefact is validated, Then validation fails.
  - Given a valid fixture, When `mcp__plugin_emberdoor-core_emberdoor__contract_validate` is called, Then it passes.
  - Given an index with an empty `rows` array and an empty `openDecisions` array, When validated, Then it passes and `rollup` is `evidence-complete`.

#### REQ-CONS-IND-027 · How `emberdoor-industry` communicates with the other departments

- **Kind / priority:** functional / should. **tracesTo:** `handoff.v2.schema.json`; ROADMAP §6.
- **Requirement:** Handoffs use `handoff.v2` through the blackboard, with these fixed directions:

  | From → to | What crosses | Contract |
  |---|---|---|
  | `emberdoor-pmo` → `emberdoor-industry` | requirements with identifiers | `requirement.v1` |
  | `emberdoor-dev` → `emberdoor-industry` | design decisions, review results, threat model | `adr.v1`, `review.v1`, `risk.v1` |
  | `emberdoor-quality` → `emberdoor-industry` | test plan and test identifiers, check results | `check-result.v1`, `review.v1` |
  | `emberdoor-ops` → `emberdoor-industry` | release tag, artefact digest, SBOM reference | release assets; `check-result.v1` |
  | `emberdoor-data`, `emberdoor-ai` → `emberdoor-industry` | evaluation records for a learning component | `review.v1` |
  | `emberdoor-research` → `emberdoor-industry` | domain brief, glossary candidates, verified claims | `fact.v1` |
  | `emberdoor-industry` → `emberdoor-legal` | regulatory candidates and unresolved `law` references | `finding.v1` in a `handoff.v2` |
  | `emberdoor-industry` → `emberdoor-pmo` | missing records as backlog items; product hazards without controls as risks | `tracker-item.v1`, `risk.v1` (proposed, confirmed by the user) |
  | `emberdoor-industry` → `emberdoor-growth` | the claim rules that launch and positioning copy must pass | `claim-rules.json` path plus pack `boundary` |
  | `emberdoor-industry` → `emberdoor-economics` | the list of external services the declared route needs (assessment, testing, professional review), with no price | input list for `estimate.v1` |
  | `emberdoor-industry` → `emberdoor-robotics` and back | expected records for robot software; simulation and review results | `evidence-index.v1`; `check-result.v1`, `review.v1` |

- **Acceptance criteria:**
  - Given an index with a `missing` record, When the handoff to `emberdoor-pmo` is written, Then it validates as `handoff.v2` and names the record, the owner role and no assignee the user did not give.

#### REQ-CONS-IND-028 · Configuration surface of the mechanism

- **Kind / priority:** functional / should.
- **Requirement:** One block `industry` in `.emberdoor/config.json`: `packs[]` (enabled pack ids), `claimScanPaths[]`, `protectedDataPaths[]`, `actuation` (`ask` or `deny`), `lensMaxTokens` (Q8), `freshnessDays` (unset by default; when unset, freshness is event-based only), `scale` (inherits the project scale). `emberdoor config` (M95) lists each key with its effective value. Config validation rejects an unknown key in the block.
- **Acceptance criteria:**
  - Given `industry.actuation: "allow"`, When configuration is validated, Then it is rejected with the allowed values.

#### REQ-CONS-IND-029 · Each proposed agent carries a usage signal and a retire rule in data

- **Kind / priority:** functional / must. **tracesTo:** brief §6; `plugins/emberdoor-business/skills/audit-agent-fleet`.
- **Requirement:** `plugins/emberdoor-industry/data/role-usage.json` and its `emberdoor-robotics` twin **(new)** hold, per agent: the task it alone fits, the signal (what is counted, from which record), the window, and the retire action. The count is read from Emberdoor's own dispatch records (M100 when shipped; until then, the blackboard artefacts the agent writes). `audit-agent-fleet` reads the file. An agent file without a row fails the validator.
- **Acceptance criteria:**
  - Given an agent file in either plugin with no row in the usage file, When `node scripts/validate-assets.mjs` runs, Then it fails naming the agent.
  - Given a usage file row for an agent that does not exist, When it runs, Then it fails naming the row.
  - Given a project with zero artefacts from an agent over one window, When the fleet audit runs, Then the agent is listed as "no use in window" with the retire action.

### 7.C Department `emberdoor-robotics` — robot and embedded software engineering

#### REQ-CONS-IND-043 · A plugin `emberdoor-robotics` hosts robot and embedded engineering roles

- **Kind / priority:** functional / should. **tracesTo:** ROADMAP §3.1, §3.3 (`emberdoor-mobile` precedent).
- **Requirement:** `plugins/emberdoor-robotics/` **(new)**, `incubating`, `defaultEnabled: false`. Two agents, four skills, tests; no hook (the actuation class is kernel, REQ-CONS-IND-012). It ships no industry pack: the robotics pack lives in `emberdoor-industry`, and the stack content (workspace detection, verify commands) is a stack pack under M104 when that format exists.
- **Acceptance criteria:**
  - Given the plugin enabled without `emberdoor-industry`, When a command matching an actuation pattern runs in a project with `product.physical-actuation: unknown`, Then the kernel still asks, provided the robotics pack data is reachable; if it is not, session start reports "actuation patterns unavailable: robotics pack not loaded".

#### REQ-CONS-IND-044 · Agent `robotics-engineer`

- **Kind / priority:** functional / should.
- **Requirement:** `plugins/emberdoor-robotics/agents/robotics-engineer.md`. *When to use:* writing or reviewing robot software — node and launch-graph structure, message and service interfaces, parameters, lifecycle states, simulation scenarios, recorded-data replay. *Model class:* `sonnet` / `medium`. *Tools:* inherited. *Contracts:* emits `review.v1` with `finding.v1`; `adr.v1` for interface decisions. *Does not:* tune controllers on hardware, declare a robot cell safe, choose safeguards. *Reason to exist:* no agent in `emberdoor-dev` knows a robot graph, and the simulation gate needs a role that produces its evidence. *Usage signal:* reviews per project where a robot workspace is detected, per 90 days; retire rule as REQ-CONS-IND-021, folding into a lens for `solution-architect`.
- **Acceptance criteria:**
  - Given a fixture workspace with a node publishing to a command topic with no rate limit parameter, When `/emberdoor-robotics:review-robot-package` runs, Then a finding names the file and the topic.

#### REQ-CONS-IND-045 · Agent `embedded-engineer`

- **Kind / priority:** functional / could.
- **Requirement:** `plugins/emberdoor-robotics/agents/embedded-engineer.md`. *When to use:* firmware and microcontroller code — build configuration, memory and timing budgets stated by the user, interrupt and concurrency structure, static-analysis and coding-rule tool output, host-side unit tests. *Model class:* `sonnet` / `medium`. *Contracts:* `review.v1`, `finding.v1`. *Does not:* flash a device without the actuation prompt; state conformance to a coding guideline (it reports the tool's findings and their count). *Reason to exist:* firmware review has no owner in `emberdoor-dev`. *Usage signal:* reviews per project where a firmware manifest is detected; same retire rule.
- **Acceptance criteria:**
  - Given a fixture where the configured static-analysis tool is absent, When `/emberdoor-robotics:review-firmware` runs, Then it announces the absence, continues with the checks that need no tool, and marks the tool-based ones `could-not-measure`.

#### REQ-CONS-IND-046 · Skills of `emberdoor-robotics`

- **Kind / priority:** functional / should.
- **Requirement:**

  | Invocation | Returns |
  |---|---|
  | `/emberdoor-robotics:assess-robot-use-case` | `plan.v1` with four waves — assessment, digital proof of concept, physical proof of concept, rollout — each with an exit gate (REQ-CONS-IND-050) |
  | `/emberdoor-robotics:review-robot-package [path]` | `review.v1` with `finding.v1` entries |
  | `/emberdoor-robotics:gate-simulation [--scenarios <dir>]` | `check-result.v1` (REQ-CONS-IND-052) |
  | `/emberdoor-robotics:review-firmware [path]` | `review.v1` with `finding.v1` entries |

- **Acceptance criteria:**
  - Given `/emberdoor-robotics:assess-robot-use-case` on a use case with no stated success measure, When it runs, Then the plan's first gate is open with the question and no later wave is marked ready.

#### REQ-CONS-IND-047 · Configuration surface of `emberdoor-robotics`

- **Kind / priority:** functional / could.
- **Requirement:** Block `robotics` in `.emberdoor/config.json`: `simulation.command` (how the user runs scenarios), `simulation.scenarios` (directory), `simulation.resultGlob` (where results land), `hardwarePaths[]` (paths whose change requires a fresh simulation result), `staticAnalysis.command`. No default command is assumed; unset means the related check is `could-not-measure`.
- **Acceptance criteria:**
  - Given `simulation.command` unset, When `/emberdoor-robotics:gate-simulation` runs, Then it exits 2 naming the key.

#### REQ-CONS-IND-048 · How `emberdoor-robotics` communicates

- **Kind / priority:** functional / should.
- **Requirement:** It receives `requirement.v1` (from `emberdoor-pmo`) and expected records (`evidence-index.v1` from `emberdoor-industry`); it hands `review.v1` and simulation `check-result.v1` to `emberdoor-industry` for the traces, interface `adr.v1` to `emberdoor-dev` (`integration-architect`, `protocol-engineer`), test scope to `emberdoor-quality` (`test-strategist`), build and release needs to `emberdoor-ops` (`pipeline-engineer`, `release-engineer`), and perception-model evaluation requests to `emberdoor-data` (`model-evaluator`).
- **Acceptance criteria:**
  - Given a simulation gate result, When the handoff to `emberdoor-industry` is written, Then it validates as `handoff.v2` and references the `check-result.v1` path.

#### REQ-CONS-IND-049 · Usage signals for the `emberdoor-robotics` agents

- **Kind / priority:** functional / must (if the plugin is built).
- **Requirement:** As REQ-CONS-IND-029, in `plugins/emberdoor-robotics/data/role-usage.json`.
- **Acceptance criteria:**
  - Given either agent file without a usage row, When the validator runs, Then it fails.
  - Given both rows present and both agents present, When it runs, Then it passes.
  - Given the plugin with zero agents, When it runs, Then an empty usage file passes.

### 7.D Totals of the department design

| Department | Plugin | Agents | Skills | Hooks registered | Kernel gates and checks it relies on | New contracts |
|---|---|--:|--:|--:|---|---|
| Industry practice and regulated-product assurance | `emberdoor-industry` (new) | 3 | 6 | 0 | write guard on record states (-008); `industry-claims` (-009, -018); `human-decision` (-010); protected-data read rule (-011) | `evidence-index.v1`; `pack.v3` (kernel) |
| Robot and embedded software engineering | `emberdoor-robotics` (new) | 2 | 4 | 0 | `physical-actuation` rule class (-012); simulation gate check (-052) | none |
| Twelve further industry packs | none (pack only) | 0 | 0 | 0 | the same kernel gates, with each pack's data | none |

Five kernel mechanisms are added to `emberdoor-core` (one write-guard rule, one read rule, one
`guard-bash` rule class, two checks). They are counted here as gates, not as plugin hooks.

## 8. The first packs

Record titles in this section are Emberdoor's own labels. They are not the names or the text of any
standard's deliverables; a pack maps each label to its references with a dated source
(REQ-CONS-IND-013). Every list of records is a **proposal for the pack author to verify against
the referenced texts** with a sector practitioner (Q12): the analyst read the texts cited in §4 and
no licensed standard.

### 8.1 Healthcare and life sciences pack (`industry/healthcare`) — in depth

**Loads when** any of `sector.health`, `sector.life-sciences`, `sector.medical-device`,
`data.health`, `product.medical-purpose` is `true` or `unknown`.

**Facts and the questions that settle them.**

| Fact | Question (who answers) | What changes |
|---|---|---|
| `product.medical-purpose` | "Do you, as the party placing this software on the market, intend it for a medical purpose — diagnosis, prevention, monitoring, prediction, prognosis, treatment or alleviation of disease?" (the product owner; the wording follows the purposes the MDR definition lists, STD-CELLAR-MDR, and must be re-read for other markets) | `true` or `unknown`: device-software records H04–H15 apply and the decisions D1–D3 open. `false` with a named decider: those records are `not-applicable` |
| `data.health` | "Does the software process information about a person's physical or mental health?" (product owner, with the privacy owner) | loads the `sector.health` and `data.health` law references and H16–H17 |
| `data.real-patient` | "Are records of identifiable patients present in this working tree or reachable from it?" (data owner) | protected-data rule of REQ-CONS-IND-011 |
| `markets.eu`, `markets.us`, `markets.uk` (existing facts) | which markets | which reference rows and which interoperability version rows apply |
| `product.learning-component` | "Does the behaviour of a shipped component change with data after release, or is a trained model part of the product?" (engineering lead) | H18 |
| `org.gxp-system` **(new fact proposed in REQ-CONS-IND-042)** | "Is this software used to create, change or keep records that a medicines or device regulator requires?" (quality owner of the organisation using it) | H22 |

**Decisions Emberdoor never takes** (`decisions[]`): D1 intended purpose; D2 whether the software is
a device and its class; D3 the regulatory route per market; D4 acceptability of each residual
risk; D5 release for use with patients; D6 adequacy of clinical evidence.

**Records.** `obs` is `repoObservable`.

| Id | Record (Emberdoor label) | Owner role | obs | Scale | References (§4.1) |
|---|---|---|---|---|---|
| H01 | Intended-purpose record (D1) | product owner | none → decision file | solo | MDR definition; MDCG software qualification guidance |
| H02 | Qualification and class record (D2) | regulatory lead | none → decision file | solo | MDR classification rule for software; MDCG guidance |
| H03 | Regulatory-route record per market (D3) | regulatory lead | none → decision file | solo | MDR; 21 CFR parts of §4.1; MHRA programme |
| H04 | Software development plan | engineering lead | partial | solo | IEC 62304 |
| H05 | Software requirements with identifiers that do not change when a requirement is reworded | product owner | full (`requirement.v1`) | solo | IEC 62304; IEC 82304-1 |
| H06 | Architecture and design decisions | engineering lead | full (`adr.v1`) | solo | IEC 62304 |
| H07 | Third-party and off-the-shelf component list | engineering lead | full (SBOM) | solo | IEC 62304; IEC 81001-5-1 |
| H08 | Risk file: hazards, controls, verification, residual-risk decisions (D4) | risk owner | partial | solo | ISO 14971; IEC TR 80002-1; AAMI CR34971 where H18 applies |
| H09 | Verification records per requirement | test owner | full | solo | IEC 62304; ISO/IEC/IEEE 29119-1 |
| H10 | Release record: version, artefact digest, known open problems | release owner | full | solo | IEC 62304 |
| H11 | Change record per release | engineering lead | full (git range) | solo | IEC 62304 |
| H12 | Problem-report log with resolution | support owner | partial (tracker) | solo | IEC 62304 |
| H13 | Security records: threat model, vulnerability-handling process, update path | security owner | partial | solo | IEC 81001-5-1; AAMI TIR57; ISO/IEC 30111; ISO/IEC 29147; MDCG cybersecurity guidance |
| H14 | Usability-engineering file | usability owner | none | sme | IEC 62366-1 |
| H15 | Clinical-evaluation documents (D6) | clinical evaluator | none → attested | sme | MDR definition of clinical evaluation; MDCG clinical-evaluation guidance |
| H16 | Data-protection records for health data | privacy owner | partial | solo | `law` references to `eu.json`, `it.json`, `north-america.json` controls keyed on `sector.health` and `data.health` |
| H17 | Provenance of every test fixture holding health-like data: synthetic, or de-identified by a recorded method | data owner | full | solo | 45 CFR § 164.514(a)–(b) for the US method; GDPR for the EU |
| H18 | Learning-component records: data version, evaluation report with subgroup results, change record | ML owner | partial | solo | AAMI CR34971; AI Act link (D21) |
| H19 | Declared exchange standard and version per regulatory context, with validator output | integration owner | partial | solo | HL7 FHIR (publisher R5; 45 CFR § 170.215 Release 4.0.1); EHDS |
| H20 | Code systems used, their versions and licence terms | integration owner | partial | solo | SNOMED CT; WHO ICD; LOINC |
| H21 | Post-release monitoring plan and complaint intake | product owner | partial | sme | MDR definition of post-market surveillance |
| H22 | Validation evidence for a regulated computerised system | quality owner | partial | sme | 21 CFR Part 11; EudraLex Volume 4 Annex 11; GAMP 5 Second Edition |
| H23 | Information supplied to users and labelling | regulatory lead | none | sme | ISO 20417; ISO 15223-1 |
| H24 | Quality-management-system records | quality owner | via M72 | sme | ISO 13485; 21 CFR Part 820 |

**Lenses** (which existing role receives industry knowledge; no new agent):

| Agent | Lens content |
|---|---|
| `requirements-analyst` | every requirement that touches diagnosis, dosing, alerts or clinical display is tagged as a candidate hazard source and linked to H08 |
| `privacy-engineer` | health data is a special category in the EU text and protected health information under the US rule; fixtures must have H17 provenance; logs must be checked for health data |
| `integration-architect`, `protocol-engineer` | the exchange standard version is a regulatory fact per market (H19), not a technology preference |
| `security-architect`, `supply-chain-guardian` | H13 and H07 are release records; a vulnerability-handling process is part of the product |
| `test-strategist` | H09 needs a test identifier per requirement; an untested requirement is a broken trace, whatever the coverage figure |
| `model-evaluator`, `ai-governance-analyst` | H18; subgroup results are reported, their clinical meaning is not judged |
| `release-engineer` | no release tag without H10 and H11; a hotfix is a release |
| `launch-strategist`, `positioning-strategist` | copy passes `industry-claims`; a medical claim in copy can change D1 and D2, so new copy re-opens the question |
| `business-case-analyst`, `cost-engineer` | external assessment, testing and professional review appear as cost lines with no price until the user supplies quotes |

**What a personal project in health actually needs.** (a) A recorded answer to D1 before any
feature work. Whether a given personal health project is a device is the question Emberdoor does not
answer: the person placing it on the market does, with a professional where it is not clear, and
marketing copy can change the answer. (b) H16 and H17 from the first commit: no real patient data in the repository,
and a stated provenance for every fixture. (c) If D1 is "yes" or unknown: the trace discipline of
H05–H11 from the start, because it cannot be reconstructed later. (d) A professional — a
regulatory consultant or a notified body, a privacy counsel — for D2, D3 and D6; Emberdoor's output
is what that person reads first.

#### REQ-CONS-IND-030 · The healthcare pack links the health-data law controls and adds fixture provenance

- **Kind / priority:** functional / should. **tracesTo:** `plugins/emberdoor-legal/packs/eu.json`, `it.json`, `north-america.json` (`sector.health`); §4.1.
- **Requirement:** The pack's `references[]` hold one `law` row per existing control keyed on `sector.health` or `data.health`. Record H17 has a check: each file under the user's fixture paths that a detector marks as health-like (a list of field names the user sets in `industry.healthcare.healthFieldNames`) has an entry in `fixtures-provenance.json` **(new, in the user's project)** stating `synthetic` or `de-identified` with the method and who recorded it.
- **Acceptance criteria:**
  - Given a fixture file with a field `diagnosis` and no provenance entry, When the check runs, Then it exits 1 naming the file.
  - Given the pack file, When the lint runs, Then the count of `law` rows equals the count of controls keyed on those two facts in the loaded legal packs, and the lint prints both counts.

#### REQ-CONS-IND-031 · The exchange standard is recorded per regulatory context

- **Kind / priority:** functional / could. **Requirement:** H19 holds, per market, the standard, the version the project implements, and the version the applicable rule names with its source and date. A mismatch is reported as a finding for the integration owner; no version is chosen by Emberdoor.
- **Acceptance criteria:**
  - Given a project declaring FHIR R5 for a US-certified context where the pack row cites Release 4.0.1 from 45 CFR § 170.215 (STD-ECFR-45-170), When the index is built, Then H19 is `present` with a finding that states both versions and both sources.

#### REQ-CONS-IND-032 · Code systems carry version and licence provenance

- **Kind / priority:** functional / could. **Requirement:** H20 lists each code system referenced in code or fixtures (by the detector patterns in the pack), its version and the licence under which the project uses it; an entry without licence information is handed to `licence-analyst`.
- **Acceptance criteria:**
  - Given a code-system URI found in source with no H20 entry, When the check runs, Then it exits 1 naming the URI and the file.

#### REQ-CONS-IND-033 · Interface conformance evidence comes from the user's validator, recorded as-is

- **Kind / priority:** functional / could. **tracesTo:** AUTHORING.md §0 rule 5; ROADMAP §4.7 ("Not possible under zero dependencies").
- **Requirement:** Emberdoor ships no health-message validator (zero runtime dependencies). `industry.healthcare.validatorCommand` names the user's tool; the check runs it over the configured examples and stores its output and exit code as H19 evidence. Unset means `could-not-measure`.
- **Acceptance criteria:**
  - Given the key unset, When the check runs, Then it exits 2 naming the key.

#### REQ-CONS-IND-034 · No release is prepared while the intended-purpose question is open

- **Kind / priority:** functional / must. **tracesTo:** STD-CELLAR-MDR; STD-EC-MDCG; REQ-CONS-IND-010.
- **User story:** As a person about to release health-related software, I want to be stopped until I have recorded what it is intended for so that I do not ship a device by accident.
- **Requirement:** With the pack loaded, the release skills (`plugins/emberdoor-ops/skills/release`, `plugins/emberdoor-oss/skills/version-bump`) run the `human-decision` check on D1 first. An open D1 stops the skill with the question text. A D1 of "no medical purpose" lets it continue and prints which user-facing files `industry-claims` scanned for medical-claim patterns.
- **Acceptance criteria:**
  - Given `product.medical-purpose: unknown` and no D1 record, When the release skill starts, Then it stops before any tag command and prints the D1 question.
  - Given D1 recorded as "no medical purpose" by a named person, and a README stating that the app "diagnoses" a condition, When the release skill starts, Then `industry-claims` exits 1 on that line and the skill stops, stating that the copy and the decision disagree.
  - Given D1 recorded as "medical purpose" and D2 open, When the release skill starts, Then it stops and names D2 and its owner role.

#### REQ-CONS-IND-035 · The software-lifecycle records are indexed for every release

- **Kind / priority:** functional / must.
- **Requirement:** With `product.medical-purpose` true or unknown, records H04–H13 are evaluated by `/emberdoor-industry:index-evidence` for the commit range of the release, and the index is stored with the release record H10.
- **Acceptance criteria:**
  - Given a release range in which a requirement file changed and H11 has no entry for the range, When the index is built, Then H11 is `stale`.
  - Given a repository with no SBOM file and no configured SBOM command, When the index is built, Then H07 is `missing` and the row names `supply-chain-guardian` as the role that can produce it.
  - Given a release range with zero commits, When the index is built, Then it exits 2 with the reason.

#### REQ-CONS-IND-036 · Each hazard links to a control and each control to a verification

- **Kind / priority:** functional / must. **tracesTo:** FDA-RCS (ISO 14971, IEC TR 80002-1); BER-MED (risk analyses offered as a service).
- **Requirement:** The risk file H08 is a structured file **(format proposed in the pack: one entry per hazard with `id`, `description`, `source`, `controls[]`, each control with `verifiedBy[]` test identifiers, and `residualDecision` pointing at a D4 record)**. `/emberdoor-industry:trace-hazards` checks: every hazard has at least one control or a D4 record accepting it without one; every control has at least one `verifiedBy` that resolves to an existing test; every `residualDecision` passes `human-decision`. It never adds, removes, ranks or accepts a hazard.
- **Acceptance criteria:**
  - Given a hazard with a control whose `verifiedBy` is empty, When the trace runs, Then exit class is 1 and the control is named.
  - Given a hazard list in which every link resolves and every D4 is signed, When the trace runs, Then exit class is 0 and the output states "links checked: N" and the REQ-CONS-IND-018 statement, with no wording about the adequacy of the list.
  - Given an empty hazard list in a project with `product.medical-purpose: true`, When the trace runs, Then exit class is 1 with the message that an empty list is a record to be signed by the risk owner, not a result.

#### REQ-CONS-IND-037 · Requirement, design, test and release are linked by identifiers that a command checks

- **Kind / priority:** functional / must. **tracesTo:** BER-MED, CYI-HLS ("traceable DHF"); `plugins/emberdoor-pmo/skills/write-requirements` step 7.
- **Requirement:** `/emberdoor-industry:trace-lifecycle` checks, for the release range: each requirement identifier appears in at least one test name or tag; each test tagged with an identifier points at a requirement that exists; each requirement changed in the range has a design decision or an explicit "no design change" note; the release record lists the requirement identifiers it contains. Results are `check-result.v1` with the counts of gaps and of orphan tests.
- **Acceptance criteria:**
  - Given a requirement with no tagged test, When the trace runs, Then exit class is 1 and the gap count is 1.
  - Given a test tagged with an identifier that no requirement carries, When the trace runs, Then it is reported as an orphan test and exit class is 1.
  - Given a release range in which no requirement changed, When the trace runs, Then the design-decision check reports "0 requirements changed" and does not fail.

#### REQ-CONS-IND-038 · A learning component has dated data, evaluation and change records

- **Kind / priority:** functional / should. **tracesTo:** FDA-RCS (AAMI CR34971:2022); `plugins/emberdoor-data/skills/evaluate-model`.
- **Requirement:** With `product.learning-component` true, H18 requires: the dataset version identifier; an `evaluate-model` report for the released model version including per-subgroup results for the subgroups the user declared; a change record naming what changed since the previous released model. The index reports presence and dates only.
- **Acceptance criteria:**
  - Given a released model file whose digest differs from the digest in the latest evaluation report, When the index is built, Then H18 is `stale`.

#### REQ-CONS-IND-039 · Security lifecycle records are part of the release index

- **Kind / priority:** functional / should. **tracesTo:** FDA-RCS (IEC 81001-5-1, AAMI TIR57, ISO/IEC 30111, ISO/IEC 29147); STD-EC-MDCG; `plugins/emberdoor-dev/skills/threat-model`, `plugins/emberdoor-oss/skills/security-advisory`.
- **Requirement:** H13 is `present` when a threat-model artefact newer than the last change to the paths it covers exists, a vulnerability-handling policy file exists (`SECURITY.md` or the configured path), and the SBOM of H07 belongs to the release digest.
- **Acceptance criteria:**
  - Given a threat model older than the latest commit touching its declared paths, When the index is built, Then H13 is `stale` with both dates.

#### REQ-CONS-IND-040 · A route's expected documents are listed from dated data, and Emberdoor authors none of the regulated ones

- **Kind / priority:** functional / should. **tracesTo:** IQV-REG, DXC-LS, BER-MED, LTTS-MED.
- **Requirement:** The pack's `routes[]` hold, per route a human may record in D3, the list of expected documents as labels with references, each row dated per REQ-CONS-IND-013 and marked `author: human` or `author: derivable`. For `derivable` rows (for example the component list, the trace report, the change record) Emberdoor may generate a draft marked "draft for professional review". For `author: human` rows (intended purpose, clinical evaluation, risk acceptability, declarations) Emberdoor creates no content, only the index row. No route ships until a practitioner has read its rows (Q12).
- **Acceptance criteria:**
  - Given a route row with `author: human`, When any skill is asked to draft that document, Then it declines, names the owner role and offers the template of headings only.

#### REQ-CONS-IND-041 · Device quality-system records reuse the management-system core

- **Kind / priority:** functional / could. **tracesTo:** ROADMAP M72; STD-ECFR-820.
- **Requirement:** H24 adds no mechanism: it maps the pack's quality-system labels to the nine shared elements of M72 (`.emberdoor/ims/`) and lists what the device context adds as `records[]` rows. It depends on M72 and is `undetermined` until M72 ships.
- **Acceptance criteria:**
  - Given M72 absent, When the index is built under `scale: sme`, Then H24 is `undetermined` with the reason "management-system core not installed".

#### REQ-CONS-IND-042 · Validation evidence for a regulated computerised system is indexed

- **Kind / priority:** functional / could. **tracesTo:** IQV-QUAL (CSV and CSA as a service); STD-ECFR-11; STD-EC-EUDRALEX4; STD-ISPE-GAMP5.
- **Requirement:** A fact `org.gxp-system` **(new)** loads H22: user requirements, a risk assessment of the system's functions, test evidence per requirement, a release approval signed by a named person, and the record-integrity features the user declares (audit trail, access control, electronic signature) each linked to a test. Emberdoor reports presence and links; "validated" is a forbidden roll-up word (REQ-CONS-IND-009).
- **Acceptance criteria:**
  - Given a release approval file with `approvedBy` equal to an agent name, When `human-decision` runs, Then it exits 1.

### 8.2 Robotics, industrial automation and embedded software pack (`industry/robotics`) — in depth

**Loads when** any of `sector.robotics`, `sector.manufacturing`, `product.physical-actuation`,
`product.embedded-firmware`, `product.autonomous-mobile`, `product.aerial` is `true` or `unknown`.

**Facts and questions.**

| Fact | Question (who answers) | What changes |
|---|---|---|
| `product.physical-actuation` | "Can this software cause motion, force, heat or electrical energy in the physical world?" (engineering lead) | actuation rule class (REQ-CONS-IND-012); records B02–B08 |
| `product.safety-function` | "Has anyone relied on this software to keep a person from harm — a stop, a speed or force limit, a zone, an interlock?" (the person responsible for the machine's risk assessment) | B04–B05, decision D3 |
| `users.near-machine` **(new fact)** | "Who is within reach of the machine while it runs: only you, trained operators, the public?" (the same person) | which reference rows apply; whether B15 applies |
| `markets.eu`, `markets.us` | where the machine is placed on the market or put into service (the regulation text lists among manufacturers one who "puts those products into service for its own use", STD-CELLAR-MACH) | machinery-law references (the EU application date is 20 January 2027, as corrected, §4.2) |
| `product.learning-component` | as §8.1 | B14; the machinery text's provisions on self-evolving behaviour are linked |
| `product.aerial` | "Does it fly?" | B16: a `law` reference only |

**Decisions Emberdoor never takes:** D1 intended use and foreseeable misuse; D2 whether the product
is machinery or a safety component in the legal sense, and the conformity route; D3 which functions
are safety functions and their integrity targets; D4 acceptability of each residual risk; D5
release to run near people; D6 any claim of conformity to a safety standard.

**Records.**

| Id | Record (Emberdoor label) | Owner role | obs | Scale | References (§4.2) |
|---|---|---|---|---|---|
| B01 | Use-case statement with a success measure the user wrote | product owner | partial | solo | — (BER-ROBO step 1) |
| B02 | Operating-environment statement: space, people present, energy sources (D1) | risk owner | none → decision file | solo | machinery law; ISO 12100 as adopted in the US |
| B03 | Legal-qualification and route record (D2) | risk owner | none → decision file | solo | Directive 2006/42/EC; Regulation (EU) 2023/1230; OSHA general-industry rules |
| B04 | Hazard list with the safety functions that address each (D3, D4) | risk owner | partial | solo | ISO 12100; ISO 10218-1/-2; ISO/TS 15066; IEC 62061; IEC 61508 |
| B05 | Safety-function requirements with verification | risk owner with test owner | partial | solo | IEC 62061; IEC 61508-3 |
| B06 | Software requirements, interface and design decisions | engineering lead | full | solo | — |
| B07 | Simulation scenarios and results for the commit range | robotics engineer | full | solo | — (BER-ROBO step 2) |
| B08 | Physical test log: what ran, where, who was present, what stopped it | test owner | none → attested | solo | — (BER-ROBO step 3) |
| B09 | Workspace manifest: distribution, packages, declared quality category per package | robotics engineer | full | solo | ROS 2 release list; REP-2004 |
| B10 | Firmware build record: toolchain version, configuration, artefact digest | embedded engineer | full | solo | — |
| B11 | Static-analysis and coding-rule tool report with finding counts | embedded engineer | full when the tool is configured | solo | MISRA guidelines (as the user's tool implements them) |
| B12 | Security records for a networked machine: threat model, update path, credentials | security owner | partial | solo | IEC 62443-4-1; IEC 62443-3-3; CRA link (D21) |
| B13 | Change record per release, including parameter files | engineering lead | full | solo | — |
| B14 | Learning-component records (perception or control models) | ML owner | partial | solo | machinery text on self-evolving behaviour; AI Act link |
| B15 | Instructions and warnings for the people near the machine | product owner | none | sme | machinery law |
| B16 | Flight authorisation and operating category | operator | none → `ask:` | solo | aviation law — **not read**, link only |
| B17 | Electrical-equipment and controller-program records | controls engineer | none / partial | sme | IEC 60204-1; IEC 61131-3 |

**Lenses.**

| Agent | Lens content |
|---|---|
| `requirements-analyst` | a requirement that bounds speed, force, zone or stop time is a safety-function candidate and is routed to the risk owner; the number in it is the risk owner's, never proposed |
| `solution-architect`, `integration-architect` | separate the path that can stop the machine from the path that makes it clever; state which process, node or controller owns each stop |
| `test-strategist`, `e2e-engineer` | simulation scenarios are tests with identifiers; a hardware test is a human-attested record |
| `security-architect` | a robot on a network has remote actuation as its worst case; credentials and update paths are B12 |
| `release-engineer`, `pipeline-engineer` | a firmware or robot-graph release is not reversible by redeploying; B10 and B13 precede the tag; flashing is never a pipeline step without the actuation prompt |
| `model-evaluator` | B14: evaluation on recorded data; no statement about behaviour on the machine |
| `cost-engineer`, `business-case-analyst` | hardware, safety components, third-party assessment and insurance are cost lines the user prices |
| `launch-strategist` | a video of a robot near people is a claim about B02 and D5 |

**What a personal robotics project actually needs.** (a) Simulation before hardware, every time
the control path changes (B07): it is the only gate a coding agent can enforce. (b) A written
answer to "who is near it" (B02) and a physical way to stop it that does not depend on the software
under development — Emberdoor can record that the user says one exists; it cannot check it. (c) The
actuation prompt on every flash and every launch against hardware. (d) D2 recorded early, with a
professional. The regulation text as published says in a recital that "A person who manufactures
machinery or related products for his or her own use is considered as to be a manufacturer", and in
its articles that a non-professional user who substantially modifies his or her machinery "for his
or her own use, shall not be considered to be a manufacturer" (STD-CELLAR-MACH). What either
sentence means for a particular bench project is not Emberdoor's to say. (e) B09–B11 from the first commit, because toolchain and parameter drift is
the common untraceable cause of changed behaviour.

#### REQ-CONS-IND-050 · A robot use case is assessed in four gated steps

- **Kind / priority:** functional / should. **tracesTo:** BER-ROBO ("1. Robotics Assessment", "2. Digital Robotics PoC", "3. Physical Robotics PoC", "4. Rollout & Scaling").
- **Requirement:** `/emberdoor-robotics:assess-robot-use-case` emits `plan.v1` with four waves. Gate 1: B01 has a success measure written by the user and B02 exists. Gate 2: B07 results exist for every scenario listed in B01. Gate 3: a B08 record signed by a named person exists and D5 is recorded. Gate 4: B13 and the index are `evidence-complete`. A later wave is never marked ready while an earlier gate is open.
- **Acceptance criteria:**
  - Given B02 absent, When the plan is generated, Then wave 2 is not ready and the gate names B02.
  - Given all four gates satisfied in a fixture, When the plan is generated, Then every wave is ready and the plan carries the REQ-CONS-IND-018 statement.

#### REQ-CONS-IND-051 · The robot platform's release status is dated data

- **Kind / priority:** functional / should. **tracesTo:** STD-ROS2-REL-GH; ROADMAP M44 (stack lifecycle data).
- **Requirement:** B09 names the platform distribution. Whether a distribution is still maintained is read from a data file with `source` and `checkedOn` per row (the M44 mechanism when it exists), never from an agent's memory. A distribution with no row is `unknown`.
- **Acceptance criteria:**
  - Given a workspace declaring a distribution absent from the data file, When the check runs, Then the result is `undetermined` with the sources searched, not "supported" and not "end of life".

#### REQ-CONS-IND-052 · A change to the control path needs a simulation result newer than the change before any hardware command

- **Kind / priority:** functional / must. **tracesTo:** BER-ROBO steps 2–3; REQ-CONS-IND-012.
- **User story:** As a person running a robot at home or in a workshop, I want hardware commands held back until the changed code has passed my simulation scenarios so that a regression shows up in simulation first.
- **Requirement:** `/emberdoor-robotics:gate-simulation` runs `robotics.simulation.command` over `robotics.simulation.scenarios` and writes `check-result.v1` with the commit hash, the scenario count, passes and failures. When a command of class `physical-actuation` is attempted and files under `robotics.hardwarePaths` changed after the latest passing result, the actuation prompt states that no current simulation result exists and names the changed files. The user may still proceed; the action ledger records that choice. Passing simulation is reported as "scenarios passed: N of N at commit H", with no statement about behaviour on hardware.
- **Acceptance criteria:**
  - Given a change under `hardwarePaths` after the last passing result, When a flashing command is attempted, Then the prompt names the changed files and the date of the last result.
  - Given a passing result at the current commit, When the same command is attempted, Then the prompt still appears (REQ-CONS-IND-012) and states "scenarios passed: N of N at commit H".
  - Given a scenarios directory with zero scenarios, When the gate runs, Then exit class is 1 with "0 scenarios", not a pass.

#### REQ-CONS-IND-053 · Safety functions are declared by a human and traced to verification

- **Kind / priority:** functional / must. **tracesTo:** STD-CELLAR-MACH ("safety component … including software"); STD-IEC-62061; STD-IEC-61508-3; REQ-CONS-IND-010.
- **Requirement:** B04–B05 use the hazard-file format of REQ-CONS-IND-036 with one more field per control: `safetyFunction: true|false` and, when true, a D3 record. `/emberdoor-industry:trace-hazards` then checks that each safety function has at least one requirement identifier and each of those a verification record; that code paths the user mapped to a safety function (`paths[]`) have a review record newer than their last change; and that no integrity target, performance level or response time appears in any file unless the same value is in a signed D3 record.
- **Acceptance criteria:**
  - Given a requirement stating a stop-time number that is absent from every D3 record, When the trace runs, Then exit class is 1 and the finding says the value has no human decision behind it.
  - Given a safety function whose mapped path changed after its last review, When the trace runs, Then the link is `stale`.
  - Given `product.safety-function: false` signed by a named person, When the trace runs, Then safety-function checks are `not-applicable` and the output cites the decision.

#### REQ-CONS-IND-054 · Each robot package declares its quality category

- **Kind / priority:** functional / could. **tracesTo:** STD-ROS-REP2004-GH.
- **Requirement:** B09 lists, per package the project owns, the quality category the maintainer declares under the platform's own convention, and per dependency the category its maintainers declare where one is published. An undeclared package is listed as such.
- **Acceptance criteria:**
  - Given a package with no declaration, When the manifest check runs, Then it is listed as "undeclared" and the check exits 1 only if `robotics.requireQualityDeclaration` is true.

#### REQ-CONS-IND-055 · The embedded profile records toolchain, configuration and tool findings

- **Kind / priority:** functional / could. **tracesTo:** CAPE-BRAND; BER-MED; STD-MISRA.
- **Requirement:** With `product.embedded-firmware` true, B10 and B11 are evaluated per release: the toolchain version read from the tool itself, the build configuration file digest, the artefact digest, and the static-analysis tool's finding counts by its own severity classes. Emberdoor states the tool's output; it makes no statement of conformity to a coding guideline.
- **Acceptance criteria:**
  - Given two builds of one commit with different artefact digests, When the index is built, Then B10 carries a finding "build not reproducible: digests differ".

#### REQ-CONS-IND-056 · A machinery-safety evidence index exists once a person has recorded that machinery law applies

- **Kind / priority:** functional / should. **tracesTo:** STD-CELLAR-MACH; STD-EC-MACH; STD-OSHA-ROBOT-STD; LTTS-IND.
- **Requirement:** When D2 is recorded as "machinery placed on the market or put into service", the pack's `routes[]` row for that jurisdiction lists the expected documents as labels with `author: human` or `derivable` (REQ-CONS-IND-040). The EU row carries **both** application-date readings of §4.2 with their sources until Q7 is closed, and the index header shows them.
- **Acceptance criteria:**
  - Given D2 open, When the index is built, Then the route rows are `undetermined` and D2 is listed as open with its owner role.

#### REQ-CONS-IND-057 · Industrial-security references are linked, with no check until a control is repository-observable

- **Kind / priority:** functional / could. **tracesTo:** STD-IEC-62443-4-1; STD-IEC-62443-3-3; ROADMAP §9; ATOS-MFG, REPLY-ROBO.
- **Requirement:** B12 references the IEC 62443 parts as `pendingStandards[]` rows with the editions of §4.2. It reuses `threat-model` and `supply-chain-guardian` for what a repository shows. No control list from the standard is encoded until the catalogue row exists (M71) and Q2 is answered.
- **Acceptance criteria:**
  - Given the pack file, When the lint runs, Then both rows carry the edition and source of §4.2 and no `checks[]` entry cites a clause of the standard.

#### REQ-CONS-IND-058 · The aerial profile is a link to law and an `ask:`

- **Kind / priority:** functional / could. **tracesTo:** REPLY-ROBO, WIP-ENG; §4.2 (aviation sources not retrieved).
- **Requirement:** With `product.aerial` true, B16 is an `ask:` record whose reference is a `law` link when a legal pack carries the control, and otherwise `unresolved`. The actuation class covers arming and flight commands. No aviation rule is paraphrased in the pack until a source is read.
- **Acceptance criteria:**
  - Given `product.aerial: true` and no legal control for flight rules, When the index is built, Then B16 is `undetermined` with "no legal pack covers this; consult the aviation authority".

### 8.3 The other industries — outline packs

Each outline is a requirement to ship a pack with the listed content, under the mechanism of §7.A.
All are `could`. None adds an agent, a skill or a hook. "Standards rows" are `pendingStandards[]`
entries taken from §4 with the status shown there; a row marked `[UNVERIFIED]` in §4 enters the
pack as `edition: unknown` with `searched[]`.

| Req | Pack and load facts | Law links that exist today | Standards rows (status in §4) | Records specific to the industry (labels) | Lenses | Personal-project scale | Never |
|---|---|---|---|---|---|---|---|
| REQ-CONS-IND-060 | `industry/media` — `sector.media`, `product.ad-tech` | DSA and AVMSD pages retrieved; controls: none found for media in the packs | C2PA specifications | content-rights register (who owns each asset, licence, expiry); provenance-manifest check when the user adopts C2PA; advertising-disclosure note | `licence-analyst`, `launch-strategist`, `audience-builder` | a creator or small publisher needs the rights register and disclosure; platform-scale duties do not apply | rule on a copyright question |
| REQ-CONS-IND-061 | `industry/financial-services` — `sector.finance`, `sector.insurance`, `org.financial-entity`, `product.payments`, `product.credit-scoring` | controls keyed on those facts in `eu.json`, `north-america.json` (DORA among them, M62) | PCI DSS v4.0.1 (M57 pack); Basel Framework; MiFID II; Solvency II; IFRS 17; ISO 20022, FATF, PSD2 `unknown` | licensing-status decision (D: "does this activity need a licence or a licensed partner?"); payment-data boundary diagram (which component ever sees card data); provider-terms register; reconciliation check on ledger fixtures | `security-architect`, `integration-architect`, `privacy-engineer`, `business-case-analyst`, `positioning-strategist` | a personal fintech works **through** a licensed provider; the pack keeps card data out of the project's own systems and records the provider's obligations | give financial advice; say an activity needs no licence; state a threshold or rate |
| REQ-CONS-IND-062 | `industry/public-sector` — `sector.public`, `org.public-body`, `org.sells-to-eu-public-sector`, `org.sells-to-us-federal` | NIS2 controls keyed on `sector.public`; accessibility (M62) | NIST SP 800-171 Rev. 3 (May 2024); FedRAMP; eIDAS; WCAG 2.2 and EN 301 549 (catalogue); CMMC `unknown` | tender-requirements register; accessibility conformance report (`accessibility-statement` skill); data-location statement; open-source licence report (`licence-audit`) | `accessibility-compliance-analyst`, `licence-analyst`, `cloud-architect`, `requirements-analyst` | a civic-tech or supplier project needs the accessibility report and the tender register; authorisation programmes are for vendors with a sponsor | handle classified or export-controlled material; claim an authorisation |
| REQ-CONS-IND-063 | `industry/energy-utilities` — `sector.energy`, `sector.water` | NIS2 controls keyed on those facts | IEC 61850; IEC 62443 (editions of §4.2); ENTSO-E network codes; NERC Reliability Standards; ISO 50001 (catalogue) | interface inventory to operational systems (read-only or write); actuation class for any command that reaches plant equipment; data-source register for meter and market data | `security-architect`, `integration-architect`, `data-analyst` | home-energy and open-data projects: the data-source register and the read-only boundary | operate or command grid or plant equipment |
| REQ-CONS-IND-064 | `industry/retail-consumer` — `sector.retail`, `sector.consumer-goods`, `users.consumer`, `product.payments` | consumer-law controls planned in M30 | PCI DSS (M57); GS1 standards; product-safety and product-passport rules `unknown` | product-identifier check on catalogue data (identifier present, format per the user's chosen scheme); price and promotion data provenance; returns and consumer-information checklist linked to law controls | `ux-architect`, `privacy-engineer`, `positioning-strategist`, `data-analyst` | a small shop needs the identifier and consumer-information checks and a hosted payment page | state a consumer-law deadline or right without the legal pack |
| REQ-CONS-IND-065 | `industry/telecom` — `sector.telecom`, `sector.digital-infrastructure` | NIS2 controls keyed on those facts | 3GPP releases; ETSI standards; TM Forum and GSMA `unknown` | declared release or specification version per interface; numbering and lawful-processing note as `ask:` | `protocol-engineer`, `integration-architect`, `security-architect` | software that uses operator interfaces or builds on open telecom stacks: the version register | operate a public network; claim conformance to a specification |
| REQ-CONS-IND-066 | `industry/automotive` — `sector.automotive`, `product.physical-actuation`, `product.safety-function` | CRA link (M62); type-approval rules `unresolved` | Automotive SPICE 4.1; AUTOSAR; TISAX; UL 4600; ISO 26262, ISO/SAE 21434, ISO 21448, IATF 16949, UNECE regulations `unknown` | everything in the robotics pack (it is loaded as `parent`); vehicle-interface register (which bus, read or write); bench-versus-vehicle statement | as §8.2 | hobby and aftermarket projects: read-only by default; any write to a vehicle bus is the actuation class and a D5 decision | support a claim of functional-safety or process-assessment level; write to a vehicle on a public road |
| REQ-CONS-IND-067 | `industry/aerospace` — `sector.aerospace`, `product.aerial` | none | RTCA DO-178C and supplements; ECSS active standards; AS9100 and EASA material `unknown` | evidence index only: requirement–test trace, tool-version records, configuration index; B16 for anything that flies | as §8.2 | simulators, ground tools, hobby drones: the trace and B16 | any statement about airworthiness or a software level |
| REQ-CONS-IND-068 | `industry/transport-logistics` — `sector.transport`, `sector.logistics` | NIS2 controls keyed on `sector.transport` | IATA ONE Record; GS1; IMO; rail safety standards and the EU freight-information rule `unknown` | message-format register per partner; identifier checks on shipment fixtures; safety-relevance question for anything that feeds a vehicle or signalling system | `integration-architect`, `data-analyst` | tracking, routing and marketplace software: the format register | touch signalling or vehicle control |
| REQ-CONS-IND-069 | `industry/real-estate-construction` — `sector.real-estate`, `sector.construction` | none | UK BIM Framework standards; EPBD (page); buildingSMART IFC `unknown` | model-file inventory with schema version; data-provenance register for property data; valuation-disclaimer check through `industry-claims` | `data-analyst`, `licence-analyst` | listing, planning and building-data tools | give a valuation, structural or investment opinion |
| REQ-CONS-IND-070 | `industry/education` — `sector.education`, `users.minors`, `data.children` | controls keyed on `users.minors` and `data.children` where the legal packs carry them; `sector.education` has 0 occurrences today | FERPA (page); 1EdTech standards; children's-privacy rule and xAPI `unknown` | learner-data map; age and consent path record; interoperability-version register; accessibility report | `privacy-engineer`, `accessibility-engineer`, `ux-architect` | a course tool or learning app: the learner-data map and accessibility | say a product may be used with children in a given jurisdiction |
| REQ-CONS-IND-071 | `industry/agriculture-food` — `sector.agriculture`, `sector.food` | none | Codex codes of practice; EU General Food Law (page); 21 CFR Part 117 (title); ISO 22000, GLOBALG.A.P., ISO 11783 `unknown` | lot and batch traceability check on fixtures (each output lot links to input lots); sensor-data provenance; for machinery software, the robotics pack as `parent` | `data-analyst`, `integration-architect` | farm-data, traceability and recipe tools | state that food is safe, or that a hazard plan is adequate |

Acceptance criterion shared by REQ-CONS-IND-060 to -071, checkable per pack:

- Given the pack file, When `emberdoor packs lint` runs, Then it exits 0; every `law` row resolves
  or is reported `unresolved`; every standards row carries the edition and source shown in §4 or
  `edition: unknown` with `searched[]`; the pack has zero `controls`; and its "Never" entries
  appear in `boundary.forbiddenClaims[]` or `decisions[]`.
- Given the pack loaded under `scale: solo`, When an index is built, Then only rows marked `solo`
  appear.

### 8.4 Cross-department flows in three personal-project scenarios

**Scenario A — one developer, a symptom-diary mobile app for EU users.**

```
maintainer ──facts──▶ industry-profiler (emberdoor-industry)
                        │ sector.health=unknown→true (signed), product.medical-purpose=unknown
                        ▼
              D1 question ──▶ maintainer signs "no medical purpose: a diary, no advice"
                        │
   ┌────────────────────┼──────────────────────────────────────────────┐
   ▼                    ▼                                              ▼
emberdoor-pmo        emberdoor-legal                                  emberdoor-growth
requirements-      privacy-engineer (lens: special category)      positioning-strategist
analyst            compliance-engine: eu#sector.health controls   launch-strategist
requirement.v1     compliance-check.v1                            copy ──▶ industry-claims
   │                    │                                              │  "helps diagnose" → exit 1
   ▼                    ▼                                              ▼
emberdoor-dev ─adr.v1─▶ emberdoor-quality ─check-result.v1─▶ emberdoor-industry: index-evidence
(mobile, API)         test-plan                           H16, H17 present; H04–H15 not-applicable (D1)
   │                                                             │
   ▼                                                             ▼
emberdoor-ops: release skill ── runs human-decision(D1) + industry-claims ── tag
                                                                 │
                                         copy later changed to a medical claim ⇒ signal: D1 re-opened
```

What crosses: `requirement.v1` (pmo → dev, industry), `compliance-check.v1` (legal → industry),
`check-result.v1` (quality → industry), `evidence-index.v1` (industry → ops, pmo), the claim rules
(industry → growth). What a human does: signs D1; answers `data.real-patient`.

**Scenario B — two people, a mobile robot for a shared workshop.**

```
maintainers ─▶ industry-profiler: product.physical-actuation=true, users.near-machine=trained operators
                 │                         product.safety-function = unknown  ──▶ question to risk owner
                 ▼
emberdoor-robotics: assess-robot-use-case ──plan.v1 (4 gates)──▶ emberdoor-pmo (roadmap, risk-manager)
                 │
   gate 1: B01 success measure, B02 environment (signed)
                 ▼
emberdoor-pmo requirements-analyst ─requirement.v1─▶ robotics-engineer / embedded-engineer
                 │   "stop within <value>" → no D3 record ⇒ trace-hazards exit 1 (REQ-053)
                 ▼
risk owner signs D3 (which functions are safety functions, their targets) and D4
                 ▼
robotics-engineer ─review.v1─▶ emberdoor-quality test-strategist (scenarios as tests)
                 ▼
gate-simulation ─check-result.v1─▶ emberdoor-industry product-assurance-engineer (trace-hazards, trace-lifecycle)
                 ▼
flash / launch on hardware ⇒ guard-bash class physical-actuation ⇒ ASK (always)
                 │            prompt: "scenarios passed 12 of 12 at <commit>; Emberdoor cannot observe the machine"
                 ▼
B08 physical test log, signed by the person present ──▶ evidence-index.v1 ──▶ emberdoor-ops release
                 │
emberdoor-economics cost-engineer ◀── list of external services (assessment, safety components) with no price
emberdoor-legal ◀── D2 (legal qualification) is open from the start; route rows undetermined until signed
```

What crosses: `plan.v1`, `requirement.v1`, `review.v1`, `check-result.v1`, `risk.v1`,
`evidence-index.v1`, `handoff.v2`. What humans do: sign B02, D3, D4, D5 and B08; press the stop.

**Scenario C — one developer, a budgeting app that reads bank accounts through a licensed
aggregator. A pack with no department.**

```
maintainer ─▶ profile: sector.finance=true, product.payments=false, org.financial-entity=false (signed)
                 │   industry/financial-services loads; emberdoor-industry may be disabled:
                 │   the pack's law links, lenses and claim rules still reach the departments
   ┌─────────────┼───────────────────────────────┬──────────────────────────────┐
   ▼             ▼                               ▼                              ▼
emberdoor-legal  emberdoor-dev                    emberdoor-economics             emberdoor-growth
compliance-    security-architect (lens:      business-case-analyst         positioning-strategist
engine         credentials of the aggregator; (provider fees as user-       copy ─▶ industry-claims:
licensing-     no bank credentials stored)    supplied inputs; no rate      "we recommend investments"
status D:      integration-architect          stated by Emberdoor)            → exit 1 (financial advice)
"needs a       adr.v1
licence?" ─▶ the maintainer asks a lawyer; record signed
   │             │
   └──────┬──────┘
          ▼
emberdoor-quality ─▶ emberdoor-ops release (human-decision on the licensing-status record)
```

What crosses: `compliance-check.v1`, `adr.v1`, `risk.v1`, the claim rules. The scenario shows the
decision of §6: the industry changes what four departments know and may say, and adds no role.

## 9. Boundaries

This section is normative for everything above. Where a requirement and this section disagree,
this section wins and the requirement is defective.

### 9.1 What Emberdoor may do and what it must never claim

"May" always means: prepare, check that a record exists and links resolve, organise evidence,
draft a derivable document marked for a professional's review. It never means decide.

| Regulated or professional activity | Emberdoor may | Emberdoor must never | Who decides | Enforced by |
|---|---|---|---|---|
| Stating the intended purpose of health software | print the question; create the empty decision record; stop a release while it is open | propose, infer or pre-fill the intended purpose; treat silence as "no medical purpose" | the party placing the software on the market | REQ-CONS-IND-004, -010, -034 |
| Deciding whether software is a medical device, and its class | list the texts that bear on the question with dated sources; index what each answer would require | say that a product is or is not a device; state or suggest a class; choose the answer that needs fewer records | a regulatory professional; ultimately the manufacturer and, where the route requires, a notified body or regulator | -010, -034, -040 |
| Clinical evaluation, clinical validity, clinical performance | list the documents a named evaluator supplied; report evaluation metrics of a model on the data the user provided, as numbers | say that a product works clinically, is accurate enough for clinical use, benefits patients, or that evidence is sufficient | a qualified clinical evaluator | -009, -038, -040 |
| Clinical decisions about a real person | nothing. A request to interpret a real patient's data is outside every pack | diagnose, triage, dose, or advise on treatment | a clinician | -011; §9.6 |
| Regulatory submission, registration, clearance, approval | build the index of expected documents for the route a human recorded; draft derivable items (component list, trace report, change record) marked "draft for professional review" | author the human-owned documents; file anything; say a product is cleared, approved, registered or ready for submission | regulatory affairs; the authority | -009, -040 |
| Quality-system certification; good-practice status | index records; reuse the management-system core (M72) | say an organisation is certified, certifiable or "audit-ready"; act as auditor (ROADMAP §9, permanent) | a certification body; the organisation's quality owner | -008, -009, -041 |
| Validation of a regulated computerised system | index requirements, tests and a signed release approval; check links | call a system "validated"; sign an approval | the system owner's quality function | -009, -042 |
| Drug or device safety reporting | nothing beyond ordinary software work on a reporting tool | process, assess or decide on a real adverse-event report | the authorisation holder's safety function | §3 LS-06 (OUT OF REACH) |
| Hazard identification for a device or a machine | check that each listed hazard has a control and each control a verification; route requirement text that bounds speed, force, dose or alarm behaviour to the risk owner as a *candidate* | assert that a hazard list is complete; add, remove or rank a hazard; propose a severity or probability | the risk owner | -036, -053 |
| Risk acceptability | check that each residual-risk decision is signed by a person | state or imply that a risk is acceptable or that a product is safe | the risk owner | -009, -010 |
| Safety functions and their integrity targets | check that each declared safety function has requirements and verification; flag a number with no signed decision behind it | determine which functions are safety functions; propose or compute an integrity level, performance level, stop time, force or speed limit | the person responsible for the machine's risk assessment | -053 |
| Functional-safety or cybersecurity assessment, conformity declaration, marking | index documents for a recorded route | issue, draft the conclusion of, or imply an assessment, a declaration of conformity or a marking; claim conformity to any safety standard | the manufacturer; an assessor or notified body where the route requires one | -009, -056 |
| Running software on hardware | ask before every command of the actuation class; report simulation results as counts at a commit | say that code is safe to run on a machine; treat a simulation pass as evidence about the machine; run an actuation command silently | the person at the machine | -012, -052 |
| Verification on physical hardware | record who attested to a physical test, when, and what they say they saw | report a physical test as `present` or passed on its own authority | the person present | -007, -008 (`attested`) |
| Flight, road vehicles, rail, grid, plant | keep registers; treat writes to such systems as the actuation class | operate, command or authorise | the licensed operator | §8.3 "Never" column; -012 |
| Financial advice; whether an activity needs a licence | keep the licensing-status decision record; scan copy for advice claims | advise on investments, credit or insurance; say a licence is or is not needed; state a rate, threshold or limit | a licensed adviser; counsel | -009, -010, -061 |
| Legal interpretation of any sector rule | link to legal-pack controls; hand candidates to `emberdoor-legal`, which itself records and does not rule | interpret the rule; state a clause, threshold, deadline or citation without a dated source | counsel | -003, -013 |

### 9.2 Rules that hold in every industry

1. **No verdict words.** Emberdoor's vocabulary for a record is the closed set of
   REQ-CONS-IND-008; for a set of records, `evidence-complete` or `evidence-incomplete`. The
   words safe, validated, verified (of a product), compliant, conformant, certified, cleared,
   approved, clinically valid, effective and acceptable (of a risk) are never Emberdoor's own
   statement about the user's product.
2. **`evidence-complete` is a statement about files.** It means every expected record is present,
   attested or not applicable under the recorded facts and scale. It says nothing about whether a
   record's content is correct, sufficient or true, and the fixed statement of REQ-CONS-IND-018
   says so on every artefact.
3. **Absence of evidence is never a positive result.** A missing record is `missing`. A record
   that cannot be observed is `undetermined` until a named human attests. An unreadable file is
   `could-not-measure`. An unknown fact is unknown and produces a question.
4. **No date, edition, class, threshold or clause without a dated source.** §4 shows the practice:
   two sources disagree on one application date (machinery regulation), and a publisher's current
   version differs from the version a rule incorporates (FHIR). A pack records both with their
   sources. It never picks one silently.
5. **Human decisions carry a human name.** An agent name, or no name, fails the check. Emberdoor
   never signs, never fills a signature field and never suggests whose name to put.
6. **No backdating.** A record created after the fact says so in its own text ("reconstructed on
   <date> from the commit history"). Emberdoor does not produce a record that reads as if it had been
   written at the time of the work.
7. **Emberdoor is not a qualified or validated tool.** Lifecycle and functional-safety
   standards of the kind referenced in §4 are understood to contain provisions about the tools used
   in development (`[UNVERIFIED]`: no licensed text was read for this document). Emberdoor makes no
   claim under any of them. An
   agent's review is the output of a language model: it is not independent verification, it is
   not reproducible run to run, and a pack never counts an agent's review as the verification of a
   safety function or a clinical requirement. Whether and how such output may be used inside a
   regulated lifecycle is the manufacturer's decision, recorded as one (D-class decision).
8. **Text of standards.** Packs carry designations, dated references and Emberdoor's own labels.
   They obey the quotation limit (D20) and never reproduce a clause, table or definition. Checks
   that need a standard's text point at the user's licensed copy.
9. **No regulatory optimisation.** Emberdoor does not advise how to word a product, a claim or an
   intended purpose so that a rule does not apply. When copy and a recorded decision disagree, it
   reports the disagreement (REQ-CONS-IND-034) and stops.

### 9.3 Health and clinical data

- No real patient record enters the model context. The rule is mechanical for declared paths
  (REQ-CONS-IND-011) and a stated limit everywhere else: Emberdoor cannot recognise undeclared
  patient data with certainty, and says so on the limits page.
- Fixtures are synthetic or de-identified by a recorded method (H17). Emberdoor does not perform
  de-identification and does not state that a dataset is de-identified; it records who says so and
  by which method.
- Nothing in a pack causes health data to leave the machine. Any connector use follows the kernel's
  connector tiers (M17) and the sensitive-field question of M106.

### 9.4 Physical systems

- No hook can gate a physical action (ROADMAP §9 records the same limit for physical security
  testing). The actuation class gates the *command*, on the machine where Emberdoor runs, and
  nothing else: not a button, not another terminal, not a scheduled job, not a robot already
  running.
- Emberdoor cannot tell a simulator from a machine. The prompt therefore appears for both unless a
  named human has recorded that the project has no physical actuation.
- A stop that does not depend on the software under development is the user's responsibility.
  Emberdoor can record that the user states one exists (B02). It cannot test it.
- The pattern list of actuation commands is incomplete by nature. A command not on the list is not
  thereby safe, and the limits page says so.

### 9.5 What is OUT OF REACH, counted

56 of the 106 inventoried offerings are OUT OF REACH (§5.1). Their reasons fall
into five classes, which the limits page (REQ-CONS-IND-017) publishes: work inside a regulated
organisation's operations (care delivery, trials, safety reporting, bank cores, grids); physical
engineering, testing and production; work performed under a licence, authorisation or clearance;
proprietary platforms and data assets; and staffed operations.

## 10. Personal-project scale

| What a global firm sells under an industry name | For one person or a small team | Why |
|---|---|---|
| An industry practice with partners, sector heads and segment teams (§2.1) | no. One profile file of facts and one pack | the practice exists to sell and staff programmes; a personal project needs the knowledge, not the organisation |
| Regulatory affairs, quality and safety as services (LS-03, LS-04, LS-13, LS-14) | partly. The evidence discipline — identifiers, traces, signed decisions — is useful from the first commit and is what Emberdoor provides. The professional judgement is bought from a consultant when the project reaches a market | records cannot be reconstructed honestly afterwards (§9.2 rule 6) |
| Medical-device and health software engineering (LS-11, LS-16, HC-11) | yes, as software work with the healthcare pack loaded; with a professional for D2, D3 and D6 | the software is ordinary; the decisions are not |
| Hardware, laboratories, accredited testing (LS-10, LS-12, MR-18) | no | physical facilities |
| Robot software, simulation, use-case assessment (MR-04 to MR-07, MR-17) | yes. The four-step assessment (BER-ROBO) scales down to a bench: use case, simulation, a signed physical test, then use | simulation is cheap; the actuation prompt costs one keypress |
| Smart-factory, MES, PLM, ERP programmes (MR-01 to MR-03, MR-12) | no | they change an organisation and a site |
| Clinical trials, pharmacovigilance, real-world evidence (LS-02, LS-06, LS-07) | no | duties of authorisation holders, with real patients |
| Bank, insurer and market-infrastructure platforms (FS-01, FS-04 to FS-07) | no. A personal fintech works through a licensed provider (REQ-CONS-IND-061) | licences |
| Sector security and resilience programmes (FS-08, MR-11, EU-04) | partly: the law links that already exist by `sector.*` fact, and the generic security assets | the sector law applies by size and role; the legal pack's predicates decide |
| Public-sector, defence, grid, network, rail, aviation programmes | no, except civic-tech and tools at the edge (accessibility report, data registers) | authorisation, clearance, operation of infrastructure |
| Proprietary accelerators and platforms (XI-01) | no | not Emberdoor's to reproduce (AUTHORING §0 rule 2) |

Records shown under `scale: solo`, counted from the tables of §8.1 and §8.2 (command in §12):
healthcare 18 of 24; robotics 15 of 17.

## 11. Risks, open questions and rejected intents

### 11.1 Risks

| Id | Risk | Signal | Response |
|---|---|---|---|
| RI-1 | Role files that are never used (the 2026-10-29 audit: 47 of 121) | the usage file of REQ-CONS-IND-029; zero artefacts in a window | five agents only, each with a retire rule that folds it into a skill or a lens; twelve industry packs add no agent |
| RI-2 | `evidence-complete` is read as "compliant" or "safe" | a user-facing page or a launch text repeating it as a claim | the fixed statement (-018); `industry-claims` scans user-facing paths (-009); the roll-up word was chosen in the roadmap for this reason |
| RI-3 | Record lists written without a sector practitioner are wrong or incomplete | a practitioner finding; a route row nobody verified | no route ships unverified (-040, Q12); every list in §8 is marked a proposal |
| RI-4 | An edition or date goes stale, or two sources disagree | `expires` passed; the machinery-date and FHIR cases of §4 | -013; edition watch (M81); both readings kept with sources |
| RI-5 | The claim check is a pattern check and a model can paraphrase around it | a claim found by a human that the check passed | patterns are data and grow from findings; the fixed statement is byte-checked; the check is reported as a pattern check on the limits page, never as proof of absence |
| RI-6 | The actuation pattern list misses a command | an actuation command that did not prompt | patterns are dated data per pack; §9.4 states the limit; a miss is a correction candidate (M09) |
| RI-7 | Conflict with the roadmap: sector standards are "not now" (§9) and Phases 2–5 wait for the Track V gate (D24) | this document itself | not resolved here: Q2 |
| RI-8 | Two more plugins, added to the thirteen that exist and the further ones ROADMAP §3.3 plans, dilute the showcase (D23) | plugin count; first-screen budget | both `incubating`, off by default, outside the showcase; Q3 offers hosting the assurance roles elsewhere |
| RI-9 | `pack.v3` is defined twice, once here and once for stack packs (M104) | two schema proposals | one version for both kinds: Q4 |
| RI-10 | Four firms the brief names were not retrieved (PwC, McKinsey, Infosys, TCS) | §1.2 | no statement rests on them; Q1 |
| RI-11 | An agent sets an industry fact to make a gate pass | a fact with no `decidedBy` | provenance key and `human-decision` check (-004, -010) |

### 11.2 Open questions for the maintainer

| Q | Question | Blocks |
|---|---|---|
| Q1 | PwC, McKinsey, Infosys and TCS refused automated retrieval (HTTP 403 or no response). Should their industry pages be read by a person in a browser and added, or is the 24-firm base accepted for this slice? | §1.2 completeness |
| Q2 | ROADMAP §9 defers sector-specific standards and regulated-domain reviewers until a real user asks, and D24 defers Phases 2–5; the brief says construction starts now for all service lines and names healthcare and robotics. Which holds for this slice: build the mechanism (§7.A) now and the two deep packs, or record the requirements and wait for the Track V gate? | everything in §7–§8 |
| Q3 | Plugin names and hosting: `emberdoor-industry` and `emberdoor-robotics` as two new plugins; or the assurance roles inside the planned `emberdoor-standards`; or robot and embedded roles inside `emberdoor-dev` despite the owner test? | REQ-CONS-IND-020, -043 |
| Q4 | One `pack.v3` for both the industry kind and the stack kind of M104, or two versions? | REQ-CONS-IND-002 |
| Q5 | May the profile file gain a `provenance` block (who decided each fact, when), or should decisions live only under `.emberdoor/industry/decisions/`? | REQ-CONS-IND-004 |
| Q6 | Promotion rules for medicines and devices are in no pack. Is a legal pack for them wanted before any marketing or sales asset is used in a life-sciences project? | LS-08 |
| Q7 | The machinery regulation's application date reads 14 January 2027 in the text as published and 20 January 2027 on the Commission's page. Who reads the corrigendum or amending act and records the source: `evidence-verifier` under M62, or this slice's pack author? **Answered on 2026-12-31:** the corrigendum explains it, 20 January 2027 (§4.2). Confirmed by `evidence-verifier` on the same day. | REQ-CONS-IND-056 |
| Q8 | What is the size limit of a role lens, in tokens? | REQ-CONS-IND-005, -028 |
| Q9 | Is pack linting a new subcommand `emberdoor packs lint`, or an extension of the validation `validate-assets.mjs` already runs? | REQ-CONS-IND-015 |
| Q10 | What window and what count retire an unused agent (the document proposes two consecutive 90-day windows with zero dispatches; the numbers are the maintainer's to set)? | REQ-CONS-IND-021, -029 |
| Q11 | Should a release tag with no trace run, in a project with medical-purpose or safety-function facts, block the release or only be reported? | REQ-CONS-IND-023 |
| Q12 | Which sector practitioner reviews the record lists and route rows of §8.1 and §8.2 before a pack ships (the roadmap itself says each sector "needs a sector practitioner")? | REQ-CONS-IND-040, -056; all of §8 |
| Q13 | The `must` share is controlled by count because no effort estimate exists. Does the maintainer accept the count as the proxy, or should `backlog-manager` estimate before priorities are fixed? | priorities |
| Q14 | The industry list has fourteen entries drawn from the brief (§3.1–§3.12). Is that the closed list, or should technology, chemicals and private equity (present in the firms' taxonomies, §2.1) be added? | REQ-CONS-IND-017 |
| Q15 | Should `freshnessDays` have a default, or stay unset so that freshness is event-based only? | REQ-CONS-IND-007, -028 |
| Q16 | This design adds public surface: a tracked directory `.emberdoor/industry/` in the user's project, two configuration blocks (`industry`, `robotics`), new profile facts, and a kernel rule on `Read`. Does the maintainer accept each, as D19 accepted `.emberdoor/ims/`? | REQ-CONS-IND-001, -010, -011, -028, -047 |

### 11.3 Rejection list — intents that did not become requirements

| Intent as stated | Blocked on | Exact question | Awaiting |
|---|---|---|---|
| "a COMPLETE DEPARTMENT per service line" applied to each industry | "complete" | For an industry where no owner passes the roadmap's own test (§6.2), does "complete" mean a plugin with agents, or the pack with lenses, records and claim rules that §7.A defines? | the maintainer (Q2, Q3) |
| "reproduce their services and their departments" for the 56 OUT OF REACH offerings | "reproduce" | For work that is physical, licensed or organisational, is the limits-page entry the accepted outcome, or is some part expected that §3 did not identify? | the maintainer |
| "develop and strengthen personal projects" | "strengthen" | Strengthened from what baseline to what result, measured how — fewer missing records at first professional review, a first release that passes its own gates, something else? | the maintainer |
| "industry verticals such as robotics and healthcare" | "such as" | Is the closed list the fourteen industries of the brief (Q14)? | the maintainer |
| "healthcare and robotics in depth" | "in depth" | Depth is delivered here as: facts, questions, decisions, a record list, lenses and requirements per pack. Is a verified route (§8, Q12) part of "depth" for the first release? | the maintainer |
| A size limit for lenses; a retire window for agents; a default freshness period | no number given | Q8, Q10, Q15 | the maintainer |

## 12. Verification — commands run and what they returned

All run on 2026-12-08 in the worktree `.claude/worktrees/cons-industries`.

| What | Command (abridged) | Result |
|---|---|---|
| Firms with at least one page retrieved | count of rows in §1.2 whose status starts with "retrieved" or "home page" | 24 of 32 firms listed |
| Firm-page ledger rows | `grep -c` over the §1.3 table by status | 149 rows: 121 retrieved, 28 not retrieved or discarded |
| Standards and regulator ledger rows | the same over §1.4 | 137 rows: 93 retrieved, 44 not retrieved or discarded; plus 21 FDA database queries and 4 WebFetch pages |
| Inventory rows | `grep -cE '^\| (HC\|LS\|MR\|FS\|PS\|EU\|RC\|TE\|ME\|AU\|AE\|TL\|RE\|ED\|AG\|XI)-[0-9]{2} '` | 106 |
| Verdict totals | split column 6 of those rows | EXISTS 11 · PLANNED 9 · GAP 30 · OUT OF REACH 56 |
| Requirements | `grep -c '^#### REQ-CONS-IND-'` plus the twelve outline rows of §8.3 | 70 |
| Requirements by priority | `grep -c 'Kind / priority:.*/ <p>'`, outline rows counted as `could` | must 25 · should 20 · could 25 (must share 36 % of 70) |
| Requirements by kind | the same on the kind word | functional 68 · constraint 1 · non-functional 1 |
| Standards named on firm pages (§2.3 item 4) | a case-insensitive `grep -oE` for the designations over the extracted text of every firm page retrieved, link text included | as listed in §2.3; matches of one four-letter automotive integrity term inside ordinary words were discarded as false positives |
| Legal-pack controls whose predicate names an industry fact | a Node one-liner over `plugins/emberdoor-legal/packs/*.json` printing `controlId`, `instrument` and the facts in `appliesWhen` | 14 controls, listed in §5.2 |
| Records at `solo` scale | count of rows with `solo` in the Scale column of §8.1 and §8.2 | healthcare 18 of 24; robotics 15 of 17 |
| Blocked-word scan over §7 and §8 | the `write-requirements` step 5 pattern | 0 hits |
| Tests tagged with a requirement of this document | `grep -rEo 'REQ-CONS-IND-[0-9]{3}' --include='*.test.*' --include='*.spec.*' plugins scripts evals` | 0 |
| Asset validator on the untouched tree | `node scripts/validate-assets.mjs` | "All assets conform to AUTHORING.md." (run before writing; this document adds no asset) |

**Traceability status.** Coverage gap: every requirement in this document (70 of
70), because none is implemented and no test is tagged. Orphan tests: 0. The
backlog was not queried: no statement is made about whether any requirement is already tracked as
an issue.

**Deviations from the analyst's own exit criteria, stated rather than hidden.**

- No `requirement.v1` artefact was written to the blackboard and none was validated with
  `contract_validate`: the brief asks for one document with `REQ-CONS-IND-NNN` identifiers, which
  the `REQ-NNNN` contract does not carry. Conversion is a later step for the maintainer to order.
- No `fact.v1` was written to memory; the brief confines this work to the worktree. Candidates:
  the `sector.` vocabulary already exists and is the anchor for industries (constraint); an
  industry pack holds references and no controls (decision, if accepted); the five verdict-free
  record states (constraint, if accepted).
- Every `must` has one rejection path and one boundary criterion. Non-`must` requirements carry one
  or two criteria; the twelve outline requirements share two.
- Effort was not estimated, so the 60 % rule is applied to the count (Q13).
- Firm-side engagement steps, inputs and quality controls are **absent** from the inventory, with
  one exception: Bertrandt's four robotics steps (MR-05). The offering pages retrieved do not
  publish them, and writing them from recall would break §1.1. Role names in the "Who does it"
  column are the analyst's normalisation and are marked. The careers pages retrieved (BER-CAREERS,
  EXPLEO-CAREERS, CYI-CAREERS) list no role families; IQVIA's returned 404.
