/** The surcharge on integer cents, in whole percent, rounded up to the cent. */
export const surcharge = (cents, percent) => Math.ceil((cents * percent) / 100);
