---
title: Compliance packs
description: "Every compliance pack the kernel loader reads: scope, sources and every control with its theme, severity and applicability, generated from the pack JSON."
sidebar:
  order: 13
last_reviewed: "2026-12-24"
---

5 packs with 147 controls ship today, all in `emberdoor-legal`. This page is generated from `plugins/*/packs/*.json`; do not edit it by hand. Regenerate with `node site/scripts/gen-packs.mjs`; CI runs it with `--check`.

The kernel loader (`plugins/emberdoor-core/lib/packs.mjs`) reads the `packs/` directory of every enabled plugin. List what it loaded with `node "${CLAUDE_PLUGIN_ROOT}/bin/emberdoor.mjs" packs list`, print one resolved pack with `packs show <kind>/<id>`, and run a control's runnable checks with `packs check <kind>/<id>`. A pack is an automated technical checklist, not legal advice; the format is in `plugins/emberdoor-legal/packs/PACK-FORMAT.v2.md`.

| Pack | Plugin | Format | Controls | Parent | Last reviewed | Sources |
|---|---|---|---|---|---|---|
| `eu` | emberdoor-legal | pack.v1 | 39 |  | not set | 18 |
| `global-baseline` | emberdoor-legal | pack.v1 | 40 |  | not set | 7 |
| `it` | emberdoor-legal | pack.v1 | 16 |  | not set | 2 |
| `north-america` | emberdoor-legal | pack.v1 | 26 |  | not set | 4 |
| `uk-apac-latam` | emberdoor-legal | pack.v1 | 26 |  | not set | 5 |

## eu

**European Union** — `plugins/emberdoor-legal/packs/eu.json`

Scope: Union-level instruments that bite on a software product: GDPR and the ePrivacy rules on terminal-equipment access, the EU AI Act, NIS2, DORA, the Cyber Resilience Act, and the European Accessibility Act with EN 301 549.

Controls by severity: critical 21, high 15, medium 3, low 0. Themes: `accessibility`, `ai`, `governance`, `privacy`, `records`, `resilience`, `security`.

