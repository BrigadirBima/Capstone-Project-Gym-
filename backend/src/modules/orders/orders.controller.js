import { sendSuccess } from '../../utils/api-response.js';
import * as ordersService from './orders.service.js';

export const createOrder = async (req, res, next) => {
  try {
    const result = await ordersService.createOrder(req.user.id, req.body);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Checkout berhasil, silakan selesaikan pembayaran',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
};

export const getOrders = async (req, res, next) => {
  try {
    const orders = await ordersService.getOrders(req.user, req.query);
    return sendSuccess(res, {
      message: 'Berhasil mengambil daftar order',
      data: orders,
    });
  } catch (err) {
    return next(err);
  }
};

export const getOrderById = async (req, res, next) => {
  try {
    const order = await ordersService.getOrderById(Number(req.params.id), req.user);
    return sendSuccess(res, {
      message: 'Berhasil mengambil detail order',
      data: order,
    });
  } catch (err) {
    return next(err);
  }
};

export const cancelOrder = async (req, res, next) => {
  try {
    const order = await ordersService.cancelOrder(Number(req.params.id), req.user);
    return sendSuccess(res, {
      message: 'Order berhasil dibatalkan',
      data: order,
    });
  } catch (err) {
    return next(err);
  }
};