<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue';
import Button from 'primevue/button';
import Checkbox from 'primevue/checkbox';
import InputNumber from 'primevue/inputnumber';
import RadioButton from 'primevue/radiobutton';
import Select from 'primevue/select';
import SelectButton from 'primevue/selectbutton';
import { t, rp } from '../lib/i18n';
import { askConfirm, askPrompt } from '../lib/dialog';
import { sb } from '../lib/supabase';
import { S, can, toast, loadBillReqs } from '../store';
import Modal from './Modal.vue';

type Row = { method: string; amount: number | null; tendered: number | null };
const bills = ref<any[]>([]), scope = ref<'open' | 'closed'>('open'), loaded = ref(false);
const pay = reactive<Record<string, { rows: Row[]; touched: boolean }>>({}), disc = reactive<Record<string, number | null>>({}), discTouched = reactive<Record<string, boolean>>({});
const sel = reactive<Record<string, boolean>>({}), busyBill = ref('');
const payModal = ref<any>(), payBill = ref<any>(null);
const METHODS = () => ({ cash: t('Tunai'), card: t('Kartu'), qris: 'QRIS', other: t('Lainnya') } as Record<string, string>);
const methodOptions = computed(() => Object.entries(METHODS()).map(([value, label]) => ({ value, label })));
const scopeOptions = computed(() => [{ value: 'open', label: t('Terbuka') }, { value: 'closed', label: t('Lunas / ditutup hari ini') }]);
const STATUS = () => ({ pending: t('Menunggu konfirmasi'), new: t('Baru'), preparing: t('Diproses'), ready: t('Siap'), done: t('Selesai'), cancelled: t('Batal'), rejected: t('Ditolak'), expired: t('Kedaluwarsa') } as Record<string, string>);
const total = (b: any) => Number(b.figures?.total || 0);
const title = (b: any) => '#' + String(b.bill_no).padStart(4, '0');
const where = (b: any) => (b.tables?.length ? b.tables.map((x: any) => x.label).join(' + ') : b.label || '—');
const hm = (d: string) => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const num = (v: any) => (v === '' || v == null ? 0 : Number(v) || 0);

/** Pesanan dikelompokkan per pelanggan (perangkat); tanpa perangkat = per pesanan. */
function groups(b: any) {
  const m = new Map<string, any>();
  for (const o of b.orders) {
    const k = o.client_id || o.id; let g = m.get(k);
    if (!g) m.set(k, (g = { key: k, name: '', orders: [], sum: 0 }));
    g.orders.push(o); if (!g.name && o.customer_name) g.name = o.customer_name; if (o.status !== 'cancelled') g.sum += o.total_idr;
  }
  return [...m.values()].map((g, i) => ({ ...g, label: g.name || t('Pelanggan {0}', i + 1) }));
}
const liveOrders = (b: any) => b.orders.filter((o: any) => o.status !== 'cancelled');
const selected = (b: any) => b.orders.filter((o: any) => sel[o.id]).map((o: any) => o.id);

const paid = (b: any) => (pay[b.id]?.rows || []).reduce((a, r) => a + num(r.amount), 0);
const rest = (b: any) => total(b) - paid(b);
const change = (b: any) => (pay[b.id]?.rows || []).reduce((a, r) => a + (r.method === 'cash' && num(r.tendered) > num(r.amount) ? num(r.tendered) - num(r.amount) : 0), 0);
const tenderedShort = (b: any) => (pay[b.id]?.rows || []).some(r => r.method === 'cash' && r.tendered != null && num(r.tendered) < num(r.amount));
const canPay = (b: any) => liveOrders(b).length > 0 && total(b) > 0 && rest(b) === 0 && !tenderedShort(b) && !busyBill.value;