| Control | Theme | Severity | Instrument | Applies when |
|---|---|---|---|---|
| `eu-gdpr-5-principles` | privacy | critical | GDPR (Regulation (EU) 2016/679) Art. 5 — principles relating to processing | all of `data.personal`; any of `markets.eu`, `markets.it`, `org.employees-in-eu`, `deployment.eu` |
| `eu-gdpr-6-lawful-basis` | privacy | critical | GDPR Art. 6 — lawfulness of processing | all of `data.personal`; any of `markets.eu`, `markets.it`, `org.employees-in-eu`, `deployment.eu` |
| `eu-gdpr-7-consent` | privacy | critical | GDPR Art. 7 — conditions for consent | all of `data.personal`; any of `markets.eu`, `markets.it`, `deployment.eu` |
| `eu-gdpr-9-special-category` | privacy | critical | GDPR Art. 9 — processing of special categories of personal data | any of `data.special-category`, `data.health`, `data.biometric` |
| `eu-gdpr-8-children` | privacy | high | GDPR Art. 8 — conditions applicable to child's consent in relation to information society services | any of `data.children`, `users.minors` |
| `eu-gdpr-12-14-transparency` | privacy | high | GDPR Art. 12, 13 and 14 — transparency and information to data subjects | all of `data.personal`; any of `markets.eu`, `markets.it`, `deployment.eu` |
| `eu-gdpr-15-access` | privacy | high | GDPR Art. 15 — right of access | all of `data.personal`; any of `markets.eu`, `markets.it`, `deployment.eu` |
| `eu-gdpr-16-18-21-rights` | privacy | high | GDPR Art. 16, 18 and 21 — rectification, restriction of processing, objection | all of `data.personal`; any of `markets.eu`, `markets.it`, `deployment.eu` |
| `eu-gdpr-17-erasure` | privacy | critical | GDPR Art. 17 — right to erasure | all of `data.personal`; any of `markets.eu`, `markets.it`, `deployment.eu` |
| `eu-gdpr-20-portability` | privacy | medium | GDPR Art. 20 — right to data portability | all of `data.personal`; any of `markets.eu`, `markets.it`, `deployment.eu` |
| `eu-gdpr-22-automated-decisions` | privacy | critical | GDPR Art. 22 — automated individual decision-making, including profiling | any of `product.ai-decisions-about-people`, `product.credit-scoring`, `product.automated-employment-decisions` |
| `eu-gdpr-25-privacy-by-design` | privacy | high | GDPR Art. 25 — data protection by design and by default | all of `data.personal`; any of `markets.eu`, `markets.it`, `deployment.eu` |
| `eu-gdpr-28-processor` | governance | critical | GDPR Art. 28 — processor obligations and data processing agreements | all of `data.personal`; any of `markets.eu`, `markets.it`, `org.processor`, `deployment.eu` |
| `eu-gdpr-30-ropa` | records | high | GDPR Art. 30 — records of processing activities | all of `data.personal`; any of `markets.eu`, `markets.it`, `org.employees-in-eu`, `deployment.eu` |
| `eu-gdpr-32-security` | security | critical | GDPR Art. 32 — security of processing | all of `data.personal`; any of `markets.eu`, `markets.it`, `org.employees-in-eu`, `deployment.eu` |
| `eu-gdpr-33-34-breach` | resilience | critical | GDPR Art. 33 and 34 — notification of a personal data breach | all of `data.personal`; any of `markets.eu`, `markets.it`, `org.employees-in-eu`, `deployment.eu` |
| `eu-gdpr-35-dpia` | privacy | high | GDPR Art. 35 — data protection impact assessment | all of `data.personal`; any of `product.ai-decisions-about-people`, `data.special-category`, `data.biometric`, `data.health`, `data.children`, `product.ad-tech` |
| `eu-gdpr-37-dpo` | governance | medium | GDPR Art. 37 to 39 — designation, position and tasks of the data protection officer | all of `data.personal`; any of `org.public-body`, `data.special-category`, `product.ad-tech` |
| `eu-gdpr-44-49-transfers` | privacy | critical | GDPR Chapter V (Art. 44 to 49) — transfers of personal data to third countries | all of `data.personal`; any of `transfers.outside-eea`, `transfers.to-us`, `transfers.to-china`, `deployment.multi-region` |
| `eu-eprivacy-terminal-access` | privacy | critical | ePrivacy Directive 2002/58/EC Art. 5(3) as transposed nationally — storing or accessing information on terminal equipment | any of `product.web-ui`, `product.mobile-app` |
| `eu-aiact-prohibited` | ai | critical | EU AI Act (Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744) Art. 5 — prohibited AI practices | any of `product.ai-system`, `product.genai-feature`, `product.biometric-identification` |
| `eu-aiact-classification` | ai | critical | EU AI Act (Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744) Art. 2, 6 and 25 — risk classification and role determination | any of `product.ai-system`, `product.genai-feature` |
| `eu-aiact-risk-management` | ai | critical | EU AI Act (Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744) Art. 9 — risk management system for high-risk AI | any of `product.ai-decisions-about-people`, `product.automated-employment-decisions`, `product.credit-scoring`, `product.biometric-identification` |
| `eu-aiact-data-governance` | ai | critical | EU AI Act (Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744) Art. 10 — data and data governance for high-risk AI | any of `product.ai-decisions-about-people`, `product.automated-employment-decisions`, `product.credit-scoring`, `product.biometric-identification` |
| `eu-aiact-technical-documentation` | ai | high | EU AI Act (Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744) Art. 11, 12, 18 and 19 — technical documentation and record-keeping for high-risk AI | any of `product.ai-decisions-about-people`, `product.automated-employment-decisions`, `product.credit-scoring`, `product.biometric-identification` |
| `eu-aiact-human-oversight` | ai | critical | EU AI Act (Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744) Art. 14 and 15 — human oversight, accuracy, robustness and cybersecurity for high-risk AI | any of `product.ai-decisions-about-people`, `product.automated-employment-decisions`, `product.credit-scoring`, `product.biometric-identification` |
| `eu-aiact-transparency-users` | ai | high | EU AI Act (Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744) Art. 50 — transparency obligations for certain AI systems | any of `product.genai-feature`, `product.ai-system` |
| `eu-aiact-gpai` | ai | high | EU AI Act (Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744) Art. 53 and 55 — obligations of providers of general-purpose AI models | any of `supplychain.ships-model-weights` |
| `eu-aiact-literacy` | ai | medium | EU AI Act (Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744) Art. 4 — AI literacy | any of `product.ai-system`, `product.genai-feature` |
| `eu-nis2-risk-measures` | security | critical | NIS2 Directive (EU) 2022/2555 Art. 21 — cybersecurity risk-management measures | all of `markets.eu`; any of `sector.energy`, `sector.transport`, `sector.health`, `sector.water`, `sector.digital-infrastructure`, `sector.public`, `sector.telecom`, `sector.manufacturing` |
| `eu-nis2-incident-reporting` | resilience | critical | NIS2 Directive (EU) 2022/2555 Art. 23 — reporting obligations | all of `markets.eu`; any of `sector.energy`, `sector.transport`, `sector.health`, `sector.water`, `sector.digital-infrastructure`, `sector.public`, `sector.telecom`, `sector.manufacturing` |
| `eu-dora-ict-risk` | resilience | critical | DORA (Regulation (EU) 2022/2554) Art. 5 to 16 — ICT risk management framework | all of `markets.eu`; any of `sector.finance`, `sector.insurance`, `org.financial-entity` |
| `eu-dora-third-party` | governance | high | DORA (Regulation (EU) 2022/2554) Art. 28 to 30 — management of ICT third-party risk and register of information | all of `markets.eu`; any of `sector.finance`, `sector.insurance`, `org.financial-entity` |
| `eu-dora-resilience-testing` | resilience | high | DORA (Regulation (EU) 2022/2554) Art. 24 to 27 — digital operational resilience testing | all of `markets.eu`; any of `sector.finance`, `sector.insurance`, `org.financial-entity` |
| `eu-cra-essential-requirements` | security | critical | Cyber Resilience Act (Regulation (EU) 2024/2847) Art. 13 and Annex I, Part I — essential cybersecurity requirements for products with digital elements | all of `markets.eu`; any of `product.connected-device`, `product.binary-distributed`, `supplychain.distributes-software` |
| `eu-cra-vulnerability-handling` | security | critical | Cyber Resilience Act (Regulation (EU) 2024/2847) Art. 13, Art. 14 and Annex I, Part II — vulnerability handling and reporting | all of `markets.eu`; any of `product.connected-device`, `product.binary-distributed`, `supplychain.distributes-software` |
| `eu-eaa-accessibility` | accessibility | high | European Accessibility Act (Directive (EU) 2019/882) Art. 2, 4, 7, 13 and 14 as transposed nationally | all of `markets.eu`; any of `product.web-ui`, `product.mobile-app` |
| `eu-en301549-conformance` | accessibility | high | EN 301 549 — accessibility requirements for ICT products and services | all of `markets.eu`; any of `product.web-ui`, `product.mobile-app`, `product.desktop-app`, `org.sells-to-eu-public-sector` |
| `eu-wad-public-sector` | accessibility | high | Web Accessibility Directive (EU) 2016/2102 Art. 4, 5, 7, 9 and 12 — public sector websites and mobile applications | all of `markets.eu`; any of `org.public-body`, `org.sells-to-eu-public-sector`, `users.public-sector` |

