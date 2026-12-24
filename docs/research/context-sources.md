# Context sources: what agents may use, and how to cite it

Desk research, 2026-12-17. Jurisdictions examined: Italy and the EU, plus US and UK public sources
where they are the best open text. Not examined: every other country, and regional law in Italy. No
practitioner was interviewed. Licence notes are an engineer's reading of each publisher's page, not
legal advice.

## 1. Conclusion

1. **Write our own glossary, as data, in English and Italian.** The Ascensore glossary is a good
   list of what a founder asks about, and its terms forbid copying and automated reading. So its
   text stays out, and each of our entries links to its page. 28 entries are written as a pilot
   to show that this works.
2. **Enough open material exists.** Of 82 sources checked, 35 allow their text to ship with
   attribution and 6 more do so only in a separate file under their own licence. 19 are for
   our own words and a link, 20 for a link alone, and 2 must not be read by an agent at all.
   A licence statement was read for 60; the other 22 are held to the strict side until a
   person reads their terms.
3. **The gain is dates and authority, not vocabulary.** The model already knows most of these words.
   What it lacks is the current text: the Italian innovative start-up test changed on 2024-12-18 (it
   now requires a micro, small or medium enterprise and excludes mainly agency or consultancy work),
   and DORA now publishes five metrics.
4. **Free to read is not free for an agent.** OpenStax textbooks forbid ingestion into language
   models, and ENISA's and Investopedia's `robots.txt` refuse Claude agents by name. A licence check
   that looks only for "Creative Commons" or "public body" would pass the first two.
5. **Emberdoor already has most of the citation rules** (section 5). What is missing is one registry of
   sources, one lookup that returns a single term, and one check over any agent's output.

The requirements are in [`../requirements/context-and-sources.md`](../requirements/context-and-sources.md).

## 2. The ten most useful sources

| Source | Why | Licence allows |
|---|---|---|
| EUR-Lex | the same defined term in English and Italian, from the act itself | bundle: legal documents reusable, summaries and consolidated texts CC BY 4.0 |
| Normattiva | Italian statutes as in force on a date | quote briefly and link; state that the text is not the authentic one |
| SEC small-business glossary | start-up finance terms, written by a regulator, dated 2026-12-09 | bundle, with a citation to the SEC |
| PostHog `/contents/` | SaaS metric formulas, rarely published openly | bundle under MIT, with its notice; only that folder |
| Google machine-learning glossary | data and AI terms, with an Italian version | bundle, CC BY 4.0 |
| CNCF glossary | cloud terms in English and Italian | bundle, CC BY 4.0 |
| NIST CSRC glossary | security terms, each with its source publication | own words; cite the source publication |
| AgID and Designers Italia | Italian public-service, accessibility and design rules | bundle, CC BY 4.0 |
| PM² | a complete project method from the European Commission | bundle, CC BY 4.0 |
| Wikidata | Italian labels, and other meanings of the same word | bundle, CC0; for labels, never as authority |

IATE belongs here too if the maintainer downloads its file: the file may be reproduced, while the
website, the widget and the API may not be used as a source.

## 3. Sources by subject

"Serves" names Emberdoor plugins without the `emberdoor-` prefix. A bold word after a licence means it
was not fully read. "Not stated" means not stated on the pages read. Tiers S1 to S6 are those of
[`source-ladder.md`](../../plugins/emberdoor-research/skills/research-domain/references/source-ladder.md).
The same rows, as data, are in
[`source-registry.pilot.json`](context-sources/source-registry.pilot.json).

### Which agents each subject serves

| Subject | Agents |
|---|---|
| Start-up and venture finance, accounting | `business-case-analyst`, `funding-analyst`, `cost-engineer` (economics); `fundraising-strategist` (growth) |
| Law and company law | `compliance-engine`, `privacy-engineer`, `ai-governance-analyst`, `accessibility-compliance-analyst`, `licence-analyst` (legal); `funding-analyst` (economics) |
| Public administration and statistics | `domain-researcher`, `evidence-verifier` (research); `data-analyst` (data) |
| Product, growth and marketing | `positioning-strategist`, `audience-builder`, `launch-strategist` (growth); `business-case-analyst` (economics); `requirements-analyst` (pmo) |
| Project management and agile | `scrum-facilitator`, `flow-analyst`, `roadmap-planner`, `delivery-reporter` (pmo) |
| Software engineering and architecture | `solution-architect`, `domain-modeler`, `protocol-engineer`, `service-versioning-engineer` (dev); `cloud-architect`, `kubernetes-engineer` (ops); `observability-engineer` (quality) |
| Security, privacy and AI governance | `security-architect`, `appsec-reviewer` (dev); `privacy-engineer`, `ai-governance-analyst` (legal) |
| Accessibility and design | `accessibility-engineer`, `ux-architect` (dev); `accessibility-compliance-analyst` (legal) |
| Data and machine learning | `ml-engineer`, `model-evaluator`, `data-analyst` (data); `llm-evaluator`, `rag-engineer` (ai) |
| People and work | `collaborator-scout` (growth); `governance-architect` (oss) |

### Start-up and venture finance, accounting

