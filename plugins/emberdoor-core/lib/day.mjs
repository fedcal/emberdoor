const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const isDay = (value) => {
  if (typeof value !== 'string' || !DAY.test(value)) return false;
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
};
