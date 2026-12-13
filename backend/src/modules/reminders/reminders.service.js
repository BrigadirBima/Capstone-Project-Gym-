import * as remindersRepo from './reminders.repository.js';
import * as aiService from '../../services/ai.service.js';
import * as waService from '../../services/whatsapp.service.js';
import { formatUserRef } from '../../utils/user-ref.js';

export const getTodayWibDate = () => {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: process.env.CRON_TIMEZONE || 'Asia/Jakarta',
  }).format(new Date());
};

// Membentuk payload 15 fitur murni Anti-PII sesuai kontrak FastAPI
const buildAiFeatureItem = (row) => ({
  membership_id: Number(row.membership_id),
  user_ref: row.user_ref || formatUserRef(row.user_id),
  features: {
    days_to_expiry: Number(row.days_to_expiry),
    plan_price: Number(row.plan_price),
    plan_pt_quota: Number(row.plan_pt_quota),
    renewal_count: Number(row.renewal_count),
    previous_late_renewal_count: Number(row.previous_late_renewal_count),
    avg_renewal_gap_days: Number(row.avg_renewal_gap_days),
    failed_or_expired_orders_count: Number(row.failed_or_expired_orders_count),
    pt_topup_count: Number(row.pt_topup_count),
    pt_sessions_completed_cycle: Number(row.pt_sessions_completed_cycle),
    pt_noshow_or_cancel_count: Number(row.pt_noshow_or_cancel_count),
    pt_noshow_or_cancel_rate: Number(row.pt_noshow_or_cancel_rate),
    remaining_pt_tokens: Number(row.remaining_pt_tokens),
    past_gym_daily_count: Number(row.past_gym_daily_count),
    plan_category: row.plan_category,
    payment_method: row.payment_method,
  },
});

export const runDailyMaintenance = async (runDate = getTodayWibDate()) => {
  const orderStats = await remindersRepo.expireOverdueOrdersAndPayments();
  const membershipStats = await remindersRepo.syncMembershipStatuses(runDate);

  return {
    run_date: runDate,
    ...orderStats,
    ...membershipStats,
  };
};

export const runRetentionPipeline = async ({
  runDate = getTodayWibDate(),
  dryRun = false,
  sendWa = true,
  limit = null,
  overridePhone = null,
} = {}) => {
  let maintenance = null;
  if (!dryRun) {
    maintenance = await runDailyMaintenance(runDate);
  }

  let targets = await remindersRepo.extractRetentionTargetsWithFeatures(runDate);
  const totalExtracted = targets.length;

  if (limit && targets.length > limit) {
    targets = targets.slice(0, limit);
  }

  if (targets.length === 0) {
    return {
      run_date: runDate,
      dry_run: dryRun,
      maintenance,
      total_extracted: 0,
      processed_count: 0,
      sent_count: 0,
      failed_count: 0,
      scheduled_count: 0,
      ai_fallback_used: false,
      items: [],
    };
  }

  const aiItems = targets.map(buildAiFeatureItem);
  const { predictions, fallbackUsed } = await aiService.predictRiskBatch(aiItems);

  const predictionMap = new Map(
    predictions.map((p) => [Number(p.membership_id), p])
  );

  // Mode dry_run: tidak menulis ke DB dan tidak mengirim WA
  if (dryRun) {
    return {
      run_date: runDate,
      dry_run: true,
      total_extracted: totalExtracted,
      processed_count: targets.length,
      ai_fallback_used: fallbackUsed,
      items: targets.map((t) => {
        const pred = predictionMap.get(Number(t.membership_id));
        return {
          membership_id: Number(t.membership_id),
          user_ref: t.user_ref,
          reminder_type: t.reminder_type,
          plan_name: t.plan_name,
          end_date: t.end_date,
          days_to_expiry: Number(t.days_to_expiry),
          risk_level: pred?.risk_level || 'SEDANG',
          score: pred?.score ?? 0.5,
          prediction_source: pred?.source || 'local_fallback',
        };
      }),
    };
  }

  const scheduledAt = `${runDate}T09:00:00+07:00`;
  const results = [];
  let sentCount = 0;
  let failedCount = 0;
  let scheduledCount = 0;

  for (const target of targets) {
    const membershipId = Number(target.membership_id);
    const pred = predictionMap.get(membershipId) || {
      risk_level: 'SEDANG',
      score: 0.5,
      predicted_at: null,
      source: 'local_fallback',
    };

    // 1. Simpan skor risiko ke risk_predictions
    const savedPrediction = await remindersRepo.insertRiskPrediction({
      membershipId,
      riskLevel: pred.risk_level,
      score: pred.score,
      predictedAt: pred.predicted_at || null,
    });

    // 2. Generate teks pengingat Muslimah bebas PII
    const generated = await aiService.generateReminderMessage({
      membership_id: membershipId,
      user_ref: target.user_ref,
      reminder_type: target.reminder_type,
      risk_level: pred.risk_level,
      context: {
        plan_name: target.plan_name,
        days_to_expiry: Number(target.days_to_expiry),
        end_date: target.end_date,
        remaining_pt_tokens: Number(target.remaining_pt_tokens),
      },
    });

    // 3. Kirim WA lokal (pakai users.phone dari DB lokal, atau overridePhone saat testing)
    let logStatus = 'SCHEDULED';
    let waResult = { sent: false, skipped: true };

    if (sendWa) {
      waResult = await waService.sendWhatsAppMessage({
        phone: overridePhone || target.user_phone,
        message: generated.message,
      });

      if (waResult.sent) {
        logStatus = 'SENT';
        sentCount += 1;
      } else {
        logStatus = 'FAILED';
        failedCount += 1;
      }
    } else {
      scheduledCount += 1;
    }

    // 4. Catat ke reminder_logs
    const savedLog = await remindersRepo.insertReminderLog({
      membershipId,
      type: target.reminder_type,
      message: generated.message,
      status: logStatus,
      scheduledAt,
    });

    results.push({
      membership_id: membershipId,
      user_ref: target.user_ref,
      reminder_type: target.reminder_type,
      risk_prediction_id: savedPrediction.id,
      risk_level: savedPrediction.risk_level,
      score: savedPrediction.score,
      reminder_log_id: savedLog.id,
      reminder_status: savedLog.status,
      message_source: generated.source,
      wa_sent: Boolean(waResult.sent),
      ...(waResult.error && { wa_error: waResult.error }),
    });
  }

  return {
    run_date: runDate,
    dry_run: false,
    maintenance,
    total_extracted: totalExtracted,
    processed_count: results.length,
    sent_count: sentCount,
    failed_count: failedCount,
    scheduled_count: scheduledCount,
    ai_fallback_used: fallbackUsed,
    items: results,
  };
};

