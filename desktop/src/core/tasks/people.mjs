/**
 * What a person is called where a task is shown. The names of a record are only for the eye, and stay on this computer:
 * anybody can choose theirs, so who somebody is, and whether they may, is always asked of the account.
 */
const ACCOUNT_LIKE = /^\p{N}+$/u;
const read = (name) => name.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();

/** The name that the record has for an account, or null. */
export const nameIn = (names, account) => (names && Object.hasOwn(names, account) ? names[account] : null);

/**
 * How to call each of `accounts`: by its `name`; by `both` name and account where the name reads like that of another one,
 * like one of the words in `taken`, or like a number; by the `account` where no name is known. A comment whose author is
 * gone has the account '', which is `nobody`.
 */
export function callsOf(accounts, names, taken = []) {
  const all = [...new Set(accounts)];
  const times = new Map();
  for (const one of [...taken, ...all.map((account) => nameIn(names, account)).filter(Boolean)].map(read)) times.set(one, (times.get(one) ?? 0) + 1);
  const callOf = (account) => {
    const name = nameIn(names, account);
    if (!name) return account === '' ? 'nobody' : 'account';
    return times.get(read(name)) > 1 || ACCOUNT_LIKE.test(read(name)) ? 'both' : 'name';
  };
  return Object.fromEntries(all.map((account) => [account, callOf(account)]));
}

/** `(account) => words`, for the accounts that are shown together. `t` gives the texts, `show` cleans what comes from outside. */
export function sayPeople(t, show, accounts, names, taken) {
  const calls = callsOf(accounts, names, taken);
  return (account) => (calls[account] === 'name' ? show(names[account]) : t(`task.person.${calls[account]}`, { name: show(nameIn(names, account) ?? ''), account: show(account) }));
}
