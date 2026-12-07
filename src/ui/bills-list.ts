import { icons } from '../components/icons';
import { calculateBill, formatRupiah } from '../lib/calculator';
import { escapeHtml } from '../lib/dom';
import type { Bill } from '../types/bill';

type FilterMode = 'all' | 'pending' | 'paid';

export interface BillsListCallbacks {
  onOpenBill: (billId: string) => void;
  onCreateNew: () => void;
}

export function renderBillsListView(
  container: HTMLElement,
  bills: Bill[],
  callbacks: BillsListCallbacks
): void {
  let query = '';
  let filter: FilterMode = 'all';

  const draw = () => {
    const filtered = bills.filter((bill) => {
      const matchesQuery = !query || bill.name.toLowerCase().includes(query.toLowerCase());
      if (!matchesQuery) return false;

      if (filter === 'all') return true;
      const calc = calculateBill(bill);
      const allPaid =
        calc.breakdowns.length > 0 && calc.breakdowns.every((b) => b.paid);
      return filter === 'paid' ? allPaid : !allPaid;
    });

    container.innerHTML = `
      <div class="page-enter space-y-4">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h2 class="text-lg font-extrabold text-ink">Semua Tagihan</h2>
            <p class="text-xs text-ink-muted">${bills.length} patungan tersimpan di perangkat ini</p>
          </div>
          <button
            type="button"
            data-action="new-bill"
            class="pressable inline-flex items-center gap-1.5 rounded-xl bg-ink px-3.5 py-2 text-xs font-bold text-white"
          >
            ${icons.plus} Buat Baru
          </button>
        </div>

        <div class="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <input
            type="search"
            id="billsSearchInput"
            value="${escapeHtml(query)}"
            placeholder="Cari nama patungan..."
            aria-label="Cari nama patungan"
            class="w-full md:max-w-sm rounded-2xl border border-border bg-surface px-4 py-3 text-sm font-medium text-ink placeholder:text-zinc-400 focus:border-brand focus:outline-none"
          />

          <div class="flex flex-wrap gap-2" role="tablist" aria-label="Filter status tagihan">
            ${(
              [
                { key: 'all', label: 'Semua' },
                { key: 'pending', label: 'Belum Lunas' },
                { key: 'paid', label: 'Udah Lunas' },
              ] as const
            )
              .map(
                (tab) => `
              <button
                type="button"
                role="tab"
                aria-selected="${filter === tab.key}"
                data-filter="${tab.key}"
                class="pressable rounded-full px-3.5 py-1.5 text-xs font-bold ${
                  filter === tab.key
                    ? 'bg-ink text-white'
                    : 'border border-border bg-surface text-ink-muted'
                }"
              >
                ${tab.label}
              </button>
            `
              )
              .join('')}
          </div>
        </div>

        ${
          filtered.length === 0
            ? `
          <div class="rounded-3xl border border-dashed border-zinc-300 bg-surface p-8 text-center">
            <p class="text-sm font-bold text-ink">Tidak ada tagihan yang cocok</p>
            <p class="mt-1 text-xs text-ink-muted">Coba ubah kata kunci atau filter status di atas.</p>
          </div>
        `
            : `
          <div class="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            ${filtered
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
                        ${formatRupiah(calc.grandTotal)} • ${paidCount}/${totalCount} bayar • ${escapeHtml(dateLabel)}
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
      </div>
    `;

    const searchInput = container.querySelector<HTMLInputElement>('#billsSearchInput');
    searchInput?.addEventListener('input', () => {
      query = searchInput.value;
      const cursorPos = searchInput.selectionStart ?? query.length;
      draw();
      const refocused = container.querySelector<HTMLInputElement>('#billsSearchInput');
      if (refocused) {
        refocused.focus();
        refocused.setSelectionRange(cursorPos, cursorPos);
      }
    });

    container.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        filter = btn.dataset.filter as FilterMode;
        draw();
      });
    });

    container.querySelector('[data-action="new-bill"]')?.addEventListener('click', callbacks.onCreateNew);
    container.querySelectorAll<HTMLButtonElement>('[data-bill-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.billId) callbacks.onOpenBill(btn.dataset.billId);
      });
    });
  };

  draw();
}
