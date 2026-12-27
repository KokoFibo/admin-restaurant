<script setup lang="ts">
import { computed, ref } from 'vue';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Password from 'primevue/password';
import SelectButton from 'primevue/selectbutton';
import { t, applyLang, lang } from '../lib/i18n';
import ThemeToggle from './ThemeToggle.vue';
import { forgotApi } from '../lib/api';
import { login } from '../store';
import { configured } from '../lib/supabase';
const email = ref(''), pw = ref(''), msg = ref(''), busy = ref(false), forgot = ref(false), sent = ref(false);
const langOptions = computed(() => [{ value: 'id', label: 'ID' }, { value: 'en', label: 'EN' }]);
/** Pesan login menurut penyebab sebenarnya (kesalahan teknis tidak lagi disamarkan sebagai "kata sandi salah"). */
function reason(e: any): string {
  const code = String(e?.code || ''), m = String(e?.message || '');
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(m)) return t('Email atau kata sandi salah.');
  if (code === 'email_not_confirmed') return t('Email belum dikonfirmasi. Minta Super Admin mengonfirmasi akun ini di Supabase.');
  if (code === 'user_banned' || /banned/i.test(m)) return t('Akun ini dinonaktifkan. Hubungi Owner atau pengelola layanan.');
  if (code === 'email_provider_disabled' || /provider.*disabled/i.test(m)) return t('Login email dinonaktifkan di Supabase (Authentication → Providers → Email).');
  if (e?.status === 429 || code === 'over_request_rate_limit') return t('Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.');
  if (e?.name === 'AuthRetryableFetchError' || /fetch|network/i.test(m)) return t('Tidak bisa menghubungi server login. Periksa PUBLIC_SUPABASE_URL dan koneksi internet.');
  if (/api key|apikey|jwt/i.test(m)) return t('Kunci Supabase (PUBLIC_SUPABASE_ANON_KEY) tidak valid. Gunakan anon/publishable key, bukan service_role.');
  return t('Gagal masuk: {0}', code || m || 'unknown');
}
async function submit() {
  msg.value = ''; if (!configured) return (msg.value = t('Konfigurasi belum lengkap: PUBLIC_SUPABASE_URL / PUBLIC_SUPABASE_ANON_KEY tidak terbaca saat build. Isi di Cloudflare Pages lalu deploy ulang.'));
  busy.value = true; const { error } = await login(email.value.trim(), pw.value); busy.value = false;
  if (error) { console.warn('[login]', error.status, error.code, error.message); msg.value = reason(error); }
}
async function sendReset() { busy.value = true; msg.value = ''; await forgotApi(email.value.trim()).catch(() => {}); busy.value = false; sent.value = true; }
</script>
<template>
  <section class="panel box">
    <div class="row" style="justify-content:space-between"><h2>{{ t('Admin Menu') }}</h2>
      <SelectButton :modelValue="lang" :options="langOptions" optionLabel="label" optionValue="value" :allowEmpty="false"
        size="small" :aria-label="t('Bahasa')" @update:modelValue="applyLang" /> <ThemeToggle /></div>
    <template v-if="!forgot">
      <p class="muted">{{ t('Masuk untuk mengelola menu restoran.') }}</p>
      <p v-if="!configured" class="err">{{ t('Konfigurasi belum lengkap: PUBLIC_SUPABASE_URL / PUBLIC_SUPABASE_ANON_KEY tidak terbaca saat build. Isi di Cloudflare Pages lalu deploy ulang.') }}</p>
      <form @submit.prevent="submit">
        <label><span>Email</span><InputText v-model="email" type="email" required autocomplete="username" /></label>
        <label><span>{{ t('Kata sandi') }}</span><Password v-model="pw" :feedback="false" toggleMask required autocomplete="current-password" /></label>
        <Button :label="t('Masuk')" icon="pi pi-sign-in" type="submit" :loading="busy" /><p class="err">{{ msg }}</p>
      </form>
      <p class="muted"><Button type="button" :label="t('Lupa kata sandi? (khusus Owner)')" variant="link" @click="forgot = true; sent = false" /></p>
      <p class="muted"><Button as="a" href="#daftar" :label="t('Belum punya restoran? Daftar')" variant="link" /></p>
    </template>
    <template v-else>
      <p class="muted">{{ t('Khusus Owner. Masukkan email Anda; jika terdaftar sebagai Owner, tautan untuk membuat kata sandi baru akan dikirim. Staf yang lupa kata sandi: minta Owner restoran untuk meresetnya.') }}</p>
      <form v-if="!sent" @submit.prevent="sendReset"><label><span>Email</span><InputText v-model="email" type="email" required autocomplete="username" /></label>
        <Button :label="t('Kirim tautan')" icon="pi pi-send" type="submit" :loading="busy" /></form>
      <p v-else class="hint">{{ t('Jika email itu terdaftar sebagai Owner, tautan reset sudah dikirim. Periksa kotak masuk dan spam.') }}</p>
      <p class="muted"><Button type="button" :label="t('← Kembali masuk')" variant="link" @click="forgot = false" /></p>
    </template>
  </section>
</template>
