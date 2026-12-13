import { sendSuccess } from '../../utils/api-response.js';
import * as adminService from './admin.service.js';

export const getDashboard = async (req, res, next) => {
  try {
    const data = await adminService.getDashboardSummary(req.query);
    return sendSuccess(res, {
      message: 'Berhasil mengambil ringkasan dashboard admin',
      data,
    });
  } catch (err) {
    return next(err);
  }
};

export const getRiskMonitor = async (req, res, next) => {
  try {
    const data = await adminService.getRiskMonitorList(req.query);
    return sendSuccess(res, {
      message: 'Berhasil mengambil daftar monitoring risiko AI',
      data,
    });
  } catch (err) {
    return next(err);
  }
};

export const getUsers = async (req, res, next) => {
  try {
    const data = await adminService.getUsers(req.query);
    return sendSuccess(res, {
      message: 'Berhasil mengambil daftar user',
      data,
    });
  } catch (err) {
    return next(err);
  }
};

export const getUserDetail = async (req, res, next) => {
  try {
    const data = await adminService.getUserDetail(Number(req.params.id));
    return sendSuccess(res, {
      message: 'Berhasil mengambil detail user',
      data,
    });
  } catch (err) {
    return next(err);
  }
};

export const updateUserStatus = async (req, res, next) => {
  try {
    const data = await adminService.updateUserStatus({
      targetUserId: Number(req.params.id),
      isActive: req.body.is_active,
      currentAdminId: req.user.id,
    });
    return sendSuccess(res, {
      message: `Status user berhasil diubah menjadi ${data.is_active ? 'aktif' : 'nonaktif'}`,
      data,
    });
  } catch (err) {
    return next(err);
  }
};

export const getWebhookLogs = async (req, res, next) => {
  try {
    const data = await adminService.getWebhookLogs(req.query);
    return sendSuccess(res, {
      message: 'Berhasil mengambil log webhook pembayaran',
      data,
    });
  } catch (err) {
    return next(err);
  }
};