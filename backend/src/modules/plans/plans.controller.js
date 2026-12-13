import { sendSuccess } from '../../utils/api-response.js';
import * as plansService from './plans.service.js';

export const getPlans = async (req, res, next) => {
  try {
    const plans = await plansService.getPlans(req.query);
    return sendSuccess(res, {
      message: 'Berhasil mengambil daftar paket',
      data: plans,
    });
  } catch (err) {
    return next(err);
  }
};

export const getPlanById = async (req, res, next) => {
  try {
    const plan = await plansService.getPlanById(Number(req.params.id));
    return sendSuccess(res, {
      message: 'Berhasil mengambil detail paket',
      data: plan,
    });
  } catch (err) {
    return next(err);
  }
};

export const createPlan = async (req, res, next) => {
  try {
    const plan = await plansService.createPlan(req.body);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Paket berhasil ditambahkan',
      data: plan,
    });
  } catch (err) {
    return next(err);
  }
};

export const updatePlan = async (req, res, next) => {
  try {
    const plan = await plansService.updatePlan(Number(req.params.id), req.body);
    return sendSuccess(res, {
      message: 'Paket berhasil diperbarui',
      data: plan,
    });
  } catch (err) {
    return next(err);
  }
};

export const deactivatePlan = async (req, res, next) => {
  try {
    const plan = await plansService.deactivatePlan(Number(req.params.id));
    return sendSuccess(res, {
      message: 'Paket berhasil dinonaktifkan',
      data: plan,
    });
  } catch (err) {
    return next(err);
  }
};