/** The deposit on integer cents, in whole percent, rounded up to the cent. */
export const deposit = (cents, percent) => Math.ceil((cents * percent) / 100);
