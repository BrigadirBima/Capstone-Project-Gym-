import { sendSuccess } from '../../utils/api-response.js';
import * as authService from './auth.service.js';

export const register = async (req, res, next) => {
  try {
    const result = await authService.register(req.body);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Registrasi berhasil',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
};

export const login = async (req, res, next) => {
  try {
    const result = await authService.login(req.body);
    return sendSuccess(res, {
      message: 'Login berhasil',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
};

export const adminLogin = async (req, res, next) => {
  try {
    const result = await authService.adminLogin(req.body);
    return sendSuccess(res, {
      message: 'Login admin berhasil',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
};

export const me = async (req, res, next) => {
  try {
    const user = await authService.getProfile(req.user.id);
    return sendSuccess(res, {
      message: 'Berhasil mengambil profil',
      data: user,
    });
  } catch (err) {
    return next(err);
  }
};