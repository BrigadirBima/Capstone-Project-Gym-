import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { authorize } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  membershipIdParamSchema,
  getMembershipsQuerySchema,
  updateMembershipStatusSchema,
} from './memberships.validation.js';
import * as membershipsController from './memberships.controller.js';

const router = Router();

router.use(authenticate);

// User / Admin: lihat status & riwayat membership sendiri (wajib di atas /:id)
router.get('/me', membershipsController.getMyMemberships);

// Admin: lihat seluruh membership & filter status/user
router.get(
  '/',
  authorize('ADMIN'),
  validate(getMembershipsQuerySchema, 'query'),
  membershipsController.getAllMemberships
);

// Pemilik / Admin: detail 1 membership
router.get(
  '/:id',
  validate(membershipIdParamSchema, 'params'),
  membershipsController.getMembershipById
);

// Admin: ubah status membership secara manual
router.patch(
  '/:id/status',
  authorize('ADMIN'),
  validate(membershipIdParamSchema, 'params'),
  validate(updateMembershipStatusSchema),
  membershipsController.updateMembershipStatus
);

export default router;