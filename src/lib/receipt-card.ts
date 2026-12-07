import type { Bill, BillCalculation } from '../types/bill';
import { formatRupiah } from './calculator';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Generates a high-contrast 1080px PNG summary card on Canvas and triggers download/share.
 */
export async function exportBillSummaryPng(bill: Bill, calc: BillCalculation): Promise<'shared' | 'downloaded'> {
  const width = 1080;
  const rowHeight = 88;
  const baseHeight = 520 + (bill.payerAccount?.accountNumber ? 130 : 0);
  const height = Math.max(760, baseHeight + calc.breakdowns.length * rowHeight);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia.');

  // Background
  ctx.fillStyle = '#FAF9F6';
  ctx.fillRect(0, 0, width, height);

  // Header emerald band
  ctx.fillStyle = '#059669';
  roundRect(ctx, 48, 48, width - 96, 250, 36);
  ctx.fill();

  // Brand badge
  ctx.fillStyle = '#BEF264';
  roundRect(ctx, 88, 86, 176, 44, 22);
  ctx.fill();
  ctx.fillStyle = '#18181B';
  ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('TALANGIN', 120, 116);

  // Bill Title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 44px "Plus Jakarta Sans", sans-serif';
  const title = bill.name.length > 28 ? `${bill.name.slice(0, 27)}…` : bill.name;
  ctx.fillText(title, 88, 186);

  // Grand total
  ctx.fillStyle = '#D1FAE5';
  ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Total Tagihan', 88, 232);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 38px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(formatRupiah(calc.grandTotal), 88, 276);

  // Breakdown card
  const listTop = 330;
  const listHeight = calc.breakdowns.length * rowHeight + 80;
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, 48, listTop, width - 96, listHeight, 32);
  ctx.fill();
  ctx.strokeStyle = '#E4E4E7';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#52525B';
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('RINCIAN PATUNGAN', 88, listTop + 48);

  calc.breakdowns.forEach((b, idx) => {
    const y = listTop + 106 + idx * rowHeight;
    if (idx > 0) {
      ctx.strokeStyle = '#F4F4F5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(88, y - 50);
      ctx.lineTo(width - 88, y - 50);
      ctx.stroke();
    }

    ctx.fillStyle = '#18181B';
    ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(b.name.slice(0, 22), 88, y);

    ctx.fillStyle = b.paid ? '#059669' : '#E11D48';
    ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(b.paid ? 'Udah Lunas' : 'Belum Bayar', 88, y + 30);

    ctx.fillStyle = '#18181B';
    ctx.font = '800 30px "Plus Jakarta Sans", sans-serif';
    const amountStr = formatRupiah(b.total);
    const textWidth = ctx.measureText(amountStr).width;
    ctx.fillText(amountStr, width - 88 - textWidth, y + 10);
  });

  // Transfer box if present
  let footerY = listTop + listHeight + 36;
  if (bill.payerAccount?.accountNumber) {
    ctx.fillStyle = '#F3F2EC';
    roundRect(ctx, 48, footerY, width - 96, 108, 24);
    ctx.fill();

    ctx.fillStyle = '#52525B';
    ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Transfer ke rekening yang talangin:', 88, footerY + 42);

    ctx.fillStyle = '#18181B';
    ctx.font = '800 26px "Plus Jakarta Sans", sans-serif';
    const holder = bill.payerAccount.accountName ? ` • a.n. ${bill.payerAccount.accountName}` : '';
    ctx.fillText(
      `${bill.payerAccount.method} ${bill.payerAccount.accountNumber}${holder}`,
      88,
      footerY + 82
    );
    footerY += 130;
  }

  ctx.fillStyle = '#71717A';
  ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Dibuat pakai Talangin — Patungan sat-set, anti drama', 48, height - 34);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Gagal membuat gambar PNG.');

  const safeSlug = bill.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'tagihan';
  const file = new File([blob], `talangin-${safeSlug}.png`, { type: 'image/png' });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        title: `Patungan ${bill.name}`,
        text: `Rincian patungan ${bill.name} via Talangin`,
        files: [file],
      });
      return 'shared';
    } catch {
      // Fall through to download if user canceled share sheet
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `talangin-${safeSlug}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return 'downloaded';
}
