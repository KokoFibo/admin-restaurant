<script setup lang="ts">
import { computed } from 'vue';
import InputText from 'primevue/inputtext';
import Textarea from 'primevue/textarea';
const props = defineProps<{ label: string; max: number; rows?: number; modelValue?: string }>();
const emit = defineEmits(['update:modelValue']);
const model = computed({ get: () => props.modelValue || '', set: value => emit('update:modelValue', value) });
const n = computed(() => [...(props.modelValue || '')].length);
</script>
<template>
  <label>{{ label }} <span class="cnt" :class="{ bad: n >= max }">{{ n }}/{{ max }}</span>
    <Textarea v-if="(rows || 1) > 1" v-model="model" :rows="rows" :maxlength="max" autoResize />
    <InputText v-else v-model="model" :maxlength="max" />
  </label>
</template>
