package com.expensetracker.backup

import android.content.Context
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import java.util.Calendar
import java.util.concurrent.TimeUnit

object BackupScheduler {
  private const val UNIQUE_WORK_NAME = "expense_tracker_daily_backup"

  fun scheduleNextDailyBackup(context: Context) {
    val now = Calendar.getInstance()
    val nextRun = Calendar.getInstance().apply {
      set(Calendar.HOUR_OF_DAY, 21)
      set(Calendar.MINUTE, 30)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
      if (!after(now)) {
        add(Calendar.DAY_OF_YEAR, 1)
      }
    }
    val delayMillis = (nextRun.timeInMillis - now.timeInMillis).coerceAtLeast(60_000L)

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
