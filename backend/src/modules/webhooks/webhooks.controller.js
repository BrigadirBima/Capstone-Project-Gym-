import { sendSuccess } from '../../utils/api-response.js';
import * as webhooksService from './webhooks.service.js';

export const handleMidtransWebhook = async (req, res, next) => {
  try {
    const result = await webhooksService.processMidtransWebhook(req.body);
    return sendSuccess(res, {
      message: 'Webhook Midtrans berhasil diproses',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
};