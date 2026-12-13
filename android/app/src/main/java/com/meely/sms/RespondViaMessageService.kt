package com.meely.sms

import android.app.Service
import android.content.Intent
import android.os.Build
import android.os.IBinder
import android.telephony.SmsManager

/** Réponse rapide depuis l'écran d'appel (RESPOND_VIA_MESSAGE). */
class RespondViaMessageService : Service() {
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val uri = intent?.data
        val text = intent?.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()
        if (uri != null && !text.isNullOrBlank()) {
            try {
                val address = uri.schemeSpecificPart
                    .substringBefore('?')
                    .substringBefore(',')
                    .trim()
                val smsManager = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    getSystemService(SmsManager::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    SmsManager.getDefault()
                }
                val parts = smsManager.divideMessage(text)
                smsManager.sendMultipartTextMessage(address, null, parts, null, null)
            } catch (_: Exception) {
                // La réponse rapide ne doit jamais faire planter le système.
            }
        }
        stopSelf(startId)
        return START_NOT_STICKY
    }
}
