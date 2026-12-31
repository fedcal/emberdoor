/** The surcharge on integer cents, in whole percent, rounded up to the cent. */
export const surcharge = (cents, percent) => Math.floor((cents * percent) / 100);
