---
title: Catalogo degli standard
description: Ogni standard, modello e legge che Emberdoor conosce, per ambito. Per ognuno, l’edizione, chi può certificare e che cosa fa Emberdoor.
sidebar:
  order: 10
last_reviewed: "2026-12-31"
---

Questa pagina elenca i 165 documenti che `emberdoor-standards` conosce. Serve a vedere tre cose prima di cominciare: che tipo
di documento è uno standard, se qualcuno può certificarti e se Emberdoor controlla qualcosa.

**Emberdoor non certifica, non attesta e non dichiara che sei conforme.** Prepara le prove. "In elenco, nessun controllo"
significa che qui nulla guarda quello standard.

## Leggi l’elenco nel tuo progetto

```bash
node <emberdoor-standards>/scripts/standards-list.mjs                      # tutti
node <emberdoor-standards>/scripts/standards-list.mjs --domain data        # un ambito
node <emberdoor-standards>/scripts/standards-list.mjs --adopted --root .   # quelli adottati dal tuo progetto
node <emberdoor-standards>/scripts/catalogue-lint.mjs                      # ogni riga è completa?
```

`<emberdoor-standards>` è la cartella del plugin. `--adopted` legge i fatti `adopts.*` in
`.emberdoor/compliance/profile.json`.

## Da dove vengono i valori

