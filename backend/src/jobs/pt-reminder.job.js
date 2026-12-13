import cron from 'node-cron';
import * as remindersService from '../modules/reminders/reminders.service.js';

let isPtReminderRunning = false;

export const registerPtReminderJob = (timezone) => {
  // 17:00 WIB: Pengingat H-1 sesi Private PT
  const ptTask = cron.schedule(
    '0 17 * * *',
    async () => {
      if (isPtReminderRunning) return;
      isPtReminderRunning = true;
      try {
        const result = await remindersService.runPtSessionReminderPipeline({
          dryRun: false,
          sendWa: true,
        });
        console.log(
          `[CRON 17:00] PT H-1 reminder selesai | bookings=${result.total_bookings}, sent=${result.sent_count}, failed=${result.failed_count}`
        );
      } catch (err) {
        console.error('[CRON 17:00] PT H-1 reminder error:', err);
      } finally {
        isPtReminderRunning = false;
      }
    },
    { timezone }
  );

  return [ptTask];
};