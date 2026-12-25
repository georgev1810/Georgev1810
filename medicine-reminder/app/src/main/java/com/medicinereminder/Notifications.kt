package com.medicinereminder

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.drawable.Icon
import android.text.format.DateFormat
import java.util.Date

class Notifications(private val context: Context) {
    private val manager = context.getSystemService(NotificationManager::class.java)

    init {
        val channel = NotificationChannel(
            CHANNEL, context.getString(R.string.channel_name), NotificationManager.IMPORTANCE_HIGH,
        )
        channel.enableVibration(true)
        manager.createNotificationChannel(channel)
    }

    fun areEnabled() = manager.areNotificationsEnabled() &&
        manager.getNotificationChannel(CHANNEL).importance != NotificationManager.IMPORTANCE_NONE

    fun visibleIds() = manager.activeNotifications.map { it.id }.toSet()

    fun cancel(id: Int) = manager.cancel(id)

    fun show(medicine: Medicine, ring: Boolean) {
        val snoozed = medicine.snoozedUntil != 0L
        val due = context.getString(R.string.due_at, clock(medicine.dueAt))
        val title = context.getString(R.string.time_to_take, medicine.name)
        val text = if (snoozed) context.getString(R.string.snoozed_until, clock(medicine.snoozedUntil)) else due

        val builder = Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_pill)
            .setColor(context.getColor(R.color.accent))
            .setContentTitle(title)
            .setContentText(listOf(text, medicine.note).filter { it.isNotEmpty() }.joinToString(" · "))
            .setCategory(Notification.CATEGORY_REMINDER)
            .setWhen(medicine.dueAt)
            .setShowWhen(true)
            .setOngoing(true)
            .setAutoCancel(false)
            .setContentIntent(openApp())
            .setDeleteIntent(broadcast(ReminderReceiver.DISMISSED, medicine.id))
            .addAction(action(R.string.taken, ReminderReceiver.TAKEN, medicine.id))
            .addAction(action(R.string.snooze, ReminderReceiver.SNOOZE, medicine.id))
        // Each medicine gets its own group so Android never folds them together and hides the buttons.
        // With no group summary, GROUP_ALERT_SUMMARY makes the update silent.
        builder.setGroup("medicine-${medicine.id}").setGroupAlertBehavior(
            if (ring) Notification.GROUP_ALERT_ALL else Notification.GROUP_ALERT_SUMMARY
        )
        manager.notify(medicine.id, builder.build())
    }

    fun openApp(): PendingIntent = PendingIntent.getActivity(
        context, 0, Intent(context, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE,
    )

    private fun action(label: Int, action: String, id: Int) = Notification.Action.Builder(
        Icon.createWithResource(context, R.drawable.ic_pill), context.getString(label), broadcast(action, id),
    ).build()

    // A broadcast, unlike opening a screen, leaves the notification shade open when a button is pressed.
    private fun broadcast(action: String, id: Int) = PendingIntent.getBroadcast(
        context, id,
        Intent(context, ReminderReceiver::class.java).setAction(action).putExtra(ReminderReceiver.ID, id),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    private fun clock(ms: Long): String = DateFormat.getTimeFormat(context).format(Date(ms))

    companion object {
        const val CHANNEL = "reminders"
    }
}
