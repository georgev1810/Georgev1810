package com.medicinereminder

import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime

const val SNOOZE_MINUTES = 15
private const val SNOOZE_MS = SNOOZE_MINUTES * 60_000L

/** One daily reminder and the state of its latest dose. Pure logic, no Android dependencies. */
data class Medicine(
    val id: Int,
    val name: String,
    val note: String,
    val minuteOfDay: Int,
    /** Local date (epoch day) of the last dose we reminded about. Keeps doses from being skipped or repeated. */
    val lastDay: Long,
    /** When the outstanding dose was due (epoch ms), or 0 if nothing is waiting to be taken. */
    val dueAt: Long = 0,
    /** When the snoozed reminder rings again (epoch ms), or 0 if not snoozed. */
    val snoozedUntil: Long = 0,
) {
    val isWaiting get() = dueAt != 0L
    val time: LocalTime get() = LocalTime.of(minuteOfDay / 60, minuteOfDay % 60)

    /** Brings the state up to [now]. The Boolean is true if the reminder should ring. */
    fun advance(now: ZonedDateTime): Pair<Medicine, Boolean> {
        val nowMs = now.toInstant().toEpochMilli()
        val latest = latestDoseDay(now, time)
        // Flying west can put lastDay one day ahead; more than that means the clock was wrong, so start over.
        val handled = if (lastDay > now.toLocalDate().toEpochDay() + 1) latest else lastDay

        if (latest > handled) {
            return copy(lastDay = latest, dueAt = doseTime(latest, now.zone), snoozedUntil = 0) to true
        }
        val current = copy(lastDay = handled)
        return when {
            snoozedUntil == 0L -> current to false
            snoozedUntil <= nowMs -> current.copy(snoozedUntil = 0) to true
            // If the clock was moved back, never wait longer than one snooze.
            else -> current.copy(snoozedUntil = minOf(snoozedUntil, nowMs + SNOOZE_MS)) to false
        }
    }

    fun snooze(nowMs: Long) = if (isWaiting) copy(snoozedUntil = nowMs + SNOOZE_MS) else this

    fun taken() = copy(dueAt = 0, snoozedUntil = 0)

    fun withTime(minuteOfDay: Int, now: ZonedDateTime) = copy(
        minuteOfDay = minuteOfDay,
        lastDay = latestDoseDay(now, LocalTime.of(minuteOfDay / 60, minuteOfDay % 60)),
    )

    /** The next moment (epoch ms) this reminder has something to do. */
    fun nextEvent(zone: ZoneId): Long {
        val nextDose = doseTime(lastDay + 1, zone)
        return if (snoozedUntil != 0L) minOf(snoozedUntil, nextDose) else nextDose
    }

    private fun doseTime(day: Long, zone: ZoneId) =
        LocalDate.ofEpochDay(day).atTime(time).atZone(zone).toInstant().toEpochMilli()

    companion object {
        fun create(id: Int, name: String, note: String, minuteOfDay: Int, now: ZonedDateTime) =
            Medicine(id, name, note, minuteOfDay, 0).withTime(minuteOfDay, now)

        /** The most recent day on which a dose at [time] has already come due. */
        private fun latestDoseDay(now: ZonedDateTime, time: LocalTime): Long {
            val today = now.toLocalDate()
            val dueToday = today.atTime(time).atZone(now.zone)
            return if (now.isBefore(dueToday)) today.toEpochDay() - 1 else today.toEpochDay()
        }
    }
}
