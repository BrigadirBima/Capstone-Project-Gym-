import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { authorize } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  runRetentionSchema,
  runPtReminderSchema,
  getReminderLogsQuerySchema,
  getRiskPredictionsQuerySchema,
} from './reminders.validation.js';
import * as remindersController from './reminders.controller.js';

const router = Router();

// Seluruh endpoint monitoring & trigger otomasi khusus ADMIN
router.use(authenticate, authorize('ADMIN'));

router.get('/ai-health', remindersController.checkAiHealth);
router.get('/logs', validate(getReminderLogsQuerySchema, 'query'), remindersController.getReminderLogs);
router.get(
  '/predictions',
  validate(getRiskPredictionsQuerySchema, 'query'),
  remindersController.getRiskPredictions
);

router.post('/run-retention', validate(runRetentionSchema), remindersController.runRetentionManual);
router.post('/run-pt', validate(runPtReminderSchema), remindersController.runPtReminderManual);

export default router;