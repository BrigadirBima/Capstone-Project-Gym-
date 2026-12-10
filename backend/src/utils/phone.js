import AppError from './appError.js';

export function normalizePhone(rawPhone) {
  let digits = String(rawPhone || '').replace(/\D/g, '');

  if (digits.startsWith('0')) {
    digits = `62${digits.slice(1)}`;
  }

  if (!/^628\d{7,12}$/.test(digits)) {
    throw new AppError('Format nomor WhatsApp/HP tidak valid (gunakan awalan 08 atau 628)', 400);
  }

  return digits;
}