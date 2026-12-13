import { Router } from 'express';
import { sendSuccess } from '../../utils/api-response.js';
import authRoutes from '../../modules/auth/auth.routes.js';
import plansRoutes from '../../modules/plans/plans.routes.js';
import trainersRoutes from '../../modules/trainers/trainers.routers.js'
import ordersRoutes from '../../modules/orders/orders.routes.js';
import webhooksRoutes from '../../modules/webhooks/webhooks.routes.js';
import membershipsRoutes from '../../modules/memberships/memberships.routes.js';
import tokensRoutes from '../../modules/tokens/tokens.route.js';
import gymAccessRoutes from '../../modules/gym-access/gym-access.routes.js';
import ptBookingsRoutes from '../../modules/pt-bookings/pt-bookings.routes.js';
import remindersRoutes from '../../modules/reminders/reminders.route.js';
import adminRoutes from '../../modules/admin/admin.routes.js';

const router = Router();

router.get('/health', (req, res) => {
  return sendSuccess(res, {
    message: 'Aisyah GYM API v1 aktif',
    data: { status: 'Success', timestamp: new Date().toISOString() },
  });
});

router.use('/auth', authRoutes);
router.use('/plans', plansRoutes);
router.use('/trainers', trainersRoutes);
router.use('/orders', ordersRoutes);
router.use('/webhooks', webhooksRoutes);
router.use('/memberships', membershipsRoutes);
router.use('/tokens', tokensRoutes);
router.use('/gym-access', gymAccessRoutes);
router.use('/pt-bookings', ptBookingsRoutes);
router.use('/reminders', remindersRoutes);
router.use('/admin', adminRoutes);

export default router;