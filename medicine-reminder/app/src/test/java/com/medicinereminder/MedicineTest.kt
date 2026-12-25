package com.medicinereminder

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.ZonedDateTime

class MedicineTest {
    private fun at(s: String) = ZonedDateTime.parse(s)
    private fun ms(s: String) = at(s).toInstant().toEpochMilli()
    private val eight = Medicine.create(1, "A", "", 8 * 60, at("2026-03-10T07:00Z[UTC]"))

    @Test fun ringsOnceAtDoseTimeThenTomorrow() {
        assertFalse(eight.advance(at("2026-03-10T07:59:59Z[UTC]")).second)
        val (due, ring) = eight.advance(at("2026-03-10T08:00Z[UTC]"))
        assertTrue(ring)
        assertEquals(ms("2026-03-10T08:00Z"), due.dueAt)
        assertFalse(due.advance(at("2026-03-10T08:01Z[UTC]")).second)
        assertEquals(ms("2026-03-11T08:00Z"), due.nextEvent(at("2026-03-10T08:00Z[UTC]").zone))
    }

    @Test fun addingAPastTimeWaitsForTomorrow() {
        val m = Medicine.create(1, "A", "", 8 * 60, at("2026-03-10T09:00Z[UTC]"))
        assertFalse(m.advance(at("2026-03-10T09:00Z[UTC]")).second)
        assertTrue(m.advance(at("2026-03-11T08:00Z[UTC]")).second)
    }

    @Test fun snoozeRingsAgainAfterFifteenMinutesAndCanRepeat() {
        var m = eight.advance(at("2026-03-10T08:00Z[UTC]")).first.snooze(ms("2026-03-10T08:02Z"))
        assertEquals(ms("2026-03-10T08:17Z"), m.nextEvent(at("2026-03-10T08:00Z[UTC]").zone))
        assertFalse(m.advance(at("2026-03-10T08:16Z[UTC]")).second)
        val (again, ring) = m.advance(at("2026-03-10T08:17Z[UTC]"))
        assertTrue(ring)
        assertTrue(again.isWaiting)
        m = again.snooze(ms("2026-03-10T08:20Z"))
        assertTrue(m.advance(at("2026-03-10T08:35Z[UTC]")).second)
    }

    @Test fun doseMissedWhilePhoneWasOffRingsOnRestart() {
        val late = Medicine.create(1, "A", "", 23 * 60, at("2026-03-10T12:00Z[UTC]"))
        val (due, ring) = late.advance(at("2026-03-11T07:00Z[UTC]"))
        assertTrue(ring)
        assertEquals(ms("2026-03-10T23:00Z"), due.dueAt)
        assertEquals(ms("2026-03-11T23:00Z"), due.nextEvent(at("2026-03-11T07:00Z[UTC]").zone))
    }

    @Test fun flyingEastPastTheDoseStillRings() {
        assertTrue(eight.advance(at("2026-03-10T10:00+03:00")).second)
    }

    @Test fun flyingWestDoesNotRepeatTheDose() {
        val taken = eight.advance(at("2026-03-10T08:00Z[UTC]")).first.taken()
        assertFalse(taken.advance(at("2026-03-10T08:00-03:00")).second)
        assertTrue(taken.advance(at("2026-03-11T08:00-03:00")).second)
    }

    @Test fun recoversAfterClockWasWronglySetFarAhead() {
        val m = eight.advance(at("2030-01-01T09:00Z[UTC]")).first.snooze(ms("2030-01-01T09:00Z"))
        val fixed = m.advance(at("2026-03-10T09:00Z[UTC]")).first
        assertEquals(ms("2026-03-10T09:15Z"), fixed.snoozedUntil)
        assertTrue(fixed.taken().advance(at("2026-03-11T08:00Z[UTC]")).second)
    }
}