## global-baseline

**Global baseline (standards and frameworks, not law)** — `plugins/emberdoor-legal/packs/global-baseline.json`

Scope: Controls drawn from voluntary standards and frameworks that customers, auditors and procurement teams ask for everywhere: ISO/IEC 27001 Annex A, ISO/IEC 27701, SOC 2 Trust Services Criteria, NIST CSF 2.0, NIST AI RMF 1.0, OWASP ASVS, WCAG 2.2 AA, SBOM and open-source licence hygiene.

Controls by severity: critical 4, high 21, medium 14, low 1. Themes: `accessibility`, `ai`, `governance`, `licensing`, `privacy`, `resilience`, `security`.

| Control | Theme | Severity | Instrument | Applies when |
|---|---|---|---|---|
| `gbl-iso27001-a5-1-policy` | governance | medium | ISO/IEC 27001:2022 Annex A 5.1 (Policies for information security) | always |
| `gbl-iso27001-a5-15-access` | security | high | ISO/IEC 27001:2022 Annex A 5.15 (Access control) | always |
| `gbl-iso27001-a5-19-suppliers` | governance | medium | ISO/IEC 27001:2022 Annex A 5.19 (Information security in supplier relationships) | always |
| `gbl-iso27001-a5-23-cloud` | security | medium | ISO/IEC 27001:2022 Annex A 5.23 (Information security for use of cloud services) | any of `deployment.saas`, `deployment.multi-region`, `deployment.eu`, `deployment.us` |
| `gbl-iso27001-a5-24-incident` | resilience | high | ISO/IEC 27001:2022 Annex A 5.24 and A 5.26 (Incident management planning, preparation and response) | always |
| `gbl-iso27001-a5-30-continuity` | resilience | high | ISO/IEC 27001:2022 Annex A 5.30 (ICT readiness for business continuity) | always |
| `gbl-iso27001-a5-34-pii` | privacy | high | ISO/IEC 27001:2022 Annex A 5.34 (Privacy and protection of PII) | all of `data.personal` |
| `gbl-iso27001-a6-3-training` | governance | low | ISO/IEC 27001:2022 Annex A 6.3 (Information security awareness, education and training) | always |
| `gbl-iso27001-a8-8-vulns` | security | high | ISO/IEC 27001:2022 Annex A 8.8 (Management of technical vulnerabilities) | always |
| `gbl-iso27001-a8-10-deletion` | privacy | high | ISO/IEC 27001:2022 Annex A 8.10 (Information deletion) | always |
| `gbl-iso27001-a8-12-leakage` | security | high | ISO/IEC 27001:2022 Annex A 8.12 (Data leakage prevention) | any of `data.personal`, `data.financial`, `data.health` |
| `gbl-iso27001-a8-15-logging` | security | high | ISO/IEC 27001:2022 Annex A 8.15 and A 8.16 (Logging and monitoring activities) | always |
| `gbl-iso27001-a8-24-crypto` | security | high | ISO/IEC 27001:2022 Annex A 8.24 (Use of cryptography) | always |
| `gbl-iso27001-a8-25-sdlc` | security | medium | ISO/IEC 27001:2022 Annex A 8.25, A 8.26 and A 8.28 (Secure development life cycle, application security requirements, secure coding) | always |
| `gbl-iso27001-a8-31-envsep` | security | high | ISO/IEC 27001:2022 Annex A 8.31 and A 8.32 (Separation of environments, change management) | always |
| `gbl-iso27701-role` | privacy | medium | ISO/IEC 27701 (Privacy Information Management System) | all of `data.personal` |
| `gbl-iso27701-minimisation` | privacy | medium | ISO/IEC 27701 (PIMS) — collection limitation and data minimisation | all of `data.personal` |
| `gbl-soc2-cc-governance` | governance | medium | SOC 2 Trust Services Criteria — Common Criteria (control environment, risk assessment, monitoring) | any of `deployment.saas`, `org.processor`, `users.business` |
| `gbl-soc2-cc6-logical-access` | security | high | SOC 2 Trust Services Criteria — logical and physical access controls | any of `deployment.saas`, `org.processor`, `users.business` |
| `gbl-soc2-availability` | resilience | medium | SOC 2 Trust Services Criteria — Availability | any of `deployment.saas` |
| `gbl-nistcsf-govern` | governance | medium | NIST Cybersecurity Framework 2.0 — GOVERN function | always |
| `gbl-nistcsf-detect-respond-recover` | resilience | high | NIST Cybersecurity Framework 2.0 — DETECT, RESPOND and RECOVER functions | always |
| `gbl-nistairmf-govern` | ai | high | NIST AI Risk Management Framework 1.0 — GOVERN function | any of `product.ai-system`, `product.genai-feature` |
| `gbl-nistairmf-map` | ai | high | NIST AI Risk Management Framework 1.0 — MAP function | any of `product.ai-system`, `product.genai-feature` |
| `gbl-nistairmf-measure` | ai | high | NIST AI Risk Management Framework 1.0 — MEASURE function | any of `product.ai-system`, `product.genai-feature` |
| `gbl-nistairmf-manage` | ai | high | NIST AI Risk Management Framework 1.0 — MANAGE function | any of `product.ai-system`, `product.genai-feature` |
| `gbl-asvs-authn-session` | security | critical | OWASP ASVS 5.0.0 — authentication and session management chapters | any of `product.web-ui`, `product.api-only`, `product.mobile-app` |
| `gbl-asvs-access-control` | security | critical | OWASP ASVS 5.0.0 — access control chapter | any of `product.web-ui`, `product.api-only`, `product.mobile-app` |
| `gbl-asvs-validation-encoding` | security | critical | OWASP ASVS 5.0.0 — validation, sanitisation and encoding chapter | any of `product.web-ui`, `product.api-only`, `product.mobile-app`, `product.cli` |
| `gbl-asvs-secrets-config` | security | critical | OWASP ASVS 5.0.0 — configuration and secret management chapters | always |
| `gbl-wcag22-perceivable` | accessibility | high | WCAG 2.2 Level AA (ISO/IEC 40500:2025 is W3C WCAG 2.2) — SC 1.1.1 Non-text Content, 1.3.1 Info and Relationships, 1.4.3 Contrast (Minimum), 1.4.11 Non-text Contrast | any of `product.web-ui`, `product.mobile-app` |
| `gbl-wcag22-operable` | accessibility | high | WCAG 2.2 Level AA (ISO/IEC 40500:2025 is W3C WCAG 2.2) — SC 2.1.1 Keyboard, 2.4.7 Focus Visible, 2.4.11 Focus Not Obscured (Minimum) | any of `product.web-ui`, `product.mobile-app` |
| `gbl-wcag22-input` | accessibility | high | WCAG 2.2 Level AA (ISO/IEC 40500:2025 is W3C WCAG 2.2) — SC 2.5.7 Dragging Movements, 2.5.8 Target Size (Minimum), 3.3.7 Redundant Entry, 3.3.8 Accessible Authentication (Minimum) | any of `product.web-ui`, `product.mobile-app` |
| `gbl-wcag22-robust` | accessibility | high | WCAG 2.2 Level AA (ISO/IEC 40500:2025 is W3C WCAG 2.2) — SC 4.1.2 Name, Role, Value and SC 4.1.3 Status Messages | any of `product.web-ui`, `product.mobile-app` |
| `gbl-sbom-generate` | licensing | medium | SBOM formats: SPDX (ISO/IEC 5962:2021) and CycloneDX | any of `supplychain.distributes-software`, `supplychain.third-party-oss`, `product.binary-distributed` |
| `gbl-sbom-retain` | licensing | medium | SBOM retention and disclosure practice | any of `supplychain.distributes-software`, `product.binary-distributed`, `product.connected-device` |
| `gbl-licence-declared` | licensing | medium | Open-source licence hygiene — declared project licence and SPDX identifiers | always |
| `gbl-licence-inventory-notice` | licensing | high | Open-source licence hygiene — third-party inventory, attribution and NOTICE | all of `supplychain.third-party-oss` |
| `gbl-licence-contributor-ip` | licensing | medium | Contributor IP provenance — CLA or DCO | all of `supplychain.accepts-external-contributions` |
| `gbl-supplychain-provenance` | licensing | medium | Build provenance and artefact integrity (SLSA-style provenance, signed releases) | any of `supplychain.distributes-software`, `product.binary-distributed`, `supplychain.ships-model-weights` |

