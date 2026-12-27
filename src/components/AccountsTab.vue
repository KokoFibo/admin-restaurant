<script setup lang="ts">
import { computed, ref } from 'vue';
import Button from 'primevue/button';
import Checkbox from 'primevue/checkbox';
import InputText from 'primevue/inputtext';
import Select from 'primevue/select';
import Tag from 'primevue/tag';
import { t } from '../lib/i18n';
import { askConfirm, askPrompt } from '../lib/dialog';
import { sb } from '../lib/supabase';
import { usersApi } from '../lib/api';
import { S, ROLE_LABEL, CREATE_ROLES, role, loadMembers, toast } from '../store';
import PasswordDialog from './PasswordDialog.vue';
const pw = ref<any>(), roles = computed(() => CREATE_ROLES[role()] || []);
const roleOptions = computed(() => roles.value.map((value: string) => ({ value, label: ROLE_LABEL[value] || value })));
const f = ref({ email: '', role: roles.value[0], pw: '', exist: false }), msg = ref('');
const call = (action: string, m: any, extra: any = {}) => usersApi({ action, tenant_id: S.tid, user_id: m.user_id, ...extra });
async function add() {
  msg.value = t('Menyimpan…');
  try {
    if (f.value.exist) { const { error } = await sb.rpc('master_link_member', { p_tenant: S.tid, p_email: f.value.email.trim(), p_role: f.value.role }); if (error) throw error; }
    else await usersApi({ action: 'create', tenant_id: S.tid, email: f.value.email.trim(), role: f.value.role, password: f.value.pw });
    toast(t('Akun ditambahkan')); msg.value = ''; f.value.email = f.value.pw = ''; await loadMembers();
  } catch (e: any) { msg.value = e.message; }
}
async function toggle(m: any) {
  const off = m.is_active;
  if (off && !(await askConfirm(t('Nonaktifkan {0}? Akun tidak bisa masuk lagi sampai diaktifkan kembali.', m.email) + (m.role === 'owner' ? '\n' + t('Berlaku untuk semua restoran milik akun ini.') : ''), { danger: true }))) return;
  try { await call(off ? 'deactivate' : 'activate', m); toast(off ? t('Akun dinonaktifkan') : t('Akun diaktifkan')); loadMembers(); } catch (e: any) { toast(e.message); }
}
async function del(m: any) {
  try {
    let text = t('Hapus akun {0} secara permanen? Tidak bisa dibatalkan. Riwayat pesanan tetap ada.', m.email);
    if (m.role === 'owner') {
      const r = await call('impact', m);
      if (r.sole?.length) return toast(t('Tidak bisa dihapus: {0} satu-satunya owner aktif di {1}. Tambahkan owner pengganti dulu.', m.email, r.sole.join(', ')));
      if ((r.restaurants || []).length > 1) text += '\n' + t('Akun ini juga owner di: {0}.', r.restaurants.join(', '));
    }
    if (!(await askConfirm(text, { danger: true }))) return;
    await call('delete', m); toast(t('Akun dihapus')); loadMembers();
  } catch (e: any) { toast(e.message); }
}
async function remove(m: any) {
  if (!(await askConfirm(t('Cabut akses {0} dari restoran ini? Akunnya tidak dihapus.', m.email), { danger: true }))) return;
  const { error } = await sb.rpc('master_remove_member', { p_tenant: S.tid, p_user: m.user_id }); if (error) return toast(error.message); toast(t('Akses dicabut')); loadMembers();
}
</script>
<template>
  <div>
    <div class="panel"><h3>{{ t('Akun restoran') }}</h3>
      <div v-if="S.members.length" class="account-cards">
        <article v-for="m in S.members" :key="m.user_id" class="account-card" :class="{ dim: !m.is_active }">
          <div class="account-card-head"><b class="account-email">{{ m.email }}</b>
            <div class="account-meta"><span class="rolebadge">{{ ROLE_LABEL[m.role] || m.role }}</span>
              <Tag :value="m.is_active ? t('Aktif') : t('Nonaktif')" :severity="m.is_active ? 'success' : 'secondary'" rounded /></div></div>
          <div v-if="m.can_reset" class="account-actions">
            <Button :label="t('Ubah kata sandi')" icon="pi pi-key" severity="secondary" variant="outlined" size="small" @click="pw.open({ user: m.user_id, label: m.email })" />
            <Button :label="m.is_active ? t('Nonaktifkan') : t('Aktifkan')" :icon="m.is_active ? 'pi pi-ban' : 'pi pi-check-circle'"
              severity="secondary" variant="outlined" size="small" @click="toggle(m)" />
            <Button :label="t('Hapus')" icon="pi pi-trash" severity="danger" variant="outlined" size="small" @click="del(m)" />
          </div>
          <div v-if="S.isMaster" class="account-actions"><Button :label="t('Cabut akses')" icon="pi pi-user-minus"
            severity="danger" variant="outlined" size="small" @click="remove(m)" /></div>
        </article>
      </div>
      <table v-if="S.members.length" class="tbl accounts-table-desktop"><thead><tr><th>Email</th><th>Role</th><th>{{ t('Status') }}</th><th /></tr></thead><tbody>
        <tr v-for="m in S.members" :key="m.user_id" :class="{ dim: !m.is_active }"><td>{{ m.email }}</td><td><span class="rolebadge">{{ ROLE_LABEL[m.role] || m.role }}</span></td>
          <td><Tag :value="m.is_active ? t('Aktif') : t('Nonaktif')" :severity="m.is_active ? 'success' : 'secondary'" rounded /></td>
          <td style="text-align:right"><div class="account-row-actions"><template v-if="m.can_reset"><Button :label="t('Ubah kata sandi')" icon="pi pi-key" severity="secondary" variant="text" size="small" @click="pw.open({ user: m.user_id, label: m.email })" /> <Button :label="m.is_active ? t('Nonaktifkan') : t('Aktifkan')" severity="secondary" variant="text" size="small" @click="toggle(m)" /> <Button :label="t('Hapus')" icon="pi pi-trash" severity="danger" variant="text" size="small" @click="del(m)" /></template>
            <Button v-if="S.isMaster" :label="t('Cabut akses')" severity="danger" variant="outlined" size="small" @click="remove(m)" /></div></td></tr></tbody></table>
      <p v-else class="muted">{{ t('Belum ada akun.') }}</p>
      <p class="hint">{{ t('Hanya Owner yang mengelola akun staf (Manager, Cashier, Kitchen, Service); hanya Super Admin yang mengelola Owner. Kitchen dan Service boleh lebih dari satu orang. Staf hanya boleh di satu restoran.') }}</p></div>
    <form v-if="roles.length" class="panel" @submit.prevent="add"><h3>{{ t('Tambah akun') }}</h3>
      <div class="grid2"><label>Email<InputText v-model="f.email" type="email" required /></label><label>Role<Select v-model="f.role" :options="roleOptions" optionLabel="label" optionValue="value" /></label></div>
      <label>{{ t('Kata sandi awal (min. 8 karakter)') }}<InputText v-model="f.pw" type="text" minlength="8" maxlength="72" autocomplete="new-password" :disabled="f.exist" :required="!f.exist" /></label>
      <label v-if="S.isMaster" class="checks" style="display:flex"><Checkbox v-model="f.exist" binary /> {{ t('Akun sudah ada (hanya tautkan ke restoran ini, tanpa kata sandi)') }}</label>
      <p class="hint">{{ t('Role yang bisa Anda buat: {0}.', roles.map(r => ROLE_LABEL[r]).join(', ')) }}</p>
      <p class="err">{{ msg }}</p><div class="row"><Button :label="t('Tambah akun')" icon="pi pi-user-plus" type="submit" /></div></form>
    <PasswordDialog ref="pw" />
  </div>
</template>
