package com.meely.sms

import android.Manifest
import android.app.Activity
import android.app.PendingIntent
import android.app.role.RoleManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.content.Intent
import android.content.pm.PackageManager
import android.database.Cursor
import android.net.Uri
import android.os.Build
import android.provider.ContactsContract
import android.provider.Telephony
import android.telephony.SmsManager
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.modules.core.PermissionAwareActivity
import com.facebook.react.modules.core.PermissionListener
import com.meely.R
import java.util.concurrent.Executors
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import android.util.Base64

/** Module natif d'accès aux SMS (lecture, envoi, blocage, archivage). */
class MeelySmsModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    companion object {
        private const val REQUEST_PERMISSIONS = 4277
        private const val REQUEST_ROLE = 4278
        private const val REQUEST_APP_LOCK = 4279
        private val executor = Executors.newSingleThreadExecutor()

        private val SMS_PERMISSIONS = arrayOf(
            Manifest.permission.READ_SMS,
            Manifest.permission.SEND_SMS,
            Manifest.permission.RECEIVE_SMS,
        )

        private val MESSAGE_PROJECTION = arrayOf(
            Telephony.Sms._ID,
            Telephony.Sms.THREAD_ID,
            Telephony.Sms.ADDRESS,
            Telephony.Sms.BODY,
            Telephony.Sms.DATE,
            Telephony.Sms.READ,
            Telephony.Sms.TYPE,
        )