## it

**Italy (national layer over eu.json)** — `plugins/emberdoor-legal/packs/it.json`

Scope: The Italian national layer that sits ON TOP OF eu.json and never replaces it.

Controls by severity: critical 1, high 10, medium 5, low 0. Themes: `accessibility`, `governance`, `licensing`, `privacy`, `records`, `security`.

| Control | Theme | Severity | Instrument | Applies when |
|---|---|---|---|---|
| `it-codice-privacy-national-rules` | privacy | high | Codice in materia di protezione dei dati personali (D.Lgs. 196/2003, as amended by D.Lgs. 101/2018) | all of `data.personal`, `markets.it` |
| `it-garante-cookie-guidance` | privacy | high | Garante per la protezione dei dati personali — guidelines on cookies and other tracking tools | all of `markets.it`; any of `product.web-ui`, `product.mobile-app` |
| `it-garante-sysadmin-logs` | security | high | Garante — measure on system administrators (amministratori di sistema) | all of `markets.it`, `data.personal` |
| `it-worker-monitoring` | privacy | high | Statuto dei lavoratori (L. 300/1970) Art. 4 — remote monitoring of workers, read with the Codice privacy | all of `markets.it`; any of `data.employee`, `users.employee` |
| `it-garante-email-metadata` | privacy | medium | Garante — guidance on the retention of employee email metadata | all of `markets.it`; any of `data.employee`, `users.employee` |
| `it-stanca-accessibility` | accessibility | high | Legge 9 gennaio 2004, n. 4 (Legge Stanca), as amended | all of `markets.it`; any of `product.web-ui`, `product.mobile-app`, `org.public-body`, `org.sells-to-eu-public-sector` |
| `it-agid-accessibility-guidelines` | accessibility | high | AgID — Linee guida sull'accessibilità degli strumenti informatici | all of `markets.it`; any of `org.public-body`, `org.sells-to-eu-public-sector`, `users.public-sector` |
| `it-accessibility-feedback-channel` | accessibility | medium | Legge 9 gennaio 2004, n. 4 and AgID guidelines — feedback and enforcement route | all of `markets.it`; any of `product.web-ui`, `product.mobile-app` |
| `it-cad-comparative-assessment` | governance | high | Codice dell'Amministrazione Digitale (D.Lgs. 82/2005) Art. 68 — comparative assessment of solutions | all of `markets.it`; any of `org.public-body`, `org.sells-to-eu-public-sector`, `users.public-sector` |
| `it-cad-reuse-open-source` | licensing | high | Codice dell'Amministrazione Digitale (D.Lgs. 82/2005) Art. 69 — reuse of solutions and open standards | all of `markets.it`; any of `org.public-body`, `org.sells-to-eu-public-sector`, `users.public-sector` |
| `it-agid-software-acquisition-guidelines` | governance | medium | AgID — Linee guida su acquisizione e riuso di software per le pubbliche amministrazioni | all of `markets.it`; any of `org.public-body`, `org.sells-to-eu-public-sector`, `users.public-sector` |
| `it-agid-interoperability` | governance | medium | AgID — interoperability guidelines for public administration (ModI) and the national digital data platform | all of `markets.it`; any of `org.public-body`, `org.sells-to-eu-public-sector`, `users.public-sector` |
| `it-public-procurement-documentation` | records | high | Codice dei contratti pubblici (D.Lgs. 36/2023) — documentation duties in public procurement | all of `markets.it`; any of `org.sells-to-eu-public-sector`, `users.public-sector`, `org.public-body` |
| `it-agid-cloud-qualification` | governance | high | ACN and AgID — qualification of cloud services and classification of public administration data | all of `markets.it`; any of `org.public-body`, `org.sells-to-eu-public-sector`, `users.public-sector` |
| `it-nis2-transposition` | security | critical | Italian transposition of the NIS2 Directive, supervised by ACN | all of `markets.it`; any of `sector.energy`, `sector.transport`, `sector.health`, `sector.water`, `sector.digital-infrastructure`, `sector.public`, `sector.telecom`, `sector.manufacturing` |
| `it-digital-preservation` | records | medium | AgID — Linee guida sulla formazione, gestione e conservazione dei documenti informatici | all of `markets.it`; any of `org.public-body`, `org.sells-to-eu-public-sector`, `users.public-sector` |

