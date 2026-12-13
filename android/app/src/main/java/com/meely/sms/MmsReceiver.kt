package com.meely.sms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony

/**
 * Réception MMS (WAP_PUSH) requise pour être l'app SMS par défaut.
 * v1 : le contenu MMS n'est pas encore décodé, on prévient seulement.
 */
class MmsReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.WAP_PUSH_DELIVER_ACTION) return
        val threadId = try {
            Telephony.Threads.getOrCreateThreadId(context, "MMS")
        } catch (_: Exception) {
            -1L
        }
        NotificationHelper.notifyMessage(
            context,
            "MMS",
            "MMS",
            "Un MMS est arrivé. Son ouverture n'est pas encore prise en charge.",
            threadId,
        )
    }
}
