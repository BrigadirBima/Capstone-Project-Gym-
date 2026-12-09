import { Router } from 'express';
import pool from '../config/db.js';
import authRoutes from './auth.routes.js';

const router = Router();

router.get('/health', async (req, res) => {
  const { rows } = await pool.query('SELECT NOW() AS db_time');
  res.json({
    success: true, 
    message: 'Aisyah GYM API V1 berjalan normal',
    data: {
      dbTime: rows[0].db_time,
    },
  });
});

router.use('/auth', authRoutes);

export default router;