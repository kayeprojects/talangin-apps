import { icons } from '../components/icons';
import { calculateBill, formatRupiah, parseCurrencyInput } from '../lib/calculator';
import { escapeHtml, generateId, showToast } from '../lib/dom';
import { getSavedPayerAccount, savePayerAccount } from '../lib/storage';
import type { Bill, BillCategory, BillItem, ScannedReceipt, SplitMethod } from '../types/bill';

export interface CreateBillInitial {
  existingBill?: Bill;
  category?: BillCategory;
  presetName?: string;
  scannedReceipt?: ScannedReceipt;
}

export interface CreateBillCallbacks {
  onOpenScan: () => void;
  onSaveBill: (bill: Bill) => void;
}

const CATEGORIES: { id: BillCategory; label: string }[] = [
  { id: 'makan', label: 'Makan' },
  { id: 'ngopi', label: 'Ngopi' },
  { id: 'trip', label: 'Trip' },
  { id: 'langganan', label: 'Langganan' },
  { id: 'lainnya', label: 'Lainnya' },
];

function createDraftBill(initial?: CreateBillInitial): Bill {
  if (initial?.existingBill) {
    return structuredClone(initial.existingBill);
  }

  const now = new Date().toISOString();
  const savedAccount = getSavedPayerAccount();
  const meId = generateId('p');

  if (initial?.scannedReceipt) {
    const rec = initial.scannedReceipt;
    const items: BillItem[] = rec.items.map((it) => ({
      id: generateId('it'),
      name: it.name,
      qty: it.qty,
      unitPrice: it.unitPrice,
      assigneeIds: [],
    }));

    return {
      id: generateId('bill'),
      name: rec.merchantName,
      category: 'makan',
      splitMethod: 'itemized',
      manualTotal: rec.subtotal,
      items,
      participants: [{ id: meId, name: 'Kamu', paid: true, customAmount: 0 }],
      payerId: meId,
      payerAccount: savedAccount,
      serviceCharge: { mode: 'fixed', value: rec.serviceCharge },
      tax: { mode: 'fixed', value: rec.tax },
      taxIncludesService: true,
      discount: { mode: 'fixed', value: rec.discount },
      createdAt: now,
      updatedAt: now,
    };
  }

  return {
    id: generateId('bill'),
    name: initial?.presetName ?? '',
    category: initial?.category ?? 'makan',
    splitMethod: 'itemized',
    manualTotal: 0,
    items: [
      { id: generateId('it'), name: '', qty: 1, unitPrice: 0, assigneeIds: [meId] },
    ],
    participants: [{ id: meId, name: 'Kamu', paid: true, customAmount: 0 }],
    payerId: meId,
    payerAccount: savedAccount,
    serviceCharge: { mode: 'percent', value: 0 },
    tax: { mode: 'percent', value: 0 },
    taxIncludesService: true,
    discount: { mode: 'fixed', value: 0 },
    createdAt: now,
    updatedAt: now,
  };
}

