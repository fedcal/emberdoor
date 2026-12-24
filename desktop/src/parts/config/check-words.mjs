/** What the command line says of the delivery file. Why a check did not start is worded by the part `project`: `doctor.not-run.*`. */
export default {
  en: {
    'form.check': 'Check the file with the command line',
    'form.check.explain': 'This runs the check of the {product} plugin on the file as it is on the disk. It contacts no platform, and never holds up writing.',
    'form.check.ready': 'Checked: the command line found nothing missing in the file. It did not ask any platform.',
    'form.check.findings': 'Checked: to correct or to add: {count}. To read them, run {command} delivery check in the folder of the project.',
    'form.check.no-check': 'Not checked: the installed version of the {product} plugin does not have this check, or the part with it is turned off. The file can be written all the same.',
    'form.check.no-file': 'Not checked: this project has no delivery file yet.',
    'form.check.could-not-measure': 'Not checked: the file could not be looked at.',
    'log.config.check': 'Check the delivery file with the command line',
  },
  it: {
    'form.check': 'Controlla il file con la riga di comando',
    'form.check.explain': 'Avvia il controllo del plugin {product} sul file com’è sul disco. Non contatta nessuna piattaforma, e non impedisce mai di scrivere.',
    'form.check.ready': 'Controllato: per la riga di comando nel file non manca niente. Non ha chiesto a nessuna piattaforma.',
    'form.check.findings': 'Controllato: da correggere o da aggiungere: {count}. Per leggerli, esegui {command} delivery check nella cartella del progetto.',
    'form.check.no-check': 'Non controllato: la versione installata del plugin {product} non ha questo controllo, o la parte che lo contiene è spenta. Il file si può scrivere lo stesso.',
    'form.check.no-file': 'Non controllato: questo progetto non ha ancora un file di consegna.',
    'form.check.could-not-measure': 'Non controllato: non è stato possibile guardare il file.',
    'log.config.check': 'Controllare il file di consegna con la riga di comando',
  },
};
