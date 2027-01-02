---
title: Pack di conformità
description: "Ogni pack di conformità letto dal loader del kernel: ambito, fonti e ogni controllo con tema, severità e applicabilità, generati dal JSON dei pack."
sidebar:
  order: 13
last_reviewed: "2027-01-02"
---

Oggi sono distribuiti 9 pack con 171 controlli, tutti in `emberdoor-legal`. Questa pagina è generata da `plugins/*/packs/*.json`; non modificarla a mano. Rigenerala con `node site/scripts/gen-packs.mjs`; la CI la esegue con `--check`.

Il loader del kernel (`plugins/emberdoor-core/lib/packs.mjs`) legge la directory `packs/` di ogni plugin abilitato. Elenca ciò che ha caricato con `node "${CLAUDE_PLUGIN_ROOT}/bin/emberdoor.mjs" packs list`, stampa un pack risolto con `packs show <kind>/<id>` ed esegui i controlli eseguibili con `packs check <kind>/<id>`. Un pack è una checklist tecnica automatizzata, non una consulenza legale; il formato è in `plugins/emberdoor-legal/packs/PACK-FORMAT.v2.md`.

| Pack | Plugin | Formato | Controlli | Parent | Ultima revisione | Fonti |
|---|---|---|---|---|---|---|
| `eu-tax` | emberdoor-accounting | pack.v2 | 5 |  | non impostata | 6 |
| `it-tax` | emberdoor-accounting | pack.v2 | 4 | `eu-tax` | non impostata | 6 |
| `uk-tax` | emberdoor-accounting | pack.v2 | 3 |  | non impostata | 3 |
| `us-tax` | emberdoor-accounting | pack.v2 | 2 |  | non impostata | 5 |
| `eu` | emberdoor-legal | pack.v4 | 47 |  | non impostata | 28 |
| `global-baseline` | emberdoor-legal | pack.v4 | 40 |  | non impostata | 11 |
| `it` | emberdoor-legal | pack.v4 | 16 |  | non impostata | 25 |
| `north-america` | emberdoor-legal | pack.v4 | 28 |  | non impostata | 37 |
| `uk-apac-latam` | emberdoor-legal | pack.v4 | 26 |  | non impostata | 33 |

## eu-tax

**European Union: VAT invoices** — `plugins/emberdoor-accounting/packs/eu-tax.json`

Ambito: What Directive 2006/112/EC asks an invoice to hold (Articles 217 to 230), the changes Directive (EU) 2025/516 has already dated, and two pointers: electronic invoices to public buyers and interest for late payment.

Controlli per severità: critical 0, high 3, medium 2, low 0. Temi: `accounting`, `tax`.

| Controllo | Tema | Severità | Strumento normativo | Si applica quando |
|---|---|---|---|---|
| `eu-tax-invoice-content` | tax | high | Directive 2006/112/EC, consolidated text of 14.04.2025 | tutti di `markets.eu` |
| `eu-tax-invoice-numbering` | tax | high | Directive 2006/112/EC, consolidated text of 14.04.2025 | tutti di `markets.eu` |
| `eu-tax-invoice-mentions` | tax | high | Directive 2006/112/EC, consolidated text of 14.04.2025 | tutti di `markets.eu` |
| `eu-tax-invoice-public-buyer` | tax | medium | Directive 2014/55/EU on electronic invoicing in public procurement | tutti di `markets.eu`, `org.sells-to-eu-public-sector` |
| `eu-tax-late-payment-interest` | accounting | medium | Directive 2011/7/EU on late payment | tutti di `markets.eu` |

## it-tax

**Italy: electronic invoices through the SdI** — `plugins/emberdoor-accounting/packs/it-tax.json`

Ambito: What Italy adds to the EU pack for an invoice between parties resident or established in Italy: the FatturaPA format and its versions by date, when an invoice counts as issued, what a rejection means, the time to issue it, and a pointer to digital preservation.

Controlli per severità: critical 0, high 2, medium 2, low 0. Temi: `records`, `tax`.

| Controllo | Tema | Severità | Strumento normativo | Si applica quando |
|---|---|---|---|---|
| `it-tax-invoice-issued` | tax | high | Testo unico IVA, D.Lgs. 19 gennaio 2026, n. 10 | tutti di `markets.it` |
| `it-tax-invoice-format` | tax | high | FatturaPA, documentazione del formato | tutti di `markets.it` |
| `it-tax-invoice-time` | tax | medium | Testo unico IVA, D.Lgs. 19 gennaio 2026, n. 10 | tutti di `markets.it` |
| `it-tax-invoice-preservation` | records | medium | Testo unico IVA, D.Lgs. 19 gennaio 2026, n. 10 | tutti di `markets.it` |

## uk-tax

**United Kingdom: digital VAT records** — `plugins/emberdoor-accounting/packs/uk-tax.json`

Ambito: The chain from VAT records to the return under Making Tax Digital for VAT: which transfers are digital links, and the announced requirement to issue VAT invoices as e-invoices.

Controlli per severità: critical 0, high 2, medium 0, low 1. Temi: `records`, `tax`.

| Controllo | Tema | Severità | Strumento normativo | Si applica quando |
|---|---|---|---|---|
| `uk-tax-digital-links` | records | high | VAT Notice 700/22: Making Tax Digital for VAT | tutti di `markets.uk` |
| `uk-tax-return-by-api` | tax | high | VAT Notice 700/22: Making Tax Digital for VAT | tutti di `markets.uk` |
| `uk-tax-e-invoicing-plan` | tax | low | Roadmap for e-invoicing implementation, 28 October 2026 | tutti di `markets.uk` |

## us-tax

**United States: federal skeleton for sales and use tax** — `plugins/emberdoor-accounting/packs/us-tax.json`

Ambito: What a seller has to find out, state by state, before it can know where it must collect sales tax, and a pointer to federal record retention.

Controlli per severità: critical 0, high 1, medium 1, low 0. Temi: `records`, `tax`.

