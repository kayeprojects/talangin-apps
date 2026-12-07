import { icons } from '../components/icons';
import { formatRupiah, parseCurrencyInput } from '../lib/calculator';
import { escapeHtml, generateId, showToast } from '../lib/dom';
import { compressReceiptImage } from '../lib/image-compress';
import { getSampleScannedReceipt, scanReceiptViaApi } from '../lib/ocr-client';
import { reconcileReceiptMath } from '../lib/ocr-parser';
import type { ScannedReceipt } from '../types/bill';

export interface ScanModalCallbacks {
  onClose: () => void;
  onConfirmReceipt: (receipt: ScannedReceipt) => void;
}

type ScanStage = 'upload' | 'processing' | 'review';

export function renderScanModal(
  container: HTMLElement,
  callbacks: ScanModalCallbacks
): void {
  let stage: ScanStage = 'upload';
  let previewUrl = '';
  let sizeStats = '';
  let errorMsg = '';
  let receipt: ScannedReceipt | null = null;

  const closeWithCleanup = () => {
    window.removeEventListener('keydown', handleKeyDown);
    callbacks.onClose();
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      closeWithCleanup();
    }
  };
  window.addEventListener('keydown', handleKeyDown);

  const processFile = async (file: File) => {
    errorMsg = '';
    stage = 'processing';
    draw();

    try {
      const compressed = await compressReceiptImage(file);
      previewUrl = compressed.previewUrl;
      sizeStats = `${compressed.originalKB} KB → ${compressed.compressedKB} KB`;
      draw();

      receipt = await scanReceiptViaApi(compressed.imageBase64, compressed.mimeType);
      stage = 'review';
      draw();
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Gagal membaca foto struk.';
      stage = 'upload';
      draw();
    }
  };

  const draw = () => {
    const rec = receipt ? reconcileReceiptMath(receipt) : null;
    const modalWidthClass =
      stage === 'review'
        ? previewUrl
          ? 'sm:max-w-2xl lg:max-w-4xl'
          : 'sm:max-w-2xl'
        : 'sm:max-w-lg';

    container.innerHTML = `
      <div id="scanBackdrop" class="fixed inset-0 z-40 flex items-end justify-center bg-ink/50 backdrop-blur-[2px] sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="scanDialogTitle">
        <div class="sheet-enter flex max-h-[92dvh] w-full ${modalWidthClass} flex-col overflow-hidden rounded-t-3xl bg-canvas shadow-2xl sm:rounded-3xl">
          <!-- Sheet Header -->
          <div class="flex items-center justify-between border-b border-border bg-surface px-5 py-4">
            <div>
              <h2 id="scanDialogTitle" class="text-base font-extrabold text-ink">Scan Struk AI</h2>
              <p class="text-xs text-ink-muted">Ekstrak item otomatis, cek ulang sebelum bagi tagihan</p>
            </div>
            <button
              type="button"
              id="closeScanBtn"
              aria-label="Tutup scan struk"
              class="pressable flex h-9 w-9 items-center justify-center rounded-full bg-surface-subtle text-sm font-bold text-ink"
            >
              ✕
            </button>
          </div>

          <!-- Sheet Body -->
          <div class="flex-1 overflow-y-auto p-5 space-y-4">
            ${
              stage === 'upload'
                ? `
              ${
                errorMsg
                  ? `
                <div class="rounded-2xl border border-rose-200 bg-coral-soft p-3.5 text-xs font-semibold text-coral">
                  ${escapeHtml(errorMsg)}
                </div>
              `
                  : ''
              }

              <label
                id="receiptDropzone"
                for="receiptFileInput"
                class="pressable flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed border-emerald-400 bg-brand-soft/40 p-7 sm:p-10 text-center transition-colors"
              >
                <div class="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand text-white shadow-sm">
                  ${icons.camera}
                </div>
                <p class="mt-3 text-sm font-extrabold text-ink">Ambil Foto, Pilih, atau Drag &amp; Drop Struk</p>
                <p class="mt-1 text-xs text-ink-muted">JPG, PNG, atau WebP • Otomatis dikompres di perangkat kamu</p>
                <input
                  id="receiptFileInput"
                  type="file"
                  accept="image/*"
                  class="sr-only"
                />
              </label>

              <div class="rounded-2xl border border-border bg-surface p-3.5 text-xs leading-relaxed text-ink-muted">
                <strong class="text-ink">Privasi:</strong> Foto struk dikirim ke AI (Gemini / OpenRouter) hanya untuk membaca daftar menu &amp; harga. Hindari memfoto info kartu debit/kredit ya.
              </div>

              <div class="pt-1 text-center">
                <button
                  type="button"
                  id="useSampleReceiptBtn"
                  class="pressable inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-4 py-2.5 text-xs font-bold text-ink"
                >
                  ${icons.sparkle} Coba Struk Contoh (Tanpa API)
                </button>
              </div>
            `
                : ''
            }

            ${
              stage === 'processing'
                ? `
              <div class="flex flex-col items-center justify-center py-8 text-center">
                ${
                  previewUrl
                    ? `<img src="${previewUrl}" alt="Preview struk" class="mb-4 max-h-48 rounded-2xl border border-border object-contain shadow-xs" />`
                    : ''
                }
                <div class="h-8 w-8 animate-spin rounded-full border-4 border-brand-soft border-t-brand" aria-hidden="true"></div>
                <p class="mt-3 text-sm font-extrabold text-ink">Lagi baca struk kamu...</p>
                <p class="mt-1 text-xs text-ink-muted">${escapeHtml(sizeStats || 'Sebentar ya, AI lagi ngelist menu & pajak')}</p>
              </div>
            `
                : ''
            }

            ${
              stage === 'review' && receipt && rec
                ? `
              <div class="flex items-center justify-between gap-2">
                <span class="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-[11px] font-extrabold text-emerald-900">
                  ${icons.sparkle} Hasil dari ${
                    receipt.provider === 'gemini'
                      ? 'Gemini AI'
                      : receipt.provider === 'openrouter'
                        ? 'OpenRouter Vision'
                        : 'Struk Contoh'
                  }
                </span>
                <button
                  type="button"
                  id="rescanBtn"
                  class="text-xs font-bold text-brand hover:underline"
                >
                  Foto Ulang
                </button>
              </div>

              <div class="${previewUrl ? 'grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start' : 'space-y-4'}">
                ${
                  previewUrl
                    ? `
                  <div class="lg:col-span-5 lg:sticky lg:top-0">
                    <details class="rounded-2xl border border-border bg-surface p-3 lg:hidden">
                      <summary class="cursor-pointer text-xs font-bold text-ink">Lihat Foto Struk Asli (${escapeHtml(sizeStats)})</summary>
                      <img src="${previewUrl}" alt="Foto struk yang diupload" class="mt-2 max-h-60 w-full rounded-xl object-contain" />
                    </details>
                    <div class="hidden lg:block rounded-2xl border border-border bg-surface p-3 space-y-2">
                      <p class="text-xs font-bold text-ink-muted">Foto Struk (${escapeHtml(sizeStats)})</p>
                      <img src="${previewUrl}" alt="Foto struk yang diupload" class="max-h-[60dvh] w-full rounded-xl object-contain bg-canvas" />
                    </div>
                  </div>
                `
                    : ''
                }

                <div class="${previewUrl ? 'lg:col-span-7 space-y-4' : 'space-y-4'}">
                  ${
                    receipt.confidenceNotes
                      ? `
                    <div class="rounded-2xl border border-amber-200 bg-amber-soft px-3.5 py-2.5 text-xs font-medium text-amber-950">
                      Catatan AI: ${escapeHtml(receipt.confidenceNotes)}
                    </div>
                  `
                      : ''
                  }

                  <!-- Math Reconciliation Check -->
                  <div id="reconciliationBox" class="rounded-2xl border p-3.5 text-xs ${
                    rec.isMatched
                      ? 'border-emerald-200 bg-brand-soft/70 text-emerald-950'
                      : 'border-amber-300 bg-amber-soft text-amber-950'
                  }">
                    ${
                      rec.isMatched
                        ? `<p class="font-extrabold">✓ Hitungan cocok sama total struk (${formatRupiah(rec.computedGrandTotal)})</p>`
                        : `
                          <div class="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p class="font-extrabold">⚠ Selisih ${formatRupiah(Math.abs(rec.discrepancy))} dari total struk</p>
                              <p class="mt-0.5 tabular-nums">Hitungan item+pajak: ${formatRupiah(rec.computedGrandTotal)} vs Struk: ${formatRupiah(receipt.grandTotal)}</p>
                            </div>
                            <button type="button" id="syncGrandTotalBtn" class="pressable rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-bold text-ink border border-amber-300">
                              Pakai ${formatRupiah(rec.computedGrandTotal)}
                            </button>
                          </div>
                        `
                    }
                  </div>

                  <div>
                    <label for="scanMerchantInput" class="mb-1 block text-xs font-bold text-ink-muted">Nama Tempat / Tagihan</label>
                    <input
                      id="scanMerchantInput"
                      type="text"
                      value="${escapeHtml(receipt.merchantName)}"
                      class="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm font-bold text-ink focus:border-brand focus:outline-none"
                    />
                  </div>

                  <!-- Editable Items -->
                  <div class="space-y-2">
                    <div class="flex items-center justify-between">
                      <span class="text-xs font-bold text-ink-muted">Daftar Item (${receipt.items.length})</span>
                      <button
                        type="button"
                        id="addScanItemBtn"
                        class="pressable inline-flex items-center gap-1 rounded-lg bg-surface-subtle px-2.5 py-1 text-xs font-bold text-ink"
                      >
                        ${icons.plus} Tambah Item
                      </button>
                    </div>

                    <div id="scanItemsContainer" class="space-y-2">
                      ${receipt.items
                        .map(
                          (item, idx) => `
                        <div class="rounded-2xl border border-border bg-surface p-3 space-y-2" data-scan-item="${idx}">
                          <div class="flex items-center gap-2">
                            <input
                              type="text"
                              data-field="name"
                              data-idx="${idx}"
                              value="${escapeHtml(item.name)}"
                              placeholder="Nama item"
                              aria-label="Nama item ${idx + 1}"
                              class="min-w-0 flex-1 rounded-lg border border-border bg-canvas px-2.5 py-1.5 text-xs font-bold text-ink focus:border-brand focus:outline-none"
                            />
                            <button
                              type="button"
                              data-remove-scan-item="${idx}"
                              aria-label="Hapus item ${escapeHtml(item.name)}"
                              class="pressable flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-coral-soft hover:text-coral"
                            >
                              ${icons.trash}
                            </button>
                          </div>
                          <div class="grid grid-cols-12 gap-2 items-center">
                            <div class="col-span-3">
                              <label class="block text-[10px] font-semibold text-ink-muted">Qty</label>
                              <input
                                type="number"
                                min="1"
                                step="1"
                                data-field="qty"
                                data-idx="${idx}"
                                value="${item.qty}"
                                class="w-full rounded-lg border border-border bg-canvas px-2 py-1.5 text-xs font-bold text-ink tabular-nums focus:border-brand focus:outline-none"
                              />
                            </div>
                            <div class="col-span-5">
                              <label class="block text-[10px] font-semibold text-ink-muted">Harga Satuan</label>
                              <input
                                type="text"
                                inputmode="numeric"
                                data-field="unitPrice"
                                data-idx="${idx}"
                                value="${item.unitPrice}"
                                class="w-full rounded-lg border border-border bg-canvas px-2.5 py-1.5 text-xs font-bold text-ink tabular-nums focus:border-brand focus:outline-none"
                              />
                            </div>
                            <div class="col-span-4 text-right">
                              <span class="block text-[10px] font-semibold text-ink-muted">Subtotal</span>
                              <span data-line-total="${idx}" class="text-xs font-extrabold text-ink tabular-nums">${formatRupiah(item.qty * item.unitPrice)}</span>
                            </div>
                          </div>
                        </div>
                      `
                        )
                        .join('')}
                    </div>
                  </div>

                  <!-- Charges -->
                  <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-2xl border border-border bg-surface p-3.5">
                    <div>
                      <label for="scanServiceInput" class="block text-[11px] font-bold text-ink-muted">Service (Rp)</label>
                      <input
                        id="scanServiceInput"
                        type="text"
                        inputmode="numeric"
                        value="${receipt.serviceCharge}"
                        class="mt-1 w-full rounded-lg border border-border bg-canvas px-2.5 py-1.5 text-xs font-bold text-ink tabular-nums focus:border-brand focus:outline-none"
                      />
                    </div>
                    <div>
                      <label for="scanTaxInput" class="block text-[11px] font-bold text-ink-muted">Pajak/PB1 (Rp)</label>
                      <input
                        id="scanTaxInput"
                        type="text"
                        inputmode="numeric"
                        value="${receipt.tax}"
                        class="mt-1 w-full rounded-lg border border-border bg-canvas px-2.5 py-1.5 text-xs font-bold text-ink tabular-nums focus:border-brand focus:outline-none"
                      />
                    </div>
                    <div>
                      <label for="scanDiscountInput" class="block text-[11px] font-bold text-ink-muted">Diskon (Rp)</label>
                      <input
                        id="scanDiscountInput"
                        type="text"
                        inputmode="numeric"
                        value="${receipt.discount}"
                        class="mt-1 w-full rounded-lg border border-border bg-canvas px-2.5 py-1.5 text-xs font-bold text-ink tabular-nums focus:border-brand focus:outline-none"
                      />
                    </div>
                    <div>
                      <label for="scanGrandTotalInput" class="block text-[11px] font-bold text-ink-muted">Total Struk (Rp)</label>
                      <input
                        id="scanGrandTotalInput"
                        type="text"
                        inputmode="numeric"
                        value="${receipt.grandTotal}"
                        class="mt-1 w-full rounded-lg border border-border bg-canvas px-2.5 py-1.5 text-xs font-bold text-ink tabular-nums focus:border-brand focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>
            `
                : ''
            }
          </div>

          <!-- Sheet Footer -->
          ${
            stage === 'review' && receipt
              ? `
            <div class="safe-pb border-t border-border bg-surface px-5 py-3.5">
              <button
                type="button"
                id="confirmScanBtn"
                class="pressable w-full rounded-2xl bg-brand px-4 py-3.5 text-sm font-extrabold text-white"
              >
                Lanjut Bagi Tagihan (${receipt.items.length} item)
              </button>
            </div>
          `
              : ''
          }
        </div>
      </div>
    `;

    // Bind events
    container.querySelector('#closeScanBtn')?.addEventListener('click', closeWithCleanup);
    container.querySelector('#scanBackdrop')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) {
        closeWithCleanup();
      }
    });

    const dropzone = container.querySelector<HTMLLabelElement>('#receiptDropzone');
    if (dropzone) {
      dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('bg-brand-soft');
      });
      dropzone.addEventListener('dragleave', () => {
        dropzone.classList.remove('bg-brand-soft');
      });
      dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('bg-brand-soft');
        const droppedFile = e.dataTransfer?.files?.[0];
        if (droppedFile) void processFile(droppedFile);
      });
    }

    const fileInput = container.querySelector<HTMLInputElement>('#receiptFileInput');
    fileInput?.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      if (file) void processFile(file);
    });

    container.querySelector('#useSampleReceiptBtn')?.addEventListener('click', () => {
      previewUrl = '';
      sizeStats = 'Offline Demo';
      receipt = getSampleScannedReceipt();
      stage = 'review';
      draw();
    });

    container.querySelector('#rescanBtn')?.addEventListener('click', () => {
      stage = 'upload';
      errorMsg = '';
      draw();
    });

    if (stage === 'review' && receipt) {
      const activeReceipt = receipt;

      const refreshReconciliation = () => {
        const currentRec = reconcileReceiptMath(activeReceipt);
        const box = container.querySelector('#reconciliationBox');
        if (!box) return;
        box.className = `rounded-2xl border p-3.5 text-xs ${
          currentRec.isMatched
            ? 'border-emerald-200 bg-brand-soft/70 text-emerald-950'
            : 'border-amber-300 bg-amber-soft text-amber-950'
        }`;
        box.innerHTML = currentRec.isMatched
          ? `<p class="font-extrabold">✓ Hitungan cocok sama total struk (${formatRupiah(currentRec.computedGrandTotal)})</p>`
          : `
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p class="font-extrabold">⚠ Selisih ${formatRupiah(Math.abs(currentRec.discrepancy))} dari total struk</p>
                <p class="mt-0.5 tabular-nums">Hitungan item+pajak: ${formatRupiah(currentRec.computedGrandTotal)} vs Struk: ${formatRupiah(activeReceipt.grandTotal)}</p>
              </div>
              <button type="button" id="syncGrandTotalBtn" class="pressable rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-bold text-ink border border-amber-300">
                Pakai ${formatRupiah(currentRec.computedGrandTotal)}
              </button>
            </div>
          `;
        box.querySelector('#syncGrandTotalBtn')?.addEventListener('click', () => {
          activeReceipt.grandTotal = currentRec.computedGrandTotal;
          draw();
        });
      };

      container.querySelector('#syncGrandTotalBtn')?.addEventListener('click', () => {
        const currentRec = reconcileReceiptMath(activeReceipt);
        activeReceipt.grandTotal = currentRec.computedGrandTotal;
        draw();
      });

      container.querySelector<HTMLInputElement>('#scanMerchantInput')?.addEventListener('input', (e) => {
        activeReceipt.merchantName = (e.target as HTMLInputElement).value;
      });

      container.querySelectorAll<HTMLInputElement>('[data-field]').forEach((input) => {
        input.addEventListener('input', () => {
          const idx = Number(input.dataset.idx);
          const item = activeReceipt.items[idx];
          if (!item) return;

          const field = input.dataset.field;
          if (field === 'name') {
            item.name = input.value;
          } else if (field === 'qty') {
            const parsed = Number.parseFloat(input.value);
            item.qty = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
          } else if (field === 'unitPrice') {
            item.unitPrice = parseCurrencyInput(input.value);
          }

          item.totalPrice = Math.round(item.qty * item.unitPrice);
          const lineEl = container.querySelector(`[data-line-total="${idx}"]`);
          if (lineEl) lineEl.textContent = formatRupiah(item.totalPrice);
          refreshReconciliation();
        });
      });

      container.querySelectorAll<HTMLButtonElement>('[data-remove-scan-item]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.removeScanItem);
          activeReceipt.items.splice(idx, 1);
          draw();
        });
      });

      container.querySelector('#addScanItemBtn')?.addEventListener('click', () => {
        activeReceipt.items.push({
          id: generateId('scan'),
          name: 'Menu Tambahan',
          qty: 1,
          unitPrice: 0,
          totalPrice: 0,
        });
        draw();
      });

      const bindCharge = (id: string, key: 'serviceCharge' | 'tax' | 'discount' | 'grandTotal') => {
        container.querySelector<HTMLInputElement>(id)?.addEventListener('input', (e) => {
          activeReceipt[key] = parseCurrencyInput((e.target as HTMLInputElement).value);
          refreshReconciliation();
        });
      };
      bindCharge('#scanServiceInput', 'serviceCharge');
      bindCharge('#scanTaxInput', 'tax');
      bindCharge('#scanDiscountInput', 'discount');
      bindCharge('#scanGrandTotalInput', 'grandTotal');

      container.querySelector('#confirmScanBtn')?.addEventListener('click', () => {
        const validItems = activeReceipt.items.filter((i) => i.name.trim() && i.unitPrice > 0);
        if (validItems.length === 0) {
          showToast('Minimal ada 1 item valid buat dilanjutin ya!', 'error');
          return;
        }
        activeReceipt.items = validItems;
        activeReceipt.subtotal = validItems.reduce(
          (sum, i) => sum + Math.round(i.qty * i.unitPrice),
          0
        );
        window.removeEventListener('keydown', handleKeyDown);
        callbacks.onConfirmReceipt(activeReceipt);
      });
    }
  };

  draw();
}
