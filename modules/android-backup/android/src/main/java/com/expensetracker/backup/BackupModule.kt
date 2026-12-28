package com.expensetracker.backup

import android.app.Activity
import android.content.Context
import android.content.Intent
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class BackupModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private var pendingFolderPromise: Promise? = null

  private val activityListener = object : BaseActivityEventListener() {
    override fun onActivityResult(
      activity: Activity,
      requestCode: Int,
      resultCode: Int,
      data: Intent?,
    ) {
      if (requestCode != REQUEST_OPEN_TREE) return
      val promise = pendingFolderPromise ?: return
      pendingFolderPromise = null

      val uri = data?.data
      if (resultCode != Activity.RESULT_OK || uri == null) {
        promise.resolve(null)
        return
      }

      val flags = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
      reactApplicationContext.contentResolver.takePersistableUriPermission(uri, flags)
      reactApplicationContext
        .getSharedPreferences("backup_prefs", Context.MODE_PRIVATE)
        .edit()
        .putString("saf_folder_uri", uri.toString())
        .apply()

      val map = Arguments.createMap().apply {
        putString("uri", uri.toString())
        putString("displayName", uri.lastPathSegment ?: "Selected Folder")
      }
      promise.resolve(map)
    }
  }

  init {
    reactContext.addActivityEventListener(activityListener)
  }

  override fun getName(): String = "BackupModule"

  @ReactMethod
  fun selectBackupFolder(promise: Promise) {
    val activity = currentActivity
    if (activity == null) {
      promise.reject("NO_ACTIVITY", "No active Android activity")
      return
    }
    pendingFolderPromise = promise
    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
      addFlags(Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
      addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
    }
    activity.startActivityForResult(intent, REQUEST_OPEN_TREE)
  }

  @ReactMethod
  fun scheduleDailyBackup(promise: Promise) {
    BackupScheduler.scheduleNextDailyBackup(reactApplicationContext)
    promise.resolve(null)
  }

  @ReactMethod
  fun getBackupStatus(promise: Promise) {
    val map = Arguments.createMap().apply {
      putNull("lastBackupAt")
      putString("scheduleNote", "Scheduled for around 9:30 PM (Android WorkManager)")
    }
    promise.resolve(map)
  }

  companion object {
    private const val REQUEST_OPEN_TREE = 4091
  }
}
