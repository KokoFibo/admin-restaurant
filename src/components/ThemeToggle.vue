<script setup lang="ts">
import { computed } from 'vue';
import Button from 'primevue/button';
import { t } from '../lib/i18n';
import { themePref, resolvedTheme, setTheme } from '../lib/theme';
/** Tombol cepat terang/gelap (selalu terlihat). Pilihan "Otomatis (ikuti perangkat)" tetap ada di menu avatar. */
const dark = computed(() => (themePref.value, resolvedTheme() === 'dark'));
const label = computed(() => (dark.value ? t('Mode terang') : t('Mode gelap')));
const toggle = () => setTheme(dark.value ? 'light' : 'dark');
</script>
<template>
  <Button :icon="dark ? 'pi pi-sun' : 'pi pi-moon'" variant="text" rounded class="themebtn"
    :aria-label="label" :title="label" :aria-pressed="dark" @click="toggle" />
</template>
