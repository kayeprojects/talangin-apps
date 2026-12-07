export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

let toastTimer: number | undefined;

export function showToast(
  message: string,
  variant: 'success' | 'error' | 'info' = 'success'
): void {
  const el = document.getElementById('toastBanner');
  if (!el) return;

  el.textContent = message;
  el.dataset.variant = variant;
  el.dataset.open = 'true';

  if (variant === 'error') {
    el.className =
      'toast-banner fixed top-4 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-rose-200 bg-coral px-4 py-3 text-center text-sm font-semibold text-white shadow-lg';
  } else if (variant === 'info') {
    el.className =
      'toast-banner fixed top-4 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-zinc-700 bg-ink px-4 py-3 text-center text-sm font-semibold text-white shadow-lg';
  } else {
    el.className =
      'toast-banner fixed top-4 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-emerald-700 bg-brand px-4 py-3 text-center text-sm font-semibold text-white shadow-lg';
  }

  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    el.dataset.open = 'false';
  }, 2800);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    document.body.removeChild(textarea);
    return ok;
  }
}