| Source | Covers, language | Licence (where it was read) | Allowed | Conditions | Updates | Quality, tier | Serves | Adds over the model |
|---|---|---|---|---|---|---|---|---|
| [US SEC, Office of the Advocate for Small Business Capital Formation](https://www.sec.gov/resources-small-businesses/cutting-through-jargon-z) `sec-smallbiz-glossary` | venture-finance terms: cap table, SAFE, convertible note, liquidation preference, dilution, down round; en | public information; copying allowed, citation to the SEC requested ([page](https://www.sec.gov/about/privacy-information)) | bundle with attribution | no SEC seal, logo or trade marks; the page says it is the staff's view, not a rule | page dated 2026-12-09 | regulator staff, dated, US law, S4 | growth, economics, legal | regulator wording with a date, instead of a blog consensus |
| [US SEC, Division of Corporation Finance](https://www.sec.gov/corpfin/non-gaap-financial-measures.htm) `sec-non-gaap` | what may be labelled EBIT and EBITDA; en | public information; copying allowed, citation requested ([page](https://www.sec.gov/about/privacy-information)) | bundle with attribution | as above | page dated 2022-12-13 | regulator staff interpretation, US, S4 | economics | the rule that a changed EBITDA needs another name |
| [US SEC, via govinfo (85 FR 10568)](https://www.govinfo.gov/content/pkg/FR-2020-02-25/html/2020-02296.htm) `sec-kpi-release` | what to disclose beside a metric: definition, calculation, why it is useful, how management uses it; en | US government work, no copyright in the US (17 USC 105) ([page](https://www.govinfo.gov/about/policies)) | bundle with attribution | rights outside the US are not addressed on the page | fixed text, 2020-02-25 | primary instrument, US, S1 | economics, business, data | a ready acceptance rule for any metric entry |
| [US SEC, Investor.gov](https://www.investor.gov/introduction-investing/investing-basics/glossary) `investor-gov` | investing terms; en | no reuse statement found on the pages read ([page](https://www.investor.gov/privacy-policy)) **not-found** | own words and link | treat as paraphrase and link until a notice is found | not stated on the pages read | regulator, aimed at the public, S4 | economics | little beyond the SEC small-business glossary |
| [Business Development Bank of Canada](https://www.bdc.ca/en/articles-tools/entrepreneur-toolkit/templates-business-guides/glossary) `bdc` | small-business finance glossary; en, fr | terms not retrieved ([page](https://www.bdc.ca/en/terms-use)) **not-retrieved** | own words and link | link and own words only | entry dated 2025-04-04 | state-owned development bank, S4 | economics | a dated institutional source for cash runway |
| [Y Combinator](https://www.ycombinator.com/safe) `yc-safe` | the SAFE forms and how ownership is computed; en | terms for the forms not retrieved ([page](https://www.ycombinator.com/safe)) **not-retrieved** | own words and link | link to the forms; never copy or edit them | not stated on the pages read | author of the instrument, S2 | growth, legal | the post-money ownership rule, from the author |
| [Banca d'Italia](https://www.bancaditalia.it/footer/glossario/index.html) `banca-ditalia` | finance and payments glossary; it | free reuse with conditions; open data on dati.gov.it CC BY 4.0 ([page](https://www.bancaditalia.it/footer/copyright/index.html)) | own words and link | accurate, source named and linked, derived wording marked and not attributed to the Bank; signed papers need permission; sold products must say it is free | not stated on the pages read | central bank, S4 | economics, legal | Italian finance terms from the authority |
| [European Central Bank](https://www.ecb.europa.eu/services/glossary/html/glossa.en.html) `ecb` | monetary and payments glossary; en and other EU languages | free use with conditions ([page](https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html)) | own words and link | accurate, ECB cited, changes stated; signed papers need permission; sold products must say it is free | not stated on the pages read | central bank, S4 | economics | payments and banking terms |
| [Consob](https://www.consob.it/) `consob` | Italian securities regulation and investor education; it | reuse allowed for study, research, information and documentation, with the source ([page](https://www.consob.it/web/consob/informazioni-legali)) | own words and link | purpose-limited, so it is not a free licence; no altered meaning | not stated on the pages read | regulator, S4 | legal, growth | Italian rules on crowdfunding and offers |

### Law and company law, Italy and EU

| Source | Covers, language | Licence (where it was read) | Allowed | Conditions | Updates | Quality, tier | Serves | Adds over the model |
|---|---|---|---|---|---|---|---|---|
| [Presidenza del Consiglio dei Ministri and IPZS](https://www.normattiva.it/) `normattiva` | Italian statutes as in force on a date, with the in-force date per article; it | reproduction allowed if source, non-authentic character and free availability are stated ([page](https://www.normattiva.it/staticPage/legal)) | own words and link | the official text is the printed Gazzetta Ufficiale; quote a few words, cite article and in-force date | per act | official portal, not the authentic text, S1 | legal, economics, growth, business | current thresholds: the innovative start-up and SME tests changed on 2024-12-18 |
| [IPZS and Ministero della Giustizia](https://www.gazzettaufficiale.it/) `gazzetta-ufficiale` | Italian acts as published; it | reproduction allowed if source, non-authentic character and free availability are stated ([page](https://www.gazzettaufficiale.it/)) | own words and link | only the printed edition is definitive | daily | official journal, S1 | legal | the act as published, when Normattiva has no consolidated text yet |
| [Ministero delle Imprese e del Made in Italy](https://www.mimit.gov.it/it/impresa/competitivita-e-nuove-imprese/start-up-innovative) `mimit` | innovative start-ups and SMEs, incentives, trade marks and patents; it | texts CC BY 3.0 IT unless marked ([page](https://www.mimit.gov.it/it/note)) | bundle with attribution | attribution and, where possible, the page address | not stated on the pages read | competent ministry; a summary, so the statute wins, S4 | legal, growth, economics | the administrative reading of the start-up law |
| [Publications Office of the EU](https://eur-lex.europa.eu/) `eur-lex` | EU law in 24 languages, consolidated texts, summaries; 24 EU languages | legal documents reusable, commercially too; consolidated texts and summaries CC BY 4.0; metadata CC0 ([page](https://eur-lex.europa.eu/content/legal-notice/legal-notice.html)) | bundle with attribution | exceptions such as the international accounting standards; state changes; consolidated text is not the authentic one | daily | primary law, S1 | legal, dev, ai, economics | the same defined term in English and Italian, from one act |
| [Publications Office of the EU](http://publications.europa.eu/resource/celex/32013R0345) `eu-cellar` | machine access to EUR-Lex documents by CELEX number and language; 24 EU languages | see eur-lex; the Office asks to be contacted about Cellar and EU Vocabularies conditions ([page](https://op.europa.eu/en/web/about-us/legal-notices/publications-office-of-the-european-union-copyright)) **partial** | own words and link | returned the XHTML of one regulation in English and Italian; a request for text/html failed | daily | primary law, S1 | legal | works without a browser, where eur-lex.europa.eu answered a script with an empty 202 |
| [EU institutions, Translation Centre](https://iate.europa.eu/) `iate` | EU terminology with language equivalents; EU languages | downloaded file: free to reproduce, commercially too; website, search widget and API data are not covered ([page](https://online-help.iate.europa.eu/general-info/legal-notice/)) | bundle with attribution | only the file from "Download IATE", which needs a signed-in user; never the site, widget or API | not stated on the pages read | institutional terminologists, S4 | legal, research | authorised Italian equivalents of English terms |
| [European Commission](https://commission.europa.eu/) `eu-commission` | policy pages and Commission documents; 24 EU languages | CC BY 4.0 unless marked ([page](https://commission.europa.eu/legal-notice_en)) | bundle with attribution | credit, state changes, third-party works and logos excluded | not stated on the pages read | institution, S4 | legal, economics, research | one licence for most EU guidance |
| [WIPO](https://www.wipo.int/) `wipo` | patents, trade marks, trade secrets; 6 UN languages | new online content CC BY 4.0, with more restrictive exceptions ([page](https://www.wipo.int/en/web/terms-of-use)) | bundle with attribution | check each publication | not stated on the pages read | UN agency, S4 | legal | IP terms with a free licence |

### Public administration and statistics

| Source | Covers, language | Licence (where it was read) | Allowed | Conditions | Updates | Quality, tier | Serves | Adds over the model |
|---|---|---|---|---|---|---|---|---|
| [AgID](https://www.agid.gov.it/) `agid` | Italian digital-administration and accessibility guidelines, controlled vocabularies; it | CC BY 4.0 unless marked ([page](https://www.agid.gov.it/it/note-legali)) | bundle with attribution | credit and address | not stated on the pages read | competent agency, S1 | legal, dev, quality | Italian accessibility and interoperability rules |
| [Italian national data catalogue](https://schema.gov.it/) `schema-gov-it` | ontologies, controlled vocabularies and schemas of the public administration; it | per resource; site notice not retrieved ([page](https://schema.gov.it/)) **not-retrieved** | own words and link | read the licence recorded on each resource | automatic harvest from the contributing bodies | official, contributed by each body, S3 | data, dev | official code lists for Italian public-sector projects |
| [Eurostat](https://ec.europa.eu/eurostat/statistics-explained/index.php?title=Category:Glossary) `eurostat` | statistics and economy glossary, datasets; en | CC BY 4.0; data and metadata reusable, commercially too ([page](https://ec.europa.eu/eurostat/web/main/help/copyright-notice)) | bundle with attribution | credit the source; check per-dataset exceptions | per page | official statistics, S4 | data, economics, research | definitions behind the published figures |
| [Istat](https://www.istat.it/classificazioni-e-strumenti/glossario/) `istat` | Italian statistics vocabulary and classifications; it, partly en | CC BY 4.0 unless marked ([page](https://www.istat.it/note-legali/)) | bundle with attribution | credit, link to the licence, state changes | not stated on the pages read | official statistics, S4 | data, economics | Italian official terms and activity classifications |

### Product, growth and marketing

| Source | Covers, language | Licence (where it was read) | Allowed | Conditions | Updates | Quality, tier | Serves | Adds over the model |
|---|---|---|---|---|---|---|---|---|
| [PostHog (the /contents/ folder of its website repository)](https://github.com/PostHog/posthog.com) `posthog-contents` | product analytics, growth metrics, retention, pricing, experiments, company handbook; en | MIT for /contents/; everything else in the repository must not be copied ([page](https://raw.githubusercontent.com/PostHog/posthog.com/master/LICENSE)) | bundle with attribution | keep the copyright and permission notice; only /contents/ | frequent commits; articles are dated | vendor, writes about its own product; tier per page: posts S6, product docs S3, S6 | growth, economics, data | openly licensed SaaS metric formulas, which are rare |
| [Bain & Company](https://www.netpromotersystem.com/about/) `net-promoter` | Net Promoter method and trade marks; en | licence page not read ([page](https://www.netpromotersystem.com/about/)) **partial** | link only | registered trade marks: name the method, do not brand a feature with it | not stated on the pages read | owner of the method, S2 | growth | the trade-mark notice |
| [GitLab](https://handbook.gitlab.com/) `gitlab-handbook` | how one public company works: engineering, people, finance, marketing; en | footer links to CC BY-SA 4.0 and also says "All Rights Reserved"; licence file not retrieved ([page](https://handbook.gitlab.com/handbook/company/kpis/)) **partial** | own words and link | treat as share-alike and do not bundle until the file is read | pages carry a last-modified date | practitioner handbook of one firm, S2 | pmo, oss, growth, dev | a worked example of how a KPI must be defined |
| [UK Government Digital Service](https://www.gov.uk/service-manual) `gov-uk-service-manual` | agile delivery, user research, measuring success, design; en | Open Government Licence v3.0 unless marked ([page](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/)) | bundle with attribution | attribution statement; logos and third-party rights excluded | per page | public-sector practice, S4 | pmo, dev, growth, quality | delivery-phase and service-metric guidance under a free licence |
| [US GSA 18F](https://github.com/18F/methods) `18f-methods` | design research methods; en | CC0 1.0 and US public domain ([page](https://raw.githubusercontent.com/18F/methods/main/LICENSE.md)) | bundle with attribution | none | the guides.18f.gov host did not resolve on 2026-12-17 | frozen: check age before use, S4 | dev, research, growth | method cards free to adapt |
| [Schema.org sponsors](https://schema.org/) `schema-org` | structured-data vocabulary; en | CC BY-SA 3.0 ([page](https://schema.org/docs/terms.html)) | bundle only in a separate file under the same licence | share-alike | per release | de facto standard, S3 | growth, dev | current type and property names |

### Project management and agile

| Source | Covers, language | Licence (where it was read) | Allowed | Conditions | Updates | Quality, tier | Serves | Adds over the model |
|---|---|---|---|---|---|---|---|---|
| [Schwaber and Sutherland](https://scrumguides.org/scrum-guide.html) `scrum-guide` | Scrum; en and translations | CC BY-SA 4.0 ([page](https://scrumguides.org/scrum-guide.html)) | bundle only in a separate file under the same licence | share-alike: a copied or adapted part keeps CC BY-SA | edition 2020 | the definition of Scrum, S1 | pmo | settles what is and is not Scrum |
| [Coleman and Vacanti, Orderly Disruption](https://kanbanguides.org/the-kanban-guide/2025.5/) `kanban-guide` | Kanban and flow metrics; en and translations | CC BY-SA 4.0 ([page](https://kanbanguides.org/the-kanban-guide/2025.5/)) | bundle only in a separate file under the same licence | share-alike | edition May 2025 | authors of the guide, S1 | pmo | the 2025 edition |
| [its 17 authors](https://agilemanifesto.org/) `agile-manifesto` | values and principles; en and translations | may be copied only whole, with its notice ([page](https://agilemanifesto.org/)) | link only | no extracts, no edits | fixed, 2001 | primary, S1 | pmo | nothing the model lacks; the licence limit matters |
| [European Commission](https://pm2.europa.eu/pm2-methodologies_en) `pm2` | project, programme and portfolio method; en and translations | CC BY 4.0 ([page](https://pm2.europa.eu/pm2-methodologies_en)) | bundle with attribution | credit, state changes | not stated on the pages read | institutional method, S1 | pmo | a full project method that can be bundled, unlike the PMI, AXELOS and ISO texts |
| [DORA, Google Cloud](https://dora.dev/guides/dora-metrics/) `dora` | software delivery metrics; en | CC BY 4.0 unless marked ([page](https://dora.dev/guides/dora-metrics/)) | bundle with attribution | credit | page dated 2026-01-05 | publisher of the metrics, S4 | pmo, quality, ops | the model now has five metrics, and Emberdoor still says four keys |

### Software engineering and architecture

| Source | Covers, language | Licence (where it was read) | Allowed | Conditions | Updates | Quality, tier | Serves | Adds over the model |
|---|---|---|---|---|---|---|---|---|
| [CNCF](https://glossary.cncf.io/) `cncf-glossary` | cloud-native terms; en, it and others | documentation CC BY 4.0, code Apache-2.0 ([page](https://glossary.cncf.io/)) | bundle with attribution | credit | open repository; 96 files in English and 76 in Italian, index files included | community-reviewed, S3 | dev, ops | ready English and Italian pairs |
| [Kubernetes authors](https://kubernetes.io/docs/reference/glossary/) `kubernetes-glossary` | Kubernetes terms; en and translations | CC BY 4.0 ([page](https://kubernetes.io/docs/reference/glossary/)) | bundle with attribution | credit | per release | project documentation, S3 | ops | current names for moved or removed concepts |
| [OpenTelemetry authors](https://opentelemetry.io/docs/concepts/glossary/) `opentelemetry` | telemetry terms and semantic conventions; en and translations | CC BY 4.0 ([page](https://opentelemetry.io/docs/concepts/glossary/)) | bundle with attribution | credit | frequent | project documentation, S3 | quality, ops | current attribute names, which change often |
| [IETF Trust](https://www.rfc-editor.org/) `ietf-rfc` | protocol standards; en | unmodified portions and translations may be copied; modified text may not; code components under the Revised BSD licence ([page](https://trustee.ietf.org/documents/trust-legal-provisions/tlp-5/)) | own words and link | quote unmodified with attribution, never an edited passage | per RFC; check "obsoleted by" | the standard itself, S1 | dev, quality | exact obligation wording |
| [Mozilla contributors](https://developer.mozilla.org/en-US/docs/Glossary) `mdn` | web platform; en and translations | prose CC BY-SA 2.5 or later; recent code samples CC0 ([page](https://developer.mozilla.org/en-US/docs/MDN/Writing_guidelines/Attrib_copyright_license)) | bundle only in a separate file under the same licence | share-alike for prose | continuous | reviewed community reference, S3 | dev | browser-support status at the read date |
| [Semantic Versioning](https://semver.org/) `semver` | version numbers; en and translations | CC BY 3.0 ([page](https://semver.org/)) | bundle with attribution | credit | fixed at 2.0.0 | the specification, S1 | oss, ops | the normative text |
| [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) `conventional-commits` | commit messages; en and translations | CC BY 3.0 ([page](https://www.conventionalcommits.org/en/v1.0.0/)) | bundle with attribution | credit | fixed at 1.0.0 | the specification, S1 | oss | the normative text |
| [Simon Brown](https://c4model.com/) `c4-model` | architecture diagrams; en | website and example diagrams CC BY 4.0 ([page](https://c4model.com/)) | bundle with attribution | credit | not stated on the pages read | author of the notation, S1 | dev | the author's current definitions |
| [arc42](https://arc42.org/) `arc42` | architecture documentation template; en, de and others | template CC BY-SA 4.0 ([page](https://arc42.org/license/)) | bundle only in a separate file under the same licence | published adaptations keep the licence | not stated on the pages read | authors of the template, S1 | dev, research | section list for architecture documents |
| [Google](https://google.github.io/eng-practices/) `google-eng-practices` | code review practice; en | CC BY 3.0 ([page](https://google.github.io/eng-practices/)) | bundle with attribution | credit | not stated on the pages read | practice of one firm, S2 | dev, quality | review standards that can be adapted |

### Security, privacy and AI governance

| Source | Covers, language | Licence (where it was read) | Allowed | Conditions | Updates | Quality, tier | Serves | Adds over the model |
|---|---|---|---|---|---|---|---|---|
| [NIST](https://csrc.nist.gov/glossary) `nist-csrc-glossary` | security and privacy terms with the source publication of each; en | NIST works: no US copyright, worldwide reprint and derivative grant for the Technical Series; foreign rights reserved ([page](https://www.nist.gov/open/copyright-fair-use-and-licensing-statements-srd-data-software-and-technical-series-publications)) | own words and link | an aggregation that includes non-NIST definitions; cite the source publication, as the page asks | page dated 2026-11-03; a JSON file is updated daily | authoritative, many definitions per term, S4 | dev, legal, quality | the source publication behind each definition |
| [OWASP Foundation](https://owasp.org/) `owasp` | application security; en and translations | CC BY-SA 4.0 (general notice; check each project) ([page](https://owasp.org/policy/general-disclaimer)) | bundle only in a separate file under the same licence | share-alike | per project edition | community standard, S3 | dev, quality | current requirement identifiers |
| [MITRE](https://cwe.mitre.org/) `mitre-cwe` | software weakness types; en | free licence for research, development and commercial use ([page](https://cwe.mitre.org/about/termsofuse.html)) | bundle with attribution | reproduce the MITRE copyright designation and the licence | per release | reference enumeration, S3 | dev | stable weakness ids |
| [MITRE](https://attack.mitre.org/) `mitre-attack` | adversary tactics and techniques; en | free licence for research, development and commercial use ([page](https://attack.mitre.org/resources/legal-and-branding/terms-of-use/)) | bundle with attribution | reproduce the MITRE copyright designation and the licence | per release | reference knowledge base, S3 | dev | current technique ids |
| [FIRST](https://www.first.org/cvss/v4.0/specification-document) `first-cvss` | vulnerability severity; en | free to use with attribution; FIRST keeps all rights ([page](https://www.first.org/cvss/v4.0/specification-document)) | own words and link | attribution; publish the vector with the score | v4.0 | the specification, S1 | dev | the scoring rules |
| [European Data Protection Board](https://www.edpb.europa.eu/) `edpb` | GDPR guidelines; EU languages | reuse authorised, commercially too ([page](https://www.edpb.europa.eu/copyright_en)) | bundle with attribution | source acknowledged, meaning not distorted | per document; check the version adopted after consultation | EU authority, S4 | legal | the regulators' reading of GDPR terms |
| [Garante per la protezione dei dati personali](https://www.garanteprivacy.it/) `garante-privacy` | Italian data-protection decisions and guidance; it | reuse notice not found (HTTP 404 on two guessed addresses) ([page](https://www.garanteprivacy.it/home)) **not-found** | own words and link | own words and link; EUR-Lex and EDPB cover the GDPR text | not stated on the pages read | authoritative, not reusable here, S4 |  | nothing that may be taken |
| [W3C Data Privacy Vocabularies Community Group](https://w3id.org/dpv) `dpv` | machine-readable privacy, risk and AI vocabulary; en | W3C Software and Document License 2023 ([page](https://w3c-cg.github.io/dpv/)) | bundle with attribution | keep the notice; a community-group report, not a W3C standard | v2.3 at the read date | community group, S3 | legal, data, ai | structured purposes, legal bases and rights |
| [NIST](https://airc.nist.gov/glossary/) `nist-ai-glossary` | trustworthy-AI terms; en | see nist-csrc-glossary; the sources quoted inside it have their own rights ([page](https://www.nist.gov/copyrights-disclaimers)) **partial** | own words and link | many entries quote third parties | released 2023 | collection of published definitions, S4 | ai, legal | several definitions per term, with citation |
| [MIT FutureTech](https://airisk.mit.edu/) `mit-ai-risk` | AI risk and incident taxonomy; en | data CC BY 4.0 ([page](https://airisk.mit.edu/)) | bundle with attribution | credit | not stated on the pages read | research group, S4 | ai, legal | a risk list with the paper behind each row |

### Accessibility and design

| Source | Covers, language | Licence (where it was read) | Allowed | Conditions | Updates | Quality, tier | Serves | Adds over the model |
|---|---|---|---|---|---|---|---|---|
| [W3C](https://www.w3.org/TR/WCAG22/) `w3c-wcag` | accessibility requirements and their glossary; en; translations by others | W3C Document License 2023: copies with the notice; changes only to help implement the specification in software and its documentation ([page](https://www.w3.org/copyright/document-license-2023/)) | own words and link | quote exactly with the notice, or describe in own words and link; never a modified specification | Recommendation; check errata | the standard, S1 | dev, legal, quality | exact success-criterion wording |
| [Dipartimento per la trasformazione digitale](https://designers.italia.it/) `designers-italia` | design system, kits and content guidance for public services; it | CC BY 4.0 unless marked ([page](https://designers.italia.it/note-legali/)) | bundle with attribution | third-party material excluded | not stated on the pages read | public design system, S3 | dev, growth | Italian public-service interface patterns and wording |
| [UK Government Digital Service](https://design-system.service.gov.uk/) `govuk-design-system` | interface components, with the research behind them; en | content Open Government Licence v3.0 unless marked ([page](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/)) | bundle with attribution | attribution; crest and logos excluded | frequent | tested with users, S3 | dev | when not to use each component |
| [US GSA](https://designsystem.digital.gov/) `uswds` | interface components and design tokens; en | mostly CC0; icons Apache-2.0, fonts SIL OFL 1.1 ([page](https://raw.githubusercontent.com/uswds/uswds/develop/LICENSE.md)) | bundle with attribution | check which part is copied | per release | public design system, S3 | dev | token names and accessibility notes |

### Data and machine learning

| Source | Covers, language | Licence (where it was read) | Allowed | Conditions | Updates | Quality, tier | Serves | Adds over the model |
|---|---|---|---|---|---|---|---|---|
| [Google](https://developers.google.com/machine-learning/glossary) `google-ml-glossary` | machine-learning, metrics and generative-AI terms; en, it and others | CC BY 4.0, code Apache-2.0 ([page](https://developers.google.com/terms/site-policies)) | bundle with attribution | credit; brand features excluded | frequent | vendor education, S6 | data, ai, growth | recent terms, with an Italian version |
| [Wikidata](https://www.wikidata.org/) `wikidata` | language labels, aliases and links between sources; all | structured data CC0 1.0; other text CC BY-SA 4.0 ([page](https://www.wikidata.org/wiki/Wikidata:Licensing)) | bundle with attribution | none for structured data | continuous; anyone can edit | use for labels and identifiers, never as authority, S6 | research, growth | Italian labels, and other meanings of the same word |
| [Wikimedia Foundation](https://en.wikipedia.org/) `wikipedia-en` | general; all | CC BY-SA 4.0 for text ([page](https://www.wikidata.org/wiki/Wikidata:Licensing)) **partial** | own words and link | share-alike if copied; the licence was read on the Wikidata page, not on the article | continuous; anyone can edit | secondary: caps confidence at low, S6 | research | a stop-gap until a better source is opened |

### People and work

| Source | Covers, language | Licence (where it was read) | Allowed | Conditions | Updates | Quality, tier | Serves | Adds over the model |
|---|---|---|---|---|---|---|---|---|
| [European Commission](https://esco.ec.europa.eu/en/use-esco/download) `esco` | occupations, skills and qualifications; EU languages | site notice is CC BY 4.0; conditions of the download not read ([page](https://commission.europa.eu/legal-notice_en)) **partial** | own words and link | read the download conditions before bundling | per version | EU classification, S4 | pmo, growth | the same occupation in English and Italian, with a stable id |
| [US Department of Labor](https://www.onetcenter.org/database.html) `onet` | occupations, tasks and skills; en | CC BY 4.0 ([page](https://www.onetcenter.org/license_db.html)) | bundle with attribution | the prescribed credit line; state changes | release 31.1 at the read date | official survey data, US labour market, S4 | pmo, growth | task lists per occupation |
| [International Labour Organization](https://www.ilo.org/) `ilo` | labour law and statistics terms; en, fr, es | CC BY 4.0 for publications from 2023-05-03 unless marked ([page](https://www.ilo.org/rights-and-permissions)) | bundle with attribution | credit; older works differ | not stated on the pages read | UN agency, S4 | legal, pmo | employment terms with a free licence |

## 4. Do not bundle

These are popular, so someone will suggest them. "Not retrieved" means that nobody has read the
terms: the row is a default, not a statement of what the terms say.

| Source | What its terms say (where it was read) | Basis | What Emberdoor may do |
|---|---|---|---|
| [MAAS MEDIA S.R.L.](https://ascensore.media/glossario) `ascensore` | terms (August 2026) forbid copying and automated extraction without written permission ([page](https://ascensore.media/glossario)) | reported | link only: link to a term page as further reading; no text, no bulk reading. The terms were read by the maintainer's session, not in this sweep |
| [OpenStax, Rice University](https://openstax.org/books/entrepreneurship/pages/1-introduction) `openstax` | CC BY-NC-SA, and the books may not be ingested into large language models without permission ([page](https://openstax.org/books/entrepreneurship/pages/1-introduction)) | read | agents do not read it: agents must not read it at all: a free book is not an open source for an agent |
| [ENISA](https://www.enisa.europa.eu/) `enisa` | reproduction allowed with the source, but robots.txt refuses Claude agents by name ([page](https://www.enisa.europa.eu/about-enisa/legal-notice)) | read | link only: a person may read and quote it; an agent may not fetch it |
| [Investopedia](https://www.investopedia.com/) `investopedia` | terms not retrieved (HTTP 402); robots.txt refuses Claude agents ([page](https://www.investopedia.com/legal-4768893)) | not-retrieved | agents do not read it: an agent may not fetch it |
| [ISO](https://www.iso.org/obp/) `iso-obp` | terms not retrieved (HTTP 403) ([page](https://www.iso.org/terms-conditions-licence-agreement.html)) | not-retrieved | link only: ROADMAP.md section 2.6 rule 2 and D20 already govern standard text |
| [Center for Internet Security](https://www.cisecurity.org/) `cis` | Benchmarks CC BY-NC-SA 4.0, Controls CC BY-NC-ND 4.0, plus terms against reposting ([page](https://www.cisecurity.org/terms-of-use-for-non-member-cis-products)) | read | link only: non-commercial and no derivatives; pointer only, as the roadmap says |
| [Jon Yablonski](https://lawsofux.com/) `laws-of-ux` | CC BY-NC-ND 4.0 ([page](https://lawsofux.com/info/)) | read | link only: non-commercial and no derivatives |
| [Google and O'Reilly](https://sre.google/sre-book/table-of-contents/) `google-sre-book` | CC BY-NC-ND 4.0 ([page](https://sre.google/sre-book/table-of-contents/)) | read | link only: non-commercial and no derivatives; cite chapters |
| [IEEE Computer Society](https://www.computer.org/education/bodies-of-knowledge/software-engineering) `swebok` | personal, non-commercial use; no redistribution ([page](https://www.computer.org/education/bodies-of-knowledge/software-engineering)) | read | link only: cite the knowledge area only |
| [American Marketing Association](https://www.ama.org/the-definition-of-marketing-what-is-marketing/) `ama` | site footer forbids copying without written permission ([page](https://www.ama.org/terms-of-use/)) | read | link only: own words and link |
| [Agenzia per la cybersicurezza nazionale](https://www.acn.gov.it/) `acn` | all rights reserved; personal use only without written permission ([page](https://www.acn.gov.it/portale/note-legali)) | read | link only: a public body, but not an open licence |
| [37signals](https://basecamp.com/shapeup) `shape-up` | all rights reserved ([page](https://basecamp.com/shapeup)) | read | link only: free to read is not free to copy |
| [Nielsen Norman Group](https://www.nngroup.com/) `nngroup` | footer: all rights reserved; reprint policy not retrieved ([page](https://www.nngroup.com/)) | partial | link only: name the heuristic, own words, link |
| [IFRS Foundation](https://www.ifrs.org/) `ifrs` | licensing terms not retrieved; EUR-Lex names these standards as an exception to free reuse ([page](https://www.ifrs.org/legal/)) | partial | link only: cite the paragraph number |
| [Project Management Institute](https://www.pmi.org/) `pmi` | terms not retrieved (HTTP 403) ([page](https://www.pmi.org/about/terms-of-use)) | not-retrieved | link only: use PM2, the Scrum Guide and the Kanban Guide instead |
| [OECD](https://www.oecd.org/) `oecd` | page not retrieved (HTTP 403); search results say CC BY 4.0 from 2024-07-01 ([page](https://www.oecd.org/en/about/terms-conditions.html)) | not-retrieved | link only: may become bundle once a person reads the terms; do not treat the search result as proof |
| [Gartner](https://www.gartner.com/en/glossary) `gartner` | terms not retrieved (HTTP 403) ([page](https://www.gartner.com/en/about/policies/usage-policy)) | not-retrieved | link only: default until the terms are read |
| [Carta](https://carta.com/) `carta` | terms not retrieved (HTTP 403) ([page](https://carta.com/legal/terms-agreements/website-terms/)) | not-retrieved | link only: use the SEC glossary instead |
| [National Venture Capital Association](https://nvca.org/model-legal-documents/) `nvca` | no licence found on the page read ([page](https://nvca.org/model-legal-documents/)) | not-found | link only: never copy or fill in a model contract; a lawyer does that |
| [AIFI](https://www.aifi.it/) `aifi` | terms not read (the host of the terms page refuses robots) ([page](https://www.aifi.it/it/Home)) | not-retrieved | link only: default until the terms are read |

Three traps apply to sources that are open:

- **Share-alike.** Copied or adapted text from OWASP, MDN, the Scrum Guide, the Kanban Guide, arc42
  or Schema.org keeps its own licence. It cannot be merged into an Apache-2.0 file. Whether a
  definition in our own words can count as an adaptation is a question for `licence-analyst`.
- **Changed text.** IETF and W3C documents may be copied but, with narrow exceptions, not edited.
- **Mixed repositories.** PostHog's `/contents/` folder is MIT and the rest of the same repository
  must not be copied.

## 5. What Emberdoor already has

| Existing rule | Where | What this work adds |
|---|---|---|
| Source tiers S1 to S6, claim record with two dates, confidence ceilings | `research-domain/references/source-ladder.md` | the same tiers on every glossary and registry row |
| `[src:<id>]` next to a rate, threshold, deadline or citation, resolved in `sources[]` | REQ-CONS-FIN-003, M112 | the same marker for every external claim, not only figures |
| A dated source on every row, or `unknown` with the sources searched | `ROADMAP.md` §4.14.1, REQ-CONS-IND-013 | licence and permitted use on the row |
| Quotation limit, 25 words | D20, `ROADMAP.md` §4.14.1 | unchanged |
| Pack glossary rows offered as fact candidates | REQ-CONS-IND-006, M132 | one entry format for packs and shared terms |
| Metric registry with formula, unit and owner | REQ-K410B-006, M106 | a metric term points to its registry id |
| Plans checked against glossary terms | REQ-K410E-014 | an identifier to match on, in two languages |
| Qualified names for colliding terms | `ROADMAP.md` §5.4, Phase 2 rules | a field for them, and a check |
| Glossary facts, one per term, for a project | `fact.v1`, `domain-modeler`, `domain-researcher` | they override shared entries |
| Quarantine of untrusted content | REQ-ECCX-023, M97 | applied to web pages |
| Every agent can search the web and cites what it finds | `AUTHORING.md` §1.3, branch `work/agent-web-access` | a gate on what leaves in a query |

**Measured limits of what exists.**

- `fact.v1` has one `source` string, 900 characters of body and no field for language, formula or
  licence, and it accepts no extra field. A shared entry does not fit, and shared terms stored as
  facts would also fill the 4,000-token memory index.
- `memory_search` does not find short terms. On a test project with facts titled "VC means venture
  capital" and "An A/B test compares two versions", the queries `VC` and `A/B` return nothing,
  because the search drops words of one or two characters. `LTV` is found.
- No hook looks at `WebSearch` or `WebFetch` input today, so the rule that no project data leaves in
  a query is written and not enforced.

## 6. The pilot

28 entries, in [`glossary.pilot.json`](context-sources/glossary.pilot.json): 3 at high
confidence, 15 at medium, 10 at low. All but one (the pro rata right) have an Ascensore page
to link to; those addresses were matched against its sitemap by script, and no term page was opened.
[`check-pilot.mjs`](context-sources/check-pilot.mjs) recomputes every example and checks source ids,
confidence ceilings and expiry. It was also run on a copy with two errors planted, and found both.

| Term | Italian | Source, tier | Example result | Confidence |
|---|---|---|---|---|
| cash burn rate | Burn rate | `sec-smallbiz-glossary` S4 | 30,000 currency per month | medium |
| Runway | Runway | `bdc` S4 | 14 months | medium |
| Pre-money and post-money valuation | Valutazione pre-money e post-money | `sec-smallbiz-glossary` S4 | 25 percent | medium |
| Capitalization table | Cap table | `sec-smallbiz-glossary` S4 | 80 percent | medium |
| Dilution | Diluizione | `sec-smallbiz-glossary` S4 | 64 percent | medium |
| Down round | Down round | `sec-smallbiz-glossary` S4 | -25 percent | medium |
| Liquidation preference | Liquidation preference | `sec-smallbiz-glossary` S4 | 2,800,000 currency | medium |
| Simple agreement for future equity | SAFE | `sec-smallbiz-glossary` S4, `yc-safe` S2 | 10 percent | medium |
| Convertible note | Convertible note | `sec-smallbiz-glossary` S4 | 70,000 shares | medium |
| Option pool | Option pool | `sec-smallbiz-glossary` S4 | 10 percent | medium |
| Stock option | Stock option | `sec-smallbiz-glossary` S4 | 4,000 currency, before tax | medium |
| Vesting | Vesting | `sec-smallbiz-glossary` S4, `posthog-contents` S6 | 18,000 options | medium |
| Pro rata participation right | Diritto di partecipazione pro rata | `sec-smallbiz-glossary` S4 | 100,000 shares | medium |
| Carried interest | Carried interest | `sec-smallbiz-glossary` S4 | 3,000,000 currency | medium |
| Innovative start-up (Italian status) | Start-up innovativa | `normattiva` S1 | 18 percent | high |
| Innovative SME (Italian status) | PMI innovativa | `normattiva` S1 | 4 percent | high |
| Participating financial instrument (Italian law) | Strumento finanziario partecipativo | `normattiva` S1 | 10,000 currency | high |
| Monthly recurring revenue | Ricavi ricorrenti mensili | `posthog-contents` S3 | 10,000 currency per month | low |
| Annual recurring revenue | Ricavi ricorrenti annuali | `posthog-contents` S3 | 120,000 currency per year | low |
| customer churn rate | Tasso di abbandono | `posthog-contents` S6 | 3 percent per period | low |
| Net revenue retention | Net revenue retention | `posthog-contents` S3 | 108 percent | low |
| Customer lifetime value | Valore del cliente nel tempo | `posthog-contents` S3 | 1,250 currency | low |
| Customer acquisition cost | Costo di acquisizione cliente | `wikipedia-en` S6 | 500 currency per customer | low |
| Gross margin | Margine lordo | `wikipedia-en` S6, `sec-smallbiz-glossary` S4 | 70 percent | low |
| EBITDA | EBITDA | `sec-non-gaap` S4 | 160,000 currency | medium |
| Net Promoter Score | Net Promoter Score | `posthog-contents` S6, `net-promoter` S2 | 45 points | low |
| DAU/MAU ratio | Rapporto DAU/MAU | `posthog-contents` S6 | 25 percent | low |
| A/B test | Test A/B | `google-ml-glossary` S6 | 20 percent | low |

**Why so few are high.** Only the three entries read in the Italian statute are. A regulator's glossary
is S4, so the SEC entries stop at medium; they were also read through a summarising model. A company
blog post is S6, and an undated page caps confidence at low. Acquisition cost and gross margin rest
on Wikipedia because no better open source was opened. The script checks confidence against the tier
written on the entry; it cannot tell whether that tier is right. A person decides that.

**Same word, other meaning, inside Emberdoor.** A search of `plugins/` found three collisions, and the
entries name them: "burn rate" is also an error-budget measure in `sre-planner`, "SAFe" is an agile
framework in `scrum-facilitator`, and "retention" usually means how long data is kept. The formulas for
runway and lifetime value in `business-case-analyst` agree with the pilot on runway; for lifetime value
that agent multiplies by gross margin and the pilot's source does not, so the entry says to check which
one a figure uses.

**Cost of a lookup.** The whole pilot file is about 13,000 tokens. One term in one language, with
its counter-example, formula, source and date, is about 130 tokens on average (characters divided by
four). Retrieval is therefore the design, and loading the list is not.

## 7. Contradictions and how they were settled

| Subject | Statements | Rule applied |
|---|---|---|
| ARR | PostHog expands it as "annual run rate"; Ascensore's own address reads "annual recurring revenue" | different names for close figures: the entry states both and asks for the method next to the number |
| Burn rate | SEC: cash spent over time. Wikidata's item: project hours used. Emberdoor's `sre-planner`: error budget used | not a contradiction but a collision: "cash", "project" and "error-budget burn rate" |
| DORA metrics | DORA's page, dated 2026-01-05: five. `emberdoor-pmo` (`flow-analyst`, `forecast-delivery`, `references/dora.md`): four keys | the publisher wins: Emberdoor's text is out of date. Recorded as REQ-CTX-014 |
| MIMIT page and statute on innovative start-ups | a ministry summary and the law | the law wins (S1 over S4) |
| GitLab handbook licence | the page footer links CC BY-SA 4.0 and also says "All Rights Reserved" | unresolved: no bundling until the licence file is read |

## 8. What could not be retrieved or verified

| Item | What happened | Who or what can settle it |
|---|---|---|
| Ascensore terms | read by the maintainer's session, not again here | the maintainer; MAAS MEDIA S.R.L. for permission |
| OECD, ISO, PMI, Gartner, Carta terms | HTTP 403 to a script; not forced | a person with a browser |
| EUR-Lex from a script | HTTP 202 and an empty page; the legal notice was read through `WebFetch`. The Publications Office's Cellar address returned an EU regulation in both languages | confirmed enough to build on; the Office asks to be contacted about Cellar conditions |
| SEC pages from a script | HTTP 403, while `WebFetch` read them. Its answers come through a summarising model, so nothing from the SEC is quoted as verbatim | open the page before quoting |
| Normattiva open-data portal | `dati.normattiva.it` showed a script no text; its licence is unknown | a person with a browser |
| IATE file | offered to signed-in users; not downloaded | the maintainer, with an account |
| Data protection authority (Garante), AIFI, BDC, Y Combinator forms, NVCA, ESCO download, schema.gov.it | reuse terms not found on the pages opened | each publisher's legal page, or an email |
| Accounting vocabulary in Italian (OIC standards) and business English for marketing | no open source with clear terms was found in this sweep | an accountant or *commercialista*; `licence-analyst` |
| Pages opened that should not have been | ENISA's legal notice was opened once, before its `robots.txt` was read for Claude's names. Two OpenStax chapter pages were opened before the notice against language models was seen. One request went to Investopedia, which refuses Claude agents; it answered 402 with no content. Nothing from the three is used | nothing further: the registry marks them as refused |
| Terms of two sources the pilot cites | the runway entry rests on the BDC glossary and the SAFE formula on Y Combinator's page; the reuse terms of neither were found. Both entries are in our own words with a link | `licence-analyst`, before the entries ship |

## 9. Method

Questions were written before the first search: who in Emberdoor needs a term it cannot derive; when a
lookup happens; how sources are used today; who decides that text may be bundled; what each publisher
offers; what each licence permits, including limits on language models; how often each source changes;
what happens when a link dies or a site refuses; what makes a definition good; which sources are
paid; whether share-alike text can ship with Apache-2.0; which popular sources are traps. The
question of who decides on bundling is not answered by any source: it is in the open questions of the
requirements file.

Angles tried: regulators and standards bodies, professional bodies, vendor documentation, practitioner
handbooks, public statistics, machine interfaces. Not tried: recruitment listings and failure reports,
which concern workflows and not sources.

242 single-page requests were made and 191 answered with a page, all on 2026-12-17; they are
listed in [`fetch-ledger.json`](context-sources/fetch-ledger.json). That is more than the 150 planned,
because many legal pages had moved. `robots.txt` was read before each
scripted page request; four machine calls (Cellar, Wikidata and two GitHub repository
listings) were made without that check. No page was
crawled, no form submitted, no account created, and nobody was contacted. No project name or data was
sent in any request. Nothing was written to Emberdoor's project memory: its server governs another
checkout.
