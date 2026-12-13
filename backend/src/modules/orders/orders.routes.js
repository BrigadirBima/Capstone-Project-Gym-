import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  orderIdParamSchema,
  getOrdersQuerySchema,
  createOrderSchema,
} from './orders.validation.js';
import * as ordersController from './orders.controller.js';

const router = Router();

router.use(authenticate);

router.post('/', validate(createOrderSchema), ordersController.createOrder);
router.get('/', validate(getOrdersQuerySchema, 'query'), ordersController.getOrders);
router.get('/:id', validate(orderIdParamSchema, 'params'), ordersController.getOrderById);
router.patch('/:id/cancel', validate(orderIdParamSchema, 'params'), ordersController.cancelOrder);

export default router;