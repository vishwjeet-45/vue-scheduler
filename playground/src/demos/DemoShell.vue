<script setup lang="ts">
defineProps<{ title: string; description?: string }>()
</script>

<template>
  <section class="demo">
    <header class="demo__head">
      <div>
        <h1 class="demo__title">{{ title }}</h1>
        <p v-if="description" class="demo__desc">{{ description }}</p>
      </div>
      <div v-if="$slots.actions" class="demo__actions"><slot name="actions" /></div>
    </header>
    <div v-if="$slots.controls" class="demo__controls"><slot name="controls" /></div>
    <div class="demo__body" :class="{ 'demo__body--aside': $slots.aside }">
      <div class="demo__stage"><slot /></div>
      <aside v-if="$slots.aside" class="demo__aside"><slot name="aside" /></aside>
    </div>
  </section>
</template>
