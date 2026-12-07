import { icons } from '../components/icons';
import { calculateBill, formatRupiah } from '../lib/calculator';
import { copyToClipboard, escapeHtml, showToast } from '../lib/dom';
import { exportBillSummaryPng } from '../lib/receipt-card';
import {
  encodeSharePayload,
  formatWhatsAppGroupMessage,
  formatWhatsAppReminder,
} from '../lib/share-codec';
import type { Bill } from '../types/bill';

export interface BillDetailCallbacks {
  onTogglePaid: (billId: string, participantId: string) => void;
  onEditBill: (billId: string) => void;
  onDeleteBill: (billId: string) => void;
}

export function renderBillDetailView(
  container: HTMLElement,
  bill: Bill,
  callbacks: BillDetailCallbacks
): void {
  const expandedSet = new Set<string>();
  let confirmDelete = false;

  const draw = () => {
    const calc = calculateBill(bill);
    const paidCount = calc.breakdowns.filter((b) => b.paid).length;
    const totalCount = calc.breakdowns.length;
    const progressPct = totalCount > 0 ? Math.round((paidCount / totalCount) * 100) : 0;

    const payer = bill.participants.find((p) => p.id === bill.payerId);
    const shareHash = encodeSharePayload(bill, calc);
    const shareUrl = `${window.location.origin}${window.location.pathname}#share=${shareHash}`;

    container.innerHTML = `
      <div class="page-enter grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <!-- Left Sticky Column: Hero, Account, Share -->
        <div class="space-y-4 lg:col-span-5 lg:sticky lg:top-24">
          <!-- Summary Hero -->
          <section class="rounded-3xl bg-ink p-5 sm:p-6 text-white shadow-sm">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="text-xs font-semibold text-zinc-400">
                  Yang talangin: <span class="text-white">${escapeHtml(payer?.name ?? 'Kamu')}</span>
                </p>
                <h2 class="mt-1 text-xl sm:text-2xl font-extrabold leading-tight">${escapeHtml(bill.name)}</h2>
              </div>
              <div class="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  id="editBillBtn"
                  aria-label="Edit tagihan"
                  class="pressable flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                >
                  ${icons.edit}
                </button>
                <button
                  type="button"
                  id="askDeleteBtn"
                  aria-label="Hapus tagihan"
                  class="pressable flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-800 text-rose-300 hover:bg-rose-950"
                >
                  ${icons.trash}
                </button>
              </div>
            </div>

            ${
              confirmDelete
                ? `
              <div class="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-rose-400/40 bg-rose-950/60 p-3 text-xs">
                <span class="font-bold text-rose-100">Yakin hapus tagihan ini?</span>
                <div class="flex gap-2">
                  <button type="button" id="cancelDeleteBtn" class="pressable rounded-lg bg-zinc-800 px-2.5 py-1 font-bold text-white">Batal</button>
                  <button type="button" id="confirmDeleteBtn" class="pressable rounded-lg bg-coral px-2.5 py-1 font-bold text-white">Ya, Hapus</button>
                </div>
              </div>
            `
                : ''
            }

            <p class="mt-4 text-3xl font-extrabold text-lime-accent tabular-nums">${formatRupiah(calc.grandTotal)}</p>

            <!-- Progress -->
            <div class="mt-3">
              <div class="flex items-center justify-between text-xs font-semibold text-zinc-300 tabular-nums">
                <span>${paidCount} dari ${totalCount} udah lunas</span>
                <span>${progressPct}%</span>
              </div>
              <div class="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                <div class="h-full rounded-full bg-lime-accent transition-all duration-300" style="width: ${progressPct}%"></div>
              </div>
            </div>

            ${
              calc.serviceAmount > 0 || calc.taxAmount > 0 || calc.discountAmount > 0
                ? `
              <div class="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-zinc-800/80 p-3 text-xs">
                <div>
                  <span class="block text-zinc-400">Subtotal</span>
                  <span class="font-bold tabular-nums">${formatRupiah(calc.subtotal)}</span>
                </div>
                <div>
                  <span class="block text-zinc-400">Service+PB1</span>
                  <span class="font-bold tabular-nums">${formatRupiah(calc.serviceAmount + calc.taxAmount)}</span>
                </div>
                <div>
                  <span class="block text-zinc-400">Diskon</span>
                  <span class="font-bold text-lime-accent tabular-nums">-${formatRupiah(calc.discountAmount)}</span>
                </div>
              </div>
            `
                : ''
            }
          </section>

          <!-- Payer Account Card -->
          ${
            bill.payerAccount?.accountNumber
              ? `
            <section class="rounded-2xl border border-border bg-surface p-4">
              <div class="flex items-center justify-between gap-3">
                <div class="min-w-0">
                  <p class="text-[11px] font-bold uppercase tracking-wide text-ink-muted">Rekening / E-Wallet</p>
                  <p class="mt-0.5 truncate text-sm font-extrabold text-ink tabular-nums">
                    ${escapeHtml(bill.payerAccount.method)} • ${escapeHtml(bill.payerAccount.accountNumber)}
                  </p>
                  ${
                    bill.payerAccount.accountName
                      ? `<p class="text-xs text-ink-muted">a.n. ${escapeHtml(bill.payerAccount.accountName)}</p>`
                      : ''
                  }
                </div>
                <button
                  type="button"
                  id="copyAccountBtn"
                  class="pressable inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-surface-subtle px-3 py-2 text-xs font-bold text-ink"
                >
                  ${icons.copy} Salin No
                </button>
              </div>
            </section>
          `
              : ''
          }

          <!-- Share Actions -->
          <section class="rounded-2xl border border-border bg-surface p-4 space-y-3">
            <h3 class="text-xs font-extrabold uppercase tracking-wide text-ink-muted">Bagikan Tagihan</h3>
            <div class="grid grid-cols-3 gap-2">
              <button
                type="button"
                id="shareWaGroupBtn"
                class="pressable flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-[#25D366] px-2 py-3 text-xs font-extrabold text-white"
              >
                ${icons.whatsapp}
                <span>Grup WA</span>
              </button>
              <button
                type="button"
                id="downloadCardBtn"
                class="pressable flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-ink px-2 py-3 text-xs font-extrabold text-white"
              >
                ${icons.download}
                <span>Kartu PNG</span>
              </button>
              <button
                type="button"
                id="copyShareLinkBtn"
                class="pressable flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-border bg-surface-subtle px-2 py-3 text-xs font-extrabold text-ink"
              >
                ${icons.copy}
                <span>Salin Link</span>
              </button>
            </div>
          </section>
        </div>

        <!-- Right Column: Per-Person Breakdown -->
        <section class="space-y-3 lg:col-span-7">
          <div class="flex items-center justify-between">
            <h3 class="text-sm sm:text-base font-extrabold text-ink">Rincian Per Orang (${totalCount})</h3>
            <span class="text-xs text-ink-muted">Tap nama buat detail</span>
          </div>

          <div class="space-y-2.5">
            ${calc.breakdowns
              .map((b) => {
                const isExpanded = expandedSet.has(b.participantId);
                const isPayer = b.participantId === bill.payerId;

                return `
                  <article class="rounded-2xl border border-border bg-surface overflow-hidden">
                    <div class="p-4 sm:p-5">
                      <div class="flex items-center justify-between gap-3">
                        <button
                          type="button"
                          data-toggle-expand="${escapeHtml(b.participantId)}"
                          aria-expanded="${isExpanded}"
                          class="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                            b.paid ? 'bg-brand-soft text-emerald-900' : 'bg-surface-subtle text-ink'
                          }">
                            ${escapeHtml(b.name.slice(0, 2).toUpperCase())}
                          </span>
                          <div class="min-w-0">
                            <div class="flex items-center gap-1.5">
                              <span class="truncate text-sm font-bold text-ink">${escapeHtml(b.name)}</span>
                              ${
                                isPayer
                                  ? '<span class="rounded-md bg-lime-accent px-1.5 py-0.5 text-[10px] font-extrabold text-ink">Talangin</span>'
                                  : ''
                              }
                            </div>
                            <p class="text-xs sm:text-sm font-extrabold text-ink tabular-nums">${formatRupiah(b.total)}</p>
                          </div>
                          <span class="ml-auto text-ink-muted transition-transform ${isExpanded ? 'rotate-180' : ''}">
                            ${icons.chevronDown}
                          </span>
                        </button>

                        <div class="flex shrink-0 items-center gap-1.5">
                          ${
                            !isPayer && !b.paid
                              ? `
                            <button
                              type="button"
                              data-remind-wa="${escapeHtml(b.participantId)}"
                              title="Ingetin di WhatsApp"
                              aria-label="Ingetin ${escapeHtml(b.name)} di WhatsApp"
                              class="pressable flex h-9 w-9 items-center justify-center rounded-xl bg-[#25D366]/15 text-[#128C7E]"
                            >
                              ${icons.whatsapp}
                            </button>
                          `
                              : ''
                          }
                          ${
                            !isPayer
                              ? `
                            <button
                              type="button"
                              data-toggle-paid="${escapeHtml(b.participantId)}"
                              class="pressable rounded-xl px-3 py-2 text-xs font-extrabold ${
                                b.paid
                                  ? 'bg-brand-soft text-emerald-900'
                                  : 'bg-coral-soft text-coral border border-rose-200'
                              }"
                            >
                              ${b.paid ? '✓ Lunas' : 'Tandai Lunas'}
                            </button>
                          `
                              : `
                            <span class="rounded-xl bg-brand-soft px-3 py-2 text-xs font-extrabold text-emerald-900">
                              ✓ Lunas
                            </span>
                          `
                          }
                        </div>
                      </div>

                      ${
                        isExpanded
                          ? `
                        <div class="mt-3 border-t border-border pt-3 text-xs space-y-1.5 text-ink-muted">
                          ${
                            b.items.length > 0
                              ? b.items
                                  .map(
                                    (it) => `
                                <div class="flex justify-between gap-2">
                                  <span class="truncate">${escapeHtml(it.name)}${
                                    it.sharedWithCount > 1 ? ` (÷${it.sharedWithCount})` : ''
                                  }</span>
                                  <span class="font-semibold text-ink tabular-nums">${formatRupiah(it.shareAmount)}</span>
                                </div>
                              `
                                  )
                                  .join('')
                              : `
                                <div class="flex justify-between gap-2">
                                  <span>Porsi tagihan</span>
                                  <span class="font-semibold text-ink tabular-nums">${formatRupiah(b.itemsSubtotal)}</span>
                                </div>
                              `
                          }
                          ${
                            b.serviceShare > 0
                              ? `<div class="flex justify-between"><span>Service Charge</span><span class="tabular-nums">${formatRupiah(b.serviceShare)}</span></div>`
                              : ''
                          }
                          ${
                            b.taxShare > 0
                              ? `<div class="flex justify-between"><span>Pajak / PB1</span><span class="tabular-nums">${formatRupiah(b.taxShare)}</span></div>`
                              : ''
                          }
                          ${
                            b.discountShare > 0
                              ? `<div class="flex justify-between text-brand"><span>Diskon</span><span class="tabular-nums">-${formatRupiah(b.discountShare)}</span></div>`
                              : ''
                          }
                          <div class="flex justify-between border-t border-dashed border-border pt-1.5 font-extrabold text-ink">
                            <span>Total Bagian</span>
                            <span class="tabular-nums">${formatRupiah(b.total)}</span>
                          </div>
                        </div>
                      `
                          : ''
                      }
                    </div>
                  </article>
                `;
              })
              .join('')}
          </div>
        </section>
      </div>
    `;

    // Bind events
    container.querySelector('#editBillBtn')?.addEventListener('click', () => {
      callbacks.onEditBill(bill.id);
    });

    container.querySelector('#askDeleteBtn')?.addEventListener('click', () => {
      confirmDelete = !confirmDelete;
      draw();
    });

    container.querySelector('#cancelDeleteBtn')?.addEventListener('click', () => {
      confirmDelete = false;
      draw();
    });

    container.querySelector('#confirmDeleteBtn')?.addEventListener('click', () => {
      callbacks.onDeleteBill(bill.id);
    });

    container.querySelector('#copyAccountBtn')?.addEventListener('click', async () => {
      if (!bill.payerAccount?.accountNumber) return;
      await copyToClipboard(bill.payerAccount.accountNumber);
      showToast('Nomor rekening disalin!');
    });

    container.querySelector('#shareWaGroupBtn')?.addEventListener('click', () => {
      const msg = formatWhatsAppGroupMessage(bill, calc, shareUrl);
      window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
    });

    container.querySelector('#copyShareLinkBtn')?.addEventListener('click', async () => {
      const ok = await copyToClipboard(shareUrl);
      showToast(ok ? 'Link rincian disalin!' : 'Gagal menyalin link.', ok ? 'success' : 'error');
    });

    container.querySelector('#downloadCardBtn')?.addEventListener('click', async () => {
      try {
        const result = await exportBillSummaryPng(bill, calc);
        showToast(result === 'shared' ? 'Kartu dibagikan!' : 'Kartu PNG berhasil didownload!');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal membuat kartu PNG.', 'error');
      }
    });

    container.querySelectorAll<HTMLButtonElement>('[data-toggle-expand]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.toggleExpand;
        if (!pid) return;
        if (expandedSet.has(pid)) expandedSet.delete(pid);
        else expandedSet.add(pid);
        draw();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-toggle-paid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.togglePaid;
        if (pid) callbacks.onTogglePaid(bill.id, pid);
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-remind-wa]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.remindWa;
        const bd = calc.breakdowns.find((x) => x.participantId === pid);
        if (!bd) return;
        const msg = formatWhatsAppReminder(bill, bd, shareUrl);
        window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
      });
    });
  };

  draw();
}