export function renderCreateBillView(
  container: HTMLElement,
  initial: CreateBillInitial | undefined,
  callbacks: CreateBillCallbacks
): void {
  const draft = createDraftBill(initial);
  const isEditing = Boolean(initial?.existingBill);
  let showAccountFields = Boolean(draft.payerAccount?.accountNumber);

  const updateLiveBar = () => {
    const calc = calculateBill(draft);
    const totalEl = container.querySelector('#liveGrandTotal');
    const subEl = container.querySelector('#liveSummarySub');
    if (totalEl) totalEl.textContent = formatRupiah(calc.grandTotal);
    if (subEl) {
      subEl.textContent = calc.validationMessage
        ? calc.validationMessage
        : `${draft.participants.length} orang • siap disimpan`;
      subEl.className = calc.validationMessage
        ? 'text-[11px] font-semibold text-amber'
        : 'text-[11px] font-semibold text-brand';
    }

    const desktopSubtotalEl = container.querySelector('#desktopLiveSubtotal');
    const desktopExtrasEl = container.querySelector('#desktopLiveExtras');
    const desktopDiscountEl = container.querySelector('#desktopLiveDiscount');
    const desktopTotalEl = container.querySelector('#desktopLiveGrandTotal');
    const desktopSubEl = container.querySelector('#desktopLiveSub');
    const desktopPeopleEl = container.querySelector('#desktopLivePeople');

    if (desktopSubtotalEl) desktopSubtotalEl.textContent = formatRupiah(calc.subtotal);
    if (desktopExtrasEl) {
      desktopExtrasEl.textContent = formatRupiah(calc.serviceAmount + calc.taxAmount);
    }
    if (desktopDiscountEl) {
      desktopDiscountEl.textContent = `-${formatRupiah(calc.discountAmount)}`;
    }
    if (desktopTotalEl) desktopTotalEl.textContent = formatRupiah(calc.grandTotal);
    if (desktopSubEl) {
      desktopSubEl.textContent = calc.validationMessage
        ? calc.validationMessage
        : `${draft.participants.length} orang • siap disimpan`;
      desktopSubEl.className = calc.validationMessage
        ? 'rounded-xl bg-amber-soft px-3 py-2 text-xs font-bold text-amber-950'
        : 'rounded-xl bg-brand-soft/70 px-3 py-2 text-xs font-bold text-emerald-950';
    }
    if (desktopPeopleEl) {
      desktopPeopleEl.innerHTML = calc.breakdowns
        .map(
          (b) => `
          <div class="flex items-center justify-between text-xs">
            <span class="truncate font-semibold text-ink">${escapeHtml(b.name)}</span>
            <span class="font-extrabold text-ink tabular-nums">${formatRupiah(b.total)}</span>
          </div>
        `
        )
        .join('');
    }

    const equalPreview = container.querySelector('#equalPerPersonPreview');
    if (equalPreview && draft.splitMethod === 'equal') {
      const firstShare = calc.breakdowns[0]?.total ?? 0;
      equalPreview.textContent = `${formatRupiah(firstShare)} / orang`;
    }

    const customStatus = container.querySelector('#customUnallocatedBanner');
    if (customStatus && draft.splitMethod === 'custom') {
      if (calc.customUnallocated === 0 && calc.grandTotal > 0) {
        customStatus.className = 'rounded-xl bg-brand-soft px-3 py-2 text-xs font-bold text-emerald-900';
        customStatus.textContent = '✓ Pas! Semua nominal sudah terbagi.';
      } else {
        customStatus.className = 'rounded-xl bg-amber-soft px-3 py-2 text-xs font-bold text-amber-950 tabular-nums';
        customStatus.textContent =
          calc.customUnallocated >= 0
            ? `Sisa belum dibagi: ${formatRupiah(calc.customUnallocated)}`
            : `Kelebihan: ${formatRupiah(Math.abs(calc.customUnallocated))}`;
      }
    }
  };

  const draw = () => {
    const calc = calculateBill(draft);

    container.innerHTML = `
      <div class="page-enter space-y-5 pb-28 md:pb-4">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h2 class="text-lg sm:text-xl font-extrabold text-ink">${isEditing ? 'Edit Patungan' : 'Catat Patungan'}</h2>
            <p class="text-xs sm:text-sm text-ink-muted">Isi detail tagihan, pajak, &amp; siapa ikut patungan</p>
          </div>
          ${
            !isEditing
              ? `
            <button
              type="button"
              id="openScanFromCreateBtn"
              class="pressable inline-flex items-center gap-1.5 rounded-xl bg-lime-accent px-3.5 py-2 text-xs font-extrabold text-ink"
            >
              ${icons.camera} Scan Struk
            </button>
          `
              : ''
          }
        </div>

        <div class="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          <!-- Left Column: Info, Participants, Items / Split Mode -->
          <div class="space-y-5 lg:col-span-7 xl:col-span-8">
            <!-- Basic Info -->
            <section class="rounded-3xl border border-border bg-surface p-4 sm:p-5 space-y-3.5">
              <div>
                <label for="billNameInput" class="mb-1 block text-xs font-bold text-ink-muted">Nama Patungan</label>
                <input
                  id="billNameInput"
                  type="text"
                  value="${escapeHtml(draft.name)}"
                  placeholder="Misal: Makan di Blok M"
                  class="w-full rounded-xl border border-border bg-canvas px-3.5 py-2.5 text-sm font-bold text-ink placeholder:text-zinc-400 focus:border-brand focus:outline-none"
                />
              </div>

              <div>
                <span class="mb-1.5 block text-xs font-bold text-ink-muted">Kategori</span>
                <div class="flex flex-wrap gap-1.5">
                  ${CATEGORIES.map(
                    (c) => `
                    <button
                      type="button"
                      data-cat="${c.id}"
                      aria-pressed="${draft.category === c.id}"
                      class="pressable rounded-full px-3 py-1 text-xs font-bold ${
                        draft.category === c.id
                          ? 'bg-ink text-white'
                          : 'border border-border bg-canvas text-ink-muted'
                      }"
                    >
                      ${c.label}
                    </button>
                  `
                  ).join('')}
                </div>
              </div>
            </section>

            <!-- Participants & Payer -->
            <section class="rounded-3xl border border-border bg-surface p-4 sm:p-5 space-y-3">
              <div class="flex items-center justify-between">
                <label for="friendNameInput" class="text-xs font-bold text-ink-muted">
                  Peserta Patungan (${draft.participants.length})
                </label>
                <span class="text-[11px] font-medium text-ink-muted">Tap bintang = yang talangin</span>
              </div>

              <div class="flex gap-2">
                <input
                  id="friendNameInput"
                  type="text"
                  placeholder="Tambah nama teman..."
                  class="min-w-0 flex-1 rounded-xl border border-border bg-canvas px-3.5 py-2.5 text-sm font-semibold text-ink placeholder:text-zinc-400 focus:border-brand focus:outline-none"
                />
                <button
                  type="button"
                  id="addFriendBtn"
                  class="pressable shrink-0 rounded-xl bg-ink px-4 py-2.5 text-xs font-extrabold text-white"
                >
                  + Tambah
                </button>
              </div>

              <div class="flex flex-wrap gap-2">
                ${draft.participants
                  .map((p) => {
                    const isPayer = p.id === draft.payerId;
                    return `
                      <div class="inline-flex items-center gap-1 rounded-full border pl-2.5 pr-1.5 py-1 text-xs font-bold ${
                        isPayer
                          ? 'border-emerald-300 bg-brand-soft text-emerald-950'
                          : 'border-border bg-canvas text-ink'
                      }">
                        <button
                          type="button"
                          data-set-payer="${escapeHtml(p.id)}"
                          title="Jadikan yang talangin"
                          aria-label="Jadikan ${escapeHtml(p.name)} yang talangin"
                          class="pressable text-[11px] ${isPayer ? 'text-brand' : 'text-zinc-400'}"
                        >
                          ${isPayer ? '★' : '☆'}
                        </button>
                        <span>${escapeHtml(p.name)}</span>
                        ${
                          draft.participants.length > 1
                            ? `
                          <button
                            type="button"
                            data-remove-participant="${escapeHtml(p.id)}"
                            aria-label="Hapus ${escapeHtml(p.name)}"
                            class="ml-0.5 flex h-5 w-5 items-center justify-center rounded-full text-zinc-400 hover:bg-coral-soft hover:text-coral"
                          >
                            ×
                          </button>
                        `
                            : ''
                        }
                      </div>
                    `;
                  })
                  .join('')}
              </div>

              <!-- Optional Payer Account -->
              <div class="pt-1">
                <button
                  type="button"
                  id="toggleAccountBtn"
                  class="text-xs font-bold text-brand hover:underline"
                >
                  ${showAccountFields ? '− Sembunyikan info rekening/e-wallet' : '+ Tambah info rekening / e-wallet (buat WA)'}
                </button>

                ${
                  showAccountFields
                    ? `
                  <div class="mt-2.5 grid grid-cols-1 gap-2.5 rounded-2xl border border-border bg-canvas p-3 sm:grid-cols-3">
                    <div>
                      <label for="accMethodInput" class="block text-[10px] font-bold text-ink-muted">Bank / Wallet</label>
                      <input
                        id="accMethodInput"
                        type="text"
                        value="${escapeHtml(draft.payerAccount?.method ?? 'BCA')}"
                        placeholder="BCA / GoPay"
                        class="mt-1 w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-bold text-ink focus:border-brand focus:outline-none"
                      />
                    </div>
                    <div>
                      <label for="accNumberInput" class="block text-[10px] font-bold text-ink-muted">Nomor Rekening / HP</label>
                      <input
                        id="accNumberInput"
                        type="text"
                        value="${escapeHtml(draft.payerAccount?.accountNumber ?? '')}"
                        placeholder="Contoh: 8820192831"
                        class="mt-1 w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-bold text-ink tabular-nums focus:border-brand focus:outline-none"
                      />
                    </div>
                    <div>
                      <label for="accNameInput" class="block text-[10px] font-bold text-ink-muted">Atas Nama (Opsional)</label>
                      <input
                        id="accNameInput"
                        type="text"
                        value="${escapeHtml(draft.payerAccount?.accountName ?? '')}"
                        placeholder="Nama pemilik rekening"
                        class="mt-1 w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-bold text-ink focus:border-brand focus:outline-none"
                      />
                    </div>
                  </div>
                `
                    : ''
                }
              </div>
            </section>

            <!-- Split Method Tabs -->
            <section class="rounded-3xl border border-border bg-surface p-4 sm:p-5 space-y-4">
              <div>
                <span class="mb-2 block text-xs font-bold text-ink-muted">Cara Bagi</span>
                <div class="grid grid-cols-3 gap-1.5 rounded-2xl bg-surface-subtle p-1" role="tablist">
                  ${(
                    [
                      { id: 'itemized', label: 'Per Item' },
                      { id: 'equal', label: 'Bagi Rata' },
                      { id: 'custom', label: 'Custom' },
                    ] as const
                  )
                    .map(
                      (m) => `
                    <button
                      type="button"
                      role="tab"
                      aria-selected="${draft.splitMethod === m.id}"
                      data-split-method="${m.id}"
                      class="pressable rounded-xl py-2 text-xs font-extrabold ${
                        draft.splitMethod === m.id
                          ? 'bg-surface text-ink shadow-xs'
                          : 'text-ink-muted'
                      }"
                    >
                      ${m.label}
                    </button>
                  `
                    )
                    .join('')}
                </div>
              </div>

              ${
                draft.splitMethod === 'itemized'
                  ? `
                <div class="space-y-3">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-bold text-ink-muted">Daftar Menu / Item (${draft.items.length})</span>
                    <button
                      type="button"
                      id="addItemBtn"
                      class="pressable inline-flex items-center gap-1 rounded-xl bg-ink px-3 py-1.5 text-xs font-bold text-white"
                    >
                      ${icons.plus} Tambah Item
                    </button>
                  </div>

                  <div class="space-y-2.5">
                    ${draft.items
                      .map((item, idx) => {
                        const allAssigned =
                          draft.participants.length > 0 &&
                          draft.participants.every((p) => item.assigneeIds.includes(p.id));
                        return `
                          <div class="rounded-2xl border border-border bg-canvas p-3 sm:p-4 space-y-2.5">
                            <div class="grid grid-cols-12 gap-2 items-end">
                              <div class="col-span-10 md:col-span-5">
                                <label class="block text-[10px] font-bold text-ink-muted md:mb-1">Nama Menu / Item</label>
                                <input
                                  type="text"
                                  data-item-field="name"
                                  data-item-idx="${idx}"
                                  value="${escapeHtml(item.name)}"
                                  placeholder="Nama menu / item"
                                  class="w-full rounded-xl border border-border bg-surface px-3 py-2 text-xs font-bold text-ink focus:border-brand focus:outline-none"
                                />
                              </div>

                              <div class="col-span-2 flex justify-end md:order-5 md:col-span-1">
                                <button
                                  type="button"
                                  data-remove-item="${idx}"
                                  aria-label="Hapus item"
                                  class="pressable flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-ink-muted hover:bg-coral-soft hover:text-coral"
                                >
                                  ${icons.trash}
                                </button>
                              </div>

                              <div class="col-span-3 md:col-span-2">
                                <label class="block text-[10px] font-bold text-ink-muted">Qty</label>
                                <input
                                  type="number"
                                  min="1"
                                  step="1"
                                  data-item-field="qty"
                                  data-item-idx="${idx}"
                                  value="${item.qty}"
                                  class="mt-1 w-full rounded-xl border border-border bg-surface px-2.5 py-2 text-xs font-bold text-ink tabular-nums focus:border-brand focus:outline-none"
                                />
                              </div>

                              <div class="col-span-5 md:col-span-2">
                                <label class="block text-[10px] font-bold text-ink-muted">Harga</label>
                                <input
                                  type="text"
                                  inputmode="numeric"
                                  data-item-field="unitPrice"
                                  data-item-idx="${idx}"
                                  value="${item.unitPrice || ''}"
                                  placeholder="25000"
                                  class="mt-1 w-full rounded-xl border border-border bg-surface px-2.5 py-2 text-xs font-bold text-ink tabular-nums focus:border-brand focus:outline-none"
                                />
                              </div>

                              <div class="col-span-4 md:col-span-2 text-right pb-1.5">
                                <span class="block text-[10px] font-semibold text-ink-muted">Total</span>
                                <span data-item-line-total="${idx}" class="text-xs font-extrabold text-ink tabular-nums">
                                  ${formatRupiah(Math.round(item.qty * item.unitPrice))}
                                </span>
                              </div>
                            </div>

                            <div>
                              <div class="mb-1.5 flex items-center justify-between">
                                <span class="text-[10px] font-bold uppercase tracking-wide text-ink-muted">Siapa yang pesan?</span>
                                <button
                                  type="button"
                                  data-assign-all="${idx}"
                                  class="text-[11px] font-bold text-brand hover:underline"
                                >
                                  ${allAssigned ? 'Kosongkan' : 'Pilih Semua'}
                                </button>
                              </div>
                              <div class="flex flex-wrap gap-1.5">
                                ${draft.participants
                                  .map((p) => {
                                    const selected = item.assigneeIds.includes(p.id);
                                    return `
                                      <button
                                        type="button"
                                        data-toggle-assignee="${idx}:${escapeHtml(p.id)}"
                                        aria-pressed="${selected}"
                                        class="pressable rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                          selected
                                            ? 'bg-brand text-white'
                                            : 'border border-border bg-surface text-ink-muted'
                                        }"
                                      >
                                        ${escapeHtml(p.name)}
                                      </button>
                                    `;
                                  })
                                  .join('')}
                              </div>
                            </div>
                          </div>
                        `;
                      })
                      .join('')}
                  </div>
                </div>
              `
                  : ''
              }

              ${
                draft.splitMethod === 'equal'
                  ? `
                <div class="space-y-3">
                  <div>
                    <label for="manualTotalInput" class="mb-1 block text-xs font-bold text-ink-muted">Subtotal Tagihan (Sebelum Pajak/Service)</label>
                    <input
                      id="manualTotalInput"
                      type="text"
                      inputmode="numeric"
                      value="${draft.manualTotal || ''}"
                      placeholder="Contoh: 150000"
                      class="w-full rounded-xl border border-border bg-canvas px-3.5 py-3 text-base font-extrabold text-ink tabular-nums focus:border-brand focus:outline-none"
                    />
                  </div>
                  <div class="flex items-center justify-between rounded-2xl bg-brand-soft/60 px-3.5 py-2.5 text-xs">
                    <span class="font-bold text-emerald-950">Estimasi per orang (${draft.participants.length} org)</span>
                    <span id="equalPerPersonPreview" class="font-extrabold text-emerald-950 tabular-nums">
                      ${formatRupiah(calc.breakdowns[0]?.total ?? 0)} / orang
                    </span>
                  </div>
                </div>
              `
                  : ''
              }

              ${
                draft.splitMethod === 'custom'
                  ? `
                <div class="space-y-3">
                  <div>
                    <label for="manualTotalInput" class="mb-1 block text-xs font-bold text-ink-muted">Subtotal Tagihan</label>
                    <input
                      id="manualTotalInput"
                      type="text"
                      inputmode="numeric"
                      value="${draft.manualTotal || ''}"
                      placeholder="Contoh: 150000"
                      class="w-full rounded-xl border border-border bg-canvas px-3.5 py-3 text-base font-extrabold text-ink tabular-nums focus:border-brand focus:outline-none"
                    />
                  </div>

                  <div id="customUnallocatedBanner" class="rounded-xl px-3 py-2 text-xs font-bold tabular-nums ${
                    calc.customUnallocated === 0 && calc.grandTotal > 0
                      ? 'bg-brand-soft text-emerald-900'
                      : 'bg-amber-soft text-amber-950'
                  }">
                    ${
                      calc.customUnallocated === 0 && calc.grandTotal > 0
                        ? '✓ Pas! Semua nominal sudah terbagi.'
                        : calc.customUnallocated >= 0
                          ? `Sisa belum dibagi: ${formatRupiah(calc.customUnallocated)}`
                          : `Kelebihan: ${formatRupiah(Math.abs(calc.customUnallocated))}`
                    }
                  </div>

                  <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    ${draft.participants
                      .map(
                        (p) => `
                      <div class="flex items-center justify-between gap-3 rounded-xl border border-border bg-canvas px-3 py-2">
                        <span class="truncate text-xs font-bold text-ink">${escapeHtml(p.name)}</span>
                        <input
                          type="text"
                          inputmode="numeric"
                          data-custom-amount="${escapeHtml(p.id)}"
                          value="${p.customAmount || ''}"
                          placeholder="0"
                          aria-label="Nominal ${escapeHtml(p.name)}"
                          class="w-32 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-right text-xs font-extrabold text-ink tabular-nums focus:border-brand focus:outline-none"
                        />
                      </div>
                    `
                      )
                      .join('')}
                  </div>
                </div>
              `
                  : ''
              }
            </section>
          </div>

          <!-- Right Column: Tax/Service/Discount + Desktop Live Summary -->
          <div class="space-y-5 lg:col-span-5 xl:col-span-4 lg:sticky lg:top-24">
            <!-- Tax, Service, Discount -->
            <section class="rounded-3xl border border-border bg-surface p-4 sm:p-5 space-y-3">
              <div class="flex items-center justify-between gap-2">
                <h3 class="text-xs font-extrabold uppercase tracking-wide text-ink-muted">Service, Pajak &amp; Diskon</h3>
                <div class="flex gap-1.5">
                  <button type="button" id="presetPb1Btn" class="pressable rounded-lg bg-surface-subtle px-2 py-1 text-[11px] font-bold text-ink">
                    +PB1 10%
                  </button>
                  <button type="button" id="presetServiceBtn" class="pressable rounded-lg bg-surface-subtle px-2 py-1 text-[11px] font-bold text-ink">
                    +Service 5%
                  </button>
                </div>
              </div>

              ${(['serviceCharge', 'tax', 'discount'] as const)
                .map((key) => {
                  const cfg = draft[key];
                  const label =
                    key === 'serviceCharge'
                      ? 'Service Charge'
                      : key === 'tax'
                        ? 'Pajak / PB1 / PPN'
                        : 'Diskon / Promo';
                  return `
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-xs font-bold text-ink">${label}</span>
                      <div class="flex items-center gap-1.5">
                        <div class="flex rounded-lg border border-border bg-canvas p-0.5 text-[11px] font-bold">
                          <button
                            type="button"
                            data-charge-mode="${key}:percent"
                            class="rounded-md px-2 py-1 ${cfg.mode === 'percent' ? 'bg-ink text-white' : 'text-ink-muted'}"
                          >
                            %
                          </button>
                          <button
                            type="button"
                            data-charge-mode="${key}:fixed"
                            class="rounded-md px-2 py-1 ${cfg.mode === 'fixed' ? 'bg-ink text-white' : 'text-ink-muted'}"
                          >
                            Rp
                          </button>
                        </div>
                        <input
                          type="text"
                          inputmode="decimal"
                          data-charge-val="${key}"
                          value="${cfg.value || ''}"
                          placeholder="0"
                          aria-label="${label}"
                          class="w-24 rounded-lg border border-border bg-canvas px-2.5 py-1.5 text-right text-xs font-extrabold text-ink tabular-nums focus:border-brand focus:outline-none"
                        />
                      </div>
                    </div>
                  `;
                })
                .join('')}

              <label class="flex cursor-pointer items-center gap-2 pt-1 text-xs font-medium text-ink-muted">
                <input
                  id="taxIncludesServiceToggle"
                  type="checkbox"
                  ${draft.taxIncludesService ? 'checked' : ''}
                  class="h-4 w-4 rounded accent-brand"
                />
                <span>Hitung PB1/Pajak setelah Service Charge (standar resto)</span>
              </label>
            </section>

            <!-- Tablet/Desktop Live Summary Card -->
            <section class="hidden md:block rounded-3xl border border-border bg-surface p-5 space-y-4 shadow-xs">
              <div class="flex items-center justify-between">
                <h3 class="text-xs font-extrabold uppercase tracking-wide text-ink-muted">Ringkasan Live</h3>
                <span class="text-xs font-bold text-ink-muted">${draft.participants.length} peserta</span>
              </div>

              <div class="space-y-1.5 text-xs">
                <div class="flex justify-between text-ink-muted">
                  <span>Subtotal</span>
                  <span id="desktopLiveSubtotal" class="font-bold text-ink tabular-nums">${formatRupiah(calc.subtotal)}</span>
                </div>
                <div class="flex justify-between text-ink-muted">
                  <span>Service + Pajak</span>
                  <span id="desktopLiveExtras" class="font-bold text-ink tabular-nums">${formatRupiah(calc.serviceAmount + calc.taxAmount)}</span>
                </div>
                <div class="flex justify-between text-brand">
                  <span>Diskon</span>
                  <span id="desktopLiveDiscount" class="font-bold tabular-nums">-${formatRupiah(calc.discountAmount)}</span>
                </div>
                <div class="flex justify-between border-t border-border pt-2.5 text-base font-extrabold text-ink">
                  <span>Grand Total</span>
                  <span id="desktopLiveGrandTotal" class="tabular-nums">${formatRupiah(calc.grandTotal)}</span>
                </div>
              </div>

              <div id="desktopLivePeople" class="space-y-1.5 border-t border-dashed border-border pt-3">
                ${calc.breakdowns
                  .map(
                    (b) => `
                    <div class="flex items-center justify-between text-xs">
                      <span class="truncate font-semibold text-ink">${escapeHtml(b.name)}</span>
                      <span class="font-extrabold text-ink tabular-nums">${formatRupiah(b.total)}</span>
                    </div>
                  `
                  )
                  .join('')}
              </div>

              <div id="desktopLiveSub" class="${
                calc.validationMessage
                  ? 'rounded-xl bg-amber-soft px-3 py-2 text-xs font-bold text-amber-950'
                  : 'rounded-xl bg-brand-soft/70 px-3 py-2 text-xs font-bold text-emerald-950'
              }">
                ${escapeHtml(calc.validationMessage ?? `${draft.participants.length} orang • siap disimpan`)}
              </div>

              <button
                type="button"
                id="desktopSaveBillBtn"
                class="pressable hover-lift w-full rounded-2xl bg-brand px-5 py-3.5 text-sm font-extrabold text-white shadow-sm"
              >
                ${isEditing ? 'Simpan Perubahan' : 'Simpan Tagihan'}
              </button>
            </section>
          </div>
        </div>
      </div>

      <!-- Mobile Sticky Bottom Action Bar -->
      <div class="safe-pb md:hidden fixed bottom-16 left-0 right-0 z-20 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur-md">
        <div class="flex items-center justify-between gap-3">
          <div class="min-w-0">
            <p class="text-[11px] font-bold uppercase tracking-wide text-ink-muted">Grand Total</p>
            <p id="liveGrandTotal" class="text-lg font-extrabold text-ink tabular-nums">${formatRupiah(calc.grandTotal)}</p>
            <p id="liveSummarySub" class="${
              calc.validationMessage ? 'text-[11px] font-semibold text-amber' : 'text-[11px] font-semibold text-brand'
            }">
              ${escapeHtml(calc.validationMessage ?? `${draft.participants.length} orang • siap disimpan`)}
            </p>
          </div>
          <button
            type="button"
            id="saveBillBtn"
            class="pressable shrink-0 rounded-2xl bg-brand px-5 py-3 text-sm font-extrabold text-white shadow-sm"
          >
            ${isEditing ? 'Simpan Perubahan' : 'Simpan Tagihan'}
          </button>
        </div>
      </div>
    `;

    // Bind events
    container.querySelector('#openScanFromCreateBtn')?.addEventListener('click', callbacks.onOpenScan);

    container.querySelector<HTMLInputElement>('#billNameInput')?.addEventListener('input', (e) => {
      draft.name = (e.target as HTMLInputElement).value;
    });

    container.querySelectorAll<HTMLButtonElement>('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.category = btn.dataset.cat as BillCategory;
        draw();
      });
    });

    const addFriendAction = () => {
      const input = container.querySelector<HTMLInputElement>('#friendNameInput');
      if (!input) return;
      const name = input.value.trim();
      if (!name) return;

      const exists = draft.participants.some((p) => p.name.toLowerCase() === name.toLowerCase());
      if (exists) {
        showToast(`Nama "${name}" udah ada nih!`, 'error');
        return;
      }

      draft.participants.push({
        id: generateId('p'),
        name,
        paid: false,
        customAmount: 0,
      });
      input.value = '';
      draw();
      container.querySelector<HTMLInputElement>('#friendNameInput')?.focus();
    };

    container.querySelector('#addFriendBtn')?.addEventListener('click', addFriendAction);
    container.querySelector<HTMLInputElement>('#friendNameInput')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addFriendAction();
      }
    });

    container.querySelectorAll<HTMLButtonElement>('[data-set-payer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.setPayer;
        if (!pid) return;
        draft.payerId = pid;
        const p = draft.participants.find((x) => x.id === pid);
        if (p) p.paid = true;
        draw();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-remove-participant]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.removeParticipant;
        if (!pid || draft.participants.length <= 1) return;
        draft.participants = draft.participants.filter((p) => p.id !== pid);
        if (draft.payerId === pid) {
          draft.payerId = draft.participants[0].id;
          draft.participants[0].paid = true;
        }
        draft.items.forEach((it) => {
          it.assigneeIds = it.assigneeIds.filter((id) => id !== pid);
        });
        draw();
      });
    });

    container.querySelector('#toggleAccountBtn')?.addEventListener('click', () => {
      showAccountFields = !showAccountFields;
      draw();
    });

    const syncAccount = () => {
      const method = container.querySelector<HTMLInputElement>('#accMethodInput')?.value.trim() || 'BCA';
      const accountNumber = container.querySelector<HTMLInputElement>('#accNumberInput')?.value.trim() || '';
      const accountName = container.querySelector<HTMLInputElement>('#accNameInput')?.value.trim() || '';
      draft.payerAccount = { method, accountNumber, accountName };
    };
    container.querySelector('#accMethodInput')?.addEventListener('input', syncAccount);
    container.querySelector('#accNumberInput')?.addEventListener('input', syncAccount);
    container.querySelector('#accNameInput')?.addEventListener('input', syncAccount);

    container.querySelectorAll<HTMLButtonElement>('[data-split-method]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.splitMethod = btn.dataset.splitMethod as SplitMethod;
        draw();
      });
    });

    container.querySelector('#addItemBtn')?.addEventListener('click', () => {
      draft.items.push({
        id: generateId('it'),
        name: '',
        qty: 1,
        unitPrice: 0,
        assigneeIds: draft.participants.map((p) => p.id),
      });
      draw();
    });

    container.querySelectorAll<HTMLButtonElement>('[data-remove-item]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.removeItem);
        draft.items.splice(idx, 1);
        draw();
      });
    });

    container.querySelectorAll<HTMLInputElement>('[data-item-field]').forEach((input) => {
      input.addEventListener('input', () => {
        const idx = Number(input.dataset.itemIdx);
        const item = draft.items[idx];
        if (!item) return;

        const field = input.dataset.itemField;
        if (field === 'name') {
          item.name = input.value;
        } else if (field === 'qty') {
          const parsed = Number.parseFloat(input.value);
          item.qty = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
        } else if (field === 'unitPrice') {
          item.unitPrice = parseCurrencyInput(input.value);
        }

        const lineTotalEl = container.querySelector(`[data-item-line-total="${idx}"]`);
        if (lineTotalEl) {
          lineTotalEl.textContent = formatRupiah(Math.round(item.qty * item.unitPrice));
        }
        updateLiveBar();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-assign-all]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.assignAll);
        const item = draft.items[idx];
        if (!item) return;
        const allAssigned = draft.participants.every((p) => item.assigneeIds.includes(p.id));
        item.assigneeIds = allAssigned ? [] : draft.participants.map((p) => p.id);
        draw();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-toggle-assignee]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [idxStr, pid] = (btn.dataset.toggleAssignee || '').split(':');
        const item = draft.items[Number(idxStr)];
        if (!item || !pid) return;
        if (item.assigneeIds.includes(pid)) {
          item.assigneeIds = item.assigneeIds.filter((id) => id !== pid);
        } else {
          item.assigneeIds.push(pid);
        }
        draw();
      });
    });

    container.querySelector<HTMLInputElement>('#manualTotalInput')?.addEventListener('input', (e) => {
      draft.manualTotal = parseCurrencyInput((e.target as HTMLInputElement).value);
      updateLiveBar();
    });

    container.querySelectorAll<HTMLInputElement>('[data-custom-amount]').forEach((input) => {
      input.addEventListener('input', () => {
        const pid = input.dataset.customAmount;
        const p = draft.participants.find((x) => x.id === pid);
        if (!p) return;
        p.customAmount = parseCurrencyInput(input.value);
        updateLiveBar();
      });
    });

    container.querySelector('#presetPb1Btn')?.addEventListener('click', () => {
      draft.tax = { mode: 'percent', value: 10 };
      draw();
    });

    container.querySelector('#presetServiceBtn')?.addEventListener('click', () => {
      draft.serviceCharge = { mode: 'percent', value: 5 };
      draw();
    });

    container.querySelectorAll<HTMLButtonElement>('[data-charge-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [key, mode] = (btn.dataset.chargeMode || '').split(':') as [
          'serviceCharge' | 'tax' | 'discount',
          'percent' | 'fixed',
        ];
        if (!key || !mode) return;
        draft[key] = { mode, value: 0 };
        draw();
      });
    });

    container.querySelectorAll<HTMLInputElement>('[data-charge-val]').forEach((input) => {
      input.addEventListener('input', () => {
        const key = input.dataset.chargeVal as 'serviceCharge' | 'tax' | 'discount';
        const cfg = draft[key];
        if (!cfg) return;
        if (cfg.mode === 'percent') {
          const num = Number.parseFloat(input.value.replace(',', '.'));
          cfg.value = Number.isFinite(num) && num >= 0 ? Math.min(100, num) : 0;
        } else {
          cfg.value = parseCurrencyInput(input.value);
        }
        updateLiveBar();
      });
    });

    container.querySelector<HTMLInputElement>('#taxIncludesServiceToggle')?.addEventListener('change', (e) => {
      draft.taxIncludesService = (e.target as HTMLInputElement).checked;
      updateLiveBar();
    });

    const handleSaveBill = () => {
      if (!draft.name.trim()) {
        showToast('Kasih nama patungannya dulu dong!', 'error');
        container.querySelector<HTMLInputElement>('#billNameInput')?.focus();
        return;
      }

      if (draft.splitMethod === 'itemized') {
        draft.items = draft.items.filter((i) => i.name.trim() && i.unitPrice > 0);
      }

      const finalCalc = calculateBill(draft);
      if (!finalCalc.isValid) {
        showToast(finalCalc.validationMessage || 'Cek lagi data tagihannya ya!', 'error');
        return;
      }

      if (draft.payerAccount?.accountNumber) {
        savePayerAccount(draft.payerAccount);
      }

      draft.name = draft.name.trim();
      callbacks.onSaveBill(draft);
    };

    container.querySelector('#saveBillBtn')?.addEventListener('click', handleSaveBill);
    container.querySelector('#desktopSaveBillBtn')?.addEventListener('click', handleSaveBill);
  };

  draw();
}
