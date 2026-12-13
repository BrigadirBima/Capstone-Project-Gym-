import 'dotenv/config';
import app from './src/app.js';
import { startCronJobs } from './src/jobs/index.js';

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server berjalan di http://localhost:${PORT}/api/v1`);
  startCronJobs();
});