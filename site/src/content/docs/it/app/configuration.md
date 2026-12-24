---
title: "Descrivere il progetto in Configurazione"
description: "Impostare tenant, ambienti, approvatori e strumenti, e indicare dove è custodita ogni credenziale."
sidebar:
  order: 6
last_reviewed: "2026-12-24"
---

Usa la pagina **Configurazione** per annotare come è organizzato il progetto. Serve un progetto aperto.

L'app la conserva sul tuo computer, fuori dalla cartella del progetto. È legata al percorso della cartella: se sposti la cartella, l'app mostra una configurazione vuota per il nuovo percorso. Salvando non viene contattato nessuno, e nessuna piattaforma la legge.

## Compilare e salvare

1. Sotto **Tenant** scrivi un **Nome**, per esempio il cliente o il prodotto, e un **Identificativo** con lettere minuscole, cifre e trattini.
2. Sotto **Ambienti** tieni, rinomina, aggiungi o togli gli ambienti. Il loro ordine è quello che una versione attraversa.
3. Per ogni ambiente scegli se prima approva una persona.
4. Sotto **Approvatori** aggiungi ogni persona, con nome e indirizzo email o nome di account.
5. Sotto **Strumenti** compila solo ciò che usi.
6. Premi **Salva**.

L'app risponde **Salvato.** Una configurazione nuova parte con tre ambienti, chiamati `development`, `acceptance` e `production`. L'ultimo richiede approvazione.

Un ambiente che richiede un'approvazione e ha un indirizzo vuole almeno un approvatore.

Se qualcosa è sbagliato, l'app non salva nulla ed elenca ogni problema. Premi un problema per andare al suo campo.

## Indicare dove è custodita una credenziale

Non c'è un campo per password o token. Annoti il luogo e il nome.

1. In **dove è custodita** scegli un luogo: l'archivio delle credenziali del sistema, una variabile d'ambiente, 1Password, HashiCorp Vault, AWS Secrets Manager, Azure Key Vault o Google Cloud Secret Manager.
2. In **il suo nome lì** scrivi il nome nella forma mostrata sotto il campo.

L'app non apre nessuno di questi luoghi. Ogni campo rifiuta un testo che assomiglia a un segreto. È un aiuto, non una garanzia: non scriverne.

## Teams

I campi di Microsoft Teams vengono solo conservati per dopo. Foundry non ha un'integrazione con Teams.

## Vedere che cosa fa rispettare ogni piattaforma

Sotto il modulo, **Che cosa fa rispettare ogni piattaforma** elenca le protezioni che esistono solo in alcuni piani di GitHub, GitLab e Azure DevOps. Ogni voce apre la pagina del fornitore. I piani cambiano, quindi fa fede quella pagina.
