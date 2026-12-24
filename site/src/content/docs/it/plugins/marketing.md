---
title: foundry-marketing
description: "Controlli su ciò che esce da un progetto per essere guardato: il pacchetto di un post, una serie di immagini, un video finito. Non pubblica e non genera nulla."
sidebar:
  order: 14
last_reviewed: "2026-12-24"
---

`foundry-marketing` è **in incubazione** e spento di default. Controlla i file che escono da un
progetto per essere guardati. Non pubblica, non programma e non invia nulla, e non contiene alcun
generatore di immagini, video o voce.

Ogni controllo finisce allo stesso modo: **0** i controlli eseguiti sono passati, **1** ci sono
difetti, **2** qualcosa non si è potuto misurare. Ogni esecuzione stampa che cosa non copre. Un
esito pulito non significa che un contenuto sia lecito, vero o buono. Questa non è una consulenza
legale o professionale. I messaggi dei controlli sono in inglese.

## Un post che una persona può pubblicare

Skill `prepare-post`. Un post è una cartella con `post.json`, un testo per canale, i file
multimediali e le righe che dicono che puoi usarli.

```bash
node <plugin>/scripts/check-post.mjs cartella-del-post
```

Controlla la lunghezza per canale contro una riga datata, tipo, peso, misure e durata di ogni file,
il testo alternativo, una fonte per ogni numero, voto o citazione attribuita, i segnaposto rimasti
nel testo, chi paga, come è stato fatto ogni file, la riga dei diritti e un'approvazione legata al
contenuto esatto. Quando tutto passa scrive `publish/<canale>.txt`, pronto da incollare.

I limiti dei canali stanno in `data/channels.json`, ciascuno con la pagina in cui è stato letto e il
giorno. Una riga più vecchia di 90 giorni dà 2 e stampa la pagina da rileggere. Ci sono righe per
LinkedIn, X, Mastodon e, solo per il titolo, TikTok. Gli altri canali danno 2.

## Una serie di immagini

Skill `design-image-set`. Un SVG per formato, poi:

```bash
node <plugin>/scripts/check-image-set.mjs cartella
```

Legge il sorgente, non i pixel: misure, dimensione del testo su un telefono, contrasto su un fondo
pieno dichiarato, zona sicura, diritti di immagini e font incorporati, numeri con una fonte, e se
ogni esportazione viene dal sorgente attuale. Non può dire se il testo sta nel suo riquadro.

## Un video finito

Skill `prepare-video`, per un video fatto con qualunque strumento.

```bash
node <plugin>/scripts/check-subtitles.mjs intervento.srt --script copione.txt
node <plugin>/scripts/check-video.mjs cartella-del-video
```

Controlla durata, misure e proporzione dall'indice MP4 o MOV, i sottotitoli (presenti, sovrapposti,
troppo veloci, troppo lunghi, numeri diversi dal copione approvato), diritti e consenso per ogni
scena, dichiarazioni, e il volume se imposti un obiettivo e hai già `ffmpeg`. I limiti dei
sottotitoli partono da una guida inglese: per l'italiano imposta i tuoi.

## I diritti di ogni elemento

Il registro `asset-rights` ha una riga per ogni immagine, font, brano o clip: da dove viene, la
licenza e il giorno in cui l'hai letta, l'uso commerciale, i canali consentiti, la scadenza. Le
stesse righe servono a un gioco o a un documento.

## Che cosa non fa

Non usa la rete. Non verifica che una dichiarazione in un file sia vera, che un consenso esista o che
un nome sia davvero chi ha approvato. Misure e limiti di Instagram, YouTube, Threads, Bluesky e
Pinterest non sono ancora registrati.