export const runPtSessionReminderPipeline = async ({
  runDate = getTodayWibDate(),
  dryRun = false,
  sendWa = true,
  overridePhone = null,
} = {}) => {
  const bookings = await remindersRepo.findUpcomingPtBookingsForReminder(runDate);

  if (bookings.length === 0 || dryRun) {
    return {
      run_date: runDate,
      dry_run: dryRun,
      total_bookings: bookings.length,
      sent_count: 0,
      failed_count: 0,
      items: bookings.map((b) => ({
        booking_id: b.booking_id,
        user_ref: b.user_ref,
        membership_id: b.membership_id,
        session_date: b.session_date,
        start_time: b.start_time,
        end_time: b.end_time,
      })),
    };
  }

  const scheduledAt = `${runDate}T17:00:00+07:00`;
  const results = [];
  let sentCount = 0;
  let failedCount = 0;

  for (const booking of bookings) {
    const context = {
      pt_session_date: booking.session_date,
      pt_session_time: booking.start_time,
    };

    // FastAPI mensyaratkan membership_id > 0; jika member booking PT murni via token harian, pakai fallback lokal
    let generated;
    if (booking.membership_id) {
      generated = await aiService.generateReminderMessage({
        membership_id: Number(booking.membership_id),
        user_ref: booking.user_ref,
        reminder_type: 'PT_SESSION',
        risk_level: 'RENDAH',
        context,
      });
    } else {
      generated = {
        message: aiService.buildLocalFallbackMessage({
          reminder_type: 'PT_SESSION',
          risk_level: 'RENDAH',
          context,
        }),
        source: 'local_fallback',
      };
    }

    let logStatus = 'SCHEDULED';
    let waResult = { sent: false, skipped: true };

    if (sendWa) {
      waResult = await waService.sendWhatsAppMessage({
        phone: overridePhone || booking.user_phone,
        message: generated.message,
      });

      if (waResult.sent) {
        logStatus = 'SENT';
        sentCount += 1;
      } else {
        logStatus = 'FAILED';
        failedCount += 1;
      }
    }

    let savedLog = null;
    if (booking.membership_id) {
      savedLog = await remindersRepo.insertReminderLog({
        membershipId: Number(booking.membership_id),
        type: 'PT_SESSION',
        message: generated.message,
        status: logStatus,
        scheduledAt,
      });
    }

    results.push({
      booking_id: booking.booking_id,
      user_ref: booking.user_ref,
      membership_id: booking.membership_id,
      session_date: booking.session_date,
      start_time: booking.start_time,
      reminder_log_id: savedLog?.id || null,
      reminder_status: savedLog?.status || logStatus,
      message_source: generated.source,
      wa_sent: Boolean(waResult.sent),
      ...(waResult.error && { wa_error: waResult.error }),
    });
  }

  return {
    run_date: runDate,
    dry_run: false,
    total_bookings: bookings.length,
    sent_count: sentCount,
    failed_count: failedCount,
    items: results,
  };
};

export const getAiServiceHealth = async () => {
  return aiService.checkAiHealth();
};

export const getReminderLogs = async (queryParams) => {
  return remindersRepo.findReminderLogs({
    status: queryParams.status || null,
    type: queryParams.type || null,
    membershipId: queryParams.membership_id ? Number(queryParams.membership_id) : null,
    limit: queryParams.limit ? Number(queryParams.limit) : 50,
  });
};

export const getRiskPredictions = async (queryParams) => {
  return remindersRepo.findRiskPredictions({
    riskLevel: queryParams.risk_level || null,
    membershipId: queryParams.membership_id ? Number(queryParams.membership_id) : null,
    limit: queryParams.limit ? Number(queryParams.limit) : 50,
  });
};