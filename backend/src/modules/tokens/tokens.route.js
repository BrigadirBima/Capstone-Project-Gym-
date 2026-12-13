import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { authorize } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  userIdParamSchema,
  getTokenTransactionsQuerySchema,
  adjustTokenSchema,
} from './tokens.validation.js';
import * as tokensController from './tokens.controller.js';

const router = Router();

router.use(authenticate);

// User / Admin: cek dompet & riwayat mutasi sendiri
router.get('/me', tokensController.getMyWallet);
router.get(
  '/me/transactions',
  validate(getTokenTransactionsQuerySchema, 'query'),
  tokensController.getMyTransactions
);

// Admin: cek dompet member tertentu & sesuaikan saldo token
router.get(
  '/users/:userId',
  authorize('ADMIN'),
  validate(userIdParamSchema, 'params'),
  validate(getTokenTransactionsQuerySchema, 'query'),
  tokensController.getUserWallet
);

router.post(
  '/adjust',
  authorize('ADMIN'),
  validate(adjustTokenSchema),
  tokensController.adjustToken
);

export default router;