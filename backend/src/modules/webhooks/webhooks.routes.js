import { Router } from 'express';
import { validate } from '../../middlewares/validate.middleware.js';
import { midtransWebhookSchema } from './webhooks.validation.js';
import * as webhooksController from './webhooks.controller.js';

const router = Router();

// Endpoint publik untuk menerima callback dari server Midtrans (diverifikasi via signature_key)
router.post('/midtrans', validate(midtransWebhookSchema), webhooksController.handleMidtransWebhook);

export default router;