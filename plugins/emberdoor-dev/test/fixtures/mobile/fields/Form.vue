<template>
  <form>
    <input v-model="form.email" type="text">
    <input v-model="form.contactEmail" :type="'email'" autocomplete="email">
  </form>
</template>
