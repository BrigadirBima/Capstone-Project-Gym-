import { sendSuccess } from '../../utils/api-response.js';
import * as tokensService from './tokens.service.js';

export const getMyWallet = async (req, res, next) => {
  try {
    const wallet = await tokensService.getMyWallet(req.user.id);
    return sendSuccess(res, {
      message: 'Berhasil mengambil saldo token Anda',
      data: wallet,
    });
  } catch (err) {
    return next(err);
  }
};

export const getMyTransactions = async (req, res, next) => {
  try {
    const transactions = await tokensService.getMyTransactions(req.user.id, req.query);
    return sendSuccess(res, {
      message: 'Berhasil mengambil riwayat mutasi token Anda',
      data: transactions,
    });
  } catch (err) {
    return next(err);
  }
};

export const getUserWallet = async (req, res, next) => {
  try {
    const result = await tokensService.getUserWallet(Number(req.params.userId), req.query);
    return sendSuccess(res, {
      message: 'Berhasil mengambil data token member',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
};

export const adjustToken = async (req, res, next) => {
  try {
    const result = await tokensService.adjustToken(req.user.id, req.body);
    return sendSuccess(res, {
      message: 'Saldo token berhasil disesuaikan',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
};