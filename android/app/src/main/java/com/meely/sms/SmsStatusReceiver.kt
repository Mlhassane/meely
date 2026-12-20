package com.meely.sms

import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Accusés d'envoi et de livraison des SMS envoyés par meely.
 * Le statut est conservé par identifiant de message et relu à l'affichage.
 */
class SmsStatusReceiver : BroadcastReceiver() {
    companion object {
        const val ACTION_SENT = "com.meely.sms.SMS_SENT"
        const val ACTION_DELIVERED = "com.meely.sms.SMS_DELIVERED"
        const val EXTRA_MESSAGE_ID = "messageId"
        const val EXTRA_THREAD_ID = "threadId"
        const val EXTRA_PART = "part"

        private const val PREFS = "meely_message_status"

        /** Statut connu d'un message : "sent", "delivered" ou "failed". */
        fun statusOf(context: Context, messageId: Long): String? =
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getString(messageId.toString(), null)
    }

    override fun onReceive(context: Context, intent: Intent) {
        val messageId = intent.getLongExtra(EXTRA_MESSAGE_ID, -1L)
        if (messageId < 0) return

        val threadId = intent.getLongExtra(EXTRA_THREAD_ID, -1L)
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val current = prefs.getString(messageId.toString(), null)

        val status = when {
            intent.action == ACTION_DELIVERED -> "delivered"
            // Une livraison déjà confirmée ne redescend jamais.
            current == "delivered" -> "delivered"
            intent.action == ACTION_SENT && resultCode != Activity.RESULT_OK -> "failed"
            else -> "sent"
        }

        prefs.edit().putString(messageId.toString(), status).apply()

        // Rafraîchit la conversation affichée, si l'app tourne.
        if (threadId >= 0) {
            try {
                SmsEvents.notifyReceived(threadId)
            } catch (_: Exception) {
                // Rien ne doit faire planter le système.
            }
        }
    }
}
