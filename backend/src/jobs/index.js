import { registerMembershipReminderJobs } from './membership-reminder.job.js';
import { registerPtReminderJob } from './pt-reminder.job.js';

export const startCronJobs = () => {
  if (process.env.CRON_ENABLED === 'false') {
    console.log('[CRON] Scheduler dinonaktifkan (CRON_ENABLED=false)');
    return [];
  }

  const timezone = process.env.CRON_TIMEZONE || 'Asia/Jakarta';
  const tasks = [
    ...registerMembershipReminderJobs(timezone),
    ...registerPtReminderJob(timezone),
  ];

  console.log(`[CRON] ${tasks.length} scheduler aktif (02:00, 09:00, 17:00 ${timezone})`);
  return tasks;
};