/** The text of an answer to the analysis of task 70, in the form that the app reads. `n` makes it another one, given a minute later for each. */
export const answerText = (answer, { by = '9919', version = 1, n = 0 } = {}) => `${JSON.stringify({
  schema: 'approval.v1', subject: { kind: 'analysis', id: '70', version, document: `sha256:${'a'.repeat(64)}`, task: `sha256:${'b'.repeat(64)}` },
  answer, by: { provider: 'github', accountId: by }, ownWork: false, at: new Date(Date.UTC(2026, 11, 25, 10, n)).toISOString().replace('.000Z', 'Z'), enforcement: 'stated', reason: `Number ${n}`,
})}\n`;
