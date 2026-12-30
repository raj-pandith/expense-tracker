package com.expensetracker.backup

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.documentfile.provider.DocumentFile
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey

class BackupModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private var pendingFolderPromise: Promise? = null
  private var pendingSavePromise: Promise? = null
  private var pendingSaveBytes: ByteArray? = null
  private var pendingPickPromise: Promise? = null

  private val activityListener = object : BaseActivityEventListener() {
    override fun onActivityResult(
      activity: Activity,
      requestCode: Int,
      resultCode: Int,
      data: Intent?,
    ) {
      when (requestCode) {
        REQUEST_OPEN_TREE -> handleFolderResult(resultCode, data)
        REQUEST_CREATE_DOC -> handleSaveDocResult(resultCode, data)
        REQUEST_OPEN_DOC -> handlePickDocResult(resultCode, data)
      }
    }
  }

  init {
    reactContext.addActivityEventListener(activityListener)
  }

  override fun getName(): String = "BackupModule"

  private fun handleFolderResult(resultCode: Int, data: Intent?) {
    val promise = pendingFolderPromise ?: return
    pendingFolderPromise = null
    val uri = data?.data
    if (resultCode != Activity.RESULT_OK || uri == null) {
      promise.resolve(null)
      return
    }
    val flags = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
    reactApplicationContext.contentResolver.takePersistableUriPermission(uri, flags)
    val rootDir = DocumentFile.fromTreeUri(reactApplicationContext, uri)
    if (rootDir != null && rootDir.canWrite()) {
      getOrCreateBackupSubdir(rootDir)
    }
    val baseName = uri.lastPathSegment ?: "Selected Folder"
    val displayName = "$baseName/$BACKUP_SUBDIR"
    reactApplicationContext
      .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putString(KEY_SAF_URI, uri.toString())
      .putString(KEY_SAF_NAME, displayName)
      .apply()

    val map = Arguments.createMap().apply {
      putString("uri", uri.toString())
      putString("displayName", displayName)
    }
    promise.resolve(map)
  }

  private fun handleSaveDocResult(resultCode: Int, data: Intent?) {
    val promise = pendingSavePromise ?: return
    val bytes = pendingSaveBytes
    pendingSavePromise = null
    pendingSaveBytes = null

    val uri = data?.data
    if (resultCode != Activity.RESULT_OK || uri == null || bytes == null) {
      promise.resolve(null)
      return
    }
    try {
      reactApplicationContext.contentResolver.openOutputStream(uri)?.use { out ->
        out.write(bytes)
        out.flush()
      } ?: throw IllegalStateException("Could not open output stream")

      val map = Arguments.createMap().apply {
        putString("savedTo", uri.lastPathSegment ?: "Backup saved")
      }
      promise.resolve(map)
    } catch (e: Exception) {
      promise.reject("SAVE_FAILED", e.message ?: "Failed to save backup file", e)
    }
  }

  private fun handlePickDocResult(resultCode: Int, data: Intent?) {
    val promise = pendingPickPromise ?: return
    pendingPickPromise = null

    val uri = data?.data
    if (resultCode != Activity.RESULT_OK || uri == null) {
      promise.resolve(null)
      return
    }
    try {
      val bytes = reactApplicationContext.contentResolver.openInputStream(uri)?.use { input ->
        input.readBytes()
      } ?: throw IllegalStateException("Could not read selected file")
      promise.resolve(Base64.encodeToString(bytes, Base64.NO_WRAP))
    } catch (e: Exception) {
      promise.reject("READ_FAILED", e.message ?: "Failed to read backup file", e)
    }
  }

  @ReactMethod
  fun selectBackupFolder(promise: Promise) {
    val activity = reactApplicationContext.currentActivity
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
  fun saveBackupPassphrase(passphrase: String, promise: Promise) {
    if (passphrase.isBlank()) {
      promise.reject("EMPTY_PASSPHRASE", "Passphrase is required.")
      return
    }
    try {
      val key = getOrCreateKeystoreKey()
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(Cipher.ENCRYPT_MODE, key)
      val encrypted = cipher.doFinal(passphrase.toByteArray(Charsets.UTF_8))
      val iv = cipher.iv

      reactApplicationContext
        .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        .edit()
        .putString(KEY_ENC_PASS, Base64.encodeToString(encrypted, Base64.NO_WRAP))
        .putString(KEY_ENC_PASS_IV, Base64.encodeToString(iv, Base64.NO_WRAP))
        .apply()
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("KEYSTORE_ERROR", e.message ?: "Could not store passphrase", e)
    }
  }

  @ReactMethod
  fun saveBackupFile(filename: String, base64Bytes: String, promise: Promise) {
    val bytes = Base64.decode(base64Bytes, Base64.DEFAULT)
    val prefs = reactApplicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val safUriStr = prefs.getString(KEY_SAF_URI, null)

    if (safUriStr != null) {
      try {
        val treeUri = android.net.Uri.parse(safUriStr)
        val rootDir = DocumentFile.fromTreeUri(reactApplicationContext, treeUri)
        val backupDir = if (rootDir != null && rootDir.canWrite()) getOrCreateBackupSubdir(rootDir) else null
        if (backupDir != null && backupDir.canWrite()) {
          backupDir.findFile(filename)?.delete()
          val doc = backupDir.createFile("application/octet-stream", filename)
          if (doc != null) {
            reactApplicationContext.contentResolver.openOutputStream(doc.uri)?.use { out ->
              out.write(bytes)
              out.flush()
            }
            val map = Arguments.createMap().apply {
              putString("savedTo", prefs.getString(KEY_SAF_NAME, null) ?: "Backup Folder/$BACKUP_SUBDIR")
            }
            promise.resolve(map)
            return
          }
        }
      } catch (_: Exception) {
        // Fall through to document creator
      }
    }

    val activity = reactApplicationContext.currentActivity
    if (activity == null) {
      promise.reject("NO_ACTIVITY", "No active Android activity")
      return
    }
    pendingSavePromise = promise
    pendingSaveBytes = bytes
    val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
      addCategory(Intent.CATEGORY_OPENABLE)
      type = "application/octet-stream"
      putExtra(Intent.EXTRA_TITLE, filename)
    }
    activity.startActivityForResult(intent, REQUEST_CREATE_DOC)
  }

  @ReactMethod
  fun pickBackupFile(promise: Promise) {
    val activity = reactApplicationContext.currentActivity
    if (activity == null) {
      promise.reject("NO_ACTIVITY", "No active Android activity")
      return
    }
    pendingPickPromise = promise
    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
      addCategory(Intent.CATEGORY_OPENABLE)
      type = "*/*"
    }
    activity.startActivityForResult(intent, REQUEST_OPEN_DOC)
  }

  @ReactMethod
  fun scheduleDailyBackup(promise: Promise) {
    BackupScheduler.scheduleNextDailyBackup(reactApplicationContext)
    promise.resolve(null)
  }

  @ReactMethod
  fun getBackupStatus(promise: Promise) {
    val prefs = reactApplicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val lastBackup = prefs.getString(KEY_LAST_BACKUP_AT, null)
    val folderName = prefs.getString(KEY_SAF_NAME, null)
    val map = Arguments.createMap().apply {
      if (lastBackup != null) putString("lastBackupAt", lastBackup) else putNull("lastBackupAt")
      if (folderName != null) putString("folderName", folderName) else putNull("folderName")
      putString("scheduleNote", "Scheduled for around 9:30 PM (Android WorkManager)")
    }
    promise.resolve(map)
  }

  companion object {
    const val PREFS_NAME = "backup_prefs"
    const val KEY_SAF_URI = "saf_folder_uri"
    const val KEY_SAF_NAME = "saf_folder_name"
    const val KEY_ENC_PASS = "enc_passphrase"
    const val KEY_ENC_PASS_IV = "enc_passphrase_iv"
    const val KEY_LAST_BACKUP_AT = "last_backup_at"
    const val KEYSTORE_ALIAS = "expense_tracker_backup_key"
    const val BACKUP_SUBDIR = "expense-tracker-backups"

    private const val REQUEST_OPEN_TREE = 4091
    private const val REQUEST_CREATE_DOC = 4092
    private const val REQUEST_OPEN_DOC = 4093

    fun getOrCreateBackupSubdir(rootDir: DocumentFile): DocumentFile? {
      val existing = rootDir.findFile(BACKUP_SUBDIR)
      if (existing != null && existing.isDirectory) return existing
      return rootDir.createDirectory(BACKUP_SUBDIR)
    }

    fun getOrCreateKeystoreKey(): SecretKey {
      val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
      val existing = ks.getKey(KEYSTORE_ALIAS, null) as? SecretKey
      if (existing != null) return existing

      val keyGen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
      val spec = KeyGenParameterSpec.Builder(
        KEYSTORE_ALIAS,
        KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
      )
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setKeySize(256)
        .build()
      keyGen.init(spec)
      return keyGen.generateKey()
    }
  }
}
