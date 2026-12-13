import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { authorize } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  accessIdParamSchema,
  redeemDailyAccessSchema,
  checkGymAccessQuerySchema,
  getMyAccessQuerySchema,
  getAllAccessQuerySchema,
} from './gym-access.validation.js';
import * as gymAccessController from './gym-access.controller.js';

const router = Router();

router.use(authenticate);

// User / Admin: tukar token harian, lihat kalender sendiri, & cek status akses tanggal tertentu
router.post('/redeem', validate(redeemDailyAccessSchema), gymAccessController.redeemDailyAccess);
router.get('/me', validate(getMyAccessQuerySchema, 'query'), gymAccessController.getMyDailyAccesses);
router.get(
  '/check',
  validate(checkGymAccessQuerySchema, 'query'),
  gymAccessController.checkMyGymAccess
);

// Admin: pantau seluruh jadwal kunjungan gym harian member
router.get(
  '/',
  authorize('ADMIN'),
  validate(getAllAccessQuerySchema, 'query'),
  gymAccessController.getAllDailyAccesses
);

// Pemilik / Admin: batalkan akses gym harian & refund +1 token GYM_DAILY
router.patch(
  '/:id/cancel',
  validate(accessIdParamSchema, 'params'),
  gymAccessController.cancelDailyAccess
);

export default router;