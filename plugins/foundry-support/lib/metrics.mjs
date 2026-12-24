// Experience figures from raw answers. Pure functions. Each figure says how it was computed.

export const KINDS = {
  'share-at-least': {
    needs: ['satisfiedFrom'],
    value: (xs, q) => (100 * xs.filter((x) => x >= q.satisfiedFrom).length) / xs.length,
    says: (q) => `percentage of answers of ${q.satisfiedFrom} or more on ${q.scale.join(' to ')}`,
    unit: '%',
  },
  'top-minus-bottom': {
    needs: ['promotersFrom', 'detractorsTo'],
    value: (xs, q) => (100 * (xs.filter((x) => x >= q.promotersFrom).length - xs.filter((x) => x <= q.detractorsTo).length)) / xs.length,
    says: (q) => `percentage of ${q.promotersFrom} or more minus percentage of ${q.detractorsTo} or less on ${q.scale.join(' to ')}`,
    unit: ' points',
  },
  mean: {
    needs: [],
    value: (xs) => xs.reduce((s, x) => s + x, 0) / xs.length,
    says: (q) => `average answer on ${q.scale.join(' to ')}`,
    unit: '',
  },
};

export const round = (x) => Math.round(x * 10) / 10;
