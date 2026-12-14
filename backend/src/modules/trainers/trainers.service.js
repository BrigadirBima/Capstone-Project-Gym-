import { AppError } from '../../utils/app-error.js';
import * as trainersRepo from './trainers.repository.js';

const toMinutes = (timeStr) => {
  const [hours, minutes] = timeStr.split(':').map(Number);
  return hours * 60 + minutes;
};

const validateTimeRange = (startTime, endTime) => {
  if (toMinutes(endTime) <= toMinutes(startTime)) {
    throw new AppError('end_time harus lebih besar dari start_time', 400);
  }
};

export const getTrainers = async (queryParams) => {
  const isActive = queryParams.is_active !== undefined ? queryParams.is_active === 'true' : true;
  return trainersRepo.findAllTrainers({ isActive });
};

export const getTrainerById = async (id) => {
  const trainer = await trainersRepo.findTrainerById(id);
  if (!trainer) {
    throw new AppError('Trainer tidak ditemukan', 404);
  }

  const schedules = await trainersRepo.findSchedulesByTrainerId(id);
  return { ...trainer, schedules };
};

export const createTrainer = async (payload) => {
  return trainersRepo.createTrainer(payload);
};

export const updateTrainer = async (id, payload) => {
  const existing = await trainersRepo.findTrainerById(id);
  if (!existing) {
    throw new AppError('Trainer tidak ditemukan', 404);
  }

  return trainersRepo.updateTrainer(id, {
    name: payload.name ?? existing.name,
    phone: payload.phone ?? existing.phone,
    is_active: payload.is_active ?? existing.is_active,
  });
};

export const deactivateTrainer = async (id) => {
  const trainer = await trainersRepo.deactivateTrainer(id);
  if (!trainer) {
    throw new AppError('Trainer tidak ditemukan', 404);
  }
  return trainer;
};

export const createSchedule = async (trainerId, payload) => {
  const trainer = await trainersRepo.findTrainerById(trainerId);
  if (!trainer) {
    throw new AppError('Trainer tidak ditemukan', 404);
  }

  validateTimeRange(payload.start_time, payload.end_time);

  if (payload.is_active !== false) {
    const overlap = await trainersRepo.findOverlappingSchedule({
      trainerId,
      dayOfWeek: payload.day_of_week,
      startTime: payload.start_time,
      endTime: payload.end_time,
    });
    if (overlap) {
      throw new AppError('Jadwal bentrok dengan jadwal aktif trainer pada hari yang sama', 409);
    }
  }

  return trainersRepo.createSchedule(trainerId, payload);
};

export const updateSchedule = async (trainerId, scheduleId, payload) => {
  const existing = await trainersRepo.findScheduleById(scheduleId, trainerId);
  if (!existing) {
    throw new AppError('Jadwal trainer tidak ditemukan', 404);
  }

  const merged = {
    day_of_week: payload.day_of_week ?? existing.day_of_week,
    start_time: payload.start_time ?? existing.start_time,
    end_time: payload.end_time ?? existing.end_time,
    is_active: payload.is_active ?? existing.is_active,
  };

  validateTimeRange(merged.start_time, merged.end_time);

  if (merged.is_active) {
    const overlap = await trainersRepo.findOverlappingSchedule({
      trainerId,
      dayOfWeek: merged.day_of_week,
      startTime: merged.start_time,
      endTime: merged.end_time,
      excludeScheduleId: scheduleId,
    });
    if (overlap) {
      throw new AppError('Jadwal bentrok dengan jadwal aktif trainer pada hari yang sama', 409);
    }
  }

  return trainersRepo.updateSchedule(scheduleId, merged);
};

export const deactivateSchedule = async (trainerId, scheduleId) => {
  const existing = await trainersRepo.findScheduleById(scheduleId, trainerId);
  if (!existing) {
    throw new AppError('Jadwal trainer tidak ditemukan', 404);
  }

  return trainersRepo.deactivateSchedule(scheduleId);
};

export const getAvailableTrainers = async (dateStr) => {
  const parsedDate = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsedDate.getTime())) {
    throw new AppError('Tanggal tidak valid', 400);
  }

  const dayOfWeek = parsedDate.getUTCDay() || 7; // ISO: 1 = Senin .. 7 = Minggu
  const [schedules, bookedSlots] = await Promise.all([
    trainersRepo.findActiveSchedulesByDay(dayOfWeek),
    trainersRepo.findBookedSlotsByDate(dateStr),
  ]);

  const trainerMap = new Map();

  for (const row of schedules) {
    if (!trainerMap.has(row.trainer_id)) {
      trainerMap.set(row.trainer_id, {
        trainer_id: row.trainer_id,
        trainer_name: row.trainer_name,
        schedules: [],
        booked_slots: [],
      });
    }
    trainerMap.get(row.trainer_id).schedules.push({
      schedule_id: row.schedule_id,
      start_time: row.start_time,
      end_time: row.end_time,
    });
  }

  for (const slot of bookedSlots) {
    if (trainerMap.has(slot.trainer_id)) {
      trainerMap.get(slot.trainer_id).booked_slots.push({
        start_time: slot.start_time,
        end_time: slot.end_time,
      });
    }
  }

  const trainers = Array.from(trainerMap.values());

  return {
    date: dateStr,
    day_of_week: dayOfWeek,
    is_available: trainers.length > 0,
    trainers,
  };
};