import { sendSuccess } from '../../utils/api-response.js';
import * as ptBookingsService from './pt-bookings.service.js';

export const createPtBooking = async (req, res, next) => {
  try {
    const result = await ptBookingsService.createPtBooking(req.user.id, req.body);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Booking sesi Private PT berhasil dibuat',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
};

export const getMyPtBookings = async (req, res, next) => {
  try {
    const bookings = await ptBookingsService.getMyPtBookings(req.user.id, req.query);
    return sendSuccess(res, {
      message: 'Berhasil mengambil daftar booking Private PT Anda',
      data: bookings,
    });
  } catch (err) {
    return next(err);
  }
};

export const getAllPtBookings = async (req, res, next) => {
  try {
    const bookings = await ptBookingsService.getAllPtBookings(req.query);
    return sendSuccess(res, {
      message: 'Berhasil mengambil seluruh daftar booking Private PT',
      data: bookings,
    });
  } catch (err) {
    return next(err);
  }
};

export const getPtBookingById = async (req, res, next) => {
  try {
    const booking = await ptBookingsService.getPtBookingById(Number(req.params.id), req.user);
    return sendSuccess(res, {
      message: 'Berhasil mengambil detail booking Private PT',
      data: booking,
    });
  } catch (err) {
    return next(err);
  }
};

export const cancelPtBooking = async (req, res, next) => {
  try {
    const result = await ptBookingsService.cancelPtBooking(Number(req.params.id), req.user);
    return sendSuccess(res, {
      message: 'Booking Private PT berhasil dibatalkan dan 1 token PT_SESSION telah dikembalikan',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
};

export const updateBookingStatus = async (req, res, next) => {
  try {
    const updated = await ptBookingsService.updateBookingStatus(
      Number(req.params.id),
      req.body.status
    );
    return sendSuccess(res, {
      message: `Status booking Private PT berhasil diubah menjadi ${updated.status}`,
      data: updated,
    });
  } catch (err) {
    return next(err);
  }
};