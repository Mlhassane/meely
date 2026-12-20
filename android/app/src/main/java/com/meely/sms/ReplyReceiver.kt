package com.meely.sms

import android.content.BroadcastReceiver
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Telephony
import android.telephony.SmsManager
import androidx.core.app.RemoteInput

/**
 * Réponse rapide envoyée depuis la notification (RemoteInput) :
 * envoie le SMS, l'écrit dans l'historique et referme la notification.
 */
class ReplyReceiver : BroadcastReceiver() {
    companion object {
        const val KEY_REPLY_TEXT = "meely_reply_text"
        const val EXTRA_ADDRESS = "address"
        const val EXTRA_THREAD_ID = "threadId"
    }

    override fun onReceive(context: Context, intent: Intent) {
        val address = intent.getStringExtra(EXTRA_ADDRESS) ?: return
        val threadId = intent.getLongExtra(EXTRA_THREAD_ID, -1L)
        val text = RemoteInput.getResultsFromIntent(intent)
            ?.getCharSequence(KEY_REPLY_TEXT)
            ?.toString()
            ?.trim()
            .orEmpty()

        if (text.isEmpty()) return

        try {
            val smsManager = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                context.getSystemService(SmsManager::class.java)
            } else {
                @Suppress("DEPRECATION")
                SmsManager.getDefault()
            } ?: return

            smsManager.sendMultipartTextMessage(
                address,
                null,
                smsManager.divideMessage(text),
                null,
                null,
            )
        } catch (_: Exception) {
            // Permission refusée ou service indisponible : on abandonne.
            return
        }

        val resolvedThread = try {
            if (threadId >= 0) {
                threadId
            } else {
                Telephony.Threads.getOrCreateThreadId(context, address)
            }
        } catch (_: Exception) {
            threadId
        }

        // Écrit l'envoi dans l'historique (app SMS par défaut uniquement) :
        // un échec ici ne doit pas laisser la notification ouverte.
        try {
            val values = ContentValues().apply {
                put(Telephony.Sms.THREAD_ID, resolvedThread)
                put(Telephony.Sms.ADDRESS, address)
                put(Telephony.Sms.BODY, text)
                put(Telephony.Sms.DATE, System.currentTimeMillis())
                put(Telephony.Sms.READ, 1)
                put(Telephony.Sms.TYPE, Telephony.Sms.MESSAGE_TYPE_SENT)
            }
            context.contentResolver.insert(Telephony.Sms.CONTENT_URI, values)
        } catch (_: Exception) {
            // Historique indisponible : le SMS reste envoyé.
        }

        try {
            NotificationHelper.cancelForThread(context, resolvedThread)
            SmsEvents.notifyReceived(resolvedThread)
        } catch (_: Exception) {
            // Idem pour le rafraîchissement de l'interface.
        }
    }
}