Ogni valore ha una fonte e il giorno in cui è stato letto, in `data/standards-catalogue.json`. Quando una pagina non si è
potuta leggere, o non lo diceva, il valore è "non noto" e la riga conserva la domanda. Nessuna riga ripete il testo di uno
standard: il limite e i suoi motivi sono nella decisione
[Repeat almost no text of a standard](https://github.com/fedcal/emberdoor/blob/main/docs/adr/XXXX-limit-the-text-of-standards.md).

Contiene informazioni di ISO Open Data, disponibili con la licenza
[ODC Attribution License](https://opendatacommons.org/licenses/by/1-0/). Le righe ISO restano sotto quella licenza e non sono
coperte dalla Apache License 2.0.

"Nessuno" nella colonna sulla conformità significa che il documento guida o elenca, e non c’è nulla da certificare.

## Ingegneria del software

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `iso-12207` | ISO/IEC/IEEE 12207 | 2026 | requisiti | non noto | pacchetto `std-iso12207` |
| `iso-15288` | ISO/IEC/IEEE 15288 | 2023 | requisiti | non noto | pacchetto `std-iso15288` |
| `iso-29119-1` | ISO/IEC/IEEE 29119-1 | 2022 | linee guida | nessuno | in elenco, nessun controllo |
| `iso-29119-2` | ISO/IEC/IEEE 29119-2 | 2021 | requisiti | non noto | pacchetto `std-iso29119` |
| `iso-29119-3` | ISO/IEC/IEEE 29119-3 | 2021 | requisiti | non noto | pacchetto `std-iso29119` |
| `iso-29119-4` | ISO/IEC/IEEE 29119-4 | 2021 | requisiti | non noto | pacchetto `std-iso29119` |
| `iso-29148` | ISO/IEC/IEEE 29148 | 2018 | requisiti | non noto | in elenco, nessun controllo |
| `iso-42010` | ISO/IEC/IEEE 42010 | 2022 | requisiti | non noto | in elenco, nessun controllo |
| `iso-25010` | ISO/IEC 25010 | 2023 | linee guida | nessuno | pacchetto `std-iso25010` |
| `iso-5230` | ISO/IEC 5230 | 2020 | requisiti | tu, con una tua dichiarazione | in elenco, nessun controllo |
| `iso-18974` | ISO/IEC 18974 | 2023 | requisiti | tu, con una tua dichiarazione | in elenco, nessun controllo |
| `iso-5962` | ISO/IEC 5962 | 2026 | requisiti | non noto | in elenco, nessun controllo |
| `iso-8601-1` | ISO 8601-1 | 2019 | requisiti | non noto | in elenco, nessun controllo |
| `iso-8601-2` | ISO 8601-2 | 2019 | requisiti | non noto | in elenco, nessun controllo |
| `iec-82304-1` | IEC 82304-1 | 2016 | requisiti | non noto | in elenco, nessun controllo |
| `iec-62304` | IEC 62304 | 2006 | requisiti | non noto | in elenco, nessun controllo |
| `nist-ssdf` | NIST SP 800-218 | 1.1 | modello | non noto | pacchetto `std-secdev` |
| `owasp-samm` | OWASP SAMM | 2.2.0 | modello | non noto | pacchetto `std-secdev` |
| `owasp-asvs` | OWASP ASVS | 5.0.0 | requisiti | nessuno | pacchetto `std-secdev` |
| `owasp-top10` | OWASP Top 10 | 2025 | linee guida | nessuno | in elenco, nessun controllo |
| `slsa` | SLSA | v1.2 | requisiti | non noto | in elenco, nessun controllo |
| `cyclonedx` | CycloneDX | 1.7 | requisiti | nessuno | in elenco, nessun controllo |

## Sicurezza delle informazioni e privacy

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `iso-27001` | ISO/IEC 27001 | 2022 | sistema di gestione | ente accreditato | pacchetto `std-iso27001` |
| `iso-27002` | ISO/IEC 27002 | 2022 | linee guida | nessuno | pacchetto `std-iso27002` |
| `iso-27005` | ISO/IEC 27005 | 2022 | linee guida | nessuno | pacchetto `std-iso27005` |
| `iso-27017` | ISO/IEC 27017 | 2026 | linee guida | nessuno | pacchetto `std-iso27017` |
| `iso-27018` | ISO/IEC 27018 | 2025 | linee guida | nessuno | pacchetto `std-iso27018` |
| `iso-27701` | ISO/IEC 27701 | 2025 | sistema di gestione | ente accreditato | pacchetto `std-iso27701` |
| `iso-29100` | ISO/IEC 29100 | 2024 | linee guida | nessuno | in elenco, nessun controllo |
| `iso-27036-1` | ISO/IEC 27036-1 | 2021 | linee guida | nessuno | in elenco, nessun controllo |
| `iso-27036-2` | ISO/IEC 27036-2 | 2022 | requisiti | non noto | in elenco, nessun controllo |
| `iso-27036-3` | ISO/IEC 27036-3 | 2023 | linee guida | nessuno | in elenco, nessun controllo |
| `iso-27036-4` | ISO/IEC 27036-4 | 2016 | linee guida | nessuno | in elenco, nessun controllo |
| `iso-27006-1` | ISO/IEC 27006-1 | 2024 | requisiti | non noto | in elenco, nessun controllo |
| `nist-csf` | NIST CSF | 2.0 | modello | non noto | pacchetto `std-nistcsf` |
| `nist-800-53` | NIST SP 800-53 | Rev. 5 | requisiti | non noto | in elenco, nessun controllo |
| `cis-controls` | CIS Controls | 8.1 | modello | non noto | pacchetto `std-secdev` |
| `eu-gdpr` | Regulation (EU) 2016/679 | as corrected on 23 May 2018 | legge | non noto | rimando ai pacchetti legali |
| `eu-nis2` | Directive (EU) 2022/2555 | OJ L 333, 27 December 2022 | legge | non noto | rimando ai pacchetti legali |
| `us-cmmc` | 32 CFR part 170 | text shown on 31 December 2026 | legge | non noto | in elenco, nessun pacchetto legale |

## Schemi di attestazione

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `aicpa-soc2` | SOC 2 | 2017 (points of focus 2022) | requisiti | professionista (una relazione, non un certificato) | pacchetto `std-soc2` |
| `aicpa-soc1` | SOC 1 | non nota | requisiti | professionista (una relazione, non un certificato) | in elenco, nessun controllo |
| `pci-dss` | PCI DSS | 4.0.1 | requisiti | valutatore | pacchetto `std-pcidss` |
| `csa-ccm` | CSA CCM | 4.1 | modello | valutatore | in elenco, nessun controllo |

## Cloud e server

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `cis-benchmarks` | CIS Benchmarks | non nota | linee guida | non noto | in elenco, nessun controllo |
| `disa-stigs` | DISA STIGs | non nota | linee guida | non noto | in elenco, nessun controllo |

Vale anche qui: `iso-27017`, `nist-800-53`, `csa-ccm`.

## Sicurezza offensiva e difensiva

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `iso-27035-1` | ISO/IEC 27035-1 | 2023 | linee guida | nessuno | pacchetto `std-iso27035` |
| `iso-27035-2` | ISO/IEC 27035-2 | 2023 | linee guida | nessuno | pacchetto `std-iso27035` |
| `iso-27035-3` | ISO/IEC 27035-3 | 2020 | linee guida | nessuno | in elenco, nessun controllo |
| `iso-29147` | ISO/IEC 29147 | 2018 | requisiti | non noto | in elenco, nessun controllo |
| `iso-30111` | ISO/IEC 30111 | 2019 | requisiti | non noto | in elenco, nessun controllo |
| `iso-27037` | ISO/IEC 27037 | 2012 | linee guida | nessuno | in elenco, nessun controllo |
| `rfc-3227` | RFC 3227 | February 2002 | linee guida | nessuno | in elenco, nessun controllo |
| `nist-800-61` | NIST SP 800-61 | Rev. 3 | linee guida | non noto | in elenco, nessun controllo |
| `nist-800-115` | NIST SP 800-115 | September 2008 | linee guida | non noto | in elenco, nessun controllo |
| `ptes` | PTES | non nota | modello | non noto | in elenco, nessun controllo |
| `crest` | CREST | non nota | modello | valutatore | in elenco, nessun controllo |
| `mitre-attack` | MITRE ATT&CK | 20.2 | modello | nessuno | in elenco, nessun controllo |
| `sigma` | Sigma | 2.1.0 | requisiti | nessuno | in elenco, nessun controllo |

## Continuità e rischio

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `iso-22301` | ISO 22301 | 2019 | sistema di gestione | ente accreditato | pacchetto `std-iso22301` |
| `iso-31000` | ISO 31000 | 2018 | linee guida | nessuno | pacchetto `std-iso31000` |
| `iso-27031` | ISO/IEC 27031 | 2025 | linee guida | nessuno | in elenco, nessun controllo |
| `iso-22316` | ISO 22316 | 2017 | linee guida | nessuno | in elenco, nessun controllo |
| `iso-14971` | ISO 14971 | 2019 | requisiti | non noto | in elenco, nessun controllo |
| `iec-31010` | IEC 31010 | 2019 | linee guida | non noto | in elenco, nessun controllo |
| `nist-800-34` | NIST SP 800-34 | Rev. 1 | linee guida | non noto | in elenco, nessun controllo |
| `coso-erm` | COSO ERM | 2017 | modello | non noto | in elenco, nessun controllo |

Vale anche qui: `eu-dora`.

## Gestione dei servizi IT

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `iso-20000-1` | ISO/IEC 20000-1 | 2018 | sistema di gestione | ente accreditato | pacchetto `std-iso20000-1` |
| `iso-38500` | ISO/IEC 38500 | 2024 | linee guida | nessuno | in elenco, nessun controllo |
| `itil` | ITIL | Version 5 | modello | non noto | in elenco, nessun controllo |
| `cobit` | COBIT | 7 | modello | valutatore | in elenco, nessun controllo |

## Qualità e audit

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `iso-9001` | ISO 9001 | 2026 | sistema di gestione | ente accreditato | pacchetto `std-iso9001` |
| `iso-9000` | ISO 9000 | 2026 | linee guida | nessuno | in elenco, nessun controllo |
| `iso-19011` | ISO 19011 | 2026 | linee guida | nessuno | in elenco, nessun controllo |
| `iso-33001` | ISO/IEC 33001 | 2015 | linee guida | nessuno | in elenco, nessun controllo |
| `iso-33002` | ISO/IEC 33002 | 2015 | requisiti | valutatore | in elenco, nessun controllo |
| `iso-17021-1` | ISO/IEC 17021-1 | 2015 | requisiti | non noto | in elenco, nessun controllo |
| `iso-13485` | ISO 13485 | 2016 | sistema di gestione | ente accreditato | in elenco, nessun controllo |
| `us-qmsr` | 21 CFR part 820 | text shown on 31 December 2026 | legge | non noto | in elenco, nessun pacchetto legale |

## Intelligenza artificiale

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `iso-42001` | ISO/IEC 42001 | 2023 | sistema di gestione | ente accreditato | pacchetto `std-ai` |
| `iso-42005` | ISO/IEC 42005 | 2025 | linee guida | nessuno | pacchetto `std-ai` |
| `iso-23894` | ISO/IEC 23894 | 2023 | linee guida | nessuno | pacchetto `std-ai` |
| `iso-22989` | ISO/IEC 22989 | 2022 | linee guida | nessuno | pacchetto `std-ai` |
| `iso-5338` | ISO/IEC 5338 | 2023 | requisiti | non noto | in elenco, nessun controllo |
| `iso-42006` | ISO/IEC 42006 | 2025 | requisiti | non noto | in elenco, nessun controllo |
| `nist-ai-rmf` | NIST AI RMF | 1.0 | modello | non noto | in elenco, nessun controllo |
| `nist-ai-600-1` | NIST AI 600-1 | 2024 | modello | non noto | in elenco, nessun controllo |
| `owasp-llm-top10` | OWASP Top 10 for LLM Applications | 2026 | linee guida | nessuno | in elenco, nessun controllo |
| `eu-ai-act` | Regulation (EU) 2024/1689 | consolidated version of 27 July 2026 | legge | non noto | rimando ai pacchetti legali |

Vale anche qui: `iso-5259-1`, `iso-5259-2`, `iso-5259-3`, `iso-5259-4`.

## Dati

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `iso-25012` | ISO/IEC 25012 | 2008 | linee guida | nessuno | pacchetto `std-iso25012` |
| `iso-8000-1` | ISO 8000-1 | 2022 | linee guida | nessuno | in elenco, nessun controllo |
| `iso-5259-1` | ISO/IEC 5259-1 | 2024 | linee guida | nessuno | in elenco, nessun controllo |
| `iso-5259-2` | ISO/IEC 5259-2 | 2024 | requisiti | non noto | in elenco, nessun controllo |
| `iso-5259-3` | ISO/IEC 5259-3 | 2024 | requisiti | non noto | in elenco, nessun controllo |
| `iso-5259-4` | ISO/IEC 5259-4 | 2024 | requisiti | non noto | in elenco, nessun controllo |
| `iso-38505-1` | ISO/IEC 38505-1 | 2026 | linee guida | nessuno | in elenco, nessun controllo |
| `dama-dmbok` | DAMA-DMBOK | non nota | modello | non noto | in elenco, nessun controllo |
| `eu-data-act` | Regulation (EU) 2023/2854 | OJ L, 22 December 2023 | legge | non noto | in elenco, nessun pacchetto legale |

## Accessibilità

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `iso-40500` | ISO/IEC 40500 | 2025 | requisiti | tu, con una tua dichiarazione | in elenco, nessun controllo |
| `iso-9241-210` | ISO 9241-210 | 2019 | requisiti | non noto | in elenco, nessun controllo |
| `w3c-wcag` | WCAG | 2.2 | requisiti | tu, con una tua dichiarazione | in elenco, nessun controllo |
| `en-301549` | EN 301 549 | V4.1.1 | requisiti | non noto | in elenco, nessun controllo |
| `eu-eaa` | Directive (EU) 2019/882 | OJ L 151, 7 June 2019 | legge | non noto | rimando ai pacchetti legali |

## App mobili e store

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `owasp-masvs` | OWASP MASVS | 2.1.0 | requisiti | nessuno | in elenco, nessun controllo |
| `owasp-mastg` | OWASP MASTG | 2.0.0 | linee guida | nessuno | in elenco, nessun controllo |
| `en-303645` | ETSI EN 303 645 | V3.1.3 | requisiti | non noto | in elenco, nessun controllo |

## Contabilità, fisco e finanza

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `iso-4217` | ISO 4217 | 2015 | requisiti | non noto | in elenco, nessun controllo |
| `iso-20022-1` | ISO 20022-1 | 2026 | requisiti | non noto | in elenco, nessun controllo |
| `coso-ic` | COSO Internal Control | 2013 | modello | non noto | in elenco, nessun controllo |
| `ifrs-accounting` | IFRS Accounting Standards | Year 2026 | requisiti | non noto | in elenco, nessun controllo |
| `it-oic` | OIC | non nota | requisiti | non noto | in elenco, nessun controllo |
| `uk-frs102` | FRS 102 | September 2024 | requisiti | non noto | in elenco, nessun controllo |
| `us-asc606` | ASC 606 | non nota | requisiti | non noto | in elenco, nessun controllo |
| `iaasb-isa` | ISA | non nota | requisiti | nessuno | in elenco, nessun controllo |
| `en-16931` | EN 16931-1 | 2026 | requisiti | nessuno | in elenco, nessun controllo |
| `eu-vat` | Directive 2006/112/EC | as adopted on 28 November 2006, amendments not read | legge | non noto | in elenco, nessun pacchetto legale |
| `us-sox-404` | 15 U.S.C. 7262 (Sarbanes-Oxley Act, section 404) | text shown on 31 December 2026 | legge | non noto | rimando ai pacchetti legali |

Vale anche qui: `aicpa-soc1`.

## Vendite

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `iso-10001` | ISO 10001 | 2018 | linee guida | nessuno | in elenco, nessun controllo |
| `iso-10004` | ISO 10004 | 2018 | linee guida | nessuno | in elenco, nessun controllo |
| `eu-crd` | Directive 2011/83/EU | as adopted on 25 October 2011, amendments not read | legge | non noto | in elenco, nessun pacchetto legale |
| `eu-ucpd` | Directive 2005/29/EC | as adopted on 11 May 2005, amendments not read | legge | non noto | in elenco, nessun pacchetto legale |

## Marketing e social

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `iso-20252` | ISO 20252 | 2026 | requisiti | non noto | in elenco, nessun controllo |
| `icc-code` | ICC Advertising and Marketing Communications Code | 2024 | modello | non noto | in elenco, nessun controllo |
| `eu-eprivacy` | Directive 2002/58/EC | consolidated version of 19 December 2009 | legge | non noto | rimando ai pacchetti legali |

Vale anche qui: `eu-ucpd`.

## Assistenza clienti

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `iso-10002` | ISO 10002 | 2018 | linee guida | nessuno | in elenco, nessun controllo |
| `iso-10003` | ISO 10003 | 2018 | linee guida | nessuno | in elenco, nessun controllo |
| `iso-18295-1` | ISO 18295-1 | 2017 | requisiti | non noto | in elenco, nessun controllo |
| `iso-18295-2` | ISO 18295-2 | 2017 | requisiti | non noto | in elenco, nessun controllo |

Vale anche qui: `iso-10004`, `eu-crd`.

## Persone

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `iso-30414` | ISO 30414 | 2025 | requisiti | non noto | in elenco, nessun controllo |
| `iso-45001` | ISO 45001 | 2018 | sistema di gestione | ente accreditato | pacchetto `std-iso45001` |
| `iso-45003` | ISO 45003 | 2021 | linee guida | nessuno | in elenco, nessun controllo |
| `iso-30415` | ISO 30415 | 2021 | linee guida | nessuno | in elenco, nessun controllo |
| `iso-10015` | ISO 10015 | 2019 | linee guida | nessuno | in elenco, nessun controllo |
| `iso-10018` | ISO 10018 | 2020 | linee guida | nessuno | in elenco, nessun controllo |
| `eu-pay-transparency` | Directive (EU) 2023/970 | as adopted on 10 May 2023 | legge | non noto | in elenco, nessun pacchetto legale |

## Acquisti e fornitori

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `iso-20400` | ISO 20400 | 2017 | linee guida | nessuno | in elenco, nessun controllo |
| `iso-28000` | ISO 28000 | 2022 | sistema di gestione | ente accreditato | in elenco, nessun controllo |
| `iso-44001` | ISO 44001 | 2017 | sistema di gestione | ente accreditato | in elenco, nessun controllo |
| `eu-dora` | Regulation (EU) 2022/2554 | OJ L 333, 27 December 2022 | legge | non noto | rimando ai pacchetti legali |

Vale anche qui: `iso-27036-1`, `iso-27036-2`, `iso-27036-3`, `iso-27036-4`.

## Legale e conformità

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `iso-37301` | ISO 37301 | 2021 | sistema di gestione | ente accreditato | pacchetto `std-iso37301` |
| `iso-37002` | ISO 37002 | 2021 | linee guida | nessuno | in elenco, nessun controllo |
| `iso-15489-1` | ISO 15489-1 | 2016 | linee guida | nessuno | in elenco, nessun controllo |
| `eu-whistleblowing` | Directive (EU) 2019/1937 | as adopted on 23 October 2019, amendments not read | legge | non noto | in elenco, nessun pacchetto legale |

## Anticorruzione e integrità

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `iso-37001` | ISO 37001 | 2025 | sistema di gestione | ente accreditato | pacchetto `std-iso37001` |
| `iso-37000` | ISO 37000 | 2021 | linee guida | nessuno | in elenco, nessun controllo |

Vale anche qui: `iso-37002`.

## Prodotto

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `iso-56001` | ISO 56001 | 2024 | sistema di gestione | ente accreditato | in elenco, nessun controllo |
| `iso-56002` | ISO 56002 | 2019 | linee guida | nessuno | in elenco, nessun controllo |
| `eu-cra` | Regulation (EU) 2024/2847 | as amended by Regulation (EU) 2025/327 | legge | non noto | rimando ai pacchetti legali |

Vale anche qui: `iso-29148`, `iso-25010`, `iso-9241-210`.

## Strategia e governo

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `okr` | OKR guidance | 2016 | linee guida | nessuno | in elenco, nessun controllo |

Vale anche qui: `iso-31000`, `iso-38500`, `iso-37000`, `coso-erm`.

## Operatività e progetti

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `iso-21502` | ISO 21502 | 2020 | linee guida | nessuno | in elenco, nessun controllo |
| `iso-21500` | ISO 21500 | 2021 | linee guida | nessuno | in elenco, nessun controllo |
| `iso-30401` | ISO 30401 | 2018 | sistema di gestione | non noto | in elenco, nessun controllo |
| `iso-41001` | ISO 41001 | 2018 | sistema di gestione | ente accreditato | in elenco, nessun controllo |
| `iso-55001` | ISO 55001 | 2024 | sistema di gestione | ente accreditato | in elenco, nessun controllo |

Vale anche qui: `iso-9001`, `iso-15489-1`.

## Ambiente, sicurezza sul lavoro ed energia

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `iso-14001` | ISO 14001 | 2026 | sistema di gestione | ente accreditato | pacchetto `std-iso14001` |
| `iso-50001` | ISO 50001 | 2018 | sistema di gestione | ente accreditato | pacchetto `std-iso50001` |
| `iso-14064-1` | ISO 14064-1 | 2018 | requisiti | non noto | in elenco, nessun controllo |
| `iso-26000` | ISO 26000 | 2010 | linee guida | nessuno | in elenco, nessun controllo |
| `ghg-protocol` | GHG Protocol | non nota | requisiti | non noto | in elenco, nessun controllo |
| `gri` | GRI Standards | non nota | requisiti | non noto | in elenco, nessun controllo |
| `ifrs-s1` | IFRS S1 | in force from 1 January 2024 | requisiti | non noto | in elenco, nessun controllo |
| `ifrs-s2` | IFRS S2 | non nota | requisiti | non noto | in elenco, nessun controllo |
| `eu-csrd` | Directive (EU) 2022/2464 | as adopted on 14 December 2022, amendments not read | legge | non noto | in elenco, nessun pacchetto legale |
| `eu-esrs` | Delegated Regulation (EU) 2023/2772 | as adopted on 31 July 2023, amendments not read | legge | non noto | in elenco, nessun pacchetto legale |

Vale anche qui: `iso-45001`.

## Norme dell’Unione europea

| Id | Documento | Edizione | Tipo | Chi può dire che sei conforme | Che cosa fa Emberdoor |
|---|---|---|---|---|---|
| `eu-mdr` | Regulation (EU) 2017/745 | as adopted on 5 April 2017, amendments not read | legge | non noto | in elenco, nessun pacchetto legale |

Vale anche qui: `eu-gdpr`, `eu-ai-act`, `eu-data-act`, `eu-eaa`, `eu-dora`, `eu-nis2`, `eu-cra`.
