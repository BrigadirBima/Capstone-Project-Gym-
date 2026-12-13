import { AppError } from '../../utils/app-error.js';
import * as tokensRepo from './tokens.repository.js';

const formatWalletSummary = (rows) => {
  const map = Object.fromEntries(rows.map((row) => [row.token_type, row]));

  return {
    gym_daily: {
      token_id: map.GYM_DAILY?.id || null,
      token_type: 'GYM_DAILY',
      balance: map.GYM_DAILY?.balance || 0,
      updated_at: map.GYM_DAILY?.updated_at || null,
    },
    pt_session: {
      token_id: map.PT_SESSION?.id || null,
      token_type: 'PT_SESSION',
      balance: map.PT_SESSION?.balance || 0,
      updated_at: map.PT_SESSION?.updated_at || null,
    },
  };
};

export const getMyWallet = async (userId) => {
  const rows = await tokensRepo.findTokensByUserId(userId);
  return formatWalletSummary(rows);
};

export const getMyTransactions = async (userId, queryParams) => {
  return tokensRepo.findTokenTransactions({
    userId,
    tokenType: queryParams.token_type || null,
    reason: queryParams.reason || null,
  });
};

export const getUserWallet = async (userId, queryParams) => {
  const user = await tokensRepo.findUserById(userId);
  if (!user) {
    throw new AppError('User tidak ditemukan', 404);
  }

  const [rows, transactions] = await Promise.all([
    tokensRepo.findTokensByUserId(userId),
    tokensRepo.findTokenTransactions({
      userId,
      tokenType: queryParams.token_type || null,
      reason: queryParams.reason || null,
    }),
  ]);

  return {
    user: {
      id: user.id,
      name: user.name,
      phone: user.phone,
    },
    wallet: formatWalletSummary(rows),
    transactions,
  };
};

export const adjustToken = async (adminId, { user_id, token_type, change_amount }) => {
  const user = await tokensRepo.findUserById(user_id);
  if (!user) {
    throw new AppError('User tidak ditemukan', 404);
  }

  return tokensRepo.adjustUserToken({
    userId: user_id,
    tokenType: token_type,
    changeAmount: change_amount,
    adminId,
  });
};