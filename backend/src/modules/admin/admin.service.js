import { AppError } from '../../utils/app-error.js';
import * as adminRepo from './admin.repository.js';

const getCurrentWibMonth = () => {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: process.env.CRON_TIMEZONE || 'Asia/Jakarta',
  })
    .format(new Date())
    .slice(0, 7); // YYYY-MM
};

export const getDashboardSummary = async (queryParams = {}) => {
  const monthStr = queryParams.month || getCurrentWibMonth();
  return adminRepo.getDashboardSummary(monthStr);
};

export const getRiskMonitorList = async (queryParams = {}) => {
  return adminRepo.findRiskMonitorList({
    riskLevel: queryParams.risk_level || null,
    membershipStatus: queryParams.membership_status || null,
    limit: queryParams.limit ? Number(queryParams.limit) : 50,
  });
};

export const getUsers = async (queryParams = {}) => {
  const isActive =
    queryParams.is_active === undefined
      ? null
      : queryParams.is_active === true || queryParams.is_active === 'true';

  return adminRepo.findUsers({
    role: queryParams.role || null,
    isActive,
    search: queryParams.search || null,
    limit: queryParams.limit ? Number(queryParams.limit) : 50,
    offset: queryParams.offset ? Number(queryParams.offset) : 0,
  });
};

export const getUserDetail = async (userId) => {
  const user = await adminRepo.findUserDetailById(userId);
  if (!user) {
    throw new AppError('User tidak ditemukan', 404);
  }
  return user;
};

export const updateUserStatus = async ({ targetUserId, isActive, currentAdminId }) => {
  if (targetUserId === currentAdminId && isActive === false) {
    throw new AppError('Admin tidak dapat menonaktifkan akun sendiri', 400);
  }

  const updated = await adminRepo.updateUserActiveStatus(targetUserId, isActive);
  if (!updated) {
    throw new AppError('User tidak ditemukan', 404);
  }

  return updated;
};

export const getWebhookLogs = async (queryParams = {}) => {
  const signatureValid =
    queryParams.signature_valid === undefined
      ? null
      : queryParams.signature_valid === true || queryParams.signature_valid === 'true';

  return adminRepo.findWebhookLogs({
    signatureValid,
    gatewayRef: queryParams.gateway_ref || null,
    limit: queryParams.limit ? Number(queryParams.limit) : 50,
  });
};