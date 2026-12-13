import cron from 'node-cron';
import * as remindersService from '../modules/reminders/reminders.service.js';

let isMaintenanceRunning = false;
let isRetentionRunning = false;

export const registerMembershipReminderJobs = (timezone) => {
  // 02:00 WIB: Update status memberships (AKAN_HABIS / KEDALUWARSA) & orders/payments EXPIRED
  const maintenanceTask = cron.schedule(
    '0 2 * * *',
    async () => {
      if (isMaintenanceRunning) return;
      isMaintenanceRunning = true;
      try {
        const result = await remindersService.runDailyMaintenance();
        console.log('[CRON 02:00] Daily maintenance selesai:', result);
      } catch (err) {
        console.error('[CRON 02:00] Daily maintenance error:', err);
      } finally {
        isMaintenanceRunning = false;
      }
    },
    { timezone }
  );

  // 09:00 WIB: Ekstraksi 15 fitur -> AI predict-risk/batch -> generate-reminder -> WA Gateway
  const retentionTask = cron.schedule(
    '0 9 * * *',
    async () => {
      if (isRetentionRunning) return;
      isRetentionRunning = true;
      try {
        const result = await remindersService.runRetentionPipeline({
          dryRun: false,
          sendWa: true,
        });
        console.log(
          `[CRON 09:00] Retention pipeline selesai | extracted=${result.total_extracted}, sent=${result.sent_count}, failed=${result.failed_count}`
        );
      } catch (err) {
        console.error('[CRON 09:00] Retention pipeline error:', err);
      } finally {
        isRetentionRunning = false;
      }
    },
    { timezone }
  );

  return [maintenanceTask, retentionTask];
};