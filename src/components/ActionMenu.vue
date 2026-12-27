<script setup lang="ts">
import { ref } from 'vue';
import Button from 'primevue/button';
import Menu from 'primevue/menu';

defineProps<{ model: any[]; ariaLabel: string }>();
const menu = ref<any>();
const toggle = (event: Event) => menu.value?.toggle(event);
</script>

<template>
  <Button icon="pi pi-ellipsis-h" severity="secondary" variant="outlined" rounded size="small"
    :aria-label="ariaLabel" aria-haspopup="true" @click="toggle" />
  <Menu ref="menu" :model="model" popup appendTo="body" />
</template>
