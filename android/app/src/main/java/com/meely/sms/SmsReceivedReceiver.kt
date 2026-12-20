package com.meely.sms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony

/**
 * Reçoit les SMS quand meely n'est PAS l'app par défaut (mode dev).
 * Le système a déjà écrit le message dans l'historique : on se contente
 * de notifier.
 */
class SmsReceivedReceiver : BroadcastReceiver() {
    @Suppress("DEPRECATION")
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
        if (messages.isEmpty()) return

        val address = messages.first().originatingAddress ?: return
        if (SmsStore.isBlocked(context, address)) return

        val body = messages.joinToString("") { it.messageBody ?: "" }
        val threadId = try {
            Telephony.Threads.getOrCreateThreadId(context, address)
        } catch (_: Exception) {
            -1L
        }
        try {
            val name = ContactNames.lookup(context, address)
            NotificationHelper.notifyMessage(context, address, name, body, threadId)
        } catch (_: Exception) {
            // Une notification ratée ne doit pas faire planter l'app.
        }
        MeelyWidgetProvider.refreshAll(context)
        try {
            SmsEvents.notifyReceived(threadId)
        } catch (_: Exception) {
            // Idem pour l'événement JS.
        }
    }
}
