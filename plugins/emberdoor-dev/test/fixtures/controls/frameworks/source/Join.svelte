<script>
  let email = $state('');
  const city = $props.id();
</script>

<main>
  <form action="/join" method="post">
    <p><input bind:value={email} type="email" name="email" placeholder="Email address" /></p>
    <p><label for={city}>City</label><input id={city} name="city" /></p>
    <button type="submit" class="primary">Submit</button>
  </form>
</main>

<style>
  .primary { background: #14532d; color: #fff; }
  .primary:focus { outline: none; }
</style>
