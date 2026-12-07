# Talangin — Patungan Sat-Set, Anti Drama

Aplikasi split bill mobile-first buat Gen-Z Indonesia. Foto struk belanja atau restoran pakai AI, bagi rata atau per item lengkap dengan perhitungan PB1/PPN, service charge, dan diskon yang transparan, lalu kirim rincian ke WhatsApp atau export jadi kartu PNG.

## Fitur Utama

- **Scan Struk AI (Gemini + Groq Vision Fallback):** Foto atau upload gambar struk, otomatis dikompres di browser, lalu diekstrak menjadi daftar item, service charge, pajak/PB1, dan diskon. Dilengkapi layar **Review & Koreksi** dengan pengecekan selisih total sebelum tagihan dibuat.
- **3 Mode Split Akurat:**
  - **Per Item:** Tap siapa saja yang pesan tiap menu (termasuk menu sharing yang dibagi rata ke beberapa orang).
  - **Bagi Rata:** Pembagian adil hingga ke Rupiah terkecil (Largest Remainder Method — tidak pernah selisih Rp 1).
  - **Custom Nominal:** Atur porsi manual per orang dengan indikator sisa yang belum terbagi.
- **Pajak, Service & Diskon Indonesia:** Preset instan `PB1 10%` dan `Service 5%`, serta opsi standar restoran *(hitung PB1 setelah Service Charge)*.
- **Berbagi Tanpa Ribet:** Kirim ringkasan ke Grup WA, ingetin personal via WA, simpan kartu PNG, atau bagikan link read-only (`#share=...`).
- **Tersimpan Lokal:** Data tagihan dan info rekening/e-wallet tersimpan aman di `localStorage` browser.

## Tech Stack

- **Frontend:** Vite + TypeScript + Tailwind CSS v4
- **Testing:** Vitest
- **OCR Proxy Backend:** Cloudflare Pages Functions (`functions/api/scan-receipt.ts`)
  - Primary: Google Gemini (`gemini-3.5-flash-lite`, fallback otomatis ke `gemini-2.5-flash-lite` jika model tidak tersedia)
  - Fallback: Groq Vision (`meta-llama/llama-4-scout-17b-16e-instruct`)

## Menjalankan Secara Lokal

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Mode frontend saja (tanpa API key — bisa coba fitur "Struk Contoh")**
   ```bash
   npm run dev
   ```

3. **Mode full-stack dengan Cloudflare Pages Functions (OCR AI aktif)**
   Salin `.dev.vars.example` menjadi `.dev.vars` lalu isi API key kamu:
   ```bash
   GEMINI_API_KEY=isi_api_key_google_ai_studio
   GROQ_API_KEY=isi_api_key_groq_console
   ```
   Lalu build & jalankan via Wrangler:
   ```bash
   npm run build
   npm run pages:dev
   ```

## Testing & Verifikasi

```bash
npm run typecheck
npm run test:run
npm run build
```

## Deploy ke Cloudflare Pages

1. Hubungkan repo ini ke **Cloudflare Pages** (atau jalankan `npx wrangler pages deploy dist`).
2. Atur **Build command:** `npm run build` dan **Build output directory:** `dist`.
3. Di menu **Settings → Environment variables**, tambahkan `GEMINI_API_KEY` dan `GROQ_API_KEY` sebagai encrypted secrets.