async function load() {
  const tid = S.tid, sc = scope.value;
  const { data, error } = await sb.rpc('list_bills', { p_tenant: tid, p_scope: sc });
  if (tid !== S.tid || sc !== scope.value) return;
  if (error) { loaded.value = true; return toast(error.message); }
  bills.value = data || []; loaded.value = true;
  for (const b of bills.value) {
    if (b.status !== 'open') continue;
    const st = (pay[b.id] ??= { rows: [{ method: 'cash', amount: total(b), tendered: null }], touched: false });
    if (!st.touched) st.rows[0].amount = total(b);
    if (!discTouched[b.id]) disc[b.id] = b.discount_idr || 0;
  }
  if (payBill.value) {
    const fresh = bills.value.find((x: any) => x.id === payBill.value.id && x.status === 'open');
    if (fresh) payBill.value = fresh;
    else { payModal.value?.close(); payBill.value = null; }
  }
}
let timer: any, busy = false;
async function poll() { if (busy || document.visibilityState !== 'visible') return; busy = true; await load(); busy = false; }
onMounted(() => { load(); timer = setInterval(poll, 5000); }); onUnmounted(() => clearInterval(timer));
function setScope(s: 'open' | 'closed') { scope.value = s; bills.value = []; loaded.value = false; load(); }

/** Setelah gabung/pisah/urungkan, isian pembayaran lama tidak berlaku lagi (total berubah). */
const resetState = () => { if (payBill.value) closePay(); for (const o of [pay, discTouched, sel] as any[]) Object.keys(o).forEach(k => delete o[k]); };
async function act(b: any, p: Promise<any>, ok = '', reset = false) {
  busyBill.value = b?.id || 'x'; const { data, error } = await p; busyBill.value = '';
  if (error) { toast(error.message); return null; }
  if (reset) resetState();
  if (ok) toast(ok); await load(); loadBillReqs(); return data ?? true;
}
const touch = (b: any) => { pay[b.id].touched = true; };
function addRow(b: any) { touch(b); const r = rest(b); pay[b.id].rows.push({ method: 'qris', amount: r > 0 ? r : null, tendered: null }); }
function delRow(b: any, i: number) { touch(b); pay[b.id].rows.splice(i, 1); if (!pay[b.id].rows.length) pay[b.id].rows.push({ method: 'cash', amount: total(b), tendered: null }); }
function fillRest(b: any, r: Row) { touch(b); r.amount = num(r.amount) + rest(b); }
function onMethod(b: any, r: Row) { touch(b); if (r.method !== 'cash') r.tendered = null; }
function openPay(b: any) {
  pay[b.id] ??= { rows: [{ method: 'cash', amount: total(b), tendered: null }], touched: false };
  payBill.value = b;
  payModal.value?.open();
}
function closePay() { payModal.value?.close(); payBill.value = null; }
async function doPay(b: any) {
  const rows = pay[b.id].rows.map(r => ({ method: r.method, amount: num(r.amount), tendered: r.method === 'cash' && r.tendered != null ? num(r.tendered) : undefined }));
  const res: any = await act(b, sb.rpc('pay_bill', { p_bill: b.id, p_payments: rows }));
  if (res) { delete pay[b.id]; closePay(); toast(res.change > 0 ? t('Lunas. Kembalian {0}', rp(res.change)) : t('Lunas.')); }
}
async function applyDisc(b: any) { const v = num(disc[b.id]); discTouched[b.id] = false; await act(b, sb.rpc('set_bill_discount', { p_bill: b.id, p_amount: v }), t('Diskon disimpan')); }
async function doSplit(b: any) {
  const ids = selected(b); if (!ids.length) return;
  if (!(await askConfirm(t('Pisahkan {0} pesanan ke tagihan baru? Tagihan baru dibayar sendiri.', ids.length)))) return;
  ids.forEach((id: string) => delete sel[id]); await act(b, sb.rpc('split_orders', { p_orders: ids }), t('Pesanan dipisahkan'), true);
}
async function doUndo(b: any) { if (!b.undo || !(await askConfirm(t('Urungkan: {0}?', b.undo.summary)))) return; await act(b, sb.rpc('undo_last', { p_bill: b.id }), t('Tindakan diurungkan'), true); }
async function doVoid(b: any) { const r = await askPrompt(t('Tutup paksa tagihan {0} tanpa pembayaran? Tulis alasan (opsional):', title(b)), { danger: true, placeholder: t('Alasan (opsional)') }); if (r === null) return; await act(b, sb.rpc('void_bill', { p_bill: b.id, p_reason: r }), t('Tagihan ditutup')); }
async function doReopen(b: any) { const r = await askPrompt(t('Batalkan pembayaran tagihan {0}? Tulis alasan (opsional):', title(b)), { danger: true, placeholder: t('Alasan (opsional)') }); if (r === null) return; await act(b, sb.rpc('reopen_bill', { p_bill: b.id, p_reason: r }), t('Pembayaran dibatalkan, tagihan dibuka lagi')); }

