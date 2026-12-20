package com.meely.sms

import android.content.BroadcastReceiver
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.provider.Telephony

/** Actions rapides des notifications : marquer la conversation comme lue. */
class NotificationActionReceiver : BroadcastReceiver() {
    companion object {
        const val ACTION_MARK_READ = "com.meely.sms.MARK_READ"
        const val EXTRA_THREAD_ID = "threadId"
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ACTION_MARK_READ) return

        val threadId = intent.getLongExtra(EXTRA_THREAD_ID, -1L)
        if (threadId < 0) return

        try {
            val values = ContentValues().apply { put(Telephony.Sms.READ, 1) }
            context.contentResolver.update(
                Telephony.Sms.CONTENT_URI,
                values,
                "${Telephony.Sms.THREAD_ID} = ? AND ${Telephony.Sms.READ} = 0",
                arrayOf(threadId.toString()),
            )
        } catch (_: Exception) {
            // Sans le rôle d'app SMS par défaut, la mise à jour est refusée :
            // la notification se ferme quand même.
        }

        try {
            NotificationHelper.cancelForThread(context, threadId)
            SmsEvents.notifyReceived(threadId)
        } catch (_: Exception) {
            // Idem : rien ne doit faire planter le système.
        }
    }
}