## north-america

**United States and Canada** — `plugins/emberdoor-legal/packs/north-america.json`

Scope: United States federal and state instruments that reach a software product: the CCPA as amended by the CPRA together with the other state comprehensive privacy laws, sectoral regimes (HIPAA, GLBA, COPPA), SOX where the issuer is US-listed, biometric statutes, breach notification, ADA and Section 508 accessibility, FTC Act Section 5 as applied to AI and data claims, and emerging state AI and automated-decision rules.

Controls by severity: critical 9, high 15, medium 2, low 0. Themes: `accessibility`, `ai`, `consumer`, `governance`, `privacy`, `records`, `resilience`, `security`.

| Control | Theme | Severity | Instrument | Applies when |
|---|---|---|---|---|
| `na-ccpa-notice-at-collection` | privacy | high | California Consumer Privacy Act as amended by the CPRA (Cal. Civ. Code § 1798.100 et seq.) | all of `data.personal`; any of `markets.us-ca`, `markets.us` |
| `na-ccpa-consumer-rights` | privacy | high | CCPA/CPRA — consumer rights to know, delete, correct, and to limit use of sensitive personal information | all of `data.personal`; any of `markets.us-ca`, `markets.us` |
| `na-ccpa-opt-out-signals` | privacy | critical | CCPA/CPRA — opt-out of sale and sharing, and opt-out preference signals | all of `data.personal`; any of `product.ad-tech`, `markets.us-ca` |
| `na-ccpa-service-provider-contracts` | governance | high | CCPA/CPRA — contracts with service providers, contractors and third parties | all of `data.personal`; any of `markets.us-ca`, `markets.us` |
| `na-state-privacy-patchwork` | privacy | high | US state comprehensive privacy laws (Virginia, Colorado, Connecticut, Utah, Texas, Oregon and others) | all of `data.personal`, `markets.us` |
| `na-state-health-data` | privacy | high | State consumer health data laws (for example Washington My Health My Data Act) | all of `markets.us`; any of `data.health`, `data.location` |
| `na-biometric-statutes` | privacy | critical | State biometric privacy statutes (for example the Illinois Biometric Information Privacy Act and the Texas biometric statute) | all of `markets.us`; any of `data.biometric`, `product.biometric-identification` |
| `na-coppa-children` | privacy | critical | Children's Online Privacy Protection Act and its implementing rule | all of `markets.us`; any of `data.children`, `users.minors` |
| `na-hipaa-security-rule` | security | critical | HIPAA Security Rule (45 CFR Part 164, Subpart C) — administrative, physical and technical safeguards | all of `markets.us`; any of `data.health`, `sector.health` |
| `na-hipaa-privacy-baa` | governance | critical | HIPAA Privacy Rule (45 CFR Part 164, Subpart E) and business associate agreements | all of `markets.us`; any of `data.health`, `sector.health` |
| `na-hipaa-breach-notification` | resilience | critical | HIPAA Breach Notification Rule (45 CFR Part 164, Subpart D) | all of `markets.us`; any of `data.health`, `sector.health` |
| `na-glba-safeguards` | security | critical | Gramm-Leach-Bliley Act — Safeguards Rule | all of `markets.us`; any of `sector.finance`, `data.financial`, `product.payments` |
| `na-sox-itgc` | governance | high | Sarbanes-Oxley Act Sections 302 and 404 — internal control over financial reporting and IT general controls | all of `org.us-public-company` |
| `na-sox-records-retention` | records | high | Sarbanes-Oxley Act — records retention and integrity | all of `org.us-public-company` |
| `na-state-breach-notification` | resilience | critical | State data breach notification statutes (all fifty states, plus territories) | all of `data.personal`, `markets.us` |
| `na-ftc-section5-ai-claims` | ai | critical | FTC Act Section 5 — unfair or deceptive acts or practices, as applied to AI and automated systems | all of `markets.us`; any of `product.ai-system`, `product.genai-feature` |
| `na-ftc-section5-data-claims` | privacy | high | FTC Act Section 5 — privacy and security representations | all of `markets.us` |
| `na-ada-title-iii-web` | accessibility | high | Americans with Disabilities Act, Titles II and III, as applied to web and mobile services | all of `markets.us`; any of `product.web-ui`, `product.mobile-app` |
| `na-section-508` | accessibility | high | Section 508 of the Rehabilitation Act and the Revised 508 Standards (36 CFR Part 1194) | all of `markets.us`; any of `org.sells-to-us-federal`, `users.public-sector` |
| `na-nyc-ll144-aedt` | ai | high | New York City Local Law 144 — automated employment decision tools | all of `markets.us`; any of `product.automated-employment-decisions` |
| `na-state-ai-discrimination` | ai | high | State legislation on algorithmic discrimination in consequential decisions (for example the Colorado AI Act) | all of `markets.us`; any of `product.ai-decisions-about-people`, `product.automated-employment-decisions`, `product.credit-scoring` |
| `na-marketing-communications` | consumer | medium | CAN-SPAM Act and the Telephone Consumer Protection Act | all of `markets.us`; any of `product.marketing-email`, `users.consumer` |
| `ca-pipeda-principles` | privacy | high | Canada — Personal Information Protection and Electronic Documents Act (PIPEDA), Schedule 1 fair information principles | all of `data.personal`, `markets.canada` |
| `ca-pipeda-breach` | resilience | high | Canada — PIPEDA breach of security safeguards: reporting, notification and record-keeping | all of `data.personal`, `markets.canada` |
| `ca-quebec-law25` | privacy | high | Quebec — Act to modernize legislative provisions as regards the protection of personal information (Law 25) | all of `data.personal`, `markets.canada` |
| `ca-accessibility` | accessibility | medium | Canada — Accessible Canada Act and provincial accessibility legislation (for example the Accessibility for Ontarians with Disabilities Act) | all of `markets.canada`; any of `product.web-ui`, `product.mobile-app` |

