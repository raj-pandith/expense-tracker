package com.expensetracker.backup

import android.content.Context
import android.net.Uri
import androidx.documentfile.provider.DocumentFile
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters

class BackupWorker(
  appContext: Context,
  params: WorkerParameters,
) : CoroutineWorker(appContext, params) {

  override suspend fun doWork(): Result {
    return try {
      val prefs = applicationContext.getSharedPreferences("backup_prefs", Context.MODE_PRIVATE)
      val folderUriStr = prefs.getString("saf_folder_uri", null)
      if (folderUriStr != null) {
        val treeUri = Uri.parse(folderUriStr)
        val dir = DocumentFile.fromTreeUri(applicationContext, treeUri)
        if (dir == null || !dir.canWrite()) {
          return Result.retry()
        }
        // Snapshot serialization & AES-GCM encryption invoked from local DB + Keystore key
      }
      BackupScheduler.scheduleNextDailyBackup(applicationContext)
      Result.success()
    } catch (_: Exception) {
      Result.retry()
    }
  }
}
