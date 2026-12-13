package com.meely.sms

import android.content.Context

/** Préférences locales : conversations archivées/épinglées et numéros bloqués. */
object SmsStore {
    private const val PREFS = "meely_sms"
    private const val KEY_ARCHIVED = "archived_threads"
    private const val KEY_PINNED = "pinned_threads"
    private const val KEY_BLOCKED = "blocked_addresses"

    private fun prefs(context: Context) =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun archivedThreads(context: Context): Set<String> =
        prefs(context).getStringSet(KEY_ARCHIVED, emptySet()) ?: emptySet()

    fun setArchived(context: Context, threadId: Long, archived: Boolean) {
        val current = archivedThreads(context).toMutableSet()
        if (archived) current.add(threadId.toString()) else current.remove(threadId.toString())
        prefs(context).edit().putStringSet(KEY_ARCHIVED, current).apply()
    }

    fun pinnedThreads(context: Context): Set<String> =
        prefs(context).getStringSet(KEY_PINNED, emptySet()) ?: emptySet()

    fun setPinned(context: Context, threadId: Long, pinned: Boolean) {
        val current = pinnedThreads(context).toMutableSet()
        if (pinned) current.add(threadId.toString()) else current.remove(threadId.toString())
        prefs(context).edit().putStringSet(KEY_PINNED, current).apply()
    }

    fun blockedAddresses(context: Context): Set<String> =
        prefs(context).getStringSet(KEY_BLOCKED, emptySet()) ?: emptySet()

    fun setBlocked(context: Context, address: String, blocked: Boolean) {
        val current = blockedAddresses(context).toMutableSet()
        current.removeAll { sameNumber(it, address) }
        if (blocked) current.add(address.trim())
        prefs(context).edit().putStringSet(KEY_BLOCKED, current).apply()
    }

    fun isBlocked(context: Context, address: String): Boolean =
        blockedAddresses(context).any { sameNumber(it, address) }

    /** Garde les 9 derniers chiffres : compare « +33 6… » et « 06… ». */
    private fun normalize(address: String): String =
        address.filter { it.isDigit() }.takeLast(9)

    fun sameNumber(a: String, b: String): Boolean {
        val na = normalize(a)
        val nb = normalize(b)
        return na.isNotEmpty() && na == nb
    }
}
