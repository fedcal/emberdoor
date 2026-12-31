---
title: emberdoor-games
description: "Controlli per un gioco Godot: un avvio giudicato da ciò che il motore scrive e non dal codice di uscita, e una fonte e una licenza per ogni risorsa."
sidebar:
  order: 15
last_reviewed: "2026-12-31"
---

`emberdoor-games` è **in incubazione** ed è spento di base. Non insegna a scrivere un gioco. Risponde a
tre domande: il progetto Godot 4 è partito davvero, è stato provato davvero, e ogni risorsa ha una
provenienza dichiarata.

:::caution
Il controllo di avvio è stato provato con i veri Godot 4.8, GUT 9.7.1 e gdUnit4 6.2.3 il 31 dicembre 2026,
**solo su Linux arm64** e su piccoli progetti inventati. Su macOS, su Windows e con altre versioni non è mai
stato provato. gdUnit4 conta come superata una prova che non verifica nulla, e la sua uscita non lo mostra.
Il controllo delle risorse legge solo file e non richiede il motore.
:::

Ogni controllo termina allo stesso modo: **0** ciò che è stato controllato è a posto, **1** ci sono
difetti, **2** qualcosa non si è potuto misurare. Con difetti e qualcosa di non misurato è **1**, e vengono
stampati entrambi gli elenchi. La skill è `emberdoor-games:verify-game`.

## Un avvio a cui si può credere

```bash
node <plugin>/scripts/run-game.mjs il-mio-gioco
```

Chiede al motore la versione, importa il progetto, lo avvia senza finestra per il numero di
fotogrammi scelto, poi esegue i test con GUT o gdUnit4 se l'addon è nel progetto. Un errore in uno
script dà 1 anche se il motore termina con codice 0. Danno 2, mai 0: motore assente, altra versione
maggiore, tempo massimo raggiunto, nessun test trovato o nessun riepilogo, e un avvio in cui manca il
segnale di fine. Se ci sono insieme un difetto e qualcosa di non misurato, il risultato è 1 e vengono
stampati entrambi gli elenchi.

Godot segnala una sola volta un file che non riesce a importare: la volta dopo non stampa nulla (visto con la 4.8 su
Linux, per un'immagine e un modello). Il controllo legge il segno che il motore lascia nel file `.import` e lo riporta ogni volta.

Le scelte stanno in `.emberdoor/config.json`:

```json
{ "games": {
    "engine": "/percorso/di/godot",
    "run": { "frames": 600, "fps": 60, "endMarker": "GAME REACHED END" }
} }
```

Il **segnale di fine** (`endMarker`) è una riga che il gioco scrive quando è arrivato al punto che
interessa. Non ha un valore predefinito, perché Godot non scrive una riga propria quando si ferma al
fotogramma richiesto (visto con la 4.8 su Linux).

La riga la aggiungi tu: Emberdoor non mette nessun file nel tuo gioco. Un buon punto è dopo che il primo livello è stato
caricato e ha girato per un po', nello script della scena che si avvia:

```gdscript
extends Node

func _ready() -> void:
	# your own lines, for example the ones that load the first level
	await get_tree().create_timer(5.0).timeout
	print("GAME REACHED END")
```

Con `fps` a 60, cinque secondi sono 300 fotogrammi, quindi 600 bastano. Se il gioco finisce prima della riga, il risultato è 2.

**Il primo avvio richiede una persona.** Aprire un progetto ne esegue il codice. Nel proprio
terminale:

```bash
node <plugin>/scripts/run-game.mjs il-mio-gioco --allow-this-project
```

La risposta è conservata nella cartella personale, per quel progetto e quel percorso del motore. È la
registrazione di una decisione, non un recinto di sicurezza. Il motore riceve una cartella personale temporanea e poche
variabili d'ambiente, quindi un gioco che salva nel modo consueto (`user://`) non tocca i tuoi salvataggi.

**Un gioco che scrive a un percorso completo li raggiunge lo stesso, e questo controllo non può impedirlo.** Confronta
nomi, dimensioni e orari dei file salvati di questo gioco prima e dopo, e segnala una differenza come difetto, a cose fatte.
Anche una cartella che si sincronizza con il cloud, un backup o un'altra copia del gioco possono causarla. Quando la cartella non
si può confrontare, la risposta è «non misurato» (uscita 2) con il motivo. Guarda nella cartella in cui Godot tiene i salvataggi di questo gioco e in nessun altro posto del computer. Se tieni ai
tuoi salvataggi, copiali prima. Tutto questo è stato misurato solo con Godot 4.8 su Linux.

L'importazione scrive file nel progetto (`.import` e `.uid`), e gdUnit4 lascia il suo rapporto in `reports/`. Il risultato nomina ogni file cambiato, creato o cancellato; sopra
i dieci dello stesso tipo dà il numero e il percorso di un elenco, fuori dal progetto, che li contiene tutti. I collegamenti sono seguiti, come fa Godot. Ciò che sta fuori dal progetto dietro un collegamento è
confrontato per dimensione e orario e non viene letto, tranne i file `.import` del motore. Oltre 20.000 cartelle i file non sono
misurati (uscita 2).

## Ogni risorsa ha diritto di esserci

```bash
node <plugin>/scripts/check-assets.mjs il-mio-gioco --credits CREDITS.md
```

Ogni immagine, suono, carattere, modello e video deve avere un autore, una licenza e, nel registro,
una fonte. Le dichiarazioni si leggono da `.emberdoor/registers/asset-rights.json` o `.csv` (il
registro dei diritti di `emberdoor-marketing`) e dai file [REUSE](https://reuse.software/spec-3.3/)
(`nome.ext.license`, `REUSE.toml`). Il controllo segnala anche una licenza rifiutata e un percorso
`res://` che non esiste o differisce nelle maiuscole, e risponde 2 per un tipo di file che non
conosce.

In una riga del registro, `licence.title` vale come licenza solo se è un identificativo SPDX, per
esempio `CC-BY-4.0`. Con un titolo diverso, l'identificativo deve stare in un file `.license`. Gli
identificativi sono confrontati con l'elenco SPDX distribuito con il plugin, quindi una parola come `unknown` o
`NOASSERTION` è un difetto; una data di scadenza non scritta `AAAA-MM-GG` risponde 2.

La pagina dei crediti si scrive solo quando la risposta è 0. Se una risorsa è stata fatta con l'IA è
`yes`, `no` o `not stated`, per chi compila il questionario di un negozio.

## Che cosa non fa

Non gioca un livello, non guarda immagini, non dice nulla su divertimento, equilibrio o
accessibilità, non installa motori né addon e non pubblica nulla. Un risultato pulito non significa
che il gioco sia corretto né che la licenza dichiarata sia vera. Non è una consulenza legale.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-games@emberdoor
/plugin enable emberdoor-games@emberdoor
```
<!-- gen:enable:end -->

## Agenti

<!-- gen:agents:start -->
Questo plugin non ha agenti.
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `verify-game` | `/emberdoor-games:verify-game [Godot project folder]` | `/emberdoor-games:verify-game ./my-game` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `verify-game` | Check a Godot 4 game before saying it works or releasing it. One check starts it without a window and reads the log instead of the exit code, so that a script error, a lost resource, an empty test run, an early end or a hang is not reported as success. The other asks that every image, sound, font and model has an author, a source and a licence, finds res:// paths that are missing or differ in capital letters, and writes the credits page. Godot only; not for Unity, Unreal or web games, and it does not judge whether a game is good. | Godot project folder -> run result and asset result (0/1/2), credits page |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `verify-game` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->