## uk-apac-latam

**United Kingdom, Asia-Pacific and Latin America** — `plugins/emberdoor-legal/packs/uk-apac-latam.json`

Scope: Data protection and adjacent regimes outside the EU and North America that most often reach a product with international users: UK GDPR with the Data Protection Act 2018 and PECR, Brazil's LGPD, India's Digital Personal Data Protection Act, Japan's APPI, Australia's Privacy Act with the Australian Privacy Principles, and China's PIPL read with the Cybersecurity and Data Security Laws.

Controls by severity: critical 2, high 21, medium 3, low 0. Themes: `accessibility`, `ai`, `governance`, `privacy`, `resilience`, `security`.

| Control | Theme | Severity | Instrument | Applies when |
|---|---|---|---|---|
| `uk-gdpr-core` | privacy | high | UK GDPR read with the Data Protection Act 2018 | all of `data.personal`, `markets.uk` |
| `uk-gdpr-reform` | privacy | medium | United Kingdom — data protection reform legislation amending the UK GDPR and DPA 2018 | all of `data.personal`, `markets.uk` |
| `uk-pecr-cookies` | privacy | high | United Kingdom — Privacy and Electronic Communications Regulations (PECR) | all of `markets.uk`; any of `product.web-ui`, `product.mobile-app`, `product.marketing-email` |
| `uk-international-transfers` | privacy | high | United Kingdom — restricted transfers, the International Data Transfer Agreement and the UK Addendum | all of `data.personal`, `markets.uk`; any of `transfers.outside-eea`, `transfers.to-us`, `deployment.multi-region` |
| `uk-public-sector-accessibility` | accessibility | high | United Kingdom — Public Sector Bodies (Websites and Mobile Applications) (No. 2) Accessibility Regulations 2018 | all of `markets.uk`; any of `org.public-body`, `users.public-sector` |
| `br-lgpd-legal-bases` | privacy | high | Brazil — Lei Geral de Proteção de Dados Pessoais (Lei 13.709/2018) | all of `data.personal`, `markets.brazil` |
| `br-lgpd-rights-and-dpo` | privacy | high | Brazil — LGPD data subject rights and the encarregado (data protection officer) | all of `data.personal`, `markets.brazil` |
| `br-lgpd-security-and-incidents` | resilience | high | Brazil — LGPD security measures, incident communication and ANPD supervision | all of `data.personal`, `markets.brazil` |
| `br-lgpd-transfers` | privacy | high | Brazil — LGPD international transfer of personal data | all of `data.personal`, `markets.brazil` |
| `in-dpdp-notice-consent` | privacy | high | India — Digital Personal Data Protection Act, 2023 and its implementing rules | all of `data.personal`, `markets.india` |
| `in-dpdp-fiduciary-duties` | privacy | high | India — DPDP Act obligations of a Data Fiduciary, including Significant Data Fiduciary duties | all of `data.personal`, `markets.india` |
| `in-dpdp-children` | privacy | high | India — DPDP Act processing of personal data of children | all of `markets.india`; any of `data.children`, `users.minors` |
| `in-dpdp-breach` | resilience | high | India — DPDP Act personal data breach intimation | all of `data.personal`, `markets.india` |
| `jp-appi-purpose-and-consent` | privacy | high | Japan — Act on the Protection of Personal Information (APPI) | all of `data.personal`, `markets.japan` |
| `jp-appi-third-party-and-transfers` | privacy | high | Japan — APPI provision to third parties and cross-border transfer | all of `data.personal`, `markets.japan` |
| `jp-appi-incident-report` | resilience | high | Japan — APPI reporting of leakage and notification to individuals | all of `data.personal`, `markets.japan` |
| `au-privacy-app-handling` | privacy | high | Australia — Privacy Act 1988 and the Australian Privacy Principles | all of `data.personal`, `markets.australia` |
| `au-privacy-cross-border` | privacy | high | Australia — Australian Privacy Principles, cross-border disclosure of personal information | all of `data.personal`, `markets.australia`; any of `deployment.multi-region`, `transfers.outside-eea`, `transfers.to-us` |
| `au-notifiable-breaches` | resilience | high | Australia — Notifiable Data Breaches scheme under the Privacy Act 1988 | all of `data.personal`, `markets.australia` |
| `au-privacy-reform-automated-decisions` | ai | medium | Australia — Privacy Act amendments concerning transparency of automated decisions | all of `markets.australia`; any of `product.ai-decisions-about-people`, `product.automated-employment-decisions`, `product.credit-scoring` |
| `au-disability-discrimination-web` | accessibility | medium | Australia — Disability Discrimination Act 1992 as applied to online services | all of `markets.australia`; any of `product.web-ui`, `product.mobile-app` |
| `cn-pipl-consent-and-basis` | privacy | critical | China — Personal Information Protection Law (PIPL) | all of `data.personal`, `markets.china` |
| `cn-pipl-cross-border` | privacy | critical | China — PIPL cross-border provision of personal information | all of `data.personal`, `markets.china` |
| `cn-pipl-impact-assessment` | privacy | high | China — PIPL personal information protection impact assessment | all of `data.personal`, `markets.china` |
| `cn-data-security-classification` | security | high | China — Data Security Law and Cybersecurity Law | all of `markets.china` |
| `apac-latam-unlisted-jurisdictions` | governance | high | Jurisdictions not covered by any loaded pack | any of `markets.other` |

