---
title: foundry-security
description: "Sicurezza operativa difensiva: ogni allarme arriva a un esito e ogni escalation è completa."
sidebar:
  order: 11
last_reviewed: "2026-12-24"
---

`foundry-security` è `incubating` e spento di default. La sua prima parte è la coda degli allarmi. Non contiene
strumenti né skill offensive.

```text
/plugin install foundry-security@foundry
/plugin enable foundry-security@foundry
```

## Smistare gli allarmi

Esegui `/foundry-security:triage-alerts` con gli allarmi che hai salvato o incollato. Ogni allarme finisce come
`true-positive`, `benign-true-positive`, `false-positive`, `duplicate` o `escalated`, con una riga che dice cosa è
stato guardato.

Prima scegli per quante ore un allarme può restare aperto e scrivilo nella chiave
`security.alertQueue.maxOpenAgeHours` della configurazione del progetto. Non esiste un valore predefinito. Poi:

```bash
foundry register check alert-queue
```

| Rilievo | Significato |
|---|---|
| `open-too-long` | nessun esito entro il tuo limite |
| `disposed-without-evidence` | chiuso senza nulla che dica perché |
| `rule-needs-tuning` | la stessa regola è stata un falso positivo tre volte senza una modifica registrata |
| `escalation-incomplete` | manca chi lo ha in carico, cosa è coinvolto, cosa è stato raccolto o cosa non è stato fatto |
| `escalation-unanswered` | inoltrato da più di 24 ore, senza scheda di incidente e non chiuso |

Il controllo esce con 0 se è pulito, 1 con rilievi e 2 quando non può misurare.

## Mai

Non afferma mai che un sistema è sicuro, sorvegliato o non compromesso. Un controllo pulito non dice che un esito è
corretto né che ogni allarme è arrivato in coda.

Non ci sono ancora: il piano del programma di sicurezza, il controllo della postura cloud, le schede di caccia e
delle esercitazioni, il ciclo purple e l'inventario crittografico.
