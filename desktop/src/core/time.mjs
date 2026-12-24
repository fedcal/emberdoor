const two = (number) => String(number).padStart(2, '0');

/** Hours and minutes on this computer, the same way in every language, for something of this same day. */
export function timeOf(moment) {
  const at = new Date(moment);
  return `${two(at.getHours())}:${two(at.getMinutes())}`;
}
