package com.medicinereminder

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationManager
import android.content.Intent
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.time.ZonedDateTime

/** Drives the real notification buttons and alarm through a dose. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [26, 35])
class NotificationFlowTest {
    private val context = RuntimeEnvironment.getApplication()
    private val manager = context.getSystemService(NotificationManager::class.java)
    private val alarms = shadowOf(context.getSystemService(AlarmManager::class.java))
    private var now = ZonedDateTime.now().plusDays(1).withHour(7).withMinute(0).withSecond(0).withNano(0)
    private val eight = now.withHour(8)

    @Before fun setUp() {
        Reminders.clock = { now }
        Reminders(context).add("Metformin", "1 tablet", 8 * 60)
    }

    @After fun tearDown() {
        Reminders.clock = { ZonedDateTime.now() }
    }

    private fun shown(): Notification? = manager.activeNotifications.singleOrNull()?.notification
    private fun text() = shown()!!.extras.getCharSequence(Notification.EXTRA_TEXT).toString()
    private fun rang() = shown()!!.groupAlertBehavior == Notification.GROUP_ALERT_ALL
    private fun alarmAt() = alarms.peekNextScheduledAlarm()?.triggerAtMs
    private fun ms(time: ZonedDateTime) = time.toInstant().toEpochMilli()

    private fun send(intent: Intent) = ReminderReceiver().onReceive(context, intent)
    private fun fireAlarm(at: ZonedDateTime) {
        assertEquals(ms(at), alarmAt())
        now = at
        send(Intent())
    }
    private fun press(label: String) {
        val action = shown()!!.actions.single { it.title == label }
        send(shadowOf(action.actionIntent).savedIntent)
    }

    @Test fun snoozeKeepsNotificationAndRingsAgainAfter15Minutes() {
        assertEquals(null, shown())
        fireAlarm(eight)
        assertTrue(rang())
        assertNotEquals(0, shown()!!.flags and Notification.FLAG_ONGOING_EVENT)
        assertEquals(0, shown()!!.flags and Notification.FLAG_AUTO_CANCEL)

        press("Snooze 15 min")
        assertTrue(text().startsWith("Snoozed until"))
        assertEquals(false, rang())

        fireAlarm(eight.plusMinutes(15))
        assertTrue(rang())
        assertTrue(text().startsWith("Due at"))

        press("Taken")
        assertEquals(null, shown())
        assertEquals(ms(eight.plusDays(1)), alarmAt())
    }

    @Test fun swipedAwayOrLostInRestartComesBackQuietly() {
        fireAlarm(eight)
        press("Snooze 15 min")
        val swipe = shadowOf(shown()!!.deleteIntent).savedIntent
        manager.cancelAll()
        send(swipe)
        assertTrue(text().startsWith("Snoozed until"))
        assertEquals(false, rang())

        manager.cancelAll()
        send(Intent(Intent.ACTION_BOOT_COMPLETED))
        assertTrue(text().startsWith("Snoozed until"))
        assertEquals(false, rang())
    }

    @Test fun deletingRemovesNotificationAndAlarm() {
        fireAlarm(eight)
        Reminders(context).delete(1)
        assertEquals(null, shown())
        assertEquals(null, alarmAt())
    }
}
