export const Form = ({ kind }) => (
  <form>
    <input name="email" onChange={(e) => save(e.target.value)} />
    <input name="workEmail" type="email" autoComplete="email" />
    <input name="phone" type={kind} autoComplete="tel" />
  </form>
);
