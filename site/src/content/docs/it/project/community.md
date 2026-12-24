---
title: Comunità e supporto
description: Dove fare ogni tipo di domanda, che cosa includere in una segnalazione, la politica di supporto, come diventare tester e che cosa non verrà accettato.
sidebar:
  order: 6
last_reviewed: "2026-12-24"
---

Emberdoor è un progetto open source personale. Non esistono contratti di supporto né reperibilità. Risponde un solo maintainer, quindi ogni canale qui sotto è best effort, salvo dove questa pagina dice altro.

## Dove chiedere

| Vuoi | Vai a |
|---|---|
| Chiedere come usare Emberdoor, o lanciare un'idea | [GitHub Discussions](https://github.com/fedcal/emberdoor/discussions) |
| Segnalare un comportamento diverso dalla documentazione | [Apri un bug](https://github.com/fedcal/emberdoor/issues/new?template=bug.yml) |
| Segnalare una pagina sbagliata o mancante | [Documentation is wrong](https://github.com/fedcal/emberdoor/issues/new?template=docs-wrong.yml) o [Documentation is missing](https://github.com/fedcal/emberdoor/issues/new?template=docs-missing.yml) |
| Proporre un nuovo agente o una nuova skill | Il modulo New agent or skill nel [selettore delle issue](https://github.com/fedcal/emberdoor/issues/new/choose) |
| Segnalare una vulnerabilità | [Sicurezza](/it/project/security/). Mai in una issue pubblica. |
| Segnalare un problema di Codice di condotta | [`CODE_OF_CONDUCT.md`](https://github.com/fedcal/emberdoor/blob/main/CODE_OF_CONDUCT.md): scrivi tramite il contatto su [federicocalo.dev](https://federicocalo.dev/it/), non in pubblico |

Cerca prima nella documentazione, in particolare [Risolvere un errore di Emberdoor](/it/how-to/troubleshooting/) e [Limiti](/it/start/limits/).

## Che cosa includere

Esegui `emberdoor doctor` e incolla l'output completo. Non esiste un comando `emberdoor` nudo. In una sessione di Claude Code chiedi a Claude di eseguire `emberdoor.mjs doctor`: la directory `bin/` del plugin è nel `PATH` del solo strumento Bash di Claude. In un checkout di questo repository esegui `node plugins/emberdoor-core/bin/emberdoor.mjs doctor`. Aggiungi:

- l'output di `node --version` e `claude --version`;
- il tuo sistema operativo;
- il comando o il prompt esatto, e l'output o il messaggio esatto;
- la versione del plugin Emberdoor.

Oscura segreti, nomi di repository privati e percorsi privati prima di incollare.

## Politica di supporto

- Le correzioni di sicurezza arrivano solo nell'ultimo rilascio. Una segnalazione di sicurezza riceve una prima risposta entro 7 giorni.
- Tutto il resto è best effort, senza alcun impegno sui tempi di risposta.

La fonte è [`SECURITY.md`](https://github.com/fedcal/emberdoor/blob/main/SECURITY.md) e [`SUPPORT.md`](https://github.com/fedcal/emberdoor/blob/main/SUPPORT.md).

## Diventare tester

Emberdoor non ha ancora utenti esterni documentati, e i tester sono il modo più rapido per cambiare le cose. Installa Emberdoor sul tuo repository, poi apri il modulo Tester feedback nel [selettore delle issue](https://github.com/fedcal/emberdoor/issues/new?template=tester-feedback.yml). Chiede sistema operativo, versioni, minuti al primo gate scattato, che cosa hai provato, l'output di `emberdoor gates report` e che cosa ti ha bloccato.

Il modulo è pubblico e legato al tuo handle GitHub. Non incollare segreti, codice privato o nomi di repository. Emberdoor non ha telemetria, quindi nulla viene inviato se non lo incolli tu. Il [kit per tester](https://github.com/fedcal/emberdoor/blob/main/docs/validation/tester-kit.md) elenca le domande del giorno 0 e del giorno 14.

## Chi contribuisce

Segnalazioni e traduzioni contano quanto il codice. La pagina [Collaboratori](/it/project/contributors/) elenca chi ha contribuito e mostra come iniziare.

## Che cosa non verrà accettato

- Contenuti importati o copiati da altri progetti, in qualsiasi forma.
- Dipendenze a runtime nel kernel.
- Numeri di versione, prezzi, SHA di action o citazioni legali che l'autore non ha verificato.
- Codice di exploit funzionante. Gli asset di sicurezza sono difensivi.
- Un nuovo agente o una nuova skill che sembra potersi applicare a qualsiasi progetto senza modifiche.
- Una modifica a uno schema di contratto pubblicato. Aggiungi `vN+1`.

L'elenco completo, con le ragioni, è in [Contribuire](/it/project/contributing/). La condotta segue [`CODE_OF_CONDUCT.md`](https://github.com/fedcal/emberdoor/blob/main/CODE_OF_CONDUCT.md): critica il lavoro, mostra le prove e accetta una decisione una volta presa.
