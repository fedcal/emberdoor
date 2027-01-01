<script setup>
import { ref, useId } from 'vue';
const email = ref('');
const city = useId();
</script>

<template>
  <main>
    <form action="/join" method="post">
      <p><input v-model="email" type="email" name="email" placeholder="Email address"></p>
      <p><label :for="city">City</label><input :id="city" name="city"></p>
      <button type="submit" class="primary">Submit</button>
    </form>
  </main>
</template>

<style scoped>
.primary { background: #14532d; color: #fff; }
.primary:focus { outline: none; }
</style>
