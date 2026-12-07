import { icons } from '../components/icons';
import { formatRupiah } from '../lib/calculator';
import { copyToClipboard, escapeHtml, showToast } from '../lib/dom';
import type { SharedBillSnapshot } from '../lib/share-codec';

export function renderSharedBillView(
  container: HTMLElement,
  snapshot: SharedBillSnapshot,
  onStartOwn: () => void
): void {
  const paidCount = snapshot.participants.filter((p) => p.paid).length;
  const totalCount = snapshot.participants.length;

  container.innerHTML = `
    <div class="page-enter mx-auto max-w-4xl space-y-4">
      <div class="rounded-2xl border border-emerald-200 bg-brand-soft/60 px-4 py-2.5 text-xs font-bold text-emerald-950">
        Tampilan Rincian Tagihan (Read-Only)
      </div>

      <div class="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div class="space-y-4 lg:col-span-5 lg:sticky lg:top-24">
          <section class="rounded-3xl bg-ink p-5 sm:p-6 text-white">
            <p class="text-xs font-semibold text-zinc-400">Patungan • Yang talangin: ${escapeHtml(snapshot.payerName)}</p>
            <h2 class="mt-1 text-xl sm:text-2xl font-extrabold">${escapeHtml(snapshot.name)}</h2>
            <p class="mt-3 text-3xl font-extrabold text-lime-accent tabular-nums">${formatRupiah(snapshot.grandTotal)}</p>
            <p class="mt-1 text-xs font-medium text-zinc-300 tabular-nums">
              ${paidCount} dari ${totalCount} orang udah lunas
            </p>

            ${
              snapshot.serviceAmount > 0 || snapshot.taxAmount > 0 || snapshot.discountAmount > 0
                ? `
              <div class="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-zinc-800/80 p-3 text-xs">
                <div>
                  <span class="block text-zinc-400">Subtotal</span>
                  <span class="font-bold tabular-nums">${formatRupiah(snapshot.subtotal)}</span>
                </div>
                <div>
                  <span class="block text-zinc-400">Service+Pajak</span>
                  <span class="font-bold tabular-nums">${formatRupiah(snapshot.serviceAmount + snapshot.taxAmount)}</span>
                </div>
                <div>
                  <span class="block text-zinc-400">Diskon</span>
                  <span class="font-bold text-lime-accent tabular-nums">-${formatRupiah(snapshot.discountAmount)}</span>
                </div>
              </div>
            `
                : ''
            }
          </section>

          ${
            snapshot.payerAccount?.accountNumber
              ? `
            <section class="rounded-2xl border border-border bg-surface p-4">
              <div class="flex items-center justify-between gap-3">
                <div>
                  <p class="text-xs font-bold text-ink-muted">Transfer ke ${escapeHtml(snapshot.payerName)}</p>
                  <p class="mt-0.5 text-sm font-extrabold text-ink tabular-nums">
                    ${escapeHtml(snapshot.payerAccount.method)} • ${escapeHtml(snapshot.payerAccount.accountNumber)}
                  </p>
                  ${
                    snapshot.payerAccount.accountName
                      ? `<p class="text-xs text-ink-muted">a.n. ${escapeHtml(snapshot.payerAccount.accountName)}</p>`
                      : ''
                  }
                </div>
                <button
                  type="button"
                  id="copySharedAccBtn"
                  class="pressable inline-flex items-center gap-1.5 rounded-xl bg-surface-subtle px-3 py-2 text-xs font-bold text-ink"
                >
                  ${icons.copy} Salin No
                </button>
              </div>
            </section>
          `
              : ''
          }
        </div>

        <div class="space-y-4 lg:col-span-7">
          <section class="space-y-2.5">
            <h3 class="text-sm sm:text-base font-bold text-ink">Rincian Per Orang</h3>
            ${snapshot.participants
              .map(
                (p) => `
              <div class="rounded-2xl border border-border bg-surface p-4">
                <div class="flex items-center justify-between gap-2">
                  <div>
                    <p class="text-sm font-bold text-ink">${escapeHtml(p.name)}</p>
                    <p class="mt-0.5 text-xs text-ink-muted tabular-nums">
                      Menu ${formatRupiah(p.itemsSubtotal)}
                      ${p.serviceShare > 0 ? ` • Service ${formatRupiah(p.serviceShare)}` : ''}
                      ${p.taxShare > 0 ? ` • Pajak ${formatRupiah(p.taxShare)}` : ''}
                      ${p.discountShare > 0 ? ` • Diskon -${formatRupiah(p.discountShare)}` : ''}
                    </p>
                  </div>
                  <div class="text-right">
                    <p class="text-base font-extrabold text-ink tabular-nums">${formatRupiah(p.total)}</p>
                    <span class="mt-0.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      p.paid ? 'bg-brand-soft text-emerald-900' : 'bg-coral-soft text-coral'
                    }">
                      ${p.paid ? 'Udah Lunas' : 'Belum Bayar'}
                    </span>
                  </div>
                </div>
              </div>
            `
              )
              .join('')}
          </section>

          <button
            type="button"
            id="startOwnBtn"
            class="pressable w-full rounded-2xl bg-brand px-4 py-3.5 text-sm font-extrabold text-white"
          >
            Bikin Patungan Sendiri di Talangin
          </button>
        </div>
      </div>
    </div>
  `;

  container.querySelector('#copySharedAccBtn')?.addEventListener('click', async () => {
    if (!snapshot.payerAccount?.accountNumber) return;
    await copyToClipboard(snapshot.payerAccount.accountNumber);
    showToast('Nomor rekening disalin!');
  });

  container.querySelector('#startOwnBtn')?.addEventListener('click', onStartOwn);
}
