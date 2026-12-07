import { normalizeScannedReceipt } from '../../src/lib/ocr-parser';

interface Env {
  GEMINI_API_KEY?: string;
  OPENROUTER_API_KEY?: string;
  GEMINI_MODEL?: string;
  OPENROUTER_MODEL?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
}

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_DECODED_BYTES = 2 * 1024 * 1024; // 2 MB
const RATE_LIMIT_MAX = 15;
const RATE_LIMIT_WINDOW_MS = 60_000;

const ipHits = new Map<string, { count: number; resetAt: number }>();

const RECEIPT_PROMPT = `Kamu adalah parser struk belanja & restoran Indonesia yang sangat teliti.
Ekstrak informasi dari foto struk ini ke dalam JSON valid dengan struktur PERSIS berikut:
{
  "merchantName": "nama toko/restoran",
  "items": [
    { "name": "nama menu/barang", "qty": 1, "unitPrice": 25000, "totalPrice": 25000 }
  ],
  "subtotal": 0,
  "serviceCharge": 0,
  "tax": 0,
  "discount": 0,
  "grandTotal": 0,
  "confidenceNotes": "catatan singkat jika ada bagian struk buram/terpotong, atau string kosong"
}

Aturan penting:
1. Semua angka harga harus INTEGER Rupiah (tanpa "Rp", tanpa titik ribuan, contoh: 25000).
2. Jika di struk tertulis "2x Kopi 44.000", maka qty = 2, unitPrice = 22000, totalPrice = 44000.
3. Pisahkan service charge / SC ke "serviceCharge" dan PB1 / PPN / Tax ke "tax".
4. Jika ada diskon / promo / voucher, masukkan nilai positif ke "discount".
5. Jangan memasukkan baris subtotal/tax/service/total/kembalian/QRIS ke dalam array "items".`;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || now > entry.resetAt) {
    ipHits.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX) {
    return false;
  }
  entry.count += 1;
  return true;
}

function extractJsonObject(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate);
}

async function callGemini(
  apiKey: string,
  model: string,
  imageBase64: string,
  mimeType: string
): Promise<{ status: number; data?: unknown }> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: RECEIPT_PROMPT }],
      },
      contents: [
        {
          role: 'user',
          parts: [
            { text: 'Ekstrak semua item, pajak, service, diskon, dan grand total dari struk ini.' },
            { inlineData: { mimeType, data: imageBase64 } },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            merchantName: { type: 'STRING' },
            items: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  name: { type: 'STRING' },
                  qty: { type: 'NUMBER' },
                  unitPrice: { type: 'NUMBER' },
                  totalPrice: { type: 'NUMBER' },
                },
                required: ['name', 'qty', 'unitPrice', 'totalPrice'],
              },
            },
            subtotal: { type: 'NUMBER' },
            serviceCharge: { type: 'NUMBER' },
            tax: { type: 'NUMBER' },
            discount: { type: 'NUMBER' },
            grandTotal: { type: 'NUMBER' },
            confidenceNotes: { type: 'STRING' },
          },
          required: ['merchantName', 'items', 'grandTotal'],
        },
      },
    }),
  });

  if (!res.ok) {
    return { status: res.status };
  }

  const payload = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    return { status: 502 };
  }

  return { status: 200, data: extractJsonObject(rawText) };
}

async function callOpenRouter(
  apiKey: string,
  model: string,
  imageBase64: string,
  mimeType: string
): Promise<{ status: number; data?: unknown }> {
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: RECEIPT_PROMPT },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: 'Ekstrak struk ini ke JSON sesuai format yang ditentukan.',
            },
            {
              type: 'image_url',
              image_url: { url: `data:${mimeType};base64,${imageBase64}` },
            },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    return { status: res.status };
  }

  const payload = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const rawText = payload.choices?.[0]?.message?.content;
  if (!rawText) {
    return { status: 502 };
  }

  return { status: 200, data: extractJsonObject(rawText) };
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  if (!checkRateLimit(ip)) {
    return jsonResponse(
      {
        error: 'RATE_LIMITED',
        message: 'Terlalu banyak permintaan scan. Tunggu 1 menit lagi ya.',
      },
      429
    );
  }

  if (!env.GEMINI_API_KEY && !env.OPENROUTER_API_KEY) {
    return jsonResponse(
      {
        error: 'API_KEY_MISSING',
        message: 'Server belum memiliki GEMINI_API_KEY atau OPENROUTER_API_KEY.',
      },
      503
    );
  }

  let body: { imageBase64?: unknown; mimeType?: unknown };
  try {
    body = (await request.json()) as { imageBase64?: unknown; mimeType?: unknown };
  } catch {
    return jsonResponse(
      { error: 'INVALID_JSON', message: 'Request body harus berupa JSON valid.' },
      400
    );
  }

  const mimeType = typeof body.mimeType === 'string' ? body.mimeType : '';
  const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';

  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return jsonResponse(
      { error: 'UNSUPPORTED_MIME', message: 'Format gambar harus JPEG, PNG, atau WebP.' },
      400
    );
  }

  const estimatedBytes = Math.ceil((imageBase64.length * 3) / 4);
  if (!imageBase64 || estimatedBytes > MAX_DECODED_BYTES) {
    return jsonResponse(
      { error: 'IMAGE_TOO_LARGE', message: 'Ukuran gambar maksimal 2 MB setelah dikompres.' },
      400
    );
  }

  // 1. Primary: Gemini
  if (env.GEMINI_API_KEY) {
    const primaryModel = env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const modelsToTry = primaryModel === 'gemini-2.5-flash-lite'
      ? [primaryModel]
      : [primaryModel, 'gemini-2.5-flash-lite'];

    for (const model of modelsToTry) {
      try {
        const result = await callGemini(env.GEMINI_API_KEY, model, imageBase64, mimeType);
        if (result.status === 200 && result.data) {
          return jsonResponse({
            ok: true,
            provider: 'gemini',
            receipt: normalizeScannedReceipt(result.data, 'gemini'),
          });
        }
        if (result.status !== 404) {
          break; // fall through to Groq on 429/5xx/parse failure
        }
      } catch {
        break;
      }
    }
  }

  // 2. Fallback: OpenRouter Vision
  if (env.OPENROUTER_API_KEY) {
    const openRouterModel = env.OPENROUTER_MODEL || 'qwen/qwen2.5-vl-72b-instruct:free';
    try {
      const result = await callOpenRouter(env.OPENROUTER_API_KEY, openRouterModel, imageBase64, mimeType);
      if (result.status === 200 && result.data) {
        return jsonResponse({
          ok: true,
          provider: 'openrouter',
          receipt: normalizeScannedReceipt(result.data, 'openrouter'),
        });
      }
      if (result.status === 429) {
        return jsonResponse(
          {
            error: 'UPSTREAM_RATE_LIMITED',
            message: 'Kuota gratis AI lagi penuh sebentar. Coba lagi 1 menit ya.',
          },
          429
        );
      }
    } catch {
      // handled below
    }
  }

  return jsonResponse(
    {
      error: 'OCR_FAILED',
      message: 'Gagal memproses gambar struk. Pastikan struk terlihat jelas dan coba lagi.',
    },
    502
  );
}
