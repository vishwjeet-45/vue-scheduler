<script setup lang="ts">
defineProps<{ entries: Array<{ id: number; name: string; detail: string }> }>()
</script>

<template>
  <div class="log">
    <div class="log__title">Event log</div>
    <p v-if="!entries.length" class="log__empty">Interact with the calendar to see callbacks.</p>
    <ol class="log__list">
      <li v-for="e in entries" :key="e.id" class="log__item">
        <code>{{ e.name }}</code>
        <span>{{ e.detail }}</span>
      </li>
    </ol>
  </div>
</template>