/* ---- gabung meja ---- */
const mdlg = ref<any>(), pick = reactive<Record<string, boolean>>({});
const tableBill = computed(() => { const m: Record<string, any> = {}; for (const b of scope.value === 'open' ? bills.value : []) for (const x of b.tables || []) if (x.id) m[x.id] = b; return m; });
const mergeable = computed(() => S.tables.filter((x: any) => x.is_active));
const nPick = computed(() => Object.keys(pick).filter(k => pick[k]).length);
/** Ringkasan sebelum gabung: tiap meja → tagihan & subtotalnya, plus subtotal gabungan. */
const preview = computed(() => {
  const rows = Object.keys(pick).filter(k => pick[k]).map(id => ({ id, label: S.tables.find((x: any) => x.id === id)?.label, bill: tableBill.value[id] }));
  const uniq = [...new Map(rows.filter(r => r.bill).map(r => [r.bill.id, r.bill])).values()] as any[];
  return { rows, sub: uniq.reduce((a, x) => a + Number(x.figures?.subtotal || 0), 0) };
});
/* ---- gabung tagihan (mis. tagihan hasil pisahan kembali ke tagihan meja) ---- */
const bdlg = ref<any>(), mbSrc = ref<any>(null), mbTarget = ref('');
const mbOptions = computed(() => bills.value.filter((x: any) => x.status === 'open' && x.id !== mbSrc.value?.id));
const otherOpen = (b: any) => bills.value.some((x: any) => x.status === 'open' && x.id !== b.id);
function openMergeBill(b: any) {
  mbSrc.value = b; mbTarget.value = '';
  const fromPay = payBill.value?.id === b.id;
  if (fromPay) { payModal.value?.close(); payBill.value = null; }
  if (fromPay) setTimeout(() => bdlg.value?.open(), 0); else bdlg.value?.open();
}
async function doMergeBill() {
  if (!mbSrc.value || !mbTarget.value) return;
  const r = await act(mbSrc.value, sb.rpc('merge_bills', { p_target: mbTarget.value, p_sources: [mbSrc.value.id] }), t('Tagihan digabung'), true); if (r) bdlg.value?.close();
}
async function openMerge() {
  if (scope.value !== 'open') setScope('open');
  const { data } = await sb.from('restaurant_tables').select('*').eq('tenant_id', S.tid); if (data) S.tables = data.sort((a: any, b: any) => a.sort - b.sort || (a.created_at || '').localeCompare(b.created_at || ''));
  Object.keys(pick).forEach(k => delete pick[k]); mdlg.value?.open();
}
async function doMerge() {
  const ids = Object.keys(pick).filter(k => pick[k]); if (ids.length < 2) return;
  const r = await act(null, sb.rpc('merge_tables', { p_tenant: S.tid, p_tables: ids }), t('Meja digabung'), true); if (r) mdlg.value?.close();
}
</script>
<template>
  <div>
    <div class="bar row" style="justify-content:space-between">
      <SelectButton :modelValue="scope" :options="scopeOptions" optionLabel="label" optionValue="value" :allowEmpty="false"
        :aria-label="t('Filter tagihan')" @update:modelValue="setScope" />
      <span class="row" style="gap:.6rem"><Button :label="t('Gabungkan meja')" icon="pi pi-objects-column"
        severity="secondary" variant="outlined" @click="openMerge" /><span class="hint">{{ t('Diperbarui otomatis tiap 5 detik') }}</span></span></div>

    <div class="bgrid">
      <div v-for="b in bills" :key="b.id" class="bcard" :class="{ req: b.requested_at && b.status === 'open', dim: b.status !== 'open' }">
        <div class="bhead"><b>{{ title(b) }}</b><b>{{ where(b) }}</b><span class="muted">{{ hm(b.opened_at) }}</span>
          <span v-if="b.requested_at && b.status === 'open'" class="paytag">🔔 {{ t('Minta bill') }} {{ hm(b.requested_at) }}</span>
          <span v-if="b.status === 'paid'" class="paytag ok">{{ t('Lunas') }}</span><span v-else-if="b.status === 'void'" class="paytag">{{ t('Ditutup') }}</span></div>
        <p v-if="b.status === 'void' && b.close_reason" class="hint">{{ b.close_reason }}</p>

        <div v-for="g in groups(b)" :key="g.key" class="bgroup">
          <div class="bg-h"><b>{{ g.label }}</b><span>{{ rp(g.sum) }}</span></div>
          <div v-for="o in g.orders" :key="o.id" class="bord" :class="{ off: o.status === 'cancelled' }">
            <label v-if="b.status === 'open' && o.status !== 'cancelled' && liveOrders(b).length > 1" class="chk"><Checkbox v-model="sel[o.id]" binary :aria-label="t('Pilih pesanan {0}', o.order_no)" /></label>
            <div><span class="muted">#{{ o.order_no }} · {{ o.table_label }}<template v-if="o.source === 'online'"> ({{ o.pickup_by === 'courier' ? t('diambil kurir') : t('diambil pelanggan') }})</template> · {{ hm(o.created_at) }} · {{ STATUS()[o.status] }}</span>
              <ul><li v-for="(i, k) in o.items" :key="k">{{ i.qty }} × {{ i.name }}</li></ul><span v-if="o.note" class="hint">📝 {{ o.note }}</span></div>
            <span class="muted">{{ rp(o.total_idr) }}</span>
          </div>
        </div>
        <div v-if="b.status === 'open' && b.undo" class="row"><Button :label="t('Urungkan: {0}', b.undo.summary)" icon="pi pi-undo"
          severity="secondary" variant="outlined" size="small" @click="doUndo(b)" /></div>
        <div v-if="b.status === 'open' && selected(b).length" class="row"><Button :label="t('Pisahkan {0} pesanan terpilih', selected(b).length)"
          icon="pi pi-share-alt" severity="secondary" variant="outlined" size="small" @click="doSplit(b)" /></div>

        <div class="bfig">
          <div><span>{{ t('Subtotal') }}</span><span>{{ rp(b.figures.subtotal) }}</span></div>
          <div v-if="b.status === 'open'" class="drow"><span>{{ t('Diskon (Rp)') }}</span>
            <span class="row discount-row"><InputNumber v-model="disc[b.id]" :min="0" :useGrouping="true" class="discount-input"
              :aria-label="t('Diskon (Rp)')" @update:modelValue="discTouched[b.id] = true" /><Button v-if="discTouched[b.id]"
              :label="t('Terapkan')" icon="pi pi-check" size="small" @click="applyDisc(b)" /></span></div>
          <div v-else-if="b.figures.discount"><span>{{ t('Diskon') }}</span><span>− {{ rp(b.figures.discount) }}</span></div>
          <div v-if="Number(b.figures.service_pct) > 0"><span>{{ t('Biaya layanan') }} {{ Number(b.figures.service_pct) }}%</span><span>{{ rp(b.figures.service) }}</span></div>
          <div v-if="Number(b.figures.tax_pct) > 0"><span>{{ t('Pajak') }} {{ Number(b.figures.tax_pct) }}%</span><span>{{ rp(b.figures.tax) }}</span></div>
          <div class="btotal"><span>{{ t('Total') }}</span><span>{{ rp(b.figures.total) }}</span></div>
        </div>

        <div v-if="b.status === 'open'" class="bill-primary-actions">
          <Button :label="`${t('Bayar')} ${rp(total(b))}`" icon="pi pi-wallet" class="bill-pay-btn"
            :disabled="!liveOrders(b).length || total(b) <= 0 || busyBill === b.id" @click="openPay(b)" />
          <Button v-if="can.void()" :label="t('Tutup paksa')" icon="pi pi-ban" severity="danger" variant="outlined"
            :loading="busyBill === b.id" @click="doVoid(b)" />
        </div>

        <template v-if="b.status === 'paid'">
          <ul class="paylist"><li v-for="(p, i) in b.payments" :key="i">{{ METHODS()[p.method] }} · {{ rp(p.amount_idr) }}<template v-if="p.tendered_idr && p.tendered_idr > p.amount_idr"> ({{ t('diterima {0}', rp(p.tendered_idr)) }})</template></li></ul>
          <div v-if="can.void()" class="row"><Button :label="t('Batalkan pembayaran')" icon="pi pi-replay" severity="danger"
            variant="outlined" @click="doReopen(b)" /></div>
        </template>
        <details v-if="b.events?.length" class="bhist"><summary>{{ t('Riwayat tindakan') }} ({{ b.events.length }})</summary>
          <ul><li v-for="e in b.events" :key="e.id" :class="{ off: e.undone }">{{ hm(e.at) }} · {{ e.by || '—' }} · {{ e.summary }}<template v-if="e.undone"> ({{ t('diurungkan') }})</template></li></ul></details>
      </div>
      <p v-if="loaded && !bills.length" class="muted">{{ scope === 'open' ? t('Tidak ada tagihan terbuka.') : t('Belum ada tagihan yang ditutup hari ini.') }}</p>
    </div>

    <Modal ref="payModal">
      <div v-if="payBill && pay[payBill.id]" class="pay-sheet">
        <div class="pay-sheet-head">
          <div><span class="pay-kicker">{{ where(payBill) }}</span><h3>{{ t('Pembayaran {0}', title(payBill)) }}</h3></div>
          <Button icon="pi pi-times" severity="secondary" variant="text" rounded :aria-label="t('Tutup')" @click="closePay" />
        </div>
        <div class="pay-total-box"><span>{{ t('Total tagihan') }}</span><b>{{ rp(total(payBill)) }}</b></div>
        <div class="pay-rows">
          <div v-for="(r, i) in pay[payBill.id].rows" :key="i" class="prow pay-row">
            <Select v-model="r.method" :options="methodOptions" optionLabel="label" optionValue="value"
              class="pay-method" :aria-label="t('Metode pembayaran')" @update:modelValue="onMethod(payBill, r)" />
            <InputNumber v-model="r.amount" :min="0" :useGrouping="true" class="pay-amount"
              :placeholder="t('Nominal')" :aria-label="t('Nominal')" @update:modelValue="touch(payBill)" />
            <InputNumber v-if="r.method === 'cash'" v-model="r.tendered" :min="0" :useGrouping="true"
              class="pay-tendered" :placeholder="t('Uang diterima')" :aria-label="t('Uang diterima')"
              @update:modelValue="touch(payBill)" />
            <Button v-if="rest(payBill) > 0" :label="t('Isi sisa')" severity="secondary" variant="outlined" size="small"
              @click="fillRest(payBill, r)" />
            <Button v-if="pay[payBill.id].rows.length > 1" icon="pi pi-trash" severity="danger" variant="text" rounded size="small"
              :aria-label="t('Hapus metode pembayaran')" @click="delRow(payBill, i)" />
          </div>
        </div>
        <div class="pstat" :class="{ bad: rest(payBill) !== 0 }">
          <span>{{ rest(payBill) === 0 ? t('Pas ✔') : rest(payBill) > 0 ? t('Kurang {0}', rp(rest(payBill))) : t('Lebih {0}', rp(-rest(payBill))) }}</span>
          <span v-if="change(payBill) > 0">{{ t('Kembalian {0}', rp(change(payBill))) }}</span>
        </div>
        <div class="pay-sheet-actions">
          <Button :label="`${t('Bayar')} ${rp(total(payBill))}`" icon="pi pi-check-circle" :disabled="!canPay(payBill)"
            :loading="busyBill === payBill.id" class="pay-confirm" @click="doPay(payBill)" />
          <Button :label="t('Metode lain')" icon="pi pi-plus" severity="secondary" variant="outlined" @click="addRow(payBill)" />
        </div>
        <div v-if="otherOpen(payBill)" class="pay-sheet-secondary">
          <Button :label="t('Gabungkan ke tagihan lain')" icon="pi pi-link" severity="secondary" variant="text" size="small"
            @click="openMergeBill(payBill)" />
        </div>
      </div>
    </Modal>

    <Modal ref="mdlg"><form method="dialog" class="dlg" @submit.prevent="doMerge">
      <h3>{{ t('Gabungkan meja') }}</h3><p class="hint">{{ t('Pilih 2 meja atau lebih. Tagihannya dilebur jadi satu; pesanan baru dari meja mana pun ikut masuk ke tagihan ini.') }}</p>
      <div class="mpick"><label v-for="tb in mergeable" :key="tb.id"><Checkbox v-model="pick[tb.id]" binary /> <b>{{ tb.label }}</b>
        <span class="muted">{{ tableBill[tb.id] ? t('tagihan {0}', title(tableBill[tb.id])) : t('kosong') }}</span></label></div>
      <div v-if="nPick >= 2" class="mprev"><b>{{ t('Ringkasan') }}</b>
        <div v-for="r in preview.rows" :key="r.id">{{ r.label }} → {{ r.bill ? `${title(r.bill)} · ${rp(r.bill.figures.subtotal)}` : t('kosong') }}</div>
        <div>{{ t('Hasil: satu tagihan, subtotal {0}', rp(preview.sub)) }}</div></div>
      <div class="row dialog-actions"><Button type="submit" :label="t('Gabungkan {0} meja', nPick)" icon="pi pi-objects-column"
        :disabled="nPick < 2" /><Button type="button" :label="t('Batal')" severity="secondary" variant="outlined" @click="mdlg.close()" /></div>
    </form></Modal>

    <Modal ref="bdlg"><form method="dialog" class="dlg" @submit.prevent="doMergeBill">
      <h3>{{ t('Gabungkan ke tagihan lain') }}</h3>
      <p class="hint">{{ mbSrc ? t('Semua pesanan {0} ({1}) dipindahkan ke tagihan yang Anda pilih. Bisa diurungkan sebelum dibayar.', title(mbSrc), where(mbSrc)) : '' }}</p>
      <div class="mpick"><label v-for="x in mbOptions" :key="x.id"><RadioButton v-model="mbTarget" :value="x.id" name="merge-bill-target" /> <b>{{ title(x) }}</b> {{ where(x) }} <span class="muted">{{ rp(x.figures.subtotal) }}</span></label></div>
      <div class="row dialog-actions"><Button type="submit" :label="t('Gabungkan')" icon="pi pi-link" :disabled="!mbTarget" />
        <Button type="button" :label="t('Batal')" severity="secondary" variant="outlined" @click="bdlg.close()" /></div>
    </form></Modal>
  </div>
</template>
