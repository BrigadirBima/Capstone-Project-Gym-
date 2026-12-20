import crypto from 'crypto';
import midtransClient from 'midtrans-client';

const snap = new midtransClient.Snap({
  isProduction: process.env.MIDTRANS_IS_PRODUCTION === 'true',
  serverKey: process.env.MIDTRANS_SERVER_KEY,
  clientKey: process.env.MIDTRANS_CLIENT_KEY || '',
});

const MIDTRANS_PAYMENT_MAP = {
  QRIS: ['other_qris'],
  VA_BCA: ['bca_va'],
  VA_BRI: ['bri_va'],
  VA_MANDIRI: ['echannel'],
  EWALLET_GOPAY: ['gopay'],
  EWALLET_OVO: ['other_qris'],
};

export const createSnapTransaction = async ({ amount, method, plan, user }) => {
  const randomSuffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  const gatewayRef = `AGYM-${Date.now()}-${randomSuffix}`;
  const grossAmount = Math.round(Number(amount));
  const expiredAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  const parameter = {
    transaction_details: {
      order_id: gatewayRef,
      gross_amount: grossAmount,
    },
    item_details: [
      {
        id: String(plan.id),
        price: grossAmount,
        quantity: 1,
        name: plan.name.slice(0, 50),
      },
    ],
    customer_details: {
      first_name: user.name,
      phone: user.phone,
    },
    enabled_payments: MIDTRANS_PAYMENT_MAP[method],
    expiry: {
      unit: 'hours',
      duration: 24,
    },
  };

  const snapResponse = await snap.createTransaction(parameter);

  return {
    gateway_ref: gatewayRef,
    snap_token: snapResponse.token,
    redirect_url: snapResponse.redirect_url,
    expired_at: expiredAt.toISOString(),
  };
};

// Disiapkan untuk verifikasi webhook Midtrans pada Tahap 5B
export const verifyMidtransSignature = ({ order_id, status_code, gross_amount, signature_key }) => {
  const signatureSecretKey = (
    process.env.MIDTRANS_SIGNATURE_SECRET_KEY || process.env.MIDTRANS_SERVER_KEY
  )?.trim();
  const normalizedSig = signature_key ? String(signature_key).trim().toLowerCase() : '';

  if (!signatureSecretKey || !normalizedSig) return false;

  const expected = crypto
    .createHash('sha512')
    .update(`${order_id}${status_code}${gross_amount}${signatureSecretKey}`)
    .digest('hex');

  const sigBuf = Buffer.from(normalizedSig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;

  return crypto.timingSafeEqual(sigBuf, expBuf);
};