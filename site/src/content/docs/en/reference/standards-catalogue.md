---
title: Standards catalogue
description: Every standard, framework and law that Emberdoor knows of, by domain. For each one, its edition, who can certify against it, and what Emberdoor does with it.
sidebar:
  order: 10
last_reviewed: "2026-12-31"
---

This page lists the 165 documents that `emberdoor-standards` knows of. It helps you see three things before you start: what
kind of document a standard is, whether anybody can certify you against it, and whether Emberdoor checks anything for it.

**Emberdoor does not certify, attest or declare that you conform.** It prepares evidence. "Listed, no checks" means that
nothing here looks at that standard.

## Read the list in your project

```bash
node <emberdoor-standards>/scripts/standards-list.mjs                      # all of them
node <emberdoor-standards>/scripts/standards-list.mjs --domain data        # one domain
node <emberdoor-standards>/scripts/standards-list.mjs --adopted --root .   # what your project adopted
node <emberdoor-standards>/scripts/catalogue-lint.mjs                      # is each row complete
```

`<emberdoor-standards>` is the folder of the plugin. `--adopted` reads the facts `adopts.*` in
`.emberdoor/compliance/profile.json`.

## Where the values come from

Each value has a source and the day it was read, in `data/standards-catalogue.json`. Where a page could not be read, or did
not say, the value is "not known" and the row keeps the question. No row repeats the text of a standard: the limit and its
reasons are in the decision record [Repeat almost no text of a standard](https://github.com/fedcal/emberdoor/blob/main/docs/adr/XXXX-limit-the-text-of-standards.md).

Contains information from ISO Open Data, which is made available under the
[ODC Attribution License](https://opendatacommons.org/licenses/by/1-0/). The ISO rows stay under that licence and are not
covered by the Apache License 2.0.

"Nobody" in the column about conformity means that the document guides or lists, and has nothing to be certified against.

## Software engineering

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `iso-12207` | ISO/IEC/IEEE 12207 | 2026 | requirements | not known | pack `std-iso12207` |
| `iso-15288` | ISO/IEC/IEEE 15288 | 2023 | requirements | not known | pack `std-iso15288` |
| `iso-29119-1` | ISO/IEC/IEEE 29119-1 | 2022 | guidance | nobody | listed, no checks |
| `iso-29119-2` | ISO/IEC/IEEE 29119-2 | 2021 | requirements | not known | pack `std-iso29119` |
| `iso-29119-3` | ISO/IEC/IEEE 29119-3 | 2021 | requirements | not known | pack `std-iso29119` |
| `iso-29119-4` | ISO/IEC/IEEE 29119-4 | 2021 | requirements | not known | pack `std-iso29119` |
| `iso-29148` | ISO/IEC/IEEE 29148 | 2018 | requirements | not known | listed, no checks |
| `iso-42010` | ISO/IEC/IEEE 42010 | 2022 | requirements | not known | listed, no checks |
| `iso-25010` | ISO/IEC 25010 | 2023 | guidance | nobody | pack `std-iso25010` |
| `iso-5230` | ISO/IEC 5230 | 2020 | requirements | you, by your own statement | listed, no checks |
| `iso-18974` | ISO/IEC 18974 | 2023 | requirements | you, by your own statement | listed, no checks |
| `iso-5962` | ISO/IEC 5962 | 2026 | requirements | not known | listed, no checks |
| `iso-8601-1` | ISO 8601-1 | 2019 | requirements | not known | listed, no checks |
| `iso-8601-2` | ISO 8601-2 | 2019 | requirements | not known | listed, no checks |
| `iec-82304-1` | IEC 82304-1 | 2016 | requirements | not known | listed, no checks |
| `iec-62304` | IEC 62304 | 2006 | requirements | not known | listed, no checks |
| `nist-ssdf` | NIST SP 800-218 | 1.1 | framework | not known | pack `std-secdev` |
| `owasp-samm` | OWASP SAMM | 2.2.0 | framework | not known | pack `std-secdev` |
| `owasp-asvs` | OWASP ASVS | 5.0.0 | requirements | nobody | pack `std-secdev` |
| `owasp-top10` | OWASP Top 10 | 2025 | guidance | nobody | listed, no checks |
| `slsa` | SLSA | v1.2 | requirements | not known | listed, no checks |
| `cyclonedx` | CycloneDX | 1.7 | requirements | nobody | listed, no checks |

## Information security and privacy

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `iso-27001` | ISO/IEC 27001 | 2022 | management system | accredited body | pack `std-iso27001` |
| `iso-27002` | ISO/IEC 27002 | 2022 | guidance | nobody | pack `std-iso27002` |
| `iso-27005` | ISO/IEC 27005 | 2022 | guidance | nobody | pack `std-iso27005` |
| `iso-27017` | ISO/IEC 27017 | 2026 | guidance | nobody | pack `std-iso27017` |
| `iso-27018` | ISO/IEC 27018 | 2025 | guidance | nobody | pack `std-iso27018` |
| `iso-27701` | ISO/IEC 27701 | 2025 | management system | accredited body | pack `std-iso27701` |
| `iso-29100` | ISO/IEC 29100 | 2024 | guidance | nobody | listed, no checks |
| `iso-27036-1` | ISO/IEC 27036-1 | 2021 | guidance | nobody | listed, no checks |
| `iso-27036-2` | ISO/IEC 27036-2 | 2022 | requirements | not known | listed, no checks |
| `iso-27036-3` | ISO/IEC 27036-3 | 2023 | guidance | nobody | listed, no checks |
| `iso-27036-4` | ISO/IEC 27036-4 | 2016 | guidance | nobody | listed, no checks |
| `iso-27006-1` | ISO/IEC 27006-1 | 2024 | requirements | not known | listed, no checks |
| `nist-csf` | NIST CSF | 2.0 | framework | not known | pack `std-nistcsf` |
| `nist-800-53` | NIST SP 800-53 | Rev. 5 | requirements | not known | listed, no checks |
| `cis-controls` | CIS Controls | 8.1 | framework | not known | pack `std-secdev` |
| `eu-gdpr` | Regulation (EU) 2016/679 | as corrected on 23 May 2018 | law | not known | link to the legal packs |
| `eu-nis2` | Directive (EU) 2022/2555 | OJ L 333, 27 December 2022 | law | not known | link to the legal packs |
| `us-cmmc` | 32 CFR part 170 | text shown on 31 December 2026 | law | not known | listed, no legal pack yet |

## Assurance schemes

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `aicpa-soc2` | SOC 2 | 2017 (points of focus 2022) | requirements | practitioner (a report, no certificate) | pack `std-soc2` |
| `aicpa-soc1` | SOC 1 | not known | requirements | practitioner (a report, no certificate) | listed, no checks |
| `pci-dss` | PCI DSS | 4.0.1 | requirements | assessor | pack `std-pcidss` |
| `csa-ccm` | CSA CCM | 4.1 | framework | assessor | listed, no checks |

## Cloud and servers

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `cis-benchmarks` | CIS Benchmarks | not known | guidance | not known | listed, no checks |
| `disa-stigs` | DISA STIGs | not known | guidance | not known | listed, no checks |

Also used here: `iso-27017`, `nist-800-53`, `csa-ccm`.

## Offensive and defensive security

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `iso-27035-1` | ISO/IEC 27035-1 | 2023 | guidance | nobody | pack `std-iso27035` |
| `iso-27035-2` | ISO/IEC 27035-2 | 2023 | guidance | nobody | pack `std-iso27035` |
| `iso-27035-3` | ISO/IEC 27035-3 | 2020 | guidance | nobody | listed, no checks |
| `iso-29147` | ISO/IEC 29147 | 2018 | requirements | not known | listed, no checks |
| `iso-30111` | ISO/IEC 30111 | 2019 | requirements | not known | listed, no checks |
| `iso-27037` | ISO/IEC 27037 | 2012 | guidance | nobody | listed, no checks |
| `rfc-3227` | RFC 3227 | February 2002 | guidance | nobody | listed, no checks |
| `nist-800-61` | NIST SP 800-61 | Rev. 3 | guidance | not known | listed, no checks |
| `nist-800-115` | NIST SP 800-115 | September 2008 | guidance | not known | listed, no checks |
| `ptes` | PTES | not known | framework | not known | listed, no checks |
| `crest` | CREST | not known | framework | assessor | listed, no checks |
| `mitre-attack` | MITRE ATT&CK | 20.2 | framework | nobody | listed, no checks |
| `sigma` | Sigma | 2.1.0 | requirements | nobody | listed, no checks |

## Continuity and risk

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `iso-22301` | ISO 22301 | 2019 | management system | accredited body | pack `std-iso22301` |
| `iso-31000` | ISO 31000 | 2018 | guidance | nobody | pack `std-iso31000` |
| `iso-27031` | ISO/IEC 27031 | 2025 | guidance | nobody | listed, no checks |
| `iso-22316` | ISO 22316 | 2017 | guidance | nobody | listed, no checks |
| `iso-14971` | ISO 14971 | 2019 | requirements | not known | listed, no checks |
| `iec-31010` | IEC 31010 | 2019 | guidance | not known | listed, no checks |
| `nist-800-34` | NIST SP 800-34 | Rev. 1 | guidance | not known | listed, no checks |
| `coso-erm` | COSO ERM | 2017 | framework | not known | listed, no checks |

Also used here: `eu-dora`.

## IT service management

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `iso-20000-1` | ISO/IEC 20000-1 | 2018 | management system | accredited body | pack `std-iso20000-1` |
| `iso-38500` | ISO/IEC 38500 | 2024 | guidance | nobody | listed, no checks |
| `itil` | ITIL | Version 5 | framework | not known | listed, no checks |
| `cobit` | COBIT | 7 | framework | assessor | listed, no checks |

## Quality and auditing

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `iso-9001` | ISO 9001 | 2026 | management system | accredited body | pack `std-iso9001` |
| `iso-9000` | ISO 9000 | 2026 | guidance | nobody | listed, no checks |
| `iso-19011` | ISO 19011 | 2026 | guidance | nobody | listed, no checks |
| `iso-33001` | ISO/IEC 33001 | 2015 | guidance | nobody | listed, no checks |
| `iso-33002` | ISO/IEC 33002 | 2015 | requirements | assessor | listed, no checks |
| `iso-17021-1` | ISO/IEC 17021-1 | 2015 | requirements | not known | listed, no checks |
| `iso-13485` | ISO 13485 | 2016 | management system | accredited body | listed, no checks |
| `us-qmsr` | 21 CFR part 820 | text shown on 31 December 2026 | law | not known | listed, no legal pack yet |

## Artificial intelligence

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `iso-42001` | ISO/IEC 42001 | 2023 | management system | accredited body | pack `std-ai` |
| `iso-42005` | ISO/IEC 42005 | 2025 | guidance | nobody | pack `std-ai` |
| `iso-23894` | ISO/IEC 23894 | 2023 | guidance | nobody | pack `std-ai` |
| `iso-22989` | ISO/IEC 22989 | 2022 | guidance | nobody | pack `std-ai` |
| `iso-5338` | ISO/IEC 5338 | 2023 | requirements | not known | listed, no checks |
| `iso-42006` | ISO/IEC 42006 | 2025 | requirements | not known | listed, no checks |
| `nist-ai-rmf` | NIST AI RMF | 1.0 | framework | not known | listed, no checks |
| `nist-ai-600-1` | NIST AI 600-1 | 2024 | framework | not known | listed, no checks |
| `owasp-llm-top10` | OWASP Top 10 for LLM Applications | 2026 | guidance | nobody | listed, no checks |
| `eu-ai-act` | Regulation (EU) 2024/1689 | consolidated version of 27 July 2026 | law | not known | link to the legal packs |

Also used here: `iso-5259-1`, `iso-5259-2`, `iso-5259-3`, `iso-5259-4`.

## Data

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `iso-25012` | ISO/IEC 25012 | 2008 | guidance | nobody | pack `std-iso25012` |
| `iso-8000-1` | ISO 8000-1 | 2022 | guidance | nobody | listed, no checks |
| `iso-5259-1` | ISO/IEC 5259-1 | 2024 | guidance | nobody | listed, no checks |
| `iso-5259-2` | ISO/IEC 5259-2 | 2024 | requirements | not known | listed, no checks |
| `iso-5259-3` | ISO/IEC 5259-3 | 2024 | requirements | not known | listed, no checks |
| `iso-5259-4` | ISO/IEC 5259-4 | 2024 | requirements | not known | listed, no checks |
| `iso-38505-1` | ISO/IEC 38505-1 | 2026 | guidance | nobody | listed, no checks |
| `dama-dmbok` | DAMA-DMBOK | not known | framework | not known | listed, no checks |
| `eu-data-act` | Regulation (EU) 2023/2854 | OJ L, 22 December 2023 | law | not known | listed, no legal pack yet |

## Accessibility

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `iso-40500` | ISO/IEC 40500 | 2025 | requirements | you, by your own statement | listed, no checks |
| `iso-9241-210` | ISO 9241-210 | 2019 | requirements | not known | listed, no checks |
| `w3c-wcag` | WCAG | 2.2 | requirements | you, by your own statement | listed, no checks |
| `en-301549` | EN 301 549 | V4.1.1 | requirements | not known | listed, no checks |
| `eu-eaa` | Directive (EU) 2019/882 | OJ L 151, 7 June 2019 | law | not known | link to the legal packs |

## Mobile and app stores

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `owasp-masvs` | OWASP MASVS | 2.1.0 | requirements | nobody | listed, no checks |
| `owasp-mastg` | OWASP MASTG | 2.0.0 | guidance | nobody | listed, no checks |
| `en-303645` | ETSI EN 303 645 | V3.1.3 | requirements | not known | listed, no checks |

## Accounting tax and finance

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `iso-4217` | ISO 4217 | 2015 | requirements | not known | listed, no checks |
| `iso-20022-1` | ISO 20022-1 | 2026 | requirements | not known | listed, no checks |
| `coso-ic` | COSO Internal Control | 2013 | framework | not known | listed, no checks |
| `ifrs-accounting` | IFRS Accounting Standards | Year 2026 | requirements | not known | listed, no checks |
| `it-oic` | OIC | not known | requirements | not known | listed, no checks |
| `uk-frs102` | FRS 102 | September 2024 | requirements | not known | listed, no checks |
| `us-asc606` | ASC 606 | not known | requirements | not known | listed, no checks |
| `iaasb-isa` | ISA | not known | requirements | nobody | listed, no checks |
| `en-16931` | EN 16931-1 | 2026 | requirements | nobody | listed, no checks |
| `eu-vat` | Directive 2006/112/EC | as adopted on 28 November 2006, amendments not read | law | not known | listed, no legal pack yet |
| `us-sox-404` | 15 U.S.C. 7262 (Sarbanes-Oxley Act, section 404) | text shown on 31 December 2026 | law | not known | link to the legal packs |

Also used here: `aicpa-soc1`.

## Sales and crm

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `iso-10001` | ISO 10001 | 2018 | guidance | nobody | listed, no checks |
| `iso-10004` | ISO 10004 | 2018 | guidance | nobody | listed, no checks |
| `eu-crd` | Directive 2011/83/EU | as adopted on 25 October 2011, amendments not read | law | not known | listed, no legal pack yet |
| `eu-ucpd` | Directive 2005/29/EC | as adopted on 11 May 2005, amendments not read | law | not known | listed, no legal pack yet |

## Marketing and social

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `iso-20252` | ISO 20252 | 2026 | requirements | not known | listed, no checks |
| `icc-code` | ICC Advertising and Marketing Communications Code | 2024 | framework | not known | listed, no checks |
| `eu-eprivacy` | Directive 2002/58/EC | consolidated version of 19 December 2009 | law | not known | link to the legal packs |

Also used here: `eu-ucpd`.

## Customer support

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `iso-10002` | ISO 10002 | 2018 | guidance | nobody | listed, no checks |
| `iso-10003` | ISO 10003 | 2018 | guidance | nobody | listed, no checks |
| `iso-18295-1` | ISO 18295-1 | 2017 | requirements | not known | listed, no checks |
| `iso-18295-2` | ISO 18295-2 | 2017 | requirements | not known | listed, no checks |

Also used here: `iso-10004`, `eu-crd`.

## People

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `iso-30414` | ISO 30414 | 2025 | requirements | not known | listed, no checks |
| `iso-45001` | ISO 45001 | 2018 | management system | accredited body | pack `std-iso45001` |
| `iso-45003` | ISO 45003 | 2021 | guidance | nobody | listed, no checks |
| `iso-30415` | ISO 30415 | 2021 | guidance | nobody | listed, no checks |
| `iso-10015` | ISO 10015 | 2019 | guidance | nobody | listed, no checks |
| `iso-10018` | ISO 10018 | 2020 | guidance | nobody | listed, no checks |
| `eu-pay-transparency` | Directive (EU) 2023/970 | as adopted on 10 May 2023 | law | not known | listed, no legal pack yet |

## Procurement and suppliers

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `iso-20400` | ISO 20400 | 2017 | guidance | nobody | listed, no checks |
| `iso-28000` | ISO 28000 | 2022 | management system | accredited body | listed, no checks |
| `iso-44001` | ISO 44001 | 2017 | management system | accredited body | listed, no checks |
| `eu-dora` | Regulation (EU) 2022/2554 | OJ L 333, 27 December 2022 | law | not known | link to the legal packs |

Also used here: `iso-27036-1`, `iso-27036-2`, `iso-27036-3`, `iso-27036-4`.

## Legal contracts and compliance

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `iso-37301` | ISO 37301 | 2021 | management system | accredited body | pack `std-iso37301` |
| `iso-37002` | ISO 37002 | 2021 | guidance | nobody | listed, no checks |
| `iso-15489-1` | ISO 15489-1 | 2016 | guidance | nobody | listed, no checks |
| `eu-whistleblowing` | Directive (EU) 2019/1937 | as adopted on 23 October 2019, amendments not read | law | not known | listed, no legal pack yet |

## Anti bribery and integrity

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `iso-37001` | ISO 37001 | 2025 | management system | accredited body | pack `std-iso37001` |
| `iso-37000` | ISO 37000 | 2021 | guidance | nobody | listed, no checks |

Also used here: `iso-37002`.

## Product

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `iso-56001` | ISO 56001 | 2024 | management system | accredited body | listed, no checks |
| `iso-56002` | ISO 56002 | 2019 | guidance | nobody | listed, no checks |
| `eu-cra` | Regulation (EU) 2024/2847 | as amended by Regulation (EU) 2025/327 | law | not known | link to the legal packs |

Also used here: `iso-29148`, `iso-25010`, `iso-9241-210`.

## Strategy and governance

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `okr` | OKR guidance | 2016 | guidance | nobody | listed, no checks |

Also used here: `iso-31000`, `iso-38500`, `iso-37000`, `coso-erm`.

## Operations and projects

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `iso-21502` | ISO 21502 | 2020 | guidance | nobody | listed, no checks |
| `iso-21500` | ISO 21500 | 2021 | guidance | nobody | listed, no checks |
| `iso-30401` | ISO 30401 | 2018 | management system | not known | listed, no checks |
| `iso-41001` | ISO 41001 | 2018 | management system | accredited body | listed, no checks |
| `iso-55001` | ISO 55001 | 2024 | management system | accredited body | listed, no checks |

Also used here: `iso-9001`, `iso-15489-1`.

## Environment, workplace safety and energy

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `iso-14001` | ISO 14001 | 2026 | management system | accredited body | pack `std-iso14001` |
| `iso-50001` | ISO 50001 | 2018 | management system | accredited body | pack `std-iso50001` |
| `iso-14064-1` | ISO 14064-1 | 2018 | requirements | not known | listed, no checks |
| `iso-26000` | ISO 26000 | 2010 | guidance | nobody | listed, no checks |
| `ghg-protocol` | GHG Protocol | not known | requirements | not known | listed, no checks |
| `gri` | GRI Standards | not known | requirements | not known | listed, no checks |
| `ifrs-s1` | IFRS S1 | in force from 1 January 2024 | requirements | not known | listed, no checks |
| `ifrs-s2` | IFRS S2 | not known | requirements | not known | listed, no checks |
| `eu-csrd` | Directive (EU) 2022/2464 | as adopted on 14 December 2022, amendments not read | law | not known | listed, no legal pack yet |
| `eu-esrs` | Delegated Regulation (EU) 2023/2772 | as adopted on 31 July 2023, amendments not read | law | not known | listed, no legal pack yet |

Also used here: `iso-45001`.

## EU instruments

| Id | Document | Edition | Kind | Who can say you conform | What Emberdoor does |
|---|---|---|---|---|---|
| `eu-mdr` | Regulation (EU) 2017/745 | as adopted on 5 April 2017, amendments not read | law | not known | listed, no legal pack yet |

Also used here: `eu-gdpr`, `eu-ai-act`, `eu-data-act`, `eu-eaa`, `eu-dora`, `eu-nis2`, `eu-cra`.
