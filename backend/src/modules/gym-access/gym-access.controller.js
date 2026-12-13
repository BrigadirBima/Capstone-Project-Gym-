import { sendSuccess } from '../../utils/api-response.js';
import * as gymAccessService from './gym-access.service.js';

export const redeemDailyAccess = async (req, res, next) => {
  try {
    const result = await gymAccessService.redeemDailyAccess(req.user.id, req.body);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Token gym harian berhasil ditukarkan',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
};

export const getMyDailyAccesses = async (req, res, next) => {
  try {
    const accesses = await gymAccessService.getMyDailyAccesses(req.user.id, req.query);
    return sendSuccess(res, {
      message: 'Berhasil mengambil riwayat akses gym harian Anda',
      data: accesses,
    });
  } catch (err) {
    return next(err);
  }
};

export const checkMyGymAccess = async (req, res, next) => {
  try {
    const result = await gymAccessService.checkMyGymAccess(req.user.id, req.query.date);
    return sendSuccess(res, {
      message: 'Berhasil mengecek status akses gym pada tanggal tersebut',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
};

export const getAllDailyAccesses = async (req, res, next) => {
  try {
    const accesses = await gymAccessService.getAllDailyAccesses(req.query);
    return sendSuccess(res, {
      message: 'Berhasil mengambil daftar akses gym harian',
      data: accesses,
    });
  } catch (err) {
    return next(err);
  }
};

export const cancelDailyAccess = async (req, res, next) => {
  try {
    const result = await gymAccessService.cancelDailyAccess(Number(req.params.id), req.user);
    return sendSuccess(res, {
      message: 'Akses gym harian berhasil dibatalkan dan 1 token GYM_DAILY telah dikembalikan',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
};