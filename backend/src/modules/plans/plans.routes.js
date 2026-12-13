import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { authorize } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  planIdParamSchema,
  getPlansQuerySchema,
  createPlanSchema,
  updatePlanSchema,
} from './plans.validation.js';
import * as plansController from './plans.controller.js';

const router = Router();

// Publik / User: lihat katalog paket
router.get('/', validate(getPlansQuerySchema, 'query'), plansController.getPlans);
router.get('/:id', validate(planIdParamSchema, 'params'), plansController.getPlanById);

// Khusus ADMIN: kelola paket
router.post('/', authenticate, authorize('ADMIN'), validate(createPlanSchema), plansController.createPlan);
router.patch(
  '/:id',
  authenticate,
  authorize('ADMIN'),
  validate(planIdParamSchema, 'params'),
  validate(updatePlanSchema),
  plansController.updatePlan
);
router.delete(
  '/:id',
  authenticate,
  authorize('ADMIN'),
  validate(planIdParamSchema, 'params'),
  plansController.deactivatePlan
);

export default router;