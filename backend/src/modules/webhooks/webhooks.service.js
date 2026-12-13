import { AppError } from '../../utils/app-error.js';
import * as paymentGateway from '../../services/payment-gateway.service.js';
import * as webhooksRepo from './webhooks.repository.js';

export const processMidtransWebhook = async (payload) => {
  const gatewayRef = payload.order_id;

  const record = await webhooksRepo.findPaymentOrderByGatewayRef(gatewayRef);
  if (!record) {
    throw new AppError(`Transaksi dengan gateway_ref ${gatewayRef} tidak ditemukan`, 404);
  }

  const isSignatureValid = paymentGateway.verifyMidtransSignature({
    order_id: payload.order_id,
    status_code: String(payload.status_code),
    gross_amount: String(payload.gross_amount),
    signature_key: payload.signature_key,
  });

  await webhooksRepo.insertWebhookLog({
    paymentId: record.payment_id,
    payload,
    signatureValid: isSignatureValid,
  });

  if (!isSignatureValid) {
    throw new AppError('Signature webhook Midtrans tidak valid', 401);
  }

  // Idempotency: cegah proses ulang jika transaksi sudah lunas
  if (record.order_status === 'PAID' || record.payment_status === 'PAID') {
    return {
      gateway_ref: gatewayRef,
      status: 'ALREADY_PAID',
    };
  }

  const txStatus = payload.transaction_status;
  const fraudStatus = payload.fraud_status;

  const isSuccess =
    txStatus === 'settlement' || (txStatus === 'capture' && fraudStatus === 'accept');

  if (isSuccess) {
    const result = await webhooksRepo.settleOrderAndActivateBenefits({
      orderId: record.order_id,
      paymentId: record.payment_id,
      userId: record.user_id,
      planId: record.plan_id,
      durationDays: record.duration_days,
      gymDailyTokenAmount: record.gym_daily_token_amount,
      ptTokenAmount: record.pt_token_amount,
    });

    return {
      gateway_ref: gatewayRef,
      status: result.alreadyProcessed ? 'ALREADY_PAID' : 'PAID',
      membership: result.membership || null,
      tokens: result.tokens || [],
    };
  }

  if (txStatus === 'pending') {
    return {
      gateway_ref: gatewayRef,
      status: 'PENDING',
    };
  }

  if (txStatus === 'expire') {
    await webhooksRepo.markOrderAndPaymentFailed({
      orderId: record.order_id,
      paymentId: record.payment_id,
      orderStatus: 'EXPIRED',
      paymentStatus: 'EXPIRED',
    });
    return {
      gateway_ref: gatewayRef,
      status: 'EXPIRED',
    };
  }

  if (txStatus === 'cancel' || txStatus === 'deny') {
    await webhooksRepo.markOrderAndPaymentFailed({
      orderId: record.order_id,
      paymentId: record.payment_id,
      orderStatus: 'CANCELLED',
      paymentStatus: 'FAILED',
    });
    return {
      gateway_ref: gatewayRef,
      status: 'CANCELLED',
    };
  }

  return {
    gateway_ref: gatewayRef,
    status: txStatus.toUpperCase(),
  };
};