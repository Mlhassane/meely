package com.meely.sms

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import android.view.View
import android.widget.RemoteViews
import com.meely.MainActivity
import com.meely.R

/** Widget d'écran d'accueil : les dernières conversations meely. */
class MeelyWidgetProvider : AppWidgetProvider() {

    companion object {
        private const val MAX_ROWS = 3

        private val ROW_IDS = intArrayOf(
            R.id.widget_row1,
            R.id.widget_row2,
            R.id.widget_row3,
        )

        private val NAME_IDS = intArrayOf(
            R.id.widget_name1,
            R.id.widget_name2,
            R.id.widget_name3,
        )

        private val SNIPPET_IDS = intArrayOf(
            R.id.widget_snippet1,
            R.id.widget_snippet2,
            R.id.widget_snippet3,
        )

        private data class Preview(val name: String, val snippet: String)

        /** Met à jour toutes les instances du widget (ex. à la réception d'un SMS). */
        fun refreshAll(context: Context) {
            try {
                val manager = AppWidgetManager.getInstance(context)
                val ids = manager.getAppWidgetIds(
                    ComponentName(context, MeelyWidgetProvider::class.java),
                )
                if (ids.isEmpty()) return
                val views = buildViews(context)
                ids.forEach { id -> manager.updateAppWidget(id, views) }
            } catch (_: Exception) {
                // Un widget raté ne doit jamais gêner la réception.
            }
        }

        private fun readLatest(context: Context): List<Preview> {
            val result = ArrayList<Preview>()
            val seen = HashSet<Long>()

            try {
                context.contentResolver.query(
                    Telephony.Sms.CONTENT_URI,
                    arrayOf(
                        Telephony.Sms.THREAD_ID,
                        Telephony.Sms.ADDRESS,
                        Telephony.Sms.BODY,
                    ),
                    null,
                    null,
                    "${Telephony.Sms.DATE} DESC",
                )?.use { cursor ->
                    while (cursor.moveToNext() && result.size < MAX_ROWS) {
                        val threadId = cursor.getLong(0)
                        val address = cursor.getString(1) ?: ""
                        val body = cursor.getString(2) ?: ""
                        if (!seen.add(threadId)) continue
                        val name = ContactNames.lookup(context, address) ?: address
                        result.add(Preview(name, body))
                    }
                }
            } catch (_: Exception) {
                // Permission refusée ou provider indisponible : widget vide.
            }
            return result
        }

        private fun buildViews(context: Context): RemoteViews {
            val views = RemoteViews(context.packageName, R.layout.meely_widget)
            val latest = readLatest(context)

            val openIntent = Intent(context, MainActivity::class.java)
            views.setOnClickPendingIntent(
                R.id.widget_root,
                PendingIntent.getActivity(
                    context,
                    0,
                    openIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                ),
            )

            views.setViewVisibility(
                R.id.widget_empty,
                if (latest.isEmpty()) View.VISIBLE else View.GONE,
            )

            ROW_IDS.indices.forEach { i ->
                val item = latest.getOrNull(i)
                if (item == null) {
                    views.setViewVisibility(ROW_IDS[i], View.GONE)
                } else {
                    views.setViewVisibility(ROW_IDS[i], View.VISIBLE)
                    views.setTextViewText(NAME_IDS[i], item.name)
                    views.setTextViewText(SNIPPET_IDS[i], item.snippet)
                }
            }

            return views
        }
    }

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray,
    ) {
        val views = buildViews(context)
        appWidgetIds.forEach { id -> appWidgetManager.updateAppWidget(id, views) }
    }
}
