import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { authorize } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  userIdParamSchema,
  getDashboardQuerySchema,
  getRiskMonitorQuerySchema,
  getUsersQuerySchema,
  updateUserStatusSchema,
  getWebhookLogsQuerySchema,
} from './admin.validation.js';
import * as adminController from './admin.controller.js';

const router = Router();

router.use(authenticate, authorize('ADMIN'));

router.get('/dashboard', validate(getDashboardQuerySchema, 'query'), adminController.getDashboard);
router.get('/risk-monitor', validate(getRiskMonitorQuerySchema, 'query'), adminController.getRiskMonitor);

router.get('/users', validate(getUsersQuerySchema, 'query'), adminController.getUsers);
router.get('/users/:id', validate(userIdParamSchema, 'params'), adminController.getUserDetail);
router.patch(
  '/users/:id/status',
  validate(userIdParamSchema, 'params'),
  validate(updateUserStatusSchema),
  adminController.updateUserStatus
);

router.get(
  '/webhook-logs',
  validate(getWebhookLogsQuerySchema, 'query'),
  adminController.getWebhookLogs
);

export default router;