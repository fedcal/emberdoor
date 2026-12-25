# Scambio tra le macchine

Questa cartella dice a ogni computer che cosa deve fare, e raccoglie i risultati. Sta in un ramo a parte, `machines`, senza il codice: si scarica in un momento.

## Che cosa c'è da fare adesso

| Computer | Lavoro | Stato |
|---|---|---|
| Linux (Ubuntu) | [Prova dell'app](da-fare/prova-ubuntu.md) | da fare |
| Mac | leggere [il risultato](risultati/prova-ubuntu.md) e correggere | aspetta Linux |

L'app non si pubblica prima di questa prova.

## Sul computer Linux

La prima volta:

```bash
sudo apt install git gh
gh auth login
gh auth setup-git
git clone --single-branch --branch machines https://github.com/fedcal/emberdoor.git ~/emberdoor-machines
cd ~/emberdoor-machines
```

Le volte dopo:

```bash
cd ~/emberdoor-machines && git pull
```

Poi apri il lavoro indicato nella tabella. Se su Linux usi Claude Code, aprilo in questa cartella e scrivi: «leggi il README e aiutami con la prova di Ubuntu».

## Mandare i risultati

```bash
cd ~/emberdoor-machines
git add risultati && git commit -m "Risultati della prova su Ubuntu" && git push
```

Poi scrivi in chat, sul Mac: «ho mandato i risultati». Se il push non riesce, incolla il file in chat.

**Il ramo è pubblico.** Non scrivere nomi utente, email, chiavi, nomi di progetti privati, né immagini che li mostrano.

## Per Claude Code

- Leggi la tabella qui sopra e fai solo il lavoro del computer su cui sei.
- Aiuta la persona un passo alla volta. Le prove che chiedono di guardare la finestra le fa la persona: non segnarle riuscite al suo posto.
- Scrivi solo in `risultati/`. Non correggere l'app da qui e non usare mai `--no-sandbox`.
- Chiedi alla persona prima di installare qualcosa e prima del push.
- Quando il lavoro è finito, cambia il suo stato nella tabella.
