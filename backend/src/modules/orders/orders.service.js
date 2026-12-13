import { AppError } from '../../utils/app-error.js';
import * as paymentGateway from '../../services/payment-gateway.service.js';
import * as ordersRepo from './orders.repository.js';

export const createOrder = async (userId, { plan_id, method }) => {
  const [plan, user] = await Promise.all([
    ordersRepo.findActivePlanById(plan_id),
    ordersRepo.findUserSummaryById(userId),
  ]);

  if (!plan) {
    throw new AppError('Paket tidak ditemukan atau sedang tidak aktif', 404);
  }
  if (!user) {
    throw new AppError('User tidak ditemukan atau tidak aktif', 404);
  }

  let midtransTx;
  try {
    midtransTx = await paymentGateway.createSnapTransaction({
      amount: plan.price,
      method,
      plan,
      user,
    });
  } catch (err) {
    throw new AppError(`Gagal membuat transaksi Midtrans: ${err.message}`, 502);
  }

  const { order, payment } = await ordersRepo.createOrderWithPayment({
    userId: user.id,
    planId: plan.id,
    totalAmount: Number(plan.price),
    expiredAt: midtransTx.expired_at,
    gatewayRef: midtransTx.gateway_ref,
    method,
  });

  return {
    order,
    payment,
    midtrans: {
      snap_token: midtransTx.snap_token,
      redirect_url: midtransTx.redirect_url,
    },
    plan: {
      id: plan.id,
      name: plan.name,
      category: plan.category,
      duration_days: plan.duration_days,
      gym_daily_token_amount: plan.gym_daily_token_amount,
      pt_token_amount: plan.pt_token_amount,
    },
  };
};

export const getOrders = async (currentUser, queryParams) => {
  const userId = currentUser.role === 'ADMIN' ? null : currentUser.id;
  return ordersRepo.findOrders({
    userId,
    status: queryParams.status || null,
  });
};

export const getOrderById = async (orderId, currentUser) => {
  const order = await ordersRepo.findOrderById(orderId);
  if (!order) {
    throw new AppError('Order tidak ditemukan', 404);
  }

  if (currentUser.role !== 'ADMIN' && order.user_id !== currentUser.id) {
    throw new AppError('Anda tidak memiliki izin untuk melihat order ini', 403);
  }

  return order;
};

export const cancelOrder = async (orderId, currentUser) => {
  const order = await ordersRepo.findOrderById(orderId);
  if (!order) {
    throw new AppError('Order tidak ditemukan', 404);
  }

  if (currentUser.role !== 'ADMIN' && order.user_id !== currentUser.id) {
    throw new AppError('Anda tidak memiliki izin untuk membatalkan order ini', 403);
  }

  if (order.status !== 'PENDING') {
    throw new AppError(`Order dengan status ${order.status} tidak dapat dibatalkan`, 400);
  }

  return ordersRepo.cancelPendingOrder(orderId);
};