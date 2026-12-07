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
      : currentRoute.name === 'create'
        ? 'create'
        : currentRoute.name === 'home'
          ? 'home'
          : '';

  app.innerHTML = `
    <div class="flex min-h-dvh flex-col bg-canvas">
      <!-- Sticky Responsive Top Header -->
      <header class="sticky top-0 z-30 border-b border-border bg-canvas/90 backdrop-blur-md">
        <div class="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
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
                : ''
            }
            <button
              type="button"
              id="headerBrandBtn"
              class="pressable flex items-center gap-2.5 text-left"
            >
              <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand text-sm font-extrabold text-white shadow-xs" aria-hidden="true">
                T
              </span>
              <div>
                <h1 class="text-base font-extrabold tracking-tight text-ink leading-none">Talangin</h1>
                <p class="mt-0.5 text-[11px] font-semibold text-ink-muted">Patungan sat-set, anti drama</p>
              </div>
            </button>
          </div>

          ${
            currentRoute.name !== 'shared'
              ? `
            <nav aria-label="Navigasi desktop" class="hidden md:flex items-center gap-1 rounded-full border border-border bg-surface p-1">
              <button
                type="button"
                data-desktop-nav="home"
                class="pressable rounded-full px-4 py-1.5 text-xs font-extrabold ${
                  activeNav === 'home' ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
                }"
              >
                Beranda
              </button>
              <button
                type="button"
                data-desktop-nav="bills"
                class="pressable rounded-full px-4 py-1.5 text-xs font-extrabold ${
                  activeNav === 'bills' ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
                }"
              >
                Tagihan
              </button>
              <button
                type="button"
                data-desktop-nav="create"
                class="pressable rounded-full px-4 py-1.5 text-xs font-extrabold ${
                  activeNav === 'create' ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
                }"
              >
                Catat Manual
              </button>
            </nav>
          `
              : ''
          }

          <button
            type="button"
            id="headerScanBtn"
            aria-label="Scan Struk AI"
            class="pressable inline-flex items-center gap-1.5 rounded-full bg-lime-accent px-3.5 py-2 text-xs font-extrabold text-ink shadow-xs"
          >
            ${icons.scan}
            <span class="sm:hidden">Scan</span>
            <span class="hidden sm:inline">Scan Struk AI</span>
          </button>
        </div>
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
      <main id="pageContent" class="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-24 sm:px-6 md:py-8 md:pb-12 lg:px-8"></main>

      <!-- Mobile Bottom Navigation Bar -->
      ${
        currentRoute.name !== 'shared'
          ? `
        <nav aria-label="Navigasi utama" class="safe-pb md:hidden fixed bottom-0 left-0 right-0 z-30 grid w-full grid-cols-3 border-t border-border bg-surface/95 backdrop-blur-md">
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
  `;

  const goHome = () => {
    if (currentRoute.name === 'shared') {
      window.location.hash = '';
    }
    navigate({ name: 'home' });
  };

  document.getElementById('headerBackBtn')?.addEventListener('click', goHome);
  document.getElementById('headerBrandBtn')?.addEventListener('click', goHome);

  document.getElementById('headerScanBtn')?.addEventListener('click', openScanModal);

  app.querySelectorAll<HTMLButtonElement>('[data-desktop-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.desktopNav;
      if (target === 'home') navigate({ name: 'home' });
      else if (target === 'bills') navigate({ name: 'bills' });
      else if (target === 'create') navigate({ name: 'create' });
    });
  });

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
