const getAiConfig = () => ({
  baseUrl: (process.env.AI_SERVICE_BASE_URL || 'http://localhost:8000').replace(/\/+$/, ''),
  apiKey: process.env.AI_SERVICE_API_KEY || '',
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const fetchWithTimeoutAndRetry = async (path, options = {}, { timeoutMs = 8000, maxRetries = 1 } = {}) => {
  const { baseUrl, apiKey } = getAiConfig();
  const url = `${baseUrl}${path}`;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey ? { 'X-API-Key': apiKey } : {}),
          ...(options.headers || {}),
        },
        signal: controller.signal,
      });

      // Retry sekali jika 503 (misalnya cold start Hugging Face Spaces)
      if (response.status === 503 && attempt < maxRetries) {
        await sleep(1500);
        continue;
      }

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(`AI Service HTTP ${response.status}: ${errText}`);
      }

      return await response.json();
    } catch (err) {
      const isLastAttempt = attempt >= maxRetries;
      const isRetryable = err.name === 'AbortError' || err.cause?.code === 'ECONNRESET';

      if (!isLastAttempt && isRetryable) {
        await sleep(1000);
        continue;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Gagal menghubungi AI Service setelah retry');
};

export const checkAiHealth = async () => {
  try {
    const data = await fetchWithTimeoutAndRetry('/health', { method: 'GET' }, {
      timeoutMs: 5000,
      maxRetries: 0,
    });
    return { reachable: true, ...data };
  } catch (err) {
    return {
      reachable: false,
      status: 'unreachable',
      error: err.message,
    };
  }
};

export const buildLocalFallbackMessage = ({ reminder_type, risk_level = 'RENDAH', context = {} }) => {
  const plan = context.plan_name || 'membership Aisyah GYM';

  if (reminder_type === 'PT_SESSION') {
    const tgl = context.pt_session_date || 'besok';
    const jam = context.pt_session_time || 'sesuai jadwal';
    return (
      `Assalamualaikum Kak, pengingat sesi Private PT Kakak pada ${tgl} pukul ${jam}. ` +
      'Mohon hadir tepat waktu dan jangan lupa membawa perlengkapan latihan. Jazakillah khairan.'
    );
  }

  if (reminder_type === 'PAYMENT') {
    const nominal = context.payment_amount
      ? `Rp ${Number(context.payment_amount).toLocaleString('id-ID')}`
      : 'paket Aisyah GYM';
    return (
      `Assalamualaikum Kak, pembayaran ${plan} (${nominal}) belum selesai. ` +
      'Silakan selesaikan pembayaran melalui aplikasi sebelum batas waktu berakhir. Jazakillah khairan.'
    );
  }

  if (reminder_type === 'H0') {
    return (
      `Assalamualaikum Kak, hari ini adalah hari terakhir masa aktif ${plan} Kakak di Aisyah GYM. ` +
      'Perpanjang sekarang melalui aplikasi agar akses latihan tidak terputus. Jazakillah khairan.'
    );
  }

  const days =
    context.days_to_expiry !== null && context.days_to_expiry !== undefined
      ? context.days_to_expiry
      : Number(String(reminder_type).replace('H', '')) || 0;

  if (risk_level === 'TINGGI') {
    return (
      `Assalamualaikum Kak, masa aktif ${plan} Kakak tinggal ${days} hari lagi. ` +
      'Yuk perpanjang lebih awal lewat aplikasi (QRIS/VA) agar rutinitas latihan tetap terjaga; ' +
      'jika butuh bantuan paket, admin siap membantu ya Kak. Jazakillah khairan.'
    );
  }

  return (
    `Assalamualaikum Kak, masa aktif ${plan} Kakak akan berakhir ${days} hari lagi. ` +
    'Jangan lupa diperpanjang melalui aplikasi agar jadwal latihan tetap lancar. Jazakillah khairan.'
  );
};

// Kontrak FastAPI membatasi /predict-risk/batch maksimal 100 item per request
const BATCH_CHUNK_SIZE = 100;

export const predictRiskBatch = async (items) => {
  if (!Array.isArray(items) || items.length === 0) {
    return { predictions: [], fallbackUsed: false };
  }

  const allPredictions = [];
  let fallbackUsed = false;

  for (let i = 0; i < items.length; i += BATCH_CHUNK_SIZE) {
    const chunk = items.slice(i, i + BATCH_CHUNK_SIZE);

    try {
      const result = await fetchWithTimeoutAndRetry(
        '/predict-risk/batch',
        {
          method: 'POST',
          body: JSON.stringify({ items: chunk }),
        },
        { timeoutMs: 8000, maxRetries: 1 }
      );

      if (Array.isArray(result.predictions)) {
        allPredictions.push(
          ...result.predictions.map((p) => ({
            ...p,
            source: 'ai_service',
          }))
        );
      }
    } catch (err) {
      fallbackUsed = true;
      console.error(`[AI SERVICE] /predict-risk/batch gagal, memakai fallback lokal: ${err.message}`);

      const nowIso = new Date().toISOString();
      for (const item of chunk) {
        allPredictions.push({
          membership_id: item.membership_id,
          user_ref: item.user_ref,
          score: 0.5,
          risk_level: 'SEDANG',
          predicted_late: false,
          predicted_at: nowIso,
          source: 'local_fallback',
        });
      }
    }
  }

  return { predictions: allPredictions, fallbackUsed };
};

export const generateReminderMessage = async ({
  membership_id,
  user_ref,
  reminder_type,
  risk_level = 'RENDAH',
  context = {},
}) => {
  const payload = {
    membership_id,
    user_ref,
    reminder_type,
    risk_level,
    context: {
      plan_name: context.plan_name ?? null,
      days_to_expiry: context.days_to_expiry ?? null,
      end_date: context.end_date ?? null,
      remaining_pt_tokens: context.remaining_pt_tokens ?? 0,
      pt_session_date: context.pt_session_date ?? null,
      pt_session_time: context.pt_session_time ?? null,
      payment_amount: context.payment_amount ?? null,
      payment_expired_at: context.payment_expired_at ?? null,
    },
  };

  try {
    const result = await fetchWithTimeoutAndRetry(
      '/generate-reminder',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      { timeoutMs: 12000, maxRetries: 1 }
    );

    if (result?.message && typeof result.message === 'string') {
      return {
        message: result.message.trim(),
        source: result.source || 'llm',
        contains_pii: Boolean(result.contains_pii),
      };
    }

    throw new Error('Respons /generate-reminder tidak memuat field message');
  } catch (err) {
    console.error(
      `[AI SERVICE] /generate-reminder gagal untuk ${user_ref} (${reminder_type}), pakai fallback: ${err.message}`
    );
    return {
      message: buildLocalFallbackMessage({ reminder_type, risk_level, context }),
      source: 'local_fallback',
      contains_pii: false,
    };
  }
};