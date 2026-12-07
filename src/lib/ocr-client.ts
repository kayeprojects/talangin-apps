import type { ScannedReceipt } from '../types/bill';
import { normalizeScannedReceipt } from './ocr-parser';

export interface ScanReceiptError extends Error {
  code?: string;
  status?: number;
}

interface ScanApiResponse {
  ok?: boolean;
  provider?: 'gemini' | 'openrouter';
  receipt?: unknown;
  error?: string;
  message?: string;
}

/**
 * Calls Cloudflare Pages Function `POST /api/scan-receipt` with timeout and clear Indonesian errors.
 */
export async function scanReceiptViaApi(
  imageBase64: string,
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp'
): Promise<ScannedReceipt> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 28000);

  try {
    const res = await fetch('/api/scan-receipt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64, mimeType }),
      signal: controller.signal,
    });

    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const data: ScanApiResponse = isJson ? ((await res.json()) as ScanApiResponse) : {};

    if (!res.ok) {
      const err: ScanReceiptError = new Error(
        data.message ||
          (res.status === 404
            ? 'Endpoint /api/scan-receipt belum aktif di mode Vite biasa. Jalankan via `npm run pages:dev` atau deploy ke Cloudflare Pages, atau coba Struk Contoh dulu.'
            : res.status === 429
              ? 'Lagi rame nih! Kuota scan sebentar penuh, coba lagi 1 menit lagi atau input manual dulu.'
              : res.status === 503
                ? 'API key Gemini/OpenRouter belum dipasang di server. Pakai "Coba Struk Contoh" untuk tes alurnya.'
                : 'Gagal membaca struk. Pastikan foto terang dan tidak blur.')
      );
      err.code = data.error;
      err.status = res.status;
      throw err;
    }

    const provider = data.provider === 'openrouter' ? 'openrouter' : 'gemini';
    return normalizeScannedReceipt(data.receipt, provider);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('Waktu scan habis (timeout). Coba foto ulang yang lebih jelas ya.');
    }
    throw error;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Returns a realistic Indonesian cafe receipt so users can test the OCR review flow offline.
 */
export function getSampleScannedReceipt(): ScannedReceipt {
  return normalizeScannedReceipt(
    {
      merchantName: 'Kopi & Bakmi Senopati',
      items: [
        { name: 'Bakmi Ayam Jamur', qty: 2, unitPrice: 38000, totalPrice: 76000 },
        { name: 'Es Kopi Susu Gula Aren', qty: 2, unitPrice: 24000, totalPrice: 48000 },
        { name: 'Iced Lychee Tea', qty: 1, unitPrice: 28000, totalPrice: 28000 },
        { name: 'Pangsit Goreng (5 pcs)', qty: 1, unitPrice: 30000, totalPrice: 30000 },
      ],
      subtotal: 182000,
      serviceCharge: 9100, // 5%
      tax: 19110, // PB1 10% on subtotal + service
      discount: 15000, // Promo QRIS
      grandTotal: 195210,
      confidenceNotes: 'Struk contoh (offline demo) — semua item bisa langsung kamu edit.',
    },
    'sample'
  );
}
