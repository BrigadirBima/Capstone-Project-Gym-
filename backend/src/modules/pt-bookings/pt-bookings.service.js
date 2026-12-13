import { AppError } from '../../utils/app-error.js';
import * as ptBookingsRepo from './pt-bookings.repository.js';

export const createPtBooking = async (userId, payload) => {
  return ptBookingsRepo.createPtBooking({
    userId,
    trainerId: payload.trainer_id,
    sessionDate: payload.session_date,
    startTime: payload.start_time,
    endTime: payload.end_time,
  });
};

export const getMyPtBookings = async (userId, queryParams) => {
  return ptBookingsRepo.findPtBookings({
    userId,
    status: queryParams.status || null,
    month: queryParams.month || null,
  });
};

export const getAllPtBookings = async (queryParams) => {
  return ptBookingsRepo.findPtBookings({
    userId: queryParams.user_id ? Number(queryParams.user_id) : null,
    trainerId: queryParams.trainer_id ? Number(queryParams.trainer_id) : null,
    status: queryParams.status || null,
    date: queryParams.date || null,
  });
};

export const getPtBookingById = async (bookingId, currentUser) => {
  const booking = await ptBookingsRepo.findPtBookingById(bookingId);
  if (!booking) {
    throw new AppError('Data booking Private PT tidak ditemukan', 404);
  }

  if (currentUser.role !== 'ADMIN' && booking.user_id !== currentUser.id) {
    throw new AppError('Anda tidak memiliki izin untuk melihat booking ini', 403);
  }

  return booking;
};

export const cancelPtBooking = async (bookingId, currentUser) => {
  return ptBookingsRepo.cancelPtBookingAndRefund({
    bookingId,
    currentUser,
  });
};

export const updateBookingStatus = async (bookingId, status) => {
  return ptBookingsRepo.updateBookingFinalStatus(bookingId, status);
};