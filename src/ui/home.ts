import { icons } from '../components/icons';
import { calculateBill, formatRupiah } from '../lib/calculator';
import { escapeHtml } from '../lib/dom';
import type { Bill, BillCategory } from '../types/bill';

export interface HomeCallbacks {
  onOpenScan: () => void;
  onCreateManual: (category?: BillCategory, presetName?: string) => void;
  onOpenBill: (billId: string) => void;
  onViewAllBills: () => void;
  onLoadSample: () => void;
}

const QUICK_CATEGORIES: { category: BillCategory; label: string; preset: string; emoji: string }[] = [
  { category: 'makan', label: 'Makan Bareng', preset: 'Makan Bareng', emoji: '🍜' },
  { category: 'ngopi', label: 'Ngopi / Cafe', preset: 'Ngopi Bareng', emoji: '☕' },
  { category: 'trip', label: 'Jalan-jalan', preset: 'Patungan Trip', emoji: '🚗' },
  { category: 'langganan', label: 'Langganan', preset: 'Patungan Streaming', emoji: '📺' },
];

export function renderHomeView(
  container: HTMLElement,
  bills: Bill[],
  callbacks: HomeCallbacks
): void {
  let outstandingTotal = 0;
  let outstandingPeopleCount = 0;

  for (const bill of bills) {
    const calc = calculateBill(bill);
    for (const b of calc.breakdowns) {
      if (!b.paid && b.participantId !== bill.payerId) {
        outstandingTotal += b.total;
        outstandingPeopleCount += 1;
      }
    }
  }

  const recentBills = bills.slice(0, 6);

  container.innerHTML = `
    <div class="page-enter grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      <!-- Left Column: Outstanding, Hero, Quick Categories -->
      <div class="space-y-5 lg:col-span-5">
        ${
          outstandingTotal > 0
            ? `
          <section class="rounded-2xl border border-emerald-200 bg-brand-soft/70 p-4 sm:p-5">
            <div class="flex items-center justify-between gap-3">
              <div>
                <p class="text-xs font-bold uppercase tracking-wider text-emerald-900/70">Belum Balik ke Kamu</p>
                <p class="mt-0.5 text-2xl font-extrabold text-emerald-950 tabular-nums">${formatRupiah(outstandingTotal)}</p>
                <p class="mt-0.5 text-xs font-medium text-emerald-900">Dari ${outstandingPeopleCount} orang yang belum bayar</p>
              </div>
              <button type="button" data-action="view-all" class="pressable rounded-xl bg-white px-3 py-2 text-xs font-bold text-emerald-900 shadow-xs border border-emerald-200">
                Cek Tagihan
              </button>
            </div>
          </section>
        `
            : ''
        }

        <!-- Hero Actions -->
        <section class="rounded-3xl bg-ink p-5 sm:p-6 text-white shadow-sm">
          <div class="flex items-start justify-between gap-3">
            <div>
              <span class="inline-flex items-center gap-1 rounded-full bg-lime-accent px-2.5 py-0.5 text-[11px] font-extrabold text-ink">
                ${icons.sparkle} AI Struk Parser
              </span>
              <h2 class="mt-2.5 text-xl sm:text-2xl font-extrabold leading-snug">
                Foto struk, beres dalam hitungan detik.
              </h2>
              <p class="mt-1.5 text-xs sm:text-sm leading-relaxed text-zinc-300">
                Otomatis baca menu, PB1, service charge, &amp; diskon. Tinggal tap siapa pesan apa.
              </p>
            </div>
          </div>

          <div class="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              data-action="scan"
              class="pressable hover-lift flex items-center justify-center gap-2 rounded-2xl bg-lime-accent px-4 py-3.5 text-sm font-extrabold text-ink"
            >
              ${icons.camera}
              <span>Scan Struk AI</span>
            </button>
            <button
              type="button"
              data-action="manual"
              class="pressable flex items-center justify-center gap-2 rounded-2xl border border-zinc-700 bg-zinc-800/80 px-4 py-3.5 text-sm font-bold text-white"
            >
              ${icons.plus}
              <span>Catat Manual</span>
            </button>
          </div>
        </section>

        <!-- Quick Presets -->
        <section>
          <div class="mb-2.5 flex items-center justify-between">
            <h3 class="text-sm font-bold text-ink">Mulai Cepat</h3>
            <span class="text-xs font-medium text-ink-muted">Pilih kategori</span>
          </div>
          <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-2">
            ${QUICK_CATEGORIES.map(
              (item) => `
              <button
                type="button"
                data-category="${item.category}"
                data-preset="${escapeHtml(item.preset)}"
                class="pressable hover-lift flex items-center gap-3 rounded-2xl border border-border bg-surface p-3.5 text-left"
              >
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-subtle text-lg" aria-hidden="true">${item.emoji}</span>
                <span class="text-sm font-bold text-ink">${escapeHtml(item.label)}</span>
              </button>
            `
            ).join('')}
          </div>
        </section>
      </div>

      <!-- Right Column: Recent Bills -->
      <section class="lg:col-span-7 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-sm sm:text-base font-extrabold text-ink">Patungan Terbaru</h3>
          ${
            bills.length > 0
              ? `<button type="button" data-action="view-all" class="text-xs font-bold text-brand hover:underline">Lihat semua (${bills.length})</button>`
              : ''
          }
        </div>

        ${
          recentBills.length === 0
            ? `
          <div class="rounded-3xl border border-dashed border-zinc-300 bg-surface p-8 sm:p-10 text-center">
            <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-subtle text-ink-muted">
              ${icons.receipt}
            </div>
            <p class="mt-3 text-sm font-bold text-ink">Belum ada patungan nih</p>
            <p class="mt-1 text-xs leading-relaxed text-ink-muted max-w-xs mx-auto">
              Foto struk atau catat manual biar gak ada yang lupa bayar.
            </p>
            <button
              type="button"
              data-action="load-sample"
              class="pressable mt-4 inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-subtle px-4 py-2.5 text-xs font-bold text-ink"
            >
              ${icons.sparkle} Coba Data Contoh
            </button>
          </div>
        `
            : `
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            ${recentBills
              .map((bill) => {
                const calc = calculateBill(bill);
                const paidCount = calc.breakdowns.filter((b) => b.paid).length;
                const totalCount = calc.breakdowns.length;
                const allPaid = totalCount > 0 && paidCount === totalCount;
                const dateLabel = new Date(bill.createdAt).toLocaleDateString('id-ID', {
                  day: 'numeric',
                  month: 'short',
                });
                return `
                  <button
                    type="button"
                    data-bill-id="${escapeHtml(bill.id)}"
                    class="pressable hover-lift flex w-full items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4 text-left"
                  >
                    <div class="min-w-0">
                      <p class="truncate text-sm font-bold text-ink">${escapeHtml(bill.name)}</p>
                      <p class="mt-0.5 text-xs font-medium text-ink-muted tabular-nums">
                        ${formatRupiah(calc.grandTotal)} • ${paidCount}/${totalCount} lunas • ${escapeHtml(dateLabel)}
                      </p>
                    </div>
                    <span class="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      allPaid
                        ? 'bg-brand-soft text-emerald-900'
                        : 'bg-coral-soft text-coral'
                    }">
                      ${allPaid ? 'Udah Lunas' : 'Belum Lunas'}
                    </span>
                  </button>
                `;
              })
              .join('')}
          </div>
        `
        }
      </section>
    </div>
  `;

  container.querySelector('[data-action="scan"]')?.addEventListener('click', callbacks.onOpenScan);
  container.querySelector('[data-action="manual"]')?.addEventListener('click', () => callbacks.onCreateManual());
  container.querySelector('[data-action="load-sample"]')?.addEventListener('click', callbacks.onLoadSample);

  container.querySelectorAll('[data-action="view-all"]').forEach((btn) => {
    btn.addEventListener('click', callbacks.onViewAllBills);
  });

  container.querySelectorAll<HTMLButtonElement>('[data-category]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = btn.dataset.category as BillCategory;
      const preset = btn.dataset.preset;
      callbacks.onCreateManual(cat, preset);
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-bill-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.billId) callbacks.onOpenBill(btn.dataset.billId);
    });
  });
}
