package com.expensetracker.backup

import android.content.Context
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import java.time.Duration
import java.time.ZonedDateTime
import java.util.concurrent.TimeUnit

object BackupScheduler {
  private const val UNIQUE_WORK_NAME = "expense_tracker_daily_backup"

  fun scheduleNextDailyBackup(context: Context) {
    val now = ZonedDateTime.now()
    var nextRun = now.withHour(21).withMinute(30).withSecond(0).withNano(0)
    if (!nextRun.isAfter(now)) {
      nextRun = nextRun.plusDays(1)
    }
    val delayMillis = Duration.between(now, nextRun).toMillis().coerceAtLeast(60_000L)

    val request = OneTimeWorkRequestBuilder<BackupWorker>()
      .setInitialDelay(delayMillis, TimeUnit.MILLISECONDS)
      .build()

    WorkManager.getInstance(context).enqueueUniqueWork(
      UNIQUE_WORK_NAME,
      ExistingWorkPolicy.REPLACE,
      request,
    )
  }
}
