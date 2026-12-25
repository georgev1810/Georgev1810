package com.medicinereminder

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Handles the alarm, the notification buttons, and restarts or clock changes. */
class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val reminders = Reminders(context)
        val id = intent.getIntExtra(ID, 0)
        when (intent.action) {
            TAKEN -> reminders.taken(id)
            SNOOZE -> reminders.snooze(id)
            DISMISSED -> reminders.dismissed(id)
            else -> reminders.sync()
        }
    }

    companion object {
        const val TAKEN = "com.medicinereminder.TAKEN"
        const val SNOOZE = "com.medicinereminder.SNOOZE"
        const val DISMISSED = "com.medicinereminder.DISMISSED"
        const val ID = "id"
    }
}
