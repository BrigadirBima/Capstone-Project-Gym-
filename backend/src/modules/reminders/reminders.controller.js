import { sendSuccess } from '../../utils/api-response.js';
import * as remindersService from './reminders.service.js';

export const checkAiHealth = async (req, res, next) => {
  try {
    const health = await remindersService.getAiServiceHealth();
    return sendSuccess(res, {
      message: health.reachable
        ? 'AI Service terhubung'
        : 'AI Service tidak dapat dijangkau (fallback aktif)',
      data: health,
    });
  } catch (err) {
    return next(err);
  }
};

export const runRetentionManual = async (req, res, next) => {
  try {
    const result = await remindersService.runRetentionPipeline({
      runDate: req.body.run_date || remindersService.getTodayWibDate(),
      dryRun: req.body.dry_run,
      sendWa: req.body.send_wa,
      limit: req.body.limit || null,
      overridePhone: req.body.override_phone || null,
    });

    return sendSuccess(res, {
      message: req.body.dry_run
        ? 'Simulasi ekstraksi 15 fitur & prediksi AI (dry run) selesai'
        : 'Pipeline retensi AI & pengingat WA selesai dijalankan',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
};

export const runPtReminderManual = async (req, res, next) => {
  try {
    const result = await remindersService.runPtSessionReminderPipeline({
      runDate: req.body.run_date || remindersService.getTodayWibDate(),
      dryRun: req.body.dry_run,
      sendWa: req.body.send_wa,
      overridePhone: req.body.override_phone || null,
    });

    return sendSuccess(res, {
      message: req.body.dry_run
        ? 'Simulasi pengingat H-1 sesi PT (dry run) selesai'
        : 'Pengingat H-1 sesi PT selesai dijalankan',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
};

export const getReminderLogs = async (req, res, next) => {
  try {
    const logs = await remindersService.getReminderLogs(req.query);
    return sendSuccess(res, {
      message: 'Berhasil mengambil riwayat reminder logs',
      data: logs,
    });
  } catch (err) {
    return next(err);
  }
};

export const getRiskPredictions = async (req, res, next) => {
  try {
    const predictions = await remindersService.getRiskPredictions(req.query);
    return sendSuccess(res, {
      message: 'Berhasil mengambil riwayat prediksi risiko AI',
      data: predictions,
    });
  } catch (err) {
    return next(err);
  }
};