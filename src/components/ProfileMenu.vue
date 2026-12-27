<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import Button from 'primevue/button';
import SelectButton from 'primevue/selectbutton';
import { t, lang } from '../lib/i18n';
import { media } from '../lib/supabase';
import { S, ROLE_LABEL, role, logout, toast, installEvt, isStandalone, isIOS } from '../store';
import { themePref, setTheme, type ThemePref } from '../lib/theme';

const props = defineProps<{ site?: string }>();
const emit = defineEmits<{ (e: 'password'): void; (e: 'avatar'): void; (e: 'lang', l: 'id' | 'en'): void }>();
const mailFull = ref(false);
const open = ref(false), root = ref<HTMLElement>(), btn = ref<HTMLButtonElement>();
const avatar = computed(() => (S.avatar ? media(S.avatar) : ''));
const initial = computed(() => (S.email || '?').trim().charAt(0).toUpperCase());
const canInstall = computed(() => !isStandalone() && (!!installEvt.value || isIOS()));
const THEMES = (): [ThemePref, string][] => [['system', t('Otomatis')], ['light', t('Terang')], ['dark', t('Gelap')]];
const themeOptions = computed(() => THEMES().map(([value, label]) => ({ value, label })));
const langOptions = computed(() => [{ value: 'id', label: 'ID' }, { value: 'en', label: 'EN' }]);
const close = (focus = false) => { open.value = false; if (focus) (btn.value?.$el || btn.value)?.focus(); };
const pick = (fn: () => void) => { close(); fn(); };
async function install() {
  const e = installEvt.value; close();
  if (e) { e.prompt(); await e.userChoice.catch(() => {}); installEvt.value = null; }
  else toast(t('Di iPhone/iPad: ketuk tombol Bagikan, lalu pilih "Tambahkan ke Layar Utama".'));
}
const onDoc = (ev: Event) => { if (open.value && root.value && !root.value.contains(ev.target as Node)) close(); };
const onKey = (ev: KeyboardEvent) => { if (open.value && ev.key === 'Escape') close(true); };
onMounted(() => { document.addEventListener('click', onDoc); document.addEventListener('keydown', onKey); });
onBeforeUnmount(() => { document.removeEventListener('click', onDoc); document.removeEventListener('keydown', onKey); });
</script>
<template>
  <div ref="root" class="pm">
    <Button ref="btn" type="button" variant="text" rounded class="pm-btn" :aria-expanded="open" aria-haspopup="menu"
      :aria-label="t('Menu profil')" @click="open = !open"><img v-if="avatar" :src="avatar" alt="" /><span v-else>{{ initial }}</span></Button>
    <div v-if="open" class="pm-pop" role="menu" :aria-label="t('Menu profil')">
      <div class="pm-head"><span class="av"><img v-if="avatar" :src="avatar" alt="" /><span v-else>{{ initial }}</span></span>
        <div><Button type="button" variant="text" class="pm-mail" :class="{ full: mailFull }" :aria-expanded="mailFull"
          :title="t('Ketuk untuk melihat email lengkap')" @click="mailFull = !mailFull">{{ S.email }}</Button><span v-if="S.T || S.isMaster" class="rolebadge">{{ ROLE_LABEL[role()] || t('Tanpa role') }}</span></div></div>
      <div class="pm-lbl" id="pm-theme">{{ t('Tampilan') }}</div>
      <SelectButton :modelValue="themePref" :options="themeOptions" optionLabel="label" optionValue="value" :allowEmpty="false"
        size="small" :aria-label="t('Tampilan')" @update:modelValue="setTheme" />
      <div class="pm-sm"><div class="pm-lbl" id="pm-lang">{{ t('Bahasa') }}</div>
        <SelectButton :modelValue="lang" :options="langOptions" optionLabel="label" optionValue="value" :allowEmpty="false"
          size="small" :aria-label="t('Bahasa')" @update:modelValue="emit('lang', $event)" />
        <a v-if="props.site" class="pm-item" :href="props.site" target="_blank" rel="noopener" role="menuitem">{{ t('Lihat website ↗') }}</a></div>
      <div class="pm-sep" />
      <Button type="button" variant="text" icon="pi pi-camera" class="pm-item" role="menuitem" :label="t('Ubah foto profil')" @click="pick(() => emit('avatar'))" />
      <Button type="button" variant="text" icon="pi pi-key" class="pm-item" role="menuitem" :label="t('Ubah kata sandi')" @click="pick(() => emit('password'))" />
      <Button v-if="canInstall" type="button" variant="text" icon="pi pi-download" class="pm-item" role="menuitem" :label="t('Pasang aplikasi')" @click="install" />
      <div class="pm-sep" />
      <Button type="button" variant="text" icon="pi pi-sign-out" severity="danger" class="pm-item out" role="menuitem" :label="t('Keluar')" @click="logout()" />
    </div>
  </div>
</template>
