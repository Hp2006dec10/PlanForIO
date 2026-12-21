package expo.modules.notifications.planforio

import android.content.Context
import android.util.Log
import expo.modules.notifications.notifications.model.NotificationResponse
import org.json.JSONArray
import org.json.JSONObject

/** Durable handoff from Android's action receiver to the existing JavaScript completion queue. */
object PlanforioNotificationActions {
  private const val STORE = "planforio-notification-actions"
  private const val PREFIX = "pending."
  private const val TAG = "PlanforioActions"

  private fun preferences(context: Context) =
    context.applicationContext.getSharedPreferences(STORE, Context.MODE_PRIVATE)

  @Synchronized
  fun enqueue(context: Context, response: NotificationResponse): Boolean {
    val request = response.notification.notificationRequest
    val action = response.actionIdentifier
    if (request.content.categoryId?.startsWith("planforio-") != true) return false
    if (action != "mark-complete" && action != "skip") return false
    if (request.identifier.isNullOrBlank()) return false

    return try {
      val key = request.content.body?.optString("planforioReminder") ?: return false
      val values = JSONArray(key)
      if (values.length() != 5 || (0 until 5).any { values.opt(it) !is String }) return false
      val kind = values.getString(1)
      if (values.getString(0).isBlank() || values.getString(2).isBlank()) return false
      if (kind != "task" && kind != "routine") return false
      if (kind == "task" && action != "mark-complete") return false
      if (kind == "routine") {
        val occurrence = values.getString(2).split('/', limit = 4)
        if (occurrence.size != 3 || occurrence[0].isBlank()) return false
        if (!Regex("\\d{4}-\\d{2}-\\d{2}").matches(occurrence[1])) return false
        if (occurrence[2].isNotEmpty() && !Regex("([01]\\d|2[0-3]):[0-5]\\d").matches(occurrence[2])) return false
      }

      val store = preferences(context)
      val storageKey = PREFIX + request.identifier
      val existing = store.getString(storageKey, null)
      values.put(4, "") // Completion processing needs IDs and schedule data, not the displayed title.
      val entry = JSONObject()
        .put("id", request.identifier)
        .put("notificationId", request.identifier)
        .put("actionIdentifier", action)
        .put("reminderKey", values.toString())
        .put("createdAt", System.currentTimeMillis())

      // commit() writes synchronously: dismissal is allowed only after durable persistence succeeds.
      // Preserve the first action, but retry the disk write even if a previous failed commit updated memory.
      val saved = store.edit().putString(storageKey, existing ?: entry.toString())
        .putLong("writeSequence", store.getLong("writeSequence", 0L) + 1L).commit()
      if (!saved) Log.e(TAG, "Could not persist notification action; leaving the notification visible")
      saved
    } catch (error: Exception) {
      Log.e(TAG, "Could not queue notification action; leaving the notification visible", error)
      false
    }
  }

  @Synchronized
  fun pending(context: Context): List<Map<String, String>> {
    val entries = mutableListOf<JSONObject>()
    for ((key, value) in preferences(context).all) {
      if (!key.startsWith(PREFIX) || value !is String) continue
      try {
        val entry = JSONObject(value)
        listOf("id", "notificationId", "actionIdentifier", "reminderKey").forEach { entry.getString(it) }
        if (key != PREFIX + entry.getString("id")) throw IllegalStateException("Queued action key mismatch")
        entries.add(entry)
      } catch (error: Exception) {
        // Retain unreadable entries rather than silently discarding an acknowledged tap.
        Log.e(TAG, "Could not read a queued notification action", error)
      }
    }
    return entries.sortedBy { it.optLong("createdAt") }.map { entry ->
      mapOf("id" to entry.getString("id"), "notificationId" to entry.getString("notificationId"),
        "actionIdentifier" to entry.getString("actionIdentifier"), "reminderKey" to entry.getString("reminderKey"))
    }
  }

  @Synchronized
  fun acknowledge(context: Context, ids: List<String>): Boolean {
    if (ids.isEmpty()) return true
    val editor = preferences(context).edit()
    ids.forEach { editor.remove(PREFIX + it) }
    return editor.commit()
  }
}
