package com.expensetracker.backup

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.net.Uri
import android.util.Base64
import androidx.documentfile.provider.DocumentFile
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.security.SecureRandom
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

class BackupWorker(
  appContext: Context,
  params: WorkerParameters,
) : CoroutineWorker(appContext, params) {

  override suspend fun doWork(): Result {
    return try {
      val prefs = applicationContext.getSharedPreferences(
        BackupModule.PREFS_NAME,
        Context.MODE_PRIVATE,
      )
      val folderUriStr = prefs.getString(BackupModule.KEY_SAF_URI, null)
      val encPassB64 = prefs.getString(BackupModule.KEY_ENC_PASS, null)
      val ivB64 = prefs.getString(BackupModule.KEY_ENC_PASS_IV, null)

      if (folderUriStr != null && encPassB64 != null && ivB64 != null) {
        val treeUri = Uri.parse(folderUriStr)
        val rootDir = DocumentFile.fromTreeUri(applicationContext, treeUri)
        if (rootDir == null || !rootDir.canWrite()) {
          return Result.retry()
        }
        val dir = BackupModule.getOrCreateBackupSubdir(rootDir)
        if (dir == null || !dir.canWrite()) {
          return Result.retry()
        }

        val passphrase = decryptPassphrase(encPassB64, ivB64)
        val now = Date()
        val snapshotJson = exportSqliteSnapshotJson(now)
        val encryptedBytes = encryptEtb(snapshotJson, passphrase)

        val dateFmt = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        val filename = "ExpenseTracker_Backup_${dateFmt.format(now)}.etb"
        dir.findFile(filename)?.delete()
        val outDoc = dir.createFile("application/octet-stream", filename)
          ?: return Result.retry()

        applicationContext.contentResolver.openOutputStream(outDoc.uri)?.use { out ->
          out.write(encryptedBytes)
          out.flush()
        } ?: return Result.retry()

        enforceRetention(dir, 7)

        val isoFmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
          timeZone = TimeZone.getTimeZone("UTC")
        }
        prefs.edit().putString(BackupModule.KEY_LAST_BACKUP_AT, isoFmt.format(now)).apply()
      }

      BackupScheduler.scheduleNextDailyBackup(applicationContext)
      Result.success()
    } catch (_: Exception) {
      Result.retry()
    }
  }

  private fun decryptPassphrase(encPassB64: String, ivB64: String): String {
    val key = BackupModule.getOrCreateKeystoreKey()
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, Base64.decode(ivB64, Base64.NO_WRAP)))
    val plain = cipher.doFinal(Base64.decode(encPassB64, Base64.NO_WRAP))
    return String(plain, Charsets.UTF_8)
  }

  private fun exportSqliteSnapshotJson(now: Date): String {
    val dbFile = applicationContext.getDatabasePath("expense_tracker.db")
    val categoriesArr = JSONArray()
    val friendsArr = JSONArray()
    val loansArr = JSONArray()
    val entriesArr = JSONArray()
    val repaymentsArr = JSONArray()

    if (dbFile.exists()) {
      val db = SQLiteDatabase.openDatabase(dbFile.path, null, SQLiteDatabase.OPEN_READONLY)
      db.use {
        it.rawQuery("SELECT id, name, colour, icon, is_archived FROM categories", null).use { c ->
          while (c.moveToNext()) {
            categoriesArr.put(
              JSONObject().apply {
                put("id", c.getString(0))
                put("name", c.getString(1))
                put("colour", if (c.isNull(2)) JSONObject.NULL else c.getString(2))
                put("icon", if (c.isNull(3)) JSONObject.NULL else c.getString(3))
                put("isArchived", c.getInt(4) != 0)
              },
            )
          }
        }
        it.rawQuery("SELECT id, display_name, phone, note FROM friends", null).use { c ->
          while (c.moveToNext()) {
            friendsArr.put(
              JSONObject().apply {
                put("id", c.getString(0))
                put("displayName", c.getString(1))
                put("phone", if (c.isNull(2)) JSONObject.NULL else c.getString(2))
                put("note", if (c.isNull(3)) JSONObject.NULL else c.getString(3))
              },
            )
          }
        }
        it.rawQuery("SELECT id, friend_id, principal_paise, lent_at, due_at, note FROM loans", null).use { c ->
          while (c.moveToNext()) {
            loansArr.put(
              JSONObject().apply {
                put("id", c.getString(0))
                put("friendId", c.getString(1))
                put("principalPaise", c.getLong(2))
                put("lentAt", c.getString(3))
                put("dueAt", if (c.isNull(4)) JSONObject.NULL else c.getString(4))
                put("note", if (c.isNull(5)) JSONObject.NULL else c.getString(5))
              },
            )
          }
        }
        it.rawQuery(
          "SELECT id, entry_type, amount_paise, occurred_at, category_id, friend_id, loan_id, is_reversed FROM ledger_entries",
          null,
        ).use { c ->
          while (c.moveToNext()) {
            entriesArr.put(
              JSONObject().apply {
                put("id", c.getString(0))
                put("entryType", c.getString(1))
                put("amountPaise", c.getLong(2))
                put("occurredAt", c.getString(3))
                put("categoryId", if (c.isNull(4)) JSONObject.NULL else c.getString(4))
                put("friendId", if (c.isNull(5)) JSONObject.NULL else c.getString(5))
                put("loanId", if (c.isNull(6)) JSONObject.NULL else c.getString(6))
                put("isReversed", c.getInt(7) != 0)
              },
            )
          }
        }
        it.rawQuery("SELECT loan_id, amount_paise FROM loan_repayments", null).use { c ->
          while (c.moveToNext()) {
            repaymentsArr.put(
              JSONObject().apply {
                put("loanId", c.getString(0))
                put("amountPaise", c.getLong(1))
              },
            )
          }
        }
      }
    }

    val isoFmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
      timeZone = TimeZone.getTimeZone("UTC")
    }
    return JSONObject().apply {
      put("formatVersion", 1)
      put("schemaVersion", 1)
      put("createdAt", isoFmt.format(now))
      put("includesAttachments", false)
      put(
        "data",
        JSONObject().apply {
          put("categories", categoriesArr)
          put("friends", friendsArr)
          put("loans", loansArr)
          put("ledgerEntries", entriesArr)
          put("loanRepayments", repaymentsArr)
        },
      )
    }.toString()
  }

  private fun encryptEtb(jsonString: String, passphrase: String): ByteArray {
    val rng = SecureRandom()
    val salt = ByteArray(16).also { rng.nextBytes(it) }
    val nonce = ByteArray(12).also { rng.nextBytes(it) }

    val factory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
    val spec = PBEKeySpec(passphrase.toCharArray(), salt, 100_000, 256)
    val keyBytes = factory.generateSecret(spec).encoded
    val secretKey = SecretKeySpec(keyBytes, "AES")

    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, secretKey, GCMParameterSpec(128, nonce))
    val ciphertext = cipher.doFinal(jsonString.toByteArray(Charsets.UTF_8))

    return ByteArrayOutputStream().apply {
      write(byteArrayOf(0x45, 0x54, 0x42, 0x31)) // "ETB1"
      write(1) // FORMAT_VERSION
      write(salt)
      write(nonce)
      write(ciphertext)
    }.toByteArray()
  }

  private fun enforceRetention(dir: DocumentFile, retentionDays: Int) {
    val regex = Regex("^ExpenseTracker_Backup_(\\d{4}-\\d{2}-\\d{2})\\.etb$")
    val dailyDocs = dir.listFiles()
      .mapNotNull { doc ->
        val name = doc.name ?: return@mapNotNull null
        val match = regex.matchEntire(name) ?: return@mapNotNull null
        Pair(match.groupValues[1], doc)
      }
      .sortedByDescending { it.first }

    if (dailyDocs.size > retentionDays) {
      dailyDocs.drop(retentionDays).forEach { it.second.delete() }
    }
  }
}
