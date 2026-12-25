package com.medicinereminder

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import java.time.ZoneId
import java.time.ZonedDateTime

/** Stores the medicines and keeps the alarm and notifications in step with them. */
class Reminders(private val context: Context) {
    // Device-protected storage can be read after a restart even before the phone is unlocked.
    val prefs: SharedPreferences = context.createDeviceProtectedStorageContext()
        .getSharedPreferences("medicines", Context.MODE_PRIVATE)
    private val notifications = Notifications(context)

    fun all(): List<Medicine> {
        val json = JSONArray(prefs.getString(KEY, "[]"))
        return List(json.length()) { i ->
            val o = json.getJSONObject(i)
            Medicine(
                o.getInt("id"), o.getString("name"), o.getString("note"), o.getInt("minuteOfDay"),
                o.getLong("lastDay"), o.getLong("dueAt"), o.getLong("snoozedUntil"),
            )
        }
    }

    fun add(name: String, note: String, minuteOfDay: Int) {
        val medicines = all()
        val id = (medicines.maxOfOrNull { it.id } ?: 0) + 1
        save(medicines + Medicine.create(id, name, note, minuteOfDay, clock()))
        sync()
    }

    fun edit(id: Int, name: String, note: String, minuteOfDay: Int) = change(id) {
        val renamed = it.copy(name = name, note = note)
        if (minuteOfDay == it.minuteOfDay) renamed else renamed.withTime(minuteOfDay, clock())
    }

    fun delete(id: Int) {
        save(all().filter { it.id != id })
        notifications.cancel(id)
        sync()
    }

    fun taken(id: Int) = change(id) { it.taken() }

    fun snooze(id: Int) = change(id) { it.snooze(clock().toInstant().toEpochMilli()) }

    /** Android 14+ lets people swipe away ongoing notifications, so put it straight back, quietly. */
    fun dismissed(id: Int) = change(id) { it }

    private fun change(id: Int, update: (Medicine) -> Medicine) {
        val medicines = all().map { if (it.id == id) update(it) else it }
        save(medicines)
        val medicine = medicines.find { it.id == id }
        if (medicine?.isWaiting == true) notifications.show(medicine, ring = false) else notifications.cancel(id)
        sync()
    }

    /**
     * Rings whatever is due, restores any missing notification, and sets the alarm for the next event.
     * Safe to call at any time.
     */
    fun sync() {
        val now = clock()
        val results = all().map { it.advance(now) }
        val medicines = results.map { it.first }
        save(medicines)

        val visible = notifications.visibleIds()
        for ((medicine, ring) in results) {
            if (ring || (medicine.isWaiting && medicine.id !in visible)) notifications.show(medicine, ring)
        }
        setAlarm(medicines.minOfOrNull { it.nextEvent(ZoneId.systemDefault()) })
    }

    private fun setAlarm(at: Long?) {
        val alarms = context.getSystemService(AlarmManager::class.java)
        val wake = PendingIntent.getBroadcast(
            context, 0, Intent(context, ReminderReceiver::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        when {
            at == null -> alarms.cancel(wake)
            Build.VERSION.SDK_INT >= 31 && !alarms.canScheduleExactAlarms() ->
                alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, wake)
            // An alarm-clock alarm is the one kind battery saving never delays.
            else -> alarms.setAlarmClock(AlarmManager.AlarmClockInfo(at, notifications.openApp()), wake)
        }
    }

    private fun save(medicines: List<Medicine>) {
        val json = JSONArray(medicines.map {
            JSONObject()
                .put("id", it.id).put("name", it.name).put("note", it.note)
                .put("minuteOfDay", it.minuteOfDay).put("lastDay", it.lastDay)
                .put("dueAt", it.dueAt).put("snoozedUntil", it.snoozedUntil)
        })
        prefs.edit().putString(KEY, json.toString()).commit()
    }

    companion object {
        /** Replaced in tests. */
        internal var clock: () -> ZonedDateTime = { ZonedDateTime.now() }

        private const val KEY = "medicines"
    }
}
