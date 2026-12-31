<script setup>
defineProps({ value: { type: Number, required: true }, label: { type: String, required: true }, max: { type: Number, default: Infinity }, size: { type: String, default: 'normal' }, disabled: Boolean, error: String });
defineEmits(['change']);
</script>
<template>
  <label :class="['quantity', size]">
    {{ label }}
    <input type="number" :value="value" :max="max" :disabled="disabled" :aria-invalid="Boolean(error)" @input="$emit('change', Number($event.target.value))" />
    <slot>{{ error }}</slot>
  </label>
</template>
