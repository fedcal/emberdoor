/** Round to a whole number, halves away from zero. */
export const roundHalfAway = (value) => Math.sign(value) * Math.round(Math.abs(value));
