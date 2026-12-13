import * as gymAccessRepo from './gym-access.repository.js';

export const redeemDailyAccess = async (userId, { access_date }) => {
  return gymAccessRepo.redeemDailyAccess({
    userId,
    accessDate: access_date,
  });
};

export const getMyDailyAccesses = async (userId, queryParams) => {
  return gymAccessRepo.findDailyAccesses({
    userId,
    status: queryParams.status || null,
    month: queryParams.month || null,
  });
};

export const getAllDailyAccesses = async (queryParams) => {
  return gymAccessRepo.findDailyAccesses({
    userId: queryParams.user_id ? Number(queryParams.user_id) : null,
    status: queryParams.status || null,
    date: queryParams.date || null,
  });
};

export const checkMyGymAccess = async (userId, date) => {
  const { membership, dailyAccess } = await gymAccessRepo.checkUserGymAccessOnDate(userId, date);

  let accessSource = null;
  if (membership) {
    accessSource = 'MONTHLY_MEMBERSHIP';
  } else if (dailyAccess) {
    accessSource = 'GYM_DAILY';
  }

  return {
    date,
    has_gym_access: Boolean(accessSource),
    access_source: accessSource,
    membership,
    daily_access: dailyAccess,
  };
};

export const cancelDailyAccess = async (accessId, currentUser) => {
  return gymAccessRepo.cancelDailyAccessAndRefund({
    accessId,
    currentUser,
  });
};