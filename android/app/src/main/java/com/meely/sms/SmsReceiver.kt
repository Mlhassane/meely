package com.meely.sms

import android.app.Activity
import android.content.BroadcastReceiver
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.provider.Telephony

/** Reçoit les SMS quand meely est l'app SMS par défaut (SMS_DELIVER). */
class SmsReceiver : BroadcastReceiver() {
    @Suppress("DEPRECATION")
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_DELIVER_ACTION) return
        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
        if (messages.isEmpty()) return

        val address = messages.first().originatingAddress ?: return
        val body = messages.joinToString("") { it.messageBody ?: "" }
        val timestamp = messages.first().timestampMillis.takeIf { it > 0 }
            ?: System.currentTimeMillis()

        // App SMS par défaut : c'est à nous d'écrire le message dans la boîte de réception.
        val values = ContentValues().apply {
            put(Telephony.Sms.ADDRESS, address)
            put(Telephony.Sms.BODY, body)
            put(Telephony.Sms.DATE, timestamp)
            put(Telephony.Sms.DATE_SENT, timestamp)
            put(Telephony.Sms.READ, 0)
            put(Telephony.Sms.TYPE, Telephony.Sms.MESSAGE_TYPE_INBOX)
        }
        try {
            context.contentResolver.insert(Telephony.Sms.Inbox.CONTENT_URI, values)
        } catch (_: Exception) {
            // La réception ne doit jamais planter.
        }

        val threadId = try {
            Telephony.Threads.getOrCreateThreadId(context, address)
        } catch (_: Exception) {
            -1L
        }

        if (!SmsStore.isBlocked(context, address)) {
            try {
                val name = ContactNames.lookup(context, address)
                NotificationHelper.notifyMessage(context, address, name, body, threadId)
            } catch (_: Exception) {
                // Une notification ratée ne doit pas faire planter l'app.
            }
        }
        MeelyWidgetProvider.refreshAll(context)
        try {
            SmsEvents.notifyReceived(threadId)
        } catch (_: Exception) {
            // Idem pour l'événement JS.
        }
        setResultCode(Activity.RESULT_OK)
    }
}
