import { AppError } from '../../utils/app-error.js';
import * as plansRepo from './plans.repository.js';

const validatePlanRules = ({ category, duration_days, gym_daily_token_amount, pt_token_amount }) => {
  if (category === 'GYM_REGULER') {
    const isMonthly = duration_days > 0 && gym_daily_token_amount === 0;
    const isDaily = duration_days === 0 && gym_daily_token_amount > 0;
    if ((!isMonthly && !isDaily) || pt_token_amount > 0) {
      throw new AppError(
        'Paket GYM_REGULER harus berupa Bulanan (duration_days > 0) atau Harian (gym_daily_token_amount > 0), tanpa token PT',
        400
      );
    }
  }

  if (category === 'PT_TOPUP') {
    if (pt_token_amount <= 0 || duration_days > 0 || gym_daily_token_amount > 0) {
      throw new AppError(
        'Paket PT_TOPUP wajib memiliki pt_token_amount > 0, serta duration_days dan gym_daily_token_amount bernilai 0',
        400
      );
    }
  }

  if (category === 'BUNDLING') {
    if (duration_days <= 0 || pt_token_amount <= 0) {
      throw new AppError(
        'Paket BUNDLING wajib memiliki duration_days > 0 dan pt_token_amount > 0',
        400
      );
    }
  }
};

export const getPlans = async (queryParams) => {
  const filters = {
    category: queryParams.category,
    isActive: queryParams.is_active !== undefined ? queryParams.is_active === 'true' : true,
  };
  return plansRepo.findAllPlans(filters);
};

export const getPlanById = async (id) => {
  const plan = await plansRepo.findPlanById(id);
  if (!plan) {
    throw new AppError('Paket membership tidak ditemukan', 404);
  }
  return plan;
};

export const createPlan = async (payload) => {
  validatePlanRules(payload);
  return plansRepo.createPlan(payload);
};

export const updatePlan = async (id, payload) => {
  const existing = await plansRepo.findPlanById(id);
  if (!existing) {
    throw new AppError('Paket membership tidak ditemukan', 404);
  }

  const merged = {
    name: payload.name ?? existing.name,
    category: payload.category ?? existing.category,
    duration_days: payload.duration_days ?? existing.duration_days,
    gym_daily_token_amount: payload.gym_daily_token_amount ?? existing.gym_daily_token_amount,
    pt_token_amount: payload.pt_token_amount ?? existing.pt_token_amount,
    price: payload.price ?? Number(existing.price),
    is_active: payload.is_active ?? existing.is_active,
  };

  validatePlanRules(merged);
  return plansRepo.updatePlan(id, merged);
};

export const deactivatePlan = async (id) => {
  const plan = await plansRepo.deactivatePlan(id);
  if (!plan) {
    throw new AppError('Paket membership tidak ditemukan', 404);
  }
  return plan;
};