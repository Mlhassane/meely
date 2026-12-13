package com.meely.sms

/** Petit bus d'événements entre les receivers SMS et le module React Native. */
object SmsEvents {
    private val listeners = LinkedHashSet<(Long) -> Unit>()

    @Synchronized
    fun addListener(listener: (Long) -> Unit) {
        listeners.add(listener)
    }

    @Synchronized
    fun removeListener(listener: (Long) -> Unit) {
        listeners.remove(listener)
    }

    fun notifyReceived(threadId: Long) {
        val snapshot = synchronized(this) { listeners.toList() }
        snapshot.forEach { it(threadId) }
    }
}
