/** Why an update stopped. `reason` is a word the interface has a sentence for. */
export class UpdateProblem extends Error {
  constructor(reason, detail = '') {
    super(detail ? `${reason}: ${detail}` : reason);
    this.reason = reason;
  }
}
