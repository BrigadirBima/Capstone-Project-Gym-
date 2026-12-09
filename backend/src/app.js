import express from 'express';
import cors from 'cors';
import v1Routes from './routes/index.js';
import notFound from './middlewares/notFound.js';
import errorHandler from './middlewares/errorHandler.js';

const app = express();

app.use(
  cors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
    credentials: true,
  }),
);
app.use(express.json());

app.use('/api/v1', v1Routes);

app.use(notFound);
app.use(errorHandler);

export default app;