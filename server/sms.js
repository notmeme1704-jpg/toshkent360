/**
 * Real SMS delivery service using MySMS.uz API.
 * Endpoint: POST https://api.mysms.uz/v1/messages
 * Auth:     X-API-Key header
 * Body:     { "to": "+998XXXXXXXXX", "body": "message text" }
 *
 * Server-side only. Never simulates SMS delivery or exposes credentials.
 */

const MYSMS_API_URL = 'https://api.mysms.uz/v1/messages';

export class SmsConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SmsConfigError';
    this.status = 500;
  }
}

export class SmsDeliveryError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SmsDeliveryError';
    this.status = 502;
  }
}

export async function sendSmsOtp(phone, code) {
  const apiKey = process.env.MYSMS_API_KEY?.trim();
  if (!apiKey) {
    throw new SmsConfigError(
      "SMS xizmati sozlanmagan (MYSMS_API_KEY muhit o'zgaruvchisi topilmadi)."
    );
  }

  // Normalize phone: strip non-digits, prepend + if missing
  const digits = String(phone).replace(/\D/g, '');
  const normalized = digits.startsWith('998') ? `+${digits}` : phone;

  const message = `Toshkent360 tasdiqlash kodi: ${code}. Kod 5 daqiqa amal qiladi.`;

  const payload = {
    to: normalized,
    body: message,
  };

  let res;
  try {
    res = await fetch(MYSMS_API_URL, {
      method: 'POST',
      headers: {
        'X-API-Key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch (networkErr) {
    throw new SmsDeliveryError(
      `MySMS.uz serveriga ulanib bo'lmadi: ${networkErr.message}`
    );
  }

  const rawText = await res.text();
  let data = null;
  try {
    data = rawText ? JSON.parse(rawText) : null;
  } catch {
    data = null;
  }

  // MySMS returns 202 on success
  if (res.status === 202 && data?.data?.length > 0) {
    const msg = data.data[0];
    return {
      provider: 'mysms.uz',
      messageId: msg.id || null,
      status: msg.status || 'queued',
    };
  }

  const reason =
    data?.message || data?.error || rawText || `HTTP ${res.status}`;
  throw new SmsDeliveryError(
    `SMS yuborishda xatolik yuz berdi (${reason}). Iltimos, qayta urinib ko'ring.`
  );
}
