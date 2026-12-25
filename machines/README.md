# Scambio tra le macchine

Questa cartella dice a ogni computer che cosa deve fare, e raccoglie i risultati. È la cartella `machines` del ramo principale, `main`.

## Che cosa c'è da fare adesso

| Computer | Lavoro | Stato |
|---|---|---|
| Linux (Ubuntu) | [Prova dell'app](da-fare/prova-ubuntu.md) | da fare |
| Mac | leggere [il risultato](risultati/prova-ubuntu.md) e correggere | aspetta Linux |

L'app non si pubblica prima di questa prova.

A che punto è tutto il resto: [punto della situazione](RIPRESA.md).

## Sul computer Linux

La prima volta:

```bash
sudo apt install git gh
gh auth login
gh auth setup-git
git clone --depth 1 https://github.com/fedcal/emberdoor.git ~/emberdoor
cd ~/emberdoor/machines
```

Le volte dopo:

```bash
cd ~/emberdoor && git switch main && git pull && cd machines
```

Poi apri il lavoro indicato nella tabella. Se su Linux usi Claude Code, aprilo in questa cartella e scrivi: «leggi il README e aiutami con la prova di Ubuntu».

## Mandare i risultati

Sul ramo principale non si scrive direttamente: i risultati partono da un ramo loro, e si uniscono dal Mac.

```bash
cd ~/emberdoor
git switch -c risultati-ubuntu
git add machines
git commit -m "docs: results of the Ubuntu trial"
git push -u origin risultati-ubuntu
```

Poi scrivi in chat, sul Mac: «ho mandato i risultati». Se il push non riesce, incolla il file in chat.

**Il repository è pubblico.** Non scrivere nomi utente, email, chiavi, nomi di progetti privati, né immagini che li mostrano.

## Per Claude Code

- Leggi la tabella qui sopra e fai solo il lavoro del computer su cui sei.
- Aiuta la persona un passo alla volta. Le prove che chiedono di guardare la finestra le fa la persona: non segnarle riuscite al suo posto.
- Scrivi solo in `machines/risultati/` e, per lo stato, nella tabella di questo file. Non correggere l'app da qui e non usare mai `--no-sandbox`.
- Chiedi alla persona prima di installare qualcosa e prima del push.
- Quando il lavoro è finito, cambia il suo stato nella tabella.
