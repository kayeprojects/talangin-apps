import './styles/main.css';
import { icons } from './components/icons';
import { showToast } from './lib/dom';
import { decodeSharePayload } from './lib/share-codec';
import {
  buildSampleBill,
  deleteBill,
  getBillById,
  getBills,
  upsertBill,
} from './lib/storage';
import { renderBillDetailView } from './ui/bill-detail';
import { renderBillsListView } from './ui/bills-list';
import { type CreateBillInitial, renderCreateBillView } from './ui/create-bill';
import { renderHomeView } from './ui/home';
import { renderScanModal } from './ui/scan-modal';
import { renderSharedBillView } from './ui/shared-view';
import type { BillCategory, ScannedReceipt } from './types/bill';

type Route =
  | { name: 'home' }
  | { name: 'create'; initial?: CreateBillInitial }
  | { name: 'bills' }
  | { name: 'detail'; billId: string }
  | { name: 'shared'; hash: string };

let currentRoute: Route = { name: 'home' };
let scanOpen = false;

function renderShell(): void {
  const app = document.getElementById('app');
  if (!app) return;

  const sharedSnap =
    currentRoute.name === 'shared' ? decodeSharePayload(currentRoute.hash) : null;

  const showBack =
    currentRoute.name === 'create' ||
    currentRoute.name === 'detail' ||
    currentRoute.name === 'shared';

  const activeNav =
    currentRoute.name === 'bills' || currentRoute.name === 'detail'
      ? 'bills'
      : currentRoute.name === 'home'
        ? 'home'
        : '';

  app.innerHTML = `
    <div class="min-h-dvh bg-canvas">
      <div class="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-canvas sm:border-x sm:border-border">
        <!-- Sticky Top Header -->
        <header class="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-canvas/90 px-4 py-3.5 backdrop-blur-md">
          <div class="flex items-center gap-2.5">
            ${
              showBack
                ? `
              <button
                type="button"
                id="headerBackBtn"
                aria-label="Kembali"
                class="pressable flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-surface text-ink"
              >
                ${icons.back}
              </button>
            `
                : `
              <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-sm font-extrabold text-white shadow-xs" aria-hidden="true">
                T
              </span>
            `
            }
            <div>
              <h1 class="text-base font-extrabold tracking-tight text-ink leading-none">Talangin</h1>
              <p class="mt-0.5 text-[11px] font-semibold text-ink-muted">Patungan sat-set, anti drama</p>
            </div>
          </div>

          <button
            type="button"
            id="headerScanBtn"
            aria-label="Scan Struk AI"
            class="pressable inline-flex items-center gap-1.5 rounded-full bg-lime-accent px-3 py-1.5 text-xs font-extrabold text-ink"
          >
            ${icons.scan}
            <span>Scan</span>
          </button>
        </header>

        <!-- Accessible Live Toast -->
        <div
          id="toastBanner"
          role="status"
          aria-live="polite"
          data-open="false"
          class="toast-banner fixed top-4 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm rounded-2xl px-4 py-3 text-center text-sm font-semibold text-white shadow-lg"
        ></div>

        <!-- Main View Content -->
        <main id="pageContent" class="flex-1 px-4 py-4 pb-24"></main>

        <!-- Bottom Navigation Bar -->
        ${
          currentRoute.name !== 'shared'
            ? `
          <nav aria-label="Navigasi utama" class="safe-pb fixed bottom-0 left-1/2 z-30 grid w-full max-w-md -translate-x-1/2 grid-cols-3 border-t border-border bg-surface/95 backdrop-blur-md">
            <button
              type="button"
              data-nav="home"
              class="pressable flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-bold ${
                activeNav === 'home' ? 'text-brand' : 'text-ink-muted'
              }"
            >
              ${icons.home}
              <span>Home</span>
            </button>
            <button
              type="button"
              data-nav="scan"
              class="pressable flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-extrabold text-ink"
            >
              <span class="flex h-7 w-12 items-center justify-center rounded-full bg-lime-accent text-ink">
                ${icons.camera}
              </span>
              <span>Scan AI</span>
            </button>
            <button
              type="button"
              data-nav="bills"
              class="pressable flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-bold ${
                activeNav === 'bills' ? 'text-brand' : 'text-ink-muted'
              }"
            >
              ${icons.receipt}
              <span>Tagihan</span>
            </button>
          </nav>
        `
            : ''
        }

        <!-- Modal Mount -->
        <div id="modalRoot"></div>
      </div>
    </div>
  `;

  document.getElementById('headerBackBtn')?.addEventListener('click', () => {
    if (currentRoute.name === 'shared') {
      window.location.hash = '';
      navigate({ name: 'home' });
      return;
    }
    navigate({ name: 'home' });
  });

  document.getElementById('headerScanBtn')?.addEventListener('click', openScanModal);

  app.querySelectorAll<HTMLButtonElement>('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.nav;
      if (target === 'home') navigate({ name: 'home' });
      else if (target === 'bills') navigate({ name: 'bills' });
      else if (target === 'scan') openScanModal();
    });
  });

  const content = document.getElementById('pageContent');
  if (!content) return;

  if (currentRoute.name === 'shared') {
    if (sharedSnap) {
      renderSharedBillView(content, sharedSnap, () => {
        window.location.hash = '';
        navigate({ name: 'home' });
      });
    } else {
      content.innerHTML = `
        <div class="rounded-3xl border border-border bg-surface p-6 text-center space-y-3">
          <p class="text-base font-extrabold text-ink">Link tagihan tidak valid atau rusak</p>
          <p class="text-xs text-ink-muted">Minta temanmu kirim ulang link dari Talangin ya.</p>
          <button type="button" id="backFromInvalidShare" class="pressable rounded-xl bg-brand px-4 py-2.5 text-xs font-extrabold text-white">
            Ke Beranda Talangin
          </button>
        </div>
      `;
      document.getElementById('backFromInvalidShare')?.addEventListener('click', () => {
        window.location.hash = '';
        navigate({ name: 'home' });
      });
    }
    return;
  }

  if (currentRoute.name === 'home') {
    renderHomeView(content, getBills(), {
      onOpenScan: openScanModal,
      onCreateManual: (category?: BillCategory, presetName?: string) =>
        navigate({ name: 'create', initial: { category, presetName } }),
      onOpenBill: (billId: string) => navigate({ name: 'detail', billId }),
      onViewAllBills: () => navigate({ name: 'bills' }),
      onLoadSample: () => {
        const sample = buildSampleBill();
        upsertBill(sample);
        showToast('Data contoh ditambahkan!');
        renderShell();
      },
    });
  } else if (currentRoute.name === 'bills') {
    renderBillsListView(content, getBills(), {
      onOpenBill: (billId: string) => navigate({ name: 'detail', billId }),
      onCreateNew: () => navigate({ name: 'create' }),
    });
  } else if (currentRoute.name === 'create') {
    renderCreateBillView(content, currentRoute.initial, {
      onOpenScan: openScanModal,
      onSaveBill: (bill) => {
        upsertBill(bill);
        showToast('Tagihan berhasil disimpan!');
        navigate({ name: 'detail', billId: bill.id });
      },
    });
  } else if (currentRoute.name === 'detail') {
    const bill = getBillById(currentRoute.billId);
    if (!bill) {
      navigate({ name: 'home' });
      return;
    }

    renderBillDetailView(content, bill, {
      onTogglePaid: (billId, participantId) => {
        const target = getBillById(billId);
        if (!target) return;
        const p = target.participants.find((x) => x.id === participantId);
        if (!p) return;
        p.paid = !p.paid;
        upsertBill(target);
        showToast(p.paid ? `${p.name} ditandai lunas!` : `Status ${p.name} dikembalikan ke belum bayar`, 'info');
        renderShell();
      },
      onEditBill: (billId) => {
        const target = getBillById(billId);
        if (!target) return;
        navigate({ name: 'create', initial: { existingBill: target } });
      },
      onDeleteBill: (billId) => {
        deleteBill(billId);
        showToast('Tagihan dihapus.', 'info');
        navigate({ name: 'home' });
      },
    });
  }

  if (scanOpen) {
    mountScanModal();
  }
}

function mountScanModal(): void {
  const modalRoot = document.getElementById('modalRoot');
  if (!modalRoot) return;
  renderScanModal(modalRoot, {
    onClose: () => {
      scanOpen = false;
      modalRoot.innerHTML = '';
    },
    onConfirmReceipt: (receipt: ScannedReceipt) => {
      scanOpen = false;
      modalRoot.innerHTML = '';
      navigate({ name: 'create', initial: { scannedReceipt: receipt } });
      showToast('Item struk siap dibagi!');
    },
  });
}

function openScanModal(): void {
  scanOpen = true;
  mountScanModal();
}

function navigate(route: Route): void {
  currentRoute = route;
  window.scrollTo({ top: 0 });
  renderShell();
}

function syncFromHash(): void {
  if (window.location.hash.startsWith('#share=')) {
    currentRoute = { name: 'shared', hash: window.location.hash };
  } else if (currentRoute.name === 'shared') {
    currentRoute = { name: 'home' };
  }
  renderShell();
}

window.addEventListener('hashchange', syncFromHash);
document.addEventListener('DOMContentLoaded', syncFromHash);
