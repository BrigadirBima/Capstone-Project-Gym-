import { AppError } from '../../utils/app-error.js';
import * as membershipsRepo from './memberships.repository.js';

export const getMyMemberships = async (userId) => {
  const [activeMembership, history] = await Promise.all([
    membershipsRepo.findActiveMembershipByUserId(userId),
    membershipsRepo.findMemberships({ userId }),
  ]);

  return {
    has_active_membership: Boolean(activeMembership),
    active_membership: activeMembership,
    history,
  };
};

export const getAllMemberships = async (queryParams) => {
  return membershipsRepo.findMemberships({
    userId: queryParams.user_id ? Number(queryParams.user_id) : null,
    status: queryParams.status || null,
  });
};

export const getMembershipById = async (membershipId, currentUser) => {
  const membership = await membershipsRepo.findMembershipById(membershipId);
  if (!membership) {
    throw new AppError('Data membership tidak ditemukan', 404);
  }

  if (currentUser.role !== 'ADMIN' && membership.user_id !== currentUser.id) {
    throw new AppError('Anda tidak memiliki izin untuk melihat membership ini', 403);
  }

  return membership;
};

export const updateMembershipStatus = async (membershipId, status) => {
  const existing = await membershipsRepo.findMembershipById(membershipId);
  if (!existing) {
    throw new AppError('Data membership tidak ditemukan', 404);
  }

  return membershipsRepo.updateMembershipStatus(membershipId, status);
};