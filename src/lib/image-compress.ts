export interface CompressedImage {
  imageBase64: string;
  mimeType: 'image/jpeg';
  previewUrl: string;
  originalKB: number;
  compressedKB: number;
}

/**
 * Resizes and compresses a receipt photo in-browser using Canvas before upload.
 */
export async function compressReceiptImage(
  file: File,
  maxDimension = 1280,
  quality = 0.78
): Promise<CompressedImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File harus berupa gambar (JPG, PNG, atau WebP).');
  }

  const originalKB = Math.max(1, Math.round(file.size / 1024));
  const dataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(dataUrl);

  const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth, img.naturalHeight));
  const targetWidth = Math.max(1, Math.round(img.naturalWidth * scale));
  const targetHeight = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pemrosesan gambar.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
  const base64Marker = 'base64,';
  const markerIndex = compressedDataUrl.indexOf(base64Marker);
  const imageBase64 =
    markerIndex >= 0 ? compressedDataUrl.slice(markerIndex + base64Marker.length) : compressedDataUrl;

  const compressedBytes = Math.ceil((imageBase64.length * 3) / 4);
  const compressedKB = Math.max(1, Math.round(compressedBytes / 1024));

  return {
    imageBase64,
    mimeType: 'image/jpeg',
    previewUrl: compressedDataUrl,
    originalKB,
    compressedKB,
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca file gambar.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Format gambar tidak dapat dibuka oleh browser.'));
    img.src = src;
  });
}
