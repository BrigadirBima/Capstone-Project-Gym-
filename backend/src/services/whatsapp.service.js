export const normalizeIndonesianPhone = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
};

export const sendWhatsAppMessage = async ({ phone, message }) => {
  const target = normalizeIndonesianPhone(phone);
  if (!target) {
    return {
      sent: false,
      mode: process.env.WA_MODE || 'mock',
      error: 'Nomor WhatsApp tujuan tidak valid',
    };
  }

  const mode = (process.env.WA_MODE || 'mock').toLowerCase();

  // Mode mock untuk development & demo lokal tanpa biaya gateway
  if (mode === 'mock') {
    console.log(`[WA MOCK] -> ${target} | ${message}`);
    return {
      sent: true,
      mode: 'mock',
      target,
    };
  }

  // Mode live (kompatibel dengan Fonnte / HTTP WhatsApp Gateway standar)
  const gatewayUrl = process.env.WA_GATEWAY_URL;
  const gatewayToken = process.env.WA_GATEWAY_TOKEN;

  if (!gatewayUrl || !gatewayToken) {
    return {
      sent: false,
      mode,
      target,
      error: 'WA_GATEWAY_URL atau WA_GATEWAY_TOKEN belum dikonfigurasi di .env',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(gatewayUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: gatewayToken,
      },
      body: JSON.stringify({
        target,
        message,
      }),
      signal: controller.signal,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.status === false) {
      return {
        sent: false,
        mode,
        target,
        error: data.reason || `WA Gateway HTTP ${response.status}`,
      };
    }

    return {
      sent: true,
      mode,
      target,
      provider_response: data,
    };
  } catch (err) {
    return {
      sent: false,
      mode,
      target,
      error: err.message,
    };
  } finally {
    clearTimeout(timer);
  }
};