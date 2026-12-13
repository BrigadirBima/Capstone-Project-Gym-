import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { authorize } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  trainerIdParamSchema,
  scheduleParamSchema,
  getTrainersQuerySchema,
  availableTrainersQuerySchema,
  createTrainerSchema,
  updateTrainerSchema,
  createScheduleSchema,
  updateScheduleSchema,
} from './trainers.validation.js';
import * as trainersController from './trainers.controller.js';

const router = Router();

// Publik / User: lihat daftar, ketersediaan per tanggal, & detail trainer
router.get('/', validate(getTrainersQuerySchema, 'query'), trainersController.getTrainers);
router.get('/available', validate(availableTrainersQuerySchema, 'query'), trainersController.getAvailableTrainers);
router.get('/:id', validate(trainerIdParamSchema, 'params'), trainersController.getTrainerById);

// Khusus ADMIN: kelola trainer
router.post('/', authenticate, authorize('ADMIN'), validate(createTrainerSchema), trainersController.createTrainer);
router.patch(
  '/:id',
  authenticate,
  authorize('ADMIN'),
  validate(trainerIdParamSchema, 'params'),
  validate(updateTrainerSchema),
  trainersController.updateTrainer
);
router.delete(
  '/:id',
  authenticate,
  authorize('ADMIN'),
  validate(trainerIdParamSchema, 'params'),
  trainersController.deactivateTrainer
);

// Khusus ADMIN: kelola jadwal tugas trainer
router.post(
  '/:id/schedules',
  authenticate,
  authorize('ADMIN'),
  validate(trainerIdParamSchema, 'params'),
  validate(createScheduleSchema),
  trainersController.createSchedule
);
router.patch(
  '/:id/schedules/:scheduleId',
  authenticate,
  authorize('ADMIN'),
  validate(scheduleParamSchema, 'params'),
  validate(updateScheduleSchema),
  trainersController.updateSchedule
);
router.delete(
  '/:id/schedules/:scheduleId',
  authenticate,
  authorize('ADMIN'),
  validate(scheduleParamSchema, 'params'),
  trainersController.deactivateSchedule
);

export default router;