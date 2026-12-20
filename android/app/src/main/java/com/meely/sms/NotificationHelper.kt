package com.meely.sms

import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.Person
import androidx.core.app.RemoteInput
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import com.meely.MainActivity
import com.meely.R

/**
 * Notifications de conversation (une par fil SMS) avec bulle Android :
 * raccourci dynamique durable + [androidx.core.app.NotificationCompat.BubbleMetadata].
 * Android et l'utilisateur gardent le contrôle de l'affichage de la bulle ;
 * sans bulle, la notification reste utilisable classiquement.
 */
object NotificationHelper {
    private const val CHANNEL_ID = "messages"
    private const val CHANNEL_NAME = "Messages"

    private val AVATAR_COLORS = intArrayOf(
        Color.rgb(0x0A, 0x84, 0xFF),
        Color.rgb(0x30, 0xD1, 0x58),
        Color.rgb(0xBF, 0x5A, 0xF2),
        Color.rgb(0xFF, 0x9F, 0x0A),
        Color.rgb(0xFF, 0x37, 0x5F),
        Color.rgb(0x64, 0xD2, 0xFF),
        Color.rgb(0xAC, 0x8E, 0x68),
        Color.rgb(0xFF, 0x64, 0x82),
    )

    fun ensureChannel(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                CHANNEL_NAME,
                NotificationManager.IMPORTANCE_HIGH,
            )
            context.getSystemService(NotificationManager::class.java)
                ?.createNotificationChannel(channel)
        }
    }

    /** Initiales dérivées du nom affiché (repli : deux premiers chiffres). */
    private fun initialsOf(name: String): String {
        val parts = name.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
        val fromWords = parts.take(2).joinToString("") {
            it.firstOrNull()?.uppercase() ?: ""
        }
        if (fromWords.isNotEmpty()) return fromWords
        return name.filter { it.isDigit() }.takeLast(2).ifEmpty { "?" }
    }

    private fun avatarBitmap(name: String): Bitmap {
        val size = 192
        val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val circlePaint = Paint().apply {
            isAntiAlias = true
            color = AVATAR_COLORS[Math.floorMod(name.hashCode(), AVATAR_COLORS.size)]
        }
        canvas.drawCircle(size / 2f, size / 2f, size / 2f, circlePaint)

        val textPaint = Paint().apply {
            isAntiAlias = true
            color = Color.WHITE
            textSize = size / 2.6f
            textAlign = Paint.Align.CENTER
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val initials = initialsOf(name)
        val baseline = size / 2f - (textPaint.descent() + textPaint.ascent()) / 2
        canvas.drawText(initials, size / 2f, baseline, textPaint)
        return bitmap
    }

    @SuppressLint("MissingPermission")
    fun notifyMessage(
        context: Context,
        address: String,
        name: String?,
        body: String,
        threadId: Long,
    ) {
        // Fil en sourdine : pas de notification (l'interface se met à jour quand même).
        if (SmsStore.isMuted(context, threadId)) return

        ensureChannel(context)

        val displayName = name ?: address
        val shortcutId = "conversation_$threadId"
        val avatar = avatarBitmap(displayName)
        val sender = Person.Builder()
            .setName(displayName)
            .setIcon(IconCompat.createWithBitmap(avatar))
            .build()
        val me = Person.Builder().setName("Moi").build()

        // Raccourci de conversation durable : requis pour attacher une bulle.
        try {
            val shortcut = ShortcutInfoCompat.Builder(context, shortcutId)
                .setShortLabel(displayName)
                .setLongLived(true)
                .setIcon(IconCompat.createWithBitmap(avatar))
                .setPerson(sender)
                .setIntent(
                    Intent(context, MainActivity::class.java).apply {
                        action = Intent.ACTION_VIEW
                        data = Uri.parse("meely://conversation/$threadId")
                    },
                )
                .build()
            ShortcutManagerCompat.pushDynamicShortcut(context, shortcut)
        } catch (_: Exception) {
            // Sans raccourci, la notification reste classique (sans bulle).
        }

        // Tap sur la notification : ouvre l'app sur le fil (sms: existant).
        val contentIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            data = Uri.parse("sms:$address")
        }
        val contentPending = PendingIntent.getActivity(
            context,
            address.hashCode(),
            contentIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        // Réponse rapide directement depuis la notification.
        val replyIntent = Intent(context, ReplyReceiver::class.java).apply {
            putExtra(ReplyReceiver.EXTRA_ADDRESS, address)
            putExtra(ReplyReceiver.EXTRA_THREAD_ID, threadId)
        }
        val replyPending = PendingIntent.getBroadcast(
            context,
            threadId.toInt(),
            replyIntent,
            // Mutable : le système doit pouvoir y déposer le texte saisi.
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE,
        )
        val replyAction = NotificationCompat.Action.Builder(
            R.drawable.ic_message,
            "Répondre",
            replyPending,
        )
            .addRemoteInput(
                RemoteInput.Builder(ReplyReceiver.KEY_REPLY_TEXT)
                    .setLabel("Répondre")
                    .build(),
            )
            .setAllowGeneratedReplies(true)
            .build()

        // Marquer la conversation comme lue sans ouvrir l'app.
        val markReadIntent = Intent(context, NotificationActionReceiver::class.java).apply {
            action = NotificationActionReceiver.ACTION_MARK_READ
            putExtra(NotificationActionReceiver.EXTRA_THREAD_ID, threadId)
        }
        val markReadPending = PendingIntent.getBroadcast(
            context,
            threadId.toInt() + 7,
            markReadIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val markReadAction = NotificationCompat.Action.Builder(
            R.drawable.ic_message,
            "Marquer comme lu",
            markReadPending,
        ).build()

        // Tap/expansion de la bulle : BubbleActivity embarquée, même écran RN.
        val bubbleIntent = Intent(context, BubbleActivity::class.java).apply {
            putExtra("threadId", threadId)
            putExtra("address", address)
        }
        val bubblePending = PendingIntent.getActivity(
            context,
            threadId.toInt(),
            bubbleIntent,
            // Mutable : le système doit pouvoir enrichir l'intent de la bulle.
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE,
        )

        // Les SMS de réaction s'affichent proprement dans la notification.
        val displayBody = if (body.contains("MeelyReact")) "Réaction" else body

        // Conversation SMS individuelle : le nom du contact est le sender.
        // setConversationTitle() la ferait classer comme conversation de groupe
        // par Android et peut rendre l'identité dans la notification ambiguë.
        val messagingStyle = NotificationCompat.MessagingStyle(me)
            .addMessage(displayBody, System.currentTimeMillis(), sender)

        val builder = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_message)
            .setShortcutId(shortcutId)
            .setStyle(messagingStyle)
            .setContentTitle(displayName)
            .setContentText(displayBody)
            .setContentIntent(contentPending)
            .addAction(replyAction)
            .addAction(markReadAction)
            .setAutoCancel(true)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setPriority(NotificationCompat.PRIORITY_HIGH)

        // Contenu masqué sur l'écran verrouillé si l'utilisateur l'a demandé :
        // la version publique n'affiche ni expéditeur ni message.
        if (SmsStore.notificationPrivate(context)) {
            builder.setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            builder.setPublicVersion(
                NotificationCompat.Builder(context, CHANNEL_ID)
                    .setSmallIcon(R.drawable.ic_message)
                    .setContentTitle("meely")
                    .setContentText("Nouveau message")
                    .build(),
            )
        } else {
            builder.setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val bubbleMetadata = NotificationCompat.BubbleMetadata.Builder()
                .setDesiredHeight(600)
                .setIcon(IconCompat.createWithBitmap(avatar))
                .setIntent(bubblePending)
                .build()
            builder.setBubbleMetadata(bubbleMetadata)
        }

        val notification = builder.build()
        try {
            if (NotificationManagerCompat.from(context).areNotificationsEnabled()) {
                NotificationManagerCompat.from(context).notify(threadId.toInt(), notification)
            }
        } catch (_: SecurityException) {
            // POST_NOTIFICATIONS refusée : on n'affiche simplement rien.
        }
    }

    /** Ferme la notification (et la bulle, le cas échéant) d'un fil lu. */
    fun cancelForThread(context: Context, threadId: Long) {
        NotificationManagerCompat.from(context).cancel(threadId.toInt())
    }
}
