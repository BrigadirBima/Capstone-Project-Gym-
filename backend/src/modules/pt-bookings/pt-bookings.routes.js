import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { authorize } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  bookingIdParamSchema,
  createPtBookingSchema,
  getMyBookingsQuerySchema,
  getAllBookingsQuerySchema,
  updateBookingStatusSchema,
} from './pt-bookings.validation.js';
import * as ptBookingsController from './pt-bookings.controller.js';

const router = Router();

router.use(authenticate);

// User / Admin: buat booking & lihat riwayat booking milik sendiri
router.post('/', validate(createPtBookingSchema), ptBookingsController.createPtBooking);
router.get('/me', validate(getMyBookingsQuerySchema, 'query'), ptBookingsController.getMyPtBookings);

// Admin: lihat seluruh booking PT
router.get(
  '/',
  authorize('ADMIN'),
  validate(getAllBookingsQuerySchema, 'query'),
  ptBookingsController.getAllPtBookings
);

// Pemilik / Admin: detail & pembatalan booking (+ refund token PT_SESSION)
router.get(
  '/:id',
  validate(bookingIdParamSchema, 'params'),
  ptBookingsController.getPtBookingById
);
router.patch(
  '/:id/cancel',
  validate(bookingIdParamSchema, 'params'),
  ptBookingsController.cancelPtBooking
);

// Khusus ADMIN: tandai sesi selesai (COMPLETED) atau tidak hadir (NO_SHOW)
router.patch(
  '/:id/status',
  authorize('ADMIN'),
  validate(bookingIdParamSchema, 'params'),
  validate(updateBookingStatusSchema),
  ptBookingsController.updateBookingStatus
);

export default router;