| Controllo | Tema | Severità | Strumento normativo | Si applica quando |
|---|---|---|---|---|
| `us-tax-economic-nexus` | tax | high | South Dakota v. Wayfair, Inc., 585 U.S. 162 (2018) | tutti di `markets.us` |
| `us-tax-record-retention` | records | medium | IRS: How long should I keep records? | tutti di `markets.us` |

## eu

**European Union** — `plugins/emberdoor-legal/packs/eu.json`

Ambito: Union-level instruments that bite on a software product: GDPR and the ePrivacy rules on terminal-equipment access, the EU AI Act, NIS2, DORA, the Cyber Resilience Act, the European Accessibility Act with EN 301 549, and the business instruments a contract, an invoice, a shop, a mailing or a job ad meets: VAT invoice content, e-invoicing to public buyers, late payment, consumer rights, unfair commercial practices, unsolicited communications, pay transparency before employment and unfair data terms.

Controlli per severità: critical 21, high 20, medium 6, low 0. Temi: `accessibility`, `accounting`, `ai`, `consumer`, `employment`, `governance`, `marketing`, `privacy`, `records`, `resilience`, `security`.

| Controllo | Tema | Severità | Strumento normativo | Si applica quando |
|---|---|---|---|---|
| `eu-gdpr-5-principles` | privacy | critical | GDPR (Regulation (EU) 2016/679) Art. 5 — principles relating to processing | tutti di `data.personal`; almeno uno di `markets.eu`, `markets.it`, `org.employees-in-eu`, `deployment.eu` |
| `eu-gdpr-6-lawful-basis` | privacy | critical | GDPR Art. 6 — lawfulness of processing | tutti di `data.personal`; almeno uno di `markets.eu`, `markets.it`, `org.employees-in-eu`, `deployment.eu` |
| `eu-gdpr-7-consent` | privacy | critical | GDPR Art. 7 — conditions for consent | tutti di `data.personal`; almeno uno di `markets.eu`, `markets.it`, `deployment.eu` |
| `eu-gdpr-9-special-category` | privacy | critical | GDPR Art. 9 — processing of special categories of personal data | almeno uno di `data.special-category`, `data.health`, `data.biometric` |
| `eu-gdpr-8-children` | privacy | high | GDPR Art. 8 — conditions applicable to child's consent in relation to information society services | almeno uno di `data.children`, `users.minors` |
| `eu-gdpr-12-14-transparency` | privacy | high | GDPR Art. 12, 13 and 14 — transparency and information to data subjects | tutti di `data.personal`; almeno uno di `markets.eu`, `markets.it`, `deployment.eu` |
| `eu-gdpr-15-access` | privacy | high | GDPR Art. 15 — right of access | tutti di `data.personal`; almeno uno di `markets.eu`, `markets.it`, `deployment.eu` |
| `eu-gdpr-16-18-21-rights` | privacy | high | GDPR Art. 16, 18 and 21 — rectification, restriction of processing, objection | tutti di `data.personal`; almeno uno di `markets.eu`, `markets.it`, `deployment.eu` |
| `eu-gdpr-17-erasure` | privacy | critical | GDPR Art. 17 — right to erasure | tutti di `data.personal`; almeno uno di `markets.eu`, `markets.it`, `deployment.eu` |
| `eu-gdpr-20-portability` | privacy | medium | GDPR Art. 20 — right to data portability | tutti di `data.personal`; almeno uno di `markets.eu`, `markets.it`, `deployment.eu` |
| `eu-gdpr-22-automated-decisions` | privacy | critical | GDPR Art. 22 — automated individual decision-making, including profiling | almeno uno di `product.ai-decisions-about-people`, `product.credit-scoring`, `product.automated-employment-decisions` |
| `eu-gdpr-25-privacy-by-design` | privacy | high | GDPR Art. 25 — data protection by design and by default | tutti di `data.personal`; almeno uno di `markets.eu`, `markets.it`, `deployment.eu` |
| `eu-gdpr-28-processor` | governance | critical | GDPR Art. 28 — processor obligations and data processing agreements | tutti di `data.personal`; almeno uno di `markets.eu`, `markets.it`, `org.processor`, `deployment.eu` |
| `eu-gdpr-30-ropa` | records | high | GDPR Art. 30 — records of processing activities | tutti di `data.personal`; almeno uno di `markets.eu`, `markets.it`, `org.employees-in-eu`, `deployment.eu` |
| `eu-gdpr-32-security` | security | critical | GDPR Art. 32 — security of processing | tutti di `data.personal`; almeno uno di `markets.eu`, `markets.it`, `org.employees-in-eu`, `deployment.eu` |
| `eu-gdpr-33-34-breach` | resilience | critical | GDPR Art. 33 and 34 — notification of a personal data breach | tutti di `data.personal`; almeno uno di `markets.eu`, `markets.it`, `org.employees-in-eu`, `deployment.eu` |
| `eu-gdpr-35-dpia` | privacy | high | GDPR Art. 35 — data protection impact assessment | tutti di `data.personal`; almeno uno di `product.ai-decisions-about-people`, `data.special-category`, `data.biometric`, `data.health`, `data.children`, `product.ad-tech` |
| `eu-gdpr-37-dpo` | governance | medium | GDPR Art. 37 to 39 — designation, position and tasks of the data protection officer | tutti di `data.personal`; almeno uno di `org.public-body`, `data.special-category`, `product.ad-tech` |
| `eu-gdpr-44-49-transfers` | privacy | critical | GDPR Chapter V (Art. 44 to 49) — transfers of personal data to third countries | tutti di `data.personal`; almeno uno di `transfers.outside-eea`, `transfers.to-us`, `transfers.to-china`, `deployment.multi-region` |
| `eu-eprivacy-terminal-access` | privacy | critical | ePrivacy Directive 2002/58/EC Art. 5(3) as transposed nationally — storing or accessing information on terminal equipment | almeno uno di `product.web-ui`, `product.mobile-app` |
| `eu-aiact-prohibited` | ai | critical | EU AI Act (Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744) Art. 5 — prohibited AI practices | almeno uno di `product.ai-system`, `product.genai-feature`, `product.biometric-identification` |
| `eu-aiact-classification` | ai | critical | EU AI Act (Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744) Art. 2, 6 and 25 — risk classification and role determination | almeno uno di `product.ai-system`, `product.genai-feature` |
| `eu-aiact-risk-management` | ai | critical | EU AI Act (Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744) Art. 9 — risk management system for high-risk AI | almeno uno di `product.ai-decisions-about-people`, `product.automated-employment-decisions`, `product.credit-scoring`, `product.biometric-identification` |
| `eu-aiact-data-governance` | ai | critical | EU AI Act (Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744) Art. 10 — data and data governance for high-risk AI | almeno uno di `product.ai-decisions-about-people`, `product.automated-employment-decisions`, `product.credit-scoring`, `product.biometric-identification` |
| `eu-aiact-technical-documentation` | ai | high | EU AI Act (Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744) Art. 11, 12, 18 and 19 — technical documentation and record-keeping for high-risk AI | almeno uno di `product.ai-decisions-about-people`, `product.automated-employment-decisions`, `product.credit-scoring`, `product.biometric-identification` |
| `eu-aiact-human-oversight` | ai | critical | EU AI Act (Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744) Art. 14 and 15 — human oversight, accuracy, robustness and cybersecurity for high-risk AI | almeno uno di `product.ai-decisions-about-people`, `product.automated-employment-decisions`, `product.credit-scoring`, `product.biometric-identification` |
| `eu-aiact-transparency-users` | ai | high | EU AI Act (Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744) Art. 50 — transparency obligations for certain AI systems | almeno uno di `product.genai-feature`, `product.ai-system` |
| `eu-aiact-gpai` | ai | high | EU AI Act (Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744) Art. 53 and 55 — obligations of providers of general-purpose AI models | almeno uno di `supplychain.ships-model-weights` |
| `eu-aiact-literacy` | ai | medium | EU AI Act (Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744) Art. 4 — AI literacy | almeno uno di `product.ai-system`, `product.genai-feature` |
| `eu-nis2-risk-measures` | security | critical | NIS2 Directive (EU) 2022/2555 Art. 21 — cybersecurity risk-management measures | tutti di `markets.eu`; almeno uno di `sector.energy`, `sector.transport`, `sector.health`, `sector.water`, `sector.digital-infrastructure`, `sector.public`, `sector.telecom`, `sector.manufacturing` |
| `eu-nis2-incident-reporting` | resilience | critical | NIS2 Directive (EU) 2022/2555 Art. 23 — reporting obligations | tutti di `markets.eu`; almeno uno di `sector.energy`, `sector.transport`, `sector.health`, `sector.water`, `sector.digital-infrastructure`, `sector.public`, `sector.telecom`, `sector.manufacturing` |
| `eu-dora-ict-risk` | resilience | critical | DORA (Regulation (EU) 2022/2554) Art. 5 to 16 — ICT risk management framework | tutti di `markets.eu`; almeno uno di `sector.finance`, `sector.insurance`, `org.financial-entity` |
| `eu-dora-third-party` | governance | high | DORA (Regulation (EU) 2022/2554) Art. 28 to 30 — management of ICT third-party risk and register of information | tutti di `markets.eu`; almeno uno di `sector.finance`, `sector.insurance`, `org.financial-entity` |
| `eu-dora-resilience-testing` | resilience | high | DORA (Regulation (EU) 2022/2554) Art. 24 to 27 — digital operational resilience testing | tutti di `markets.eu`; almeno uno di `sector.finance`, `sector.insurance`, `org.financial-entity` |
| `eu-cra-essential-requirements` | security | critical | Cyber Resilience Act (Regulation (EU) 2024/2847) Art. 13 and Annex I, Part I — essential cybersecurity requirements for products with digital elements | tutti di `markets.eu`; almeno uno di `product.connected-device`, `product.binary-distributed`, `supplychain.distributes-software` |
| `eu-cra-vulnerability-handling` | security | critical | Cyber Resilience Act (Regulation (EU) 2024/2847) Art. 13, Art. 14 and Annex I, Part II — vulnerability handling and reporting | tutti di `markets.eu`; almeno uno di `product.connected-device`, `product.binary-distributed`, `supplychain.distributes-software` |
| `eu-eaa-accessibility` | accessibility | high | European Accessibility Act (Directive (EU) 2019/882) Art. 2, 4, 7, 13 and 14 as transposed nationally | tutti di `markets.eu`; almeno uno di `product.web-ui`, `product.mobile-app` |
| `eu-en301549-conformance` | accessibility | high | EN 301 549 — accessibility requirements for ICT products and services | tutti di `markets.eu`; almeno uno di `product.web-ui`, `product.mobile-app`, `product.desktop-app`, `org.sells-to-eu-public-sector` |
| `eu-wad-public-sector` | accessibility | high | Web Accessibility Directive (EU) 2016/2102 Art. 4, 5, 7, 9 and 12 — public sector websites and mobile applications | tutti di `markets.eu`; almeno uno di `org.public-body`, `org.sells-to-eu-public-sector`, `users.public-sector` |
| `eu-vat-invoice-content` | accounting | high | VAT Directive 2006/112/EC Art. 226 — invoice content; Directive (EU) 2025/516 (VAT in the digital age) for later changes | tutti di `markets.eu`; almeno uno di `users.business`, `users.consumer`, `users.public-sector` |
| `eu-einvoicing-public-procurement` | accounting | medium | Directive 2014/55/EU Art. 6 and 7 — electronic invoicing in public procurement | tutti di `markets.eu`, `org.sells-to-eu-public-sector` |
| `eu-late-payment-terms` | governance | medium | Directive 2011/7/EU Art. 3, 4, 6 and 7 — late payment in commercial transactions | tutti di `markets.eu`; almeno uno di `users.business`, `users.public-sector` |
| `eu-crd-distance-contracts` | consumer | high | Consumer Rights Directive 2011/83/EU Art. 6, 8, 9, 11a and 16 — distance contracts | tutti di `markets.eu`, `users.consumer`; almeno uno di `product.payments`, `product.web-ui`, `product.mobile-app` |
| `eu-ucpd-unfair-practices` | consumer | high | Unfair Commercial Practices Directive 2005/29/EC Art. 5 to 9 and Annex I | tutti di `markets.eu`, `users.consumer` |
| `eu-eprivacy-direct-marketing` | marketing | high | ePrivacy Directive 2002/58/EC Art. 13 — unsolicited communications | tutti di `markets.eu`, `product.marketing-email` |
| `eu-pay-transparency-recruitment` | employment | high | Pay Transparency Directive (EU) 2023/970 Art. 5 — before employment | tutti di `org.employees-in-eu` |
| `eu-data-act-unfair-terms` | governance | medium | Data Act (Regulation (EU) 2023/2854) Art. 13 — unfair terms on data imposed on another enterprise | tutti di `markets.eu`, `users.business` |

## global-baseline

**Global baseline (standards and frameworks, not law)** — `plugins/emberdoor-legal/packs/global-baseline.json`

Ambito: Controls drawn from voluntary standards and frameworks that customers, auditors and procurement teams ask for everywhere: ISO/IEC 27001 Annex A, ISO/IEC 27701, SOC 2 Trust Services Criteria, NIST CSF 2.0, NIST AI RMF 1.0, OWASP ASVS, WCAG 2.2 AA, SBOM and open-source licence hygiene.

Controlli per severità: critical 4, high 21, medium 14, low 1. Temi: `accessibility`, `ai`, `governance`, `licensing`, `privacy`, `resilience`, `security`.

| Controllo | Tema | Severità | Strumento normativo | Si applica quando |
|---|---|---|---|---|
| `gbl-iso27001-a5-1-policy` | governance | medium | ISO/IEC 27001:2022 Annex A 5.1 (written security rules that somebody signed) | sempre |
| `gbl-iso27001-a5-15-access` | security | high | ISO/IEC 27001:2022 Annex A 5.15 (who may get in, and to what) | sempre |
| `gbl-iso27001-a5-19-suppliers` | governance | medium | ISO/IEC 27001:2022 Annex A 5.19 (what suppliers can put at risk) | sempre |
| `gbl-iso27001-a5-23-cloud` | security | medium | ISO/IEC 27001:2022 Annex A 5.23 (cloud services, from the first day to the last) | almeno uno di `deployment.saas`, `deployment.multi-region`, `deployment.eu`, `deployment.us` |
| `gbl-iso27001-a5-24-incident` | resilience | high | ISO/IEC 27001:2022 Annex A 5.24 and A 5.26 (ready for an incident, and acting on one) | sempre |
| `gbl-iso27001-a5-30-continuity` | resilience | high | ISO/IEC 27001:2022 Annex A 5.30 (systems that come back in time) | sempre |
| `gbl-iso27001-a5-34-pii` | privacy | high | ISO/IEC 27001:2022 Annex A 5.34 (personal data is known and looked after) | tutti di `data.personal` |
| `gbl-iso27001-a6-3-training` | governance | low | ISO/IEC 27001:2022 Annex A 6.3 (people learn what they need for security) | sempre |
| `gbl-iso27001-a8-8-vulns` | security | high | ISO/IEC 27001:2022 Annex A 8.8 (known weaknesses are found and closed) | sempre |
| `gbl-iso27001-a8-10-deletion` | privacy | high | ISO/IEC 27001:2022 Annex A 8.10 (data that has served its purpose goes away) | sempre |
| `gbl-iso27001-a8-12-leakage` | security | high | ISO/IEC 27001:2022 Annex A 8.12 (secrets and personal data do not slip out) | almeno uno di `data.personal`, `data.financial`, `data.health` |
| `gbl-iso27001-a8-15-logging` | security | high | ISO/IEC 27001:2022 Annex A 8.15 and A 8.16 (a trace of what happened, and somebody watching) | sempre |
| `gbl-iso27001-a8-24-crypto` | security | high | ISO/IEC 27001:2022 Annex A 8.24 (sound encryption, and keys kept safe) | sempre |
| `gbl-iso27001-a8-25-sdlc` | security | medium | ISO/IEC 27001:2022 Annex A 8.25, A 8.26 and A 8.28 (security is part of making the software) | sempre |
| `gbl-iso27001-a8-31-envsep` | security | high | ISO/IEC 27001:2022 Annex A 8.31 and A 8.32 (trial systems apart from live ones, and changes that are reviewed) | sempre |
| `gbl-iso27701-role` | privacy | medium | ISO/IEC 27701:2025 (management of privacy, for those who decide on personal data and those who process it for others) | tutti di `data.personal` |
| `gbl-iso27701-minimisation` | privacy | medium | ISO/IEC 27701:2025 (management of privacy, for those who decide on personal data and those who process it for others) | tutti di `data.personal` |
| `gbl-soc2-cc-governance` | governance | medium | SOC 2 Trust Services Criteria — Common Criteria (who answers for security, what could go wrong, and whether the controls still work) | almeno uno di `deployment.saas`, `org.processor`, `users.business` |
| `gbl-soc2-cc6-logical-access` | security | high | SOC 2 Trust Services Criteria — Common Criteria CC6 (who can get in, and for how long) | almeno uno di `deployment.saas`, `org.processor`, `users.business` |
| `gbl-soc2-availability` | resilience | medium | SOC 2 Trust Services Criteria — Availability (the service is there when it was promised) | almeno uno di `deployment.saas` |
| `gbl-nistcsf-govern` | governance | medium | NIST Cybersecurity Framework 2.0 — GOVERN function | sempre |
| `gbl-nistcsf-detect-respond-recover` | resilience | high | NIST Cybersecurity Framework 2.0 — DETECT, RESPOND and RECOVER functions | sempre |
| `gbl-nistairmf-govern` | ai | high | NIST AI Risk Management Framework 1.0 — GOVERN function | almeno uno di `product.ai-system`, `product.genai-feature` |
| `gbl-nistairmf-map` | ai | high | NIST AI Risk Management Framework 1.0 — MAP function | almeno uno di `product.ai-system`, `product.genai-feature` |
| `gbl-nistairmf-measure` | ai | high | NIST AI Risk Management Framework 1.0 — MEASURE function | almeno uno di `product.ai-system`, `product.genai-feature` |
| `gbl-nistairmf-manage` | ai | high | NIST AI Risk Management Framework 1.0 — MANAGE function | almeno uno di `product.ai-system`, `product.genai-feature` |
| `gbl-asvs-authn-session` | security | critical | OWASP ASVS 5.0.0 V6 Authentication and V7 Session Management, with 3.3, 11.4.2, 12.2.1 and 14.2.1 | almeno uno di `product.web-ui`, `product.api-only`, `product.mobile-app` |
| `gbl-asvs-access-control` | security | critical | OWASP ASVS 5.0.0 V8 Authorization, 8.2 and 8.3 | almeno uno di `product.web-ui`, `product.api-only`, `product.mobile-app` |
| `gbl-asvs-validation-encoding` | security | critical | OWASP ASVS 5.0.0 V1 Encoding and Sanitization (1.2) and V2 Validation and Business Logic (2.2) | almeno uno di `product.web-ui`, `product.api-only`, `product.mobile-app` |
| `gbl-asvs-secrets-config` | security | critical | OWASP ASVS 5.0.0 V13 Configuration (13.3, 13.4) and V15 Secure Coding and Architecture (15.1, 15.2) | almeno uno di `product.web-ui`, `product.api-only`, `product.mobile-app` |
| `gbl-wcag22-perceivable` | accessibility | high | WCAG 2.2 Level AA (ISO/IEC 40500:2025 is the October 2023 version of WCAG 2.2) — SC 1.1.1 Non-text Content, 1.3.1 Info and Relationships, 1.4.3 Contrast (Minimum), 1.4.11 Non-text Contrast | almeno uno di `product.web-ui`, `product.mobile-app` |
| `gbl-wcag22-operable` | accessibility | high | WCAG 2.2 Level AA (ISO/IEC 40500:2025 is the October 2023 version of WCAG 2.2) — SC 2.1.1 Keyboard, 2.1.2 No Keyboard Trap, 2.4.7 Focus Visible, 2.4.11 Focus Not Obscured (Minimum) | almeno uno di `product.web-ui`, `product.mobile-app` |
| `gbl-wcag22-input` | accessibility | high | WCAG 2.2 Level AA (ISO/IEC 40500:2025 is the October 2023 version of WCAG 2.2) — SC 2.5.7 Dragging Movements, 2.5.8 Target Size (Minimum), 3.3.7 Redundant Entry, 3.3.8 Accessible Authentication (Minimum) | almeno uno di `product.web-ui`, `product.mobile-app` |
| `gbl-wcag22-robust` | accessibility | high | WCAG 2.2 Level AA (ISO/IEC 40500:2025 is the October 2023 version of WCAG 2.2) — SC 4.1.2 Name, Role, Value and SC 4.1.3 Status Messages | almeno uno di `product.web-ui`, `product.mobile-app` |
| `gbl-sbom-generate` | licensing | medium | CISA and partners — 2026 Minimum Elements for a Software Bill of Materials (voluntary guidance) | almeno uno di `supplychain.distributes-software`, `supplychain.third-party-oss`, `product.binary-distributed` |
| `gbl-sbom-retain` | licensing | medium | SBOM retention and disclosure practice | almeno uno di `supplychain.distributes-software`, `product.binary-distributed`, `product.connected-device` |
| `gbl-licence-declared` | licensing | medium | Open-source licence hygiene — declared project licence and SPDX identifiers | sempre |
| `gbl-licence-inventory-notice` | licensing | high | Open-source licence hygiene — third-party inventory, attribution and NOTICE | tutti di `supplychain.third-party-oss` |
| `gbl-licence-contributor-ip` | licensing | medium | Contributor IP provenance — CLA or DCO | tutti di `supplychain.accepts-external-contributions` |
| `gbl-supplychain-provenance` | licensing | medium | SLSA v1.2 Build track, Build L2 — signed provenance from a hosted build platform | almeno uno di `supplychain.distributes-software`, `product.binary-distributed`, `supplychain.ships-model-weights` |

## it

**Italy (national layer over eu.json)** — `plugins/emberdoor-legal/packs/it.json`

Ambito: The Italian national layer that sits ON TOP OF eu.json and never replaces it.

Controlli per severità: critical 1, high 10, medium 5, low 0. Temi: `accessibility`, `governance`, `licensing`, `privacy`, `records`, `security`.

| Controllo | Tema | Severità | Strumento normativo | Si applica quando |
|---|---|---|---|---|
| `it-codice-privacy-national-rules` | privacy | high | Codice in materia di protezione dei dati personali (D.Lgs. 196/2003, as amended by D.Lgs. 101/2018) | tutti di `data.personal`, `markets.it` |
| `it-garante-cookie-guidance` | privacy | high | Garante per la protezione dei dati personali — guidelines on cookies and other tracking tools, 10 June 2021 (docweb 9677876), par. 6 to 8 | tutti di `markets.it`; almeno uno di `product.web-ui`, `product.mobile-app` |
| `it-garante-sysadmin-logs` | security | high | Garante — measure on system administrators (amministratori di sistema), 27 November 2008, amended 25 June 2009 (docweb 1577499), point 4 | tutti di `markets.it`, `data.personal` |
| `it-worker-monitoring` | privacy | high | Statuto dei lavoratori (L. 300/1970) Art. 4 — remote monitoring of workers, read with the Codice privacy | tutti di `markets.it`; almeno uno di `data.employee`, `users.employee` |
| `it-garante-email-metadata` | privacy | medium | Garante — guidance no. 364 of 6 June 2024 on the metadata of employee email (docweb 10026277), par. 3 | tutti di `markets.it`; almeno uno di `data.employee`, `users.employee` |
| `it-stanca-accessibility` | accessibility | high | Legge 9 gennaio 2004, n. 4 (Legge Stanca) Art. 3, 3-ter, 3-quater and 4; D.Lgs. 82/2022 Art. 25(3) | tutti di `markets.it`; almeno uno di `product.web-ui`, `product.mobile-app`, `org.public-body`, `org.sells-to-eu-public-sector` |
| `it-agid-accessibility-guidelines` | accessibility | high | AgID — Linee guida sull'accessibilità degli strumenti informatici: public administrations, 21 December 2022; entities of L. 4/2004 Art. 3(1-bis), 26 April 2022 | tutti di `markets.it`; almeno uno di `product.web-ui`, `product.mobile-app`, `org.public-body`, `org.sells-to-eu-public-sector`, `users.public-sector` |
| `it-accessibility-feedback-channel` | accessibility | medium | Legge 9 gennaio 2004, n. 4 Art. 3-quater(2) and 3-quinquies; D.Lgs. 82/2022 Art. 25(3) — feedback and enforcement route | tutti di `markets.it`; almeno uno di `product.web-ui`, `product.mobile-app` |
| `it-cad-comparative-assessment` | governance | high | Codice dell'Amministrazione Digitale (D.Lgs. 82/2005) Art. 68 — comparative assessment of solutions | tutti di `markets.it`; almeno uno di `org.public-body`, `org.sells-to-eu-public-sector`, `users.public-sector` |
| `it-cad-reuse-open-source` | licensing | high | Codice dell'Amministrazione Digitale (D.Lgs. 82/2005) Art. 69 — reuse of solutions and open standards | tutti di `markets.it`; almeno uno di `org.public-body`, `org.sells-to-eu-public-sector`, `users.public-sector` |
| `it-agid-software-acquisition-guidelines` | governance | medium | AgID — Linee guida su acquisizione e riuso di software per le pubbliche amministrazioni, 9 May 2019, ch. 2 and 3 (CAD Art. 68, 69) | tutti di `markets.it`; almeno uno di `org.public-body`, `org.sells-to-eu-public-sector`, `users.public-sector` |
| `it-agid-interoperability` | governance | medium | Codice dell'Amministrazione Digitale (D.Lgs. 82/2005) Art. 50-ter — national digital data platform; AgID guidelines on technical interoperability (ModI), v1.2 of 29 November 2023 | tutti di `markets.it`; almeno uno di `org.public-body`, `org.sells-to-eu-public-sector`, `users.public-sector` |
| `it-public-procurement-documentation` | records | high | Codice dei contratti pubblici (D.Lgs. 36/2023) Art. 52, 91, 108(4), 115 and 116; L. 136/2010 Art. 3 | tutti di `markets.it`; almeno uno di `org.sells-to-eu-public-sector`, `users.public-sector`, `org.public-body` |
| `it-agid-cloud-qualification` | governance | high | ACN — regulation on digital infrastructure and cloud services for public administrations, decree 21007/24 of 27 June 2024; D.L. 179/2012 Art. 33-septies | tutti di `markets.it`; almeno uno di `org.public-body`, `org.sells-to-eu-public-sector`, `users.public-sector` |
| `it-nis2-transposition` | security | critical | D.Lgs. 138/2024 (transposition of the NIS2 Directive) Art. 7, 23, 24, 25 and 31, with ACN determinations 379907/2025 and 127434/2026 | tutti di `markets.it`; almeno uno di `sector.energy`, `sector.transport`, `sector.health`, `sector.water`, `sector.digital-infrastructure`, `sector.public`, `sector.telecom`, `sector.manufacturing` |
| `it-digital-preservation` | records | medium | AgID — Linee guida sulla formazione, gestione e conservazione dei documenti informatici, May 2021 (CAD Art. 34, 43, 44, 71) | tutti di `markets.it` |

## north-america

**United States and Canada** — `plugins/emberdoor-legal/packs/north-america.json`

Ambito: United States federal and state instruments that reach a software product: the CCPA as amended by the CPRA together with the other state comprehensive privacy laws, sectoral regimes (HIPAA, the FTC rule on breaches of personal health records, GLBA, COPPA), SOX where the issuer is US-listed, biometric statutes, breach notification, ADA and Section 508 accessibility, FTC Act Section 5 as applied to AI and data claims, and emerging state AI and automated-decision rules.

Controlli per severità: critical 10, high 16, medium 2, low 0. Temi: `accessibility`, `ai`, `consumer`, `governance`, `privacy`, `records`, `resilience`, `security`.

| Controllo | Tema | Severità | Strumento normativo | Si applica quando |
|---|---|---|---|---|
| `na-ccpa-notice-at-collection` | privacy | high | California Consumer Privacy Act as amended by the CPRA (Cal. Civ. Code § 1798.100 et seq.) | tutti di `data.personal`; almeno uno di `markets.us-ca`, `markets.us` |
| `na-ccpa-consumer-rights` | privacy | high | CCPA/CPRA — consumer rights to know, delete, correct, and to limit use of sensitive personal information | tutti di `data.personal`; almeno uno di `markets.us-ca`, `markets.us` |
| `na-ccpa-opt-out-signals` | privacy | critical | CCPA/CPRA — opt-out of sale and sharing, and opt-out preference signals | tutti di `data.personal`; almeno uno di `product.ad-tech`, `markets.us-ca` |
| `na-ccpa-service-provider-contracts` | governance | high | CCPA/CPRA — contracts with service providers, contractors and third parties | tutti di `data.personal`; almeno uno di `markets.us-ca`, `markets.us` |
| `na-state-privacy-patchwork` | privacy | high | US state comprehensive privacy laws (Virginia Code § 59.1-576 to 580, Conn. Gen. Stat. § 42-515 to 526, Tex. Bus. & Com. Code ch. 541, Utah Code ch. 13-61; also Colorado, Oregon and others) | tutti di `data.personal`, `markets.us` |
| `na-state-health-data` | privacy | high | State consumer health data laws (for example the Washington My Health My Data Act, RCW 19.373) | tutti di `markets.us`; almeno uno di `data.health`, `data.location` |
| `na-biometric-statutes` | privacy | critical | State biometric privacy statutes (Tex. Bus. & Com. Code § 503.001; Washington RCW 19.375; Illinois Biometric Information Privacy Act, read only through court opinions) | tutti di `markets.us`; almeno uno di `data.biometric`, `product.biometric-identification` |
| `na-coppa-children` | privacy | critical | Children's Online Privacy Protection Act and its implementing rule | tutti di `markets.us`; almeno uno di `data.children`, `users.minors` |
| `na-hipaa-security-rule` | security | critical | HIPAA Security Rule (45 CFR Part 164, Subpart C) — administrative, physical and technical safeguards | tutti di `markets.us`, `org.us-hipaa-regulated`; almeno uno di `data.health`, `sector.health` |
| `na-hipaa-privacy-baa` | governance | critical | HIPAA Privacy Rule (45 CFR Part 164, Subpart E) and business associate agreements | tutti di `markets.us`, `org.us-hipaa-regulated`; almeno uno di `data.health`, `sector.health` |
| `na-hipaa-breach-notification` | resilience | critical | HIPAA Breach Notification Rule (45 CFR 164.400 to 164.414) | tutti di `markets.us`, `org.us-hipaa-regulated`; almeno uno di `data.health`, `sector.health` |
| `na-ftc-health-breach-notification` | resilience | critical | FTC Health Breach Notification Rule (16 CFR Part 318) | tutti di `markets.us`, `data.health`, `org.us-health-records-vendor` |
| `na-glba-safeguards` | security | critical | Gramm-Leach-Bliley Act — FTC Safeguards Rule (16 CFR 314.1, 314.4 and 314.6) | tutti di `markets.us`; almeno uno di `sector.finance`, `data.financial`, `product.payments` |
| `na-sox-itgc` | governance | high | Sarbanes-Oxley Act Sections 302 and 404 — internal control over financial reporting and IT general controls | tutti di `org.us-public-company` |
| `na-sox-records-retention` | records | high | 18 U.S.C. 1519 and 1520, 15 U.S.C. 7213 and 17 CFR 210.2-06 — destruction of records and retention of audit records (Sarbanes-Oxley Act) | tutti di `org.us-public-company` |
| `na-state-breach-notification` | resilience | critical | State data breach notification statutes (all fifty states, plus territories; for example Fla. Stat. § 501.171, N.Y. Gen. Bus. Law § 899-aa, Tex. Bus. & Com. Code § 521.053) | tutti di `data.personal`, `markets.us` |
| `na-ftc-section5-ai-claims` | ai | critical | FTC Act Section 5 — unfair or deceptive acts or practices, as applied to AI and automated systems | tutti di `markets.us`; almeno uno di `product.ai-system`, `product.genai-feature` |
| `na-ftc-section5-data-claims` | privacy | high | FTC Act Section 5 — privacy and security representations | tutti di `markets.us` |
| `na-ada-title-iii-web` | accessibility | high | Americans with Disabilities Act, Title II (28 CFR 35.200 to 35.204) and Title III (42 U.S.C. 12182), as applied to web and mobile services | tutti di `markets.us`; almeno uno di `product.web-ui`, `product.mobile-app` |
| `na-section-508` | accessibility | high | Section 508 of the Rehabilitation Act (29 U.S.C. 794d) and the Revised 508 Standards (36 CFR Part 1194, E202 and E205) | tutti di `markets.us`; almeno uno di `org.sells-to-us-federal`, `org.public-body` |
| `na-nyc-ll144-aedt` | ai | high | New York City Local Law 144 of 2021 (Admin. Code § 20-870 to 20-874) — automated employment decision tools | tutti di `markets.us`; almeno uno di `product.automated-employment-decisions` |
| `na-state-ai-discrimination` | ai | high | Colorado SB26-189 (C.R.S. 6-1-1701 to 6-1-1709) — automated decision-making technology in consequential decisions, as an example of state legislation | tutti di `markets.us`; almeno uno di `product.ai-decisions-about-people`, `product.automated-employment-decisions`, `product.credit-scoring` |
| `na-marketing-communications` | consumer | medium | CAN-SPAM Act (15 U.S.C. 7704) and Telephone Consumer Protection Act (47 U.S.C. 227; 47 CFR 64.1200) | tutti di `markets.us`; almeno uno di `product.marketing-email`, `users.consumer` |
| `ca-pipeda-principles` | privacy | high | Canada — Personal Information Protection and Electronic Documents Act (PIPEDA), Schedule 1 fair information principles | tutti di `data.personal`, `markets.canada` |
| `ca-pipeda-breach` | resilience | high | Canada — PIPEDA breach of security safeguards: reporting, notification and record-keeping | tutti di `data.personal`, `markets.canada` |
| `ca-quebec-law25` | privacy | high | Quebec — Act to modernize legislative provisions as regards the protection of personal information (Law 25, S.Q. 2021, c. 25) | tutti di `data.personal`, `markets.canada` |
| `ca-accessibility` | accessibility | medium | Canada — Accessible Canada Act and Regulations (SOR/2021-241, SOR/2025-255), and provincial legislation (for example Ontario Regulation 191/11, section 14) | tutti di `markets.canada`; almeno uno di `product.web-ui`, `product.mobile-app` |
| `na-sec-8k-cyber-incident` | resilience | high | SEC Form 8-K Item 1.05 — material cybersecurity incidents (Release No. 33-11216, 88 FR 51896) | tutti di `org.us-public-company` |

## uk-apac-latam

**United Kingdom, Asia-Pacific and Latin America** — `plugins/emberdoor-legal/packs/uk-apac-latam.json`

Ambito: Data protection and adjacent regimes outside the EU and North America that most often reach a product with international users: UK GDPR with the Data Protection Act 2018 and PECR, Brazil's LGPD, India's Digital Personal Data Protection Act, Japan's APPI, Australia's Privacy Act with the Australian Privacy Principles, and China's PIPL read with the Cybersecurity and Data Security Laws.

Controlli per severità: critical 2, high 21, medium 3, low 0. Temi: `accessibility`, `ai`, `governance`, `privacy`, `resilience`, `security`.

| Controllo | Tema | Severità | Strumento normativo | Si applica quando |
|---|---|---|---|---|
| `uk-gdpr-core` | privacy | high | UK GDPR read with the Data Protection Act 2018 | tutti di `data.personal`, `markets.uk` |
| `uk-gdpr-reform` | privacy | medium | United Kingdom — Data (Use and Access) Act 2025 (c. 18), amending the UK GDPR and the DPA 2018 | tutti di `data.personal`, `markets.uk` |
| `uk-pecr-cookies` | privacy | high | United Kingdom — Privacy and Electronic Communications Regulations 2003 (PECR), regulations 6 and 22 and Schedule A1 | tutti di `markets.uk`; almeno uno di `product.web-ui`, `product.mobile-app`, `product.marketing-email` |
| `uk-international-transfers` | privacy | high | United Kingdom — restricted transfers (UK GDPR Art. 44A, 45A and 46), the International Data Transfer Agreement and the UK Addendum | tutti di `data.personal`, `markets.uk`; almeno uno di `transfers.outside-eea`, `transfers.to-us`, `deployment.multi-region` |
| `uk-public-sector-accessibility` | accessibility | high | United Kingdom — Public Sector Bodies (Websites and Mobile Applications) (No. 2) Accessibility Regulations 2018 | tutti di `markets.uk`; almeno uno di `org.public-body`, `users.public-sector` |
| `br-lgpd-legal-bases` | privacy | high | Brazil — Lei Geral de Proteção de Dados Pessoais (Lei 13.709/2018) | tutti di `data.personal`, `markets.brazil` |
| `br-lgpd-rights-and-dpo` | privacy | high | Brazil — LGPD Art. 18, 20 and 41 (data subject rights and the encarregado, or data protection officer) and Resolution CD/ANPD 2/2022 | tutti di `data.personal`, `markets.brazil` |
| `br-lgpd-security-and-incidents` | resilience | high | Brazil — LGPD Art. 46 and 48 (security measures and incident communication) and Resolution CD/ANPD 15/2024 | tutti di `data.personal`, `markets.brazil` |
| `br-lgpd-transfers` | privacy | high | Brazil — LGPD Art. 33 (international transfer of personal data) and Resolution CD/ANPD 19/2024 | tutti di `data.personal`, `markets.brazil` |
| `in-dpdp-notice-consent` | privacy | high | India — Digital Personal Data Protection Act, 2023, sections 4, 5 and 7, and Rules, 2025, rule 3 | tutti di `data.personal`, `markets.india` |
| `in-dpdp-fiduciary-duties` | privacy | high | India — Digital Personal Data Protection Act, 2023, sections 8, 10 and 17 (duties of a Data Fiduciary), as amended by Order S.O. 5458(E) of 5 October 2026, and Rules, 2025, rule 8 | tutti di `data.personal`, `markets.india` |
| `in-dpdp-children` | privacy | high | India — Digital Personal Data Protection Act, 2023, section 9 (personal data of children), as amended by Order S.O. 5458(E) of 5 October 2026, and Rules, 2025, rule 12 and Fourth Schedule | tutti di `markets.india`; almeno uno di `data.children`, `users.minors` |
| `in-dpdp-breach` | resilience | high | India — Digital Personal Data Protection Act, 2023, section 8(6) (personal data breach), and Rules, 2025, rule 7 | tutti di `data.personal`, `markets.india` |
| `jp-appi-purpose-and-consent` | privacy | high | Japan — Act on the Protection of Personal Information (APPI), Art. 17, 18, 20(2), 21 and 22 | tutti di `data.personal`, `markets.japan` |
| `jp-appi-third-party-and-transfers` | privacy | high | Japan — APPI Art. 27 to 30 (provision to third parties and cross-border transfer) and Commission rules Art. 15 | tutti di `data.personal`, `markets.japan` |
| `jp-appi-incident-report` | resilience | high | Japan — APPI Art. 26 (leakage: report and notice to individuals) and Commission rules Art. 7, 8 and 10 | tutti di `data.personal`, `markets.japan` |
| `au-privacy-app-handling` | privacy | high | Australia — Privacy Act 1988 and the Australian Privacy Principles | tutti di `data.personal`, `markets.australia` |
| `au-privacy-cross-border` | privacy | high | Australia — Privacy Act 1988, APP 8.1 to 8.3 and section 16C (cross-border disclosure of personal information) | tutti di `data.personal`, `markets.australia`; almeno uno di `deployment.multi-region`, `transfers.outside-eea`, `transfers.to-us` |
| `au-notifiable-breaches` | resilience | high | Australia — Notifiable Data Breaches scheme, Privacy Act 1988 sections 26WE to 26WL | tutti di `data.personal`, `markets.australia` |
| `au-privacy-reform-automated-decisions` | ai | medium | Australia — Privacy Act 1988, APP 1.7 to 1.9 (transparency of automated decisions), added by Act 128 of 2024 | tutti di `markets.australia`; almeno uno di `product.ai-decisions-about-people`, `product.automated-employment-decisions`, `product.credit-scoring` |
| `au-disability-discrimination-web` | accessibility | medium | Australia — Disability Discrimination Act 1992, sections 5, 6, 24 and 29A, as applied to online services | tutti di `markets.australia`; almeno uno di `product.web-ui`, `product.mobile-app` |
| `cn-pipl-consent-and-basis` | privacy | critical | China — Personal Information Protection Law (PIPL), Art. 13, 23, 25, 26, 29 and 39 | tutti di `data.personal`, `markets.china` |
| `cn-pipl-cross-border` | privacy | critical | China — PIPL Art. 38 to 40 and 55 (cross-border provision) and the Provisions of 22 March 2024, Art. 3 to 8 | tutti di `data.personal`, `markets.china` |
| `cn-pipl-impact-assessment` | privacy | high | China — PIPL Art. 55 and 56 (personal information protection impact assessment) | tutti di `data.personal`, `markets.china` |
| `cn-data-security-classification` | security | high | China — Data Security Law Art. 21, 27, 30 and 31, Network Data Security Management Regulation, and Cybersecurity Law as amended from 1 January 2026 | tutti di `markets.china` |
| `apac-latam-unlisted-jurisdictions` | governance | high | Jurisdictions not covered by any loaded pack | almeno uno di `markets.other` |