        /** Nombre max de messages chargés par conversation. */
        private const val MAX_MESSAGES = 400
    }

    private val smsListener: (Long) -> Unit = { threadId ->
        if (reactContext.hasActiveReactInstance()) {
            try {
                reactContext
                    .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                    // Double : seul type numérique accepté par l'événement JS.
                    .emit("MeelySmsReceived", threadId.toDouble())
            } catch (_: Exception) {
                // Un événement perdu ne doit jamais faire planter l'app.
            }
        }
    }

    private var permissionPromise: Promise? = null
    private var rolePromise: Promise? = null
    private var appLockPromise: Promise? = null
    private var activeMessageSound: MediaPlayer? = null

    private val activityListener = object : BaseActivityEventListener() {
        override fun onActivityResult(
            activity: Activity,
            requestCode: Int,
            resultCode: Int,
            data: Intent?,
        ) {
            if (requestCode == REQUEST_APP_LOCK) {
                val promise = appLockPromise ?: return
                appLockPromise = null
                promise.resolve(resultCode == Activity.RESULT_OK)
                return
            }
            if (requestCode != REQUEST_ROLE) return
            val promise = rolePromise ?: return
            rolePromise = null
            promise.resolve(resultCode == Activity.RESULT_OK)
        }
    }

    override fun getName(): String = "MeelySms"

    override fun initialize() {
        super.initialize()
        SmsEvents.addListener(smsListener)
        reactContext.addActivityEventListener(activityListener)
    }

    override fun invalidate() {
        SmsEvents.removeListener(smsListener)
        reactContext.removeActivityEventListener(activityListener)
        permissionPromise?.resolve(false)
        permissionPromise = null
        rolePromise?.resolve(false)
        rolePromise = null
        appLockPromise?.resolve(false)
        appLockPromise = null
        activeMessageSound?.release()
        activeMessageSound = null
        super.invalidate()
    }

    /* ----------------------------- App SMS par défaut ----------------------------- */

    @ReactMethod
    fun isDefaultSmsApp(promise: Promise) {
        val byTelephony =
            Telephony.Sms.getDefaultSmsPackage(reactContext) == reactContext.packageName
        // Sur certains appareils (Samsung…), le réglage secure et le rôle SMS
        // peuvent être désynchronisés : le rôle fait foi.
        val byRole = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            reactContext.getSystemService(RoleManager::class.java)
                ?.isRoleHeld(RoleManager.ROLE_SMS) == true
        } else {
            false
        }
        promise.resolve(byTelephony || byRole)
    }

    @ReactMethod
    fun requestDefaultSmsRole(promise: Promise) {
        val activity = reactContext.currentActivity
        if (activity == null) {
            promise.resolve(false)
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val roleManager = reactContext.getSystemService(RoleManager::class.java)
            if (roleManager != null && roleManager.isRoleAvailable(RoleManager.ROLE_SMS)) {
                if (roleManager.isRoleHeld(RoleManager.ROLE_SMS)) {
                    promise.resolve(true)
                    return
                }
                rolePromise?.resolve(false)
                rolePromise = promise
                activity.startActivityForResult(
                    roleManager.createRequestRoleIntent(RoleManager.ROLE_SMS),
                    REQUEST_ROLE,
                )
                return
            }
        }
        @Suppress("DEPRECATION")
        val intent = Intent(Telephony.Sms.Intents.ACTION_CHANGE_DEFAULT)
            .putExtra(Telephony.Sms.Intents.EXTRA_PACKAGE_NAME, reactContext.packageName)
        activity.startActivity(intent)
        promise.resolve(false)
    }

    /* -------------------------------- Autorisations -------------------------------- */

    private fun notificationPermission(): String? =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            Manifest.permission.POST_NOTIFICATIONS
        } else {
            null
        }

    @ReactMethod
    fun hasPermissions(promise: Promise) {
        val required = SMS_PERMISSIONS.toMutableList()
        notificationPermission()?.let { required.add(it) }
        val granted = required.all {
            ContextCompat.checkSelfPermission(reactContext, it) ==
                PackageManager.PERMISSION_GRANTED
        }
        promise.resolve(granted)
    }

    @ReactMethod
    fun requestPermissions(promise: Promise) {
        val activity = reactContext.currentActivity
        if (activity !is PermissionAwareActivity) {
            promise.resolve(false)
            return
        }
        val wanted = (SMS_PERMISSIONS + Manifest.permission.READ_CONTACTS).toMutableList()
        notificationPermission()?.let { wanted.add(it) }
        permissionPromise?.resolve(false)
        permissionPromise = promise
        activity.requestPermissions(
            wanted.toTypedArray(),
            REQUEST_PERMISSIONS,
            object : PermissionListener {
                override fun onRequestPermissionsResult(
                    requestCode: Int,
                    permissions: Array<String>,
                    grantResults: IntArray,
                ): Boolean {
                    if (requestCode != REQUEST_PERMISSIONS) return false
                    val pending = permissionPromise ?: return false
                    permissionPromise = null
                    val granted = SMS_PERMISSIONS.all {
                        ContextCompat.checkSelfPermission(reactContext, it) ==
                            PackageManager.PERMISSION_GRANTED
                    }
                    pending.resolve(granted)
                    return true
                }
            },
        )
    }

    /* --------------------------------- Conversations ------------------------------- */

    @ReactMethod
    fun getConversations(promise: Promise) {
        runAsync(promise) { readConversations() }
    }

    private fun readConversations(): WritableArray {
        val result = Arguments.createArray()
        val archived = SmsStore.archivedThreads(reactContext)
        val pinned = SmsStore.pinnedThreads(reactContext)
        val blocked = SmsStore.blockedAddresses(reactContext)
        val muted = SmsStore.mutedThreads(reactContext)
        val latest = LinkedHashMap<Long, WritableMap>()
        val unread = HashMap<Long, Int>()

        reactContext.contentResolver.query(
            Telephony.Sms.CONTENT_URI,
            arrayOf(
                Telephony.Sms.THREAD_ID,
                Telephony.Sms.ADDRESS,
                Telephony.Sms.BODY,
                Telephony.Sms.DATE,
                Telephony.Sms.READ,
                Telephony.Sms.TYPE,
            ),
            null,
            null,
            "${Telephony.Sms.DATE} DESC",
        )?.use { cursor ->
            var scanned = 0
            while (cursor.moveToNext() && scanned < 5000) {
                scanned++
                val threadId = cursor.getLong(0)
                val address = cursor.getString(1) ?: continue
                val body = cursor.getString(2) ?: ""
                val date = cursor.getLong(3)
                val read = cursor.getInt(4) == 1
                val type = cursor.getInt(5)

                if (type == Telephony.Sms.MESSAGE_TYPE_INBOX && !read) {
                    unread[threadId] = (unread[threadId] ?: 0) + 1
                }
                if (!latest.containsKey(threadId)) {
                    val map = Arguments.createMap()
                    map.putInt("threadId", threadId.toInt())
                    map.putString("address", address)
                    ContactNames.lookup(reactContext, address)
                        ?.let { map.putString("contactName", it) }
                    map.putString("snippet", body)
                    map.putDouble("date", date.toDouble())
                    map.putInt("unreadCount", 0)
                    map.putBoolean("archived", archived.contains(threadId.toString()))
                    map.putBoolean("pinned", pinned.contains(threadId.toString()))
                    map.putBoolean("muted", muted.contains(threadId.toString()))
                    map.putBoolean("blocked", blocked.any { SmsStore.sameNumber(it, address) })
                    latest[threadId] = map
                }
            }
        }

        for ((threadId, map) in latest) {
            map.putInt("unreadCount", unread[threadId] ?: 0)
        }
        // Conversations épinglées en tête, ordre chronologique conservé
        // dans chaque groupe (tri stable).
        val ordered = latest.entries.sortedByDescending { it.key.toString() in pinned }
        for ((_, map) in ordered) {
            result.pushMap(map)
        }
        return result
    }

    /* ----------------------------------- Messages ---------------------------------- */

    @ReactMethod
    fun getMessages(threadId: Double, address: String, promise: Promise) {
        runAsync(promise) {
            val selection: String
            val selectionArgs: Array<String>
            if (threadId.toLong() >= 0) {
                selection = "${Telephony.Sms.THREAD_ID} = ?"
                selectionArgs = arrayOf(threadId.toLong().toString())
            } else {
                val digits = address.filter { it.isDigit() }.takeLast(9)
                selection = "${Telephony.Sms.ADDRESS} LIKE ?"
                selectionArgs = arrayOf("%$digits")
            }
            // Les plus récents d'abord, bornés : une conversation de plusieurs
            // milliers de messages ne doit pas bloquer l'ouverture.
            val recent = ArrayDeque<WritableMap>()
            reactContext.contentResolver.query(
                Telephony.Sms.CONTENT_URI,
                MESSAGE_PROJECTION,
                selection,
                selectionArgs,
                "${Telephony.Sms.DATE} DESC",
            )?.use { cursor ->
                while (cursor.moveToNext() && recent.size < MAX_MESSAGES) {
                    recent.addFirst(messageToMap(cursor))
                }
            }
            val result = Arguments.createArray()
            recent.forEach { result.pushMap(it) }
            result
        }
    }

    /**
     * Page de messages avant `beforeDate` (0 = les plus récents), bornée par
     * `limit`, renvoyée en ordre chronologique. Sert la pagination du fil :
     * à l'ouverture on ne charge que la dernière page, les pages anciennes
     * se chargent au fur et à mesure du défilement vers le haut.
     */
    @ReactMethod
    fun getMessagesPage(
        threadId: Double,
        address: String,
        limit: Double,
        beforeDate: Double,
        promise: Promise,
    ) {
        runAsync(promise) {
            val lim = limit.toInt().coerceIn(1, MAX_MESSAGES)
            val selection = StringBuilder()
            val selectionArgs = mutableListOf<String>()

            if (threadId.toLong() >= 0) {
                selection.append("${Telephony.Sms.THREAD_ID} = ?")
                selectionArgs.add(threadId.toLong().toString())
            } else {
                val digits = address.filter { it.isDigit() }.takeLast(9)
                selection.append("${Telephony.Sms.ADDRESS} LIKE ?")
                selectionArgs.add("%$digits")
            }

            if (beforeDate > 0) {
                selection.append(" AND ${Telephony.Sms.DATE} < ?")
                selectionArgs.add(beforeDate.toLong().toString())
            }

            val recent = ArrayDeque<WritableMap>()
            reactContext.contentResolver.query(
                Telephony.Sms.CONTENT_URI,
                MESSAGE_PROJECTION,
                selection.toString(),
                selectionArgs.toTypedArray(),
                "${Telephony.Sms.DATE} DESC",
            )?.use { cursor ->
                while (cursor.moveToNext() && recent.size < lim) {
                    recent.addFirst(messageToMap(cursor))
                }
            }
            val result = Arguments.createArray()
            recent.forEach { result.pushMap(it) }
            result
        }
    }

    @ReactMethod
    fun searchMessages(query: String, promise: Promise) {
        runAsync(promise) {
            val result = Arguments.createArray()
            val like = "%$query%"
            reactContext.contentResolver.query(
                Telephony.Sms.CONTENT_URI,
                MESSAGE_PROJECTION,
                "${Telephony.Sms.BODY} LIKE ? OR ${Telephony.Sms.ADDRESS} LIKE ?",
                arrayOf(like, like),
                "${Telephony.Sms.DATE} DESC",
            )?.use { cursor ->
                var found = 0
                while (cursor.moveToNext() && found < 100) {
                    found++
                    result.pushMap(messageToMap(cursor))
                }
            }
            result
        }
    }

    private fun messageToMap(cursor: Cursor): WritableMap {
        val id = cursor.getLong(0)
        val threadId = cursor.getLong(1)
        val address = cursor.getString(2) ?: ""
        val body = cursor.getString(3) ?: ""
        val date = cursor.getLong(4)
        val read = cursor.getInt(5) == 1
        val type = cursor.getInt(6)

        val map = Arguments.createMap()
        map.putInt("id", id.toInt())
        map.putInt("threadId", threadId.toInt())
        map.putString("address", address)
        ContactNames.lookup(reactContext, address)?.let { map.putString("contactName", it) }
        map.putString("body", body)
        map.putDouble("date", date.toDouble())
        map.putString(
            "type",
            when (type) {
                Telephony.Sms.MESSAGE_TYPE_SENT -> "sent"
                Telephony.Sms.MESSAGE_TYPE_DRAFT -> "draft"
                Telephony.Sms.MESSAGE_TYPE_OUTBOX -> "outbox"
                Telephony.Sms.MESSAGE_TYPE_FAILED -> "failed"
                else -> "inbox"
            },
        )
        map.putBoolean("read", read)
        // Accusé d'envoi/livraison éventuel (stocké par SmsStatusReceiver).
        SmsStatusReceiver.statusOf(reactContext, id)?.let { map.putString("status", it) }
        return map
    }

    /* ------------------------------------ Envoi ------------------------------------ */

    @ReactMethod
    fun sendSms(address: String, body: String, promise: Promise) {
        runAsync(promise) {
            if (
                ContextCompat.checkSelfPermission(reactContext, Manifest.permission.SEND_SMS) !=
                PackageManager.PERMISSION_GRANTED
            ) {
                throw SecurityException("Permission SEND_SMS manquante")
            }

            val smsManager = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                reactContext.getSystemService(SmsManager::class.java)
            } else {
                @Suppress("DEPRECATION")
                SmsManager.getDefault()
            } ?: throw IllegalStateException("SmsManager indisponible")

            val parts = smsManager.divideMessage(body)

            // La ligne d'historique est écrite avant l'envoi pour connaître son
            // identifiant : les accusés d'envoi/livraison y sont rattachés.
            var messageUri: Uri? = null
            var threadId = -1L
            try {
                threadId = Telephony.Threads.getOrCreateThreadId(reactContext, address)
                val values = ContentValues().apply {
                    put(Telephony.Sms.THREAD_ID, threadId)
                    put(Telephony.Sms.ADDRESS, address)
                    put(Telephony.Sms.BODY, body)
                    put(Telephony.Sms.DATE, System.currentTimeMillis())
                    put(Telephony.Sms.READ, 1)
                    put(Telephony.Sms.TYPE, Telephony.Sms.MESSAGE_TYPE_OUTBOX)
                }
                messageUri = reactContext.contentResolver.insert(Telephony.Sms.CONTENT_URI, values)
            } catch (_: Exception) {
                // Sans le rôle d'app SMS par défaut le provider refuse
                // l'écriture : le SMS part quand même, sans accusés.
            }

            val messageId = messageUri?.let { ContentUris.parseId(it) } ?: -1L
            val sentIntents = ArrayList<PendingIntent>()
            val deliveredIntents = ArrayList<PendingIntent>()

            if (messageId >= 0) {
                for (part in parts.indices) {
                    sentIntents.add(
                        statusIntent(SmsStatusReceiver.ACTION_SENT, messageId, threadId, part),
                    )
                    deliveredIntents.add(
                        statusIntent(SmsStatusReceiver.ACTION_DELIVERED, messageId, threadId, part),
                    )
                }
            }

            try {
                // Un échec ici signifie que le SMS n'est pas parti : on laisse
                // l'exception remonter pour prévenir l'utilisateur.
                smsManager.sendMultipartTextMessage(
                    address,
                    null,
                    parts,
                    sentIntents.ifEmpty { null },
                    deliveredIntents.ifEmpty { null },
                )
            } catch (e: Exception) {
                if (messageUri != null) {
                    try {
                        reactContext.contentResolver.delete(messageUri, null, null)
                    } catch (_: Exception) {}
                }
                throw e
            }

            // Envoi accepté : la ligne passe de « outbox » à « sent ».
            if (messageUri != null) {
                try {
                    val values = ContentValues().apply {
                        put(Telephony.Sms.TYPE, Telephony.Sms.MESSAGE_TYPE_SENT)
                    }
                    reactContext.contentResolver.update(messageUri, values, null, null)
                } catch (_: Exception) {}
            }
            threadId.toInt()
        }
    }

    /** PendingIntent d'accusé d'envoi/livraison pour une partie de message. */
    private fun statusIntent(
        action: String,
        messageId: Long,
        threadId: Long,
        part: Int,
    ): PendingIntent {
        val intent = Intent(reactContext, SmsStatusReceiver::class.java).apply {
            this.action = action
            putExtra(SmsStatusReceiver.EXTRA_MESSAGE_ID, messageId)
            putExtra(SmsStatusReceiver.EXTRA_THREAD_ID, threadId)
            putExtra(SmsStatusReceiver.EXTRA_PART, part)
        }
        return PendingIntent.getBroadcast(
            reactContext,
            (messageId * 10 + part).toInt() + action.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    @ReactMethod
    fun playMessageSound() {
        try {
            activeMessageSound?.runCatching {
                stop()
                release()
            }
            val attributes = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION_COMMUNICATION_INSTANT)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
            val player = MediaPlayer.create(
                reactContext,
                R.raw.meely_message,
                attributes,
                0,
            ) ?: return
            activeMessageSound = player
            player.setOnCompletionListener {
                if (activeMessageSound === it) activeMessageSound = null
                it.release()
            }
            player.setOnErrorListener { mediaPlayer, _, _ ->
                if (activeMessageSound === mediaPlayer) activeMessageSound = null
                mediaPlayer.release()
                true
            }
            player.start()
        } catch (_: Exception) {
            // Le son est un retour facultatif et ne doit jamais gêner l'envoi.
        }
    }

    @ReactMethod
    fun getAiApiKey(promise: Promise) = runAsync(promise) {
        val encoded = reactContext.getSharedPreferences("meely_secure", Context.MODE_PRIVATE)
            .getString("ai_key", null) ?: return@runAsync ""
        val packed = Base64.decode(encoded, Base64.NO_WRAP)
        val iv = packed.copyOfRange(0, 12)
        val cipherText = packed.copyOfRange(12, packed.size)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, getOrCreateAiKey(), GCMParameterSpec(128, iv))
        String(cipher.doFinal(cipherText), Charsets.UTF_8)
    }

    @ReactMethod
    fun saveAiApiKey(value: String, promise: Promise) = runAsync(promise) {
        val prefs = reactContext.getSharedPreferences("meely_secure", Context.MODE_PRIVATE)
        if (value.isEmpty()) {
            prefs.edit().remove("ai_key").apply()
            return@runAsync null
        }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateAiKey())
        val packed = cipher.iv + cipher.doFinal(value.toByteArray(Charsets.UTF_8))
        prefs.edit().putString("ai_key", Base64.encodeToString(packed, Base64.NO_WRAP)).apply()
        null
    }

    private fun getOrCreateAiKey(): SecretKey {
        val store = java.security.KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey("meely_ai_key", null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(
            KeyGenParameterSpec.Builder(
                "meely_ai_key",
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
            ).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .build(),
        )
        return generator.generateKey()
    }

    /* ------------------------------- Lu / archive / bloque -------------------------- */

    @ReactMethod
    fun markThreadRead(threadId: Double, promise: Promise) {
        runAsync(promise) {
            val values = ContentValues().apply { put(Telephony.Sms.READ, 1) }
            reactContext.contentResolver.update(
                Telephony.Sms.CONTENT_URI,
                values,
                "${Telephony.Sms.THREAD_ID} = ? AND ${Telephony.Sms.READ} = 0",
                arrayOf(threadId.toLong().toString()),
            )
            null
        }
    }

    @ReactMethod
    fun copyText(text: String, promise: Promise) {
        runAsync(promise) {
            val clipboard =
                reactContext.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
            clipboard?.setPrimaryClip(ClipData.newPlainText("Meely", text))
            clipboard != null
        }
    }

    @ReactMethod
    fun setArchived(threadId: Double, archived: Boolean, promise: Promise) {
        SmsStore.setArchived(reactContext, threadId.toLong(), archived)
        promise.resolve(null)
    }

    @ReactMethod
    fun setPinned(threadId: Double, pinned: Boolean, promise: Promise) {
        SmsStore.setPinned(reactContext, threadId.toLong(), pinned)
        promise.resolve(null)
    }

    @ReactMethod
    fun setBlocked(address: String, blocked: Boolean, promise: Promise) {
        SmsStore.setBlocked(reactContext, address, blocked)
        promise.resolve(null)
    }

    @ReactMethod
    fun setMuted(threadId: Double, muted: Boolean, promise: Promise) {
        SmsStore.setMuted(reactContext, threadId.toLong(), muted)
        promise.resolve(null)
    }

    @ReactMethod
    fun getNotificationPrivate(promise: Promise) {
        promise.resolve(SmsStore.notificationPrivate(reactContext))
    }

    @ReactMethod
    fun setNotificationPrivate(value: Boolean, promise: Promise) {
        SmsStore.setNotificationPrivate(reactContext, value)
        promise.resolve(null)
    }

    /* ------------------------------- Verrou d'app -------------------------------- */

    @ReactMethod
    fun getAppLock(promise: Promise) {
        promise.resolve(SmsStore.appLock(reactContext))
    }

    @ReactMethod
    fun setAppLock(value: Boolean, promise: Promise) {
        SmsStore.setAppLock(reactContext, value)
        promise.resolve(null)
    }

    /** Demande le code/empreinte/biométrie du téléphone pour déverrouiller meely. */
    @ReactMethod
    fun authenticateAppLock(promise: Promise) {
        val activity = reactContext.currentActivity
        if (activity == null) {
            promise.resolve(false)
            return
        }

        val keyguard = reactContext.getSystemService(android.app.KeyguardManager::class.java)

        if (keyguard == null || !keyguard.isDeviceSecure) {
            promise.reject(
                "E_NO_CREDENTIALS",
                "Aucun verrouillage d'écran configuré sur le téléphone",
            )
            return
        }

        appLockPromise?.resolve(false)
        appLockPromise = promise

        @Suppress("DEPRECATION")
        val intent = keyguard.createConfirmDeviceCredentialIntent(
            "Déverrouiller meely",
            "Confirme ton identité pour accéder aux messages",
        )

        if (intent == null) {
            appLockPromise = null
            promise.resolve(false)
            return
        }

        activity.startActivityForResult(intent, REQUEST_APP_LOCK)
    }

    @ReactMethod
    fun getBlockedAddresses(promise: Promise) {
        val result = Arguments.createArray()
        SmsStore.blockedAddresses(reactContext).forEach { result.pushString(it) }
        promise.resolve(result)
    }

    /* ---------------------------------- Contacts ----------------------------------- */

    /** Contacts du téléphone (nom + numéro), dédoublonnés et triés par nom. */
    @ReactMethod
    fun getContacts(promise: Promise) {
        runAsync(promise) {
            val result = Arguments.createArray()
            if (
                ContextCompat.checkSelfPermission(
                    reactContext,
                    Manifest.permission.READ_CONTACTS,
                ) != PackageManager.PERMISSION_GRANTED
            ) {
                return@runAsync result
            }
            val seen = HashSet<String>()
            reactContext.contentResolver.query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                arrayOf(
                    ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                    ContactsContract.CommonDataKinds.Phone.NUMBER,
                ),
                null,
                null,
                "${ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME} COLLATE NOCASE ASC",
            )?.use { cursor ->
                while (cursor.moveToNext() && seen.size < 2000) {
                    val name = cursor.getString(0) ?: continue
                    val number = cursor.getString(1) ?: continue
                    val key = number.filter { it.isDigit() }.takeLast(9)
                    if (key.isEmpty() || !seen.add(key)) continue
                    val map = Arguments.createMap()
                    map.putString("name", name)
                    map.putString("number", number)
                    result.pushMap(map)
                }
            }
            result
        }
    }

    /* -------------------------------- Suppression ---------------------------------- */

    /** Supprime des messages par identifiant. Renvoie le nombre supprimé. */
    @ReactMethod
    fun deleteMessages(ids: ReadableArray, promise: Promise) {
        runAsync(promise) {
            val resolver = reactContext.contentResolver
            var deleted = 0
            for (i in 0 until ids.size()) {
                val id = ids.getDouble(i).toLong()
                deleted += resolver.delete(
                    Telephony.Sms.CONTENT_URI,
                    "${Telephony.Sms._ID} = ?",
                    arrayOf(id.toString()),
                )
            }
            deleted
        }
    }

    /** Supprime une conversation entière. Renvoie le nombre de messages supprimés. */
    @ReactMethod
    fun deleteThread(threadId: Double, promise: Promise) {
        runAsync(promise) {
            val id = threadId.toLong()
            val deleted = reactContext.contentResolver.delete(
                Telephony.Sms.CONTENT_URI,
                "${Telephony.Sms.THREAD_ID} = ?",
                arrayOf(id.toString()),
            )
            SmsStore.setArchived(reactContext, id, false)
            SmsStore.setPinned(reactContext, id, false)
            deleted
        }
    }

    /* -------------------------------- Lien sms: entrant ----------------------------- */

    @ReactMethod
    fun consumeLaunchAddress(promise: Promise) {
        val activity = reactContext.currentActivity
        val data = activity?.intent?.data
        val scheme = data?.scheme
        if (
            data != null &&
            (scheme == "sms" || scheme == "smsto" || scheme == "mms" || scheme == "mmsto")
        ) {
            val address = data.schemeSpecificPart.substringBefore('?').trim()
            activity.intent.data = null
            promise.resolve(address.ifEmpty { null })
        } else {
            promise.resolve(null)
        }
    }

    /** Fil cible d'une ouverture via bulle Android, consommé une seule fois. */
    @ReactMethod
    fun consumeBubbleOpen(promise: Promise) {
        val intent = reactContext.currentActivity?.intent
        val threadId = intent?.getLongExtra("threadId", -1L) ?: -1L
        if (intent != null && threadId >= 0) {
            val address = intent.getStringExtra("address") ?: ""
            intent.removeExtra("threadId")
            intent.removeExtra("address")
            val result = Arguments.createMap()
            result.putDouble("threadId", threadId.toDouble())
            result.putString("address", address)
            promise.resolve(result)
        } else {
            promise.resolve(null)
        }
    }

    /** Ferme la notification (et la bulle) d'un fil qui vient d'être lu. */
    @ReactMethod
    fun cancelConversationNotification(threadId: Double, promise: Promise) {
        NotificationHelper.cancelForThread(reactContext, threadId.toLong())
        promise.resolve(null)
    }

    /* ---------------------------------- Outils ------------------------------------- */

    private fun runAsync(promise: Promise, block: () -> Any?) {
        executor.execute {
            try {
                promise.resolve(block())
            } catch (e: Exception) {
                promise.reject("E_MEELY_SMS", e.message ?: "Erreur SMS", e)
            }
        }
    }
}
