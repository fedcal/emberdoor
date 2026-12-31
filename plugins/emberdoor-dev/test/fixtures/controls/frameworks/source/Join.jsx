import { useId, useState } from 'react';
import css from './join.module.css';

export function Join() {
  const [email, setEmail] = useState('');
  const city = useId();
  return (
    <main>
      <form action="/join" method="post">
        <p><input type="email" name="email" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} /></p>
        <p><label htmlFor={city}>City {'(optional)'}</label><input id={city} name="city" /></p>
        <button type="submit" className={css.primary}>Submit</button>
      </form>
    </main>
  );
}
