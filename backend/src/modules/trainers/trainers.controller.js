import { sendSuccess } from '../../utils/api-response.js';
import * as trainersService from './trainers.service.js';

export const getTrainers = async (req, res, next) => {
  try {
    const trainers = await trainersService.getTrainers(req.query);
    return sendSuccess(res, {
      message: 'Berhasil mengambil daftar trainer',
      data: trainers,
    });
  } catch (err) {
    return next(err);
  }
};

export const getAvailableTrainers = async (req, res, next) => {
  try {
    const availability = await trainersService.getAvailableTrainers(req.query.date);
    return sendSuccess(res, {
      message: 'Berhasil mengecek ketersediaan trainer',
      data: availability,
    });
  } catch (err) {
    return next(err);
  }
};

export const getTrainerById = async (req, res, next) => {
  try {
    const trainer = await trainersService.getTrainerById(Number(req.params.id));
    return sendSuccess(res, {
      message: 'Berhasil mengambil detail trainer',
      data: trainer,
    });
  } catch (err) {
    return next(err);
  }
};

export const createTrainer = async (req, res, next) => {
  try {
    const trainer = await trainersService.createTrainer(req.body);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Trainer berhasil ditambahkan',
      data: trainer,
    });
  } catch (err) {
    return next(err);
  }
};

export const updateTrainer = async (req, res, next) => {
  try {
    const trainer = await trainersService.updateTrainer(Number(req.params.id), req.body);
    return sendSuccess(res, {
      message: 'Data trainer berhasil diperbarui',
      data: trainer,
    });
  } catch (err) {
    return next(err);
  }
};

export const deactivateTrainer = async (req, res, next) => {
  try {
    const trainer = await trainersService.deactivateTrainer(Number(req.params.id));
    return sendSuccess(res, {
      message: 'Trainer berhasil dinonaktifkan',
      data: trainer,
    });
  } catch (err) {
    return next(err);
  }
};

export const createSchedule = async (req, res, next) => {
  try {
    const schedule = await trainersService.createSchedule(Number(req.params.id), req.body);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Jadwal trainer berhasil ditambahkan',
      data: schedule,
    });
  } catch (err) {
    return next(err);
  }
};

export const updateSchedule = async (req, res, next) => {
  try {
    const schedule = await trainersService.updateSchedule(
      Number(req.params.id),
      Number(req.params.scheduleId),
      req.body
    );
    return sendSuccess(res, {
      message: 'Jadwal trainer berhasil diperbarui',
      data: schedule,
    });
  } catch (err) {
    return next(err);
  }
};

export const deactivateSchedule = async (req, res, next) => {
  try {
    const schedule = await trainersService.deactivateSchedule(
      Number(req.params.id),
      Number(req.params.scheduleId)
    );
    return sendSuccess(res, {
      message: 'Jadwal trainer berhasil dinonaktifkan',
      data: schedule,
    });
  } catch (err) {
    return next(err);
  }
};