import { sendSuccess } from '../../utils/api-response.js';
import * as membershipsService from './memberships.service.js';

export const getMyMemberships = async (req, res, next) => {
  try {
    const result = await membershipsService.getMyMemberships(req.user.id);
    return sendSuccess(res, {
      message: 'Berhasil mengambil data membership Anda',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
};

export const getAllMemberships = async (req, res, next) => {
  try {
    const memberships = await membershipsService.getAllMemberships(req.query);
    return sendSuccess(res, {
      message: 'Berhasil mengambil seluruh data membership',
      data: memberships,
    });
  } catch (err) {
    return next(err);
  }
};

export const getMembershipById = async (req, res, next) => {
  try {
    const membership = await membershipsService.getMembershipById(
      Number(req.params.id),
      req.user
    );
    return sendSuccess(res, {
      message: 'Berhasil mengambil detail membership',
      data: membership,
    });
  } catch (err) {
    return next(err);
  }
};

export const updateMembershipStatus = async (req, res, next) => {
  try {
    const updated = await membershipsService.updateMembershipStatus(
      Number(req.params.id),
      req.body.status
    );
    return sendSuccess(res, {
      message: 'Status membership berhasil diperbarui',
      data: updated,
    });
  } catch (err) {
    return next(err);
  }
};