<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import Button from 'primevue/button';
import Menu from 'primevue/menu';
import Select from 'primevue/select';
import SelectButton from 'primevue/selectbutton';
import { t, applyLang, lang } from '../lib/i18n';
import ThemeToggle from './ThemeToggle.vue';
import { askConfirm, askPrompt } from '../lib/dialog';
import { S, can, selectTenant, setTab, siteBase, toast, load, billReqs, loadBillReqs, onlinePending, loadOnlinePending, loadLabels, online, updateReady, checkVersion } from '../store';
import { soundOn, beep, audioReady } from '../lib/alert';
import { sb } from '../lib/supabase';
import OrdersTab from './OrdersTab.vue'; import BillsTab from './BillsTab.vue'; import MenuTab from './MenuTab.vue'; import CategoriesTab from './CategoriesTab.vue';
import TablesTab from './TablesTab.vue'; import SettingsTab from './SettingsTab.vue'; import AccountsTab from './AccountsTab.vue'; import PasswordDialog from './PasswordDialog.vue'; import ProfileMenu from './ProfileMenu.vue'; import AvatarDialog from './AvatarDialog.vue';
const pw = ref<any>(), av = ref<any>();
const moreMenu = ref<any>();
const moreOpen = ref(false);
const tenantOptions = computed(() => S.tenants.map((x: any) => ({ value: x.id, label: x.slug })));
const langOptions = computed(() => [{ value: 'id', label: 'ID' }, { value: 'en', label: 'EN' }]);
let reqTimer: any, pendTimer: any;
watch(() => S.tid, () => { billReqs.value = []; onlinePending.value = []; loadBillReqs(); loadOnlinePending(); loadLabels(); }, { immediate: true });
let alertTimer: any;
function ring() { if (onlinePending.value.length && soundOn.value && document.visibilityState === 'visible') beep(); }
/** Di HP tab bisa digeser: pastikan tab aktif terlihat di tengah. */
function centerTab() { nextTick(() => { const el = document.querySelector('.tabs button.on') as HTMLElement | null, c = el?.parentElement; if (el && c && c.scrollWidth > c.clientWidth) c.scrollTo({ left: el.offsetLeft - (c.clientWidth - el.offsetWidth) / 2, behavior: 'smooth' }); }); }
watch(() => S.tab, centerTab);
onMounted(() => { centerTab(); checkVersion(); reqTimer = setInterval(() => document.visibilityState === 'visible' && loadBillReqs(), 6000); pendTimer = setInterval(() => document.visibilityState === 'visible' && loadOnlinePending(), 5000); alertTimer = setInterval(ring, 7000); });
onUnmounted(() => { clearInterval(reqTimer); clearInterval(pendTimer); clearInterval(alertTimer); });
const tabs = computed<[string, string][]>(() => ([['orders', t('Pesanan') + (onlinePending.value.length ? ` 🔴${onlinePending.value.length}` : ''), true], ['bills', t('Tagihan') + (billReqs.value.length ? ` 🔔${billReqs.value.length}` : ''), can.pay()], ['menu', t('Menu'), true], ['cats', t('Kategori'), can.edit()], ['tables', t('Meja'), can.edit()], ['resto', t('Pengaturan'), true], ['akun', t('Akun'), can.accounts()]] as [string, string, boolean][]).filter(x => x[2]).map(x => [x[0], x[1]]));
const TAB_ICON: Record<string, string> = { orders: 'pi pi-receipt', bills: 'pi pi-credit-card', menu: 'pi pi-book', cats: 'pi pi-tags', tables: 'pi pi-table', resto: 'pi pi-cog', akun: 'pi pi-users' };
type NavItem = { id: string; label: string; icon: string; badge: number };
const navItems = computed<NavItem[]>(() => tabs.value.map(([id, text]) => {
  const badge = Number(text.match(/(?:🔴|🔔)(\d+)$/)?.[1] || 0);
  return { id, label: text.replace(/\s*(?:🔴|🔔)\d+$/, ''), icon: TAB_ICON[id] || 'pi pi-circle', badge };
}));
/** Di ponsel hanya empat tujuan paling sering yang tampil; sisanya masuk menu "Lainnya". */
const navMain = computed(() => {
  const preferred = ['orders', 'bills', 'menu', 'resto'];
  return preferred.map(id => navItems.value.find(x => x.id === id)).filter(Boolean).slice(0, 4) as NavItem[];
});
const navMore = computed(() => navItems.value.filter(x => !navMain.value.some(m => m.id === x.id)));
const moreModel = computed(() => navMore.value.map(x => ({ label: x.label, icon: x.icon, command: () => setTab(x.id) })));
const toggleMore = (e: Event) => moreMenu.value?.toggle(e);
const view = { orders: OrdersTab, bills: BillsTab, menu: MenuTab, cats: CategoriesTab, tables: TablesTab, resto: SettingsTab, akun: AccountsTab } as any;
const name = computed(() => (S.tenTr.find((x: any) => x.lang === S.TL[0])?.brand_name || S.T?.slug || ''));
const site = computed(siteBase);
const location = window.location;
const paused = computed(() => !!S.T?.orders_paused);
async function togglePause() {
  const next = !paused.value; if (next && !(await askConfirm(t('Tutup pemesanan QR sementara? Pelanggan tidak bisa memesan sampai dibuka lagi.'), { danger: true }))) return;
  const { error } = await sb.rpc('set_orders_paused', { p_tenant: S.tid, p_paused: next }); if (error) return toast(error.message);
  toast(next ? t('Pemesanan ditutup sementara') : t('Pemesanan dibuka kembali')); load();
}
function pick(l: 'id' | 'en') { applyLang(l); if (S.uid) sb.auth.updateUser({ data: { admin_lang: l } }).catch(() => {}); }
</script>
<template>
  <div class="adm-shell">
    <header class="ah"><b class="brand" :title="S.T ? name : 'Dapora'">{{ S.T ? name : 'Dapora' }}</b>
      <span class="ah-r">
        <Select v-if="S.isMaster || S.tenants.length > 1" class="tenant-select" :modelValue="S.tid" :options="tenantOptions"
          optionLabel="label" optionValue="value" :aria-label="t('Restoran')" @update:modelValue="selectTenant" />
        <SelectButton class="hd-lang" :modelValue="lang" :options="langOptions" optionLabel="label" optionValue="value"
          :allowEmpty="false" size="small" :aria-label="t('Bahasa')" @update:modelValue="pick" />
        <ThemeToggle />
        <Button v-if="S.T && can.banner()" class="pausebtn" :class="{ on: paused }" :label="paused ? t('Pemesanan: DITUTUP — buka lagi') : t('Tutup sementara')"
          :icon="paused ? 'pi pi-play' : 'pi pi-pause'" :severity="paused ? 'danger' : 'secondary'" variant="outlined" @click="togglePause" />
        <a v-if="site" class="hd-site" :href="site" target="_blank" rel="noopener">{{ t('Lihat website ↗') }}</a>
        <ProfileMenu :site="site" @lang="pick" @password="pw.open()" @avatar="av.open()" /></span></header>
    <div v-if="!online" class="sbar" role="status">{{ t('Tidak ada koneksi internet. Pesanan dan tagihan tidak bisa disimpan sampai tersambung lagi.') }}</div>
    <div v-if="onlinePending.length && soundOn && !audioReady" class="sbar" role="status">{{ t('Ada pesanan online menunggu konfirmasi. Sentuh layar sekali agar bunyi peringatan bisa diputar.') }}</div>
    <div v-if="updateReady" class="sbar upd" role="status">{{ t('Versi baru tersedia.') }} <Button type="button" :label="t('Muat ulang')" size="small" severity="contrast" variant="outlined" @click="location.reload()" /></div>
    <div class="wrap">
      <p v-if="S.noTenant" class="err">{{ t('Akun ini belum terhubung ke restoran mana pun, atau sedang dinonaktifkan. Hubungi Owner atau pengelola layanan.') }}</p>
      <template v-else-if="S.T">
        <div class="tabs" style="margin-bottom:1.5rem"><Button v-for="x in tabs" :key="x[0]" :label="x[1]" variant="text" rounded
          class="tab-btn" :class="{ on: x[0] === S.tab }" @click="setTab(x[0])" /></div>
        <component :is="view[S.tab] || MenuTab" :key="S.tid + S.tab" />
      </template>
    </div>
    <nav v-if="S.T && !S.noTenant" class="mobile-nav" :aria-label="t('Navigasi utama')">
      <div v-for="x in navMain" :key="x.id" class="mobile-nav-cell">
        <Button :label="x.label" :icon="x.icon" variant="text" class="mobile-nav-item" :class="{ on: S.tab === x.id }"
          :aria-current="S.tab === x.id ? 'page' : undefined" @click="setTab(x.id)" />
        <span v-if="x.badge" class="mobile-nav-badge" :aria-label="t('{0} menunggu', x.badge)">{{ x.badge }}</span>
      </div>
      <div v-if="navMore.length" class="mobile-nav-cell">
        <Button :label="t('Lainnya')" icon="pi pi-ellipsis-h" variant="text" class="mobile-nav-item"
          :class="{ on: navMore.some(x => x.id === S.tab) }" aria-haspopup="true"
          :aria-expanded="moreOpen" @click="toggleMore" />
      </div>
      <Menu ref="moreMenu" :model="moreModel" popup class="mobile-more-menu" @show="moreOpen = true" @hide="moreOpen = false" />
    </nav>
    <PasswordDialog ref="pw" /><AvatarDialog ref="av" />
  </div>
</template>
