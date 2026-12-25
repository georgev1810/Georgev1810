package com.medicinereminder

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.SharedPreferences
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.text.format.DateFormat
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import android.widget.TimePicker
import java.time.LocalTime
import java.time.ZoneId
import java.util.Date

class MainActivity : Activity() {
    private lateinit var reminders: Reminders
    private lateinit var list: ViewGroup

    // Keeps the list current when a notification button is pressed while the app is open.
    private val onChange = SharedPreferences.OnSharedPreferenceChangeListener { _, _ -> render() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        reminders = Reminders(this)
        list = findViewById(R.id.list)
        findViewById<View>(R.id.add).setOnClickListener { showEditor(null) }
        findViewById<View>(R.id.warning).setOnClickListener {
            startActivity(
                Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
            )
        }
        if (Build.VERSION.SDK_INT >= 33 && savedInstanceState == null) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 0)
        }
    }

    override fun onResume() {
        super.onResume()
        reminders.sync()
        reminders.prefs.registerOnSharedPreferenceChangeListener(onChange)
        render()
    }

    override fun onPause() {
        reminders.prefs.unregisterOnSharedPreferenceChangeListener(onChange)
        super.onPause()
    }

    private fun render() {
        findViewById<View>(R.id.warning).show(!Notifications(this).areEnabled())
        val medicines = reminders.all().sortedBy { it.minuteOfDay }
        findViewById<View>(R.id.empty).show(medicines.isEmpty())

        list.removeAllViews()
        for (medicine in medicines) {
            val row = layoutInflater.inflate(R.layout.row_medicine, list, false)
            row.findViewById<TextView>(R.id.time).text = clock(medicine.time)
            row.findViewById<TextView>(R.id.name).text = medicine.name
            row.findViewById<TextView>(R.id.note).apply {
                text = medicine.note
                show(medicine.note.isNotEmpty())
            }
            row.findViewById<TextView>(R.id.status).apply {
                text = when {
                    medicine.snoozedUntil != 0L -> getString(R.string.snoozed_until, clock(medicine.snoozedUntil))
                    else -> getString(R.string.due_at, clock(medicine.dueAt))
                }
                show(medicine.isWaiting)
            }
            row.findViewById<Button>(R.id.taken).apply {
                show(medicine.isWaiting)
                setOnClickListener { reminders.taken(medicine.id) }
            }
            row.setOnClickListener { showEditor(medicine) }
            list.addView(row)
        }
    }

    private fun showEditor(medicine: Medicine?) {
        val view = layoutInflater.inflate(R.layout.dialog_medicine, null)
        val name = view.findViewById<EditText>(R.id.name)
        val note = view.findViewById<EditText>(R.id.note)
        val picker = view.findViewById<TimePicker>(R.id.time)
        picker.setIs24HourView(DateFormat.is24HourFormat(this))
        name.setText(medicine?.name)
        note.setText(medicine?.note)
        val time = medicine?.time ?: LocalTime.of(8, 0)
        picker.hour = time.hour
        picker.minute = time.minute

        val builder = AlertDialog.Builder(this)
            .setTitle(if (medicine == null) R.string.add_medicine else R.string.edit_medicine)
            .setView(view)
            .setPositiveButton(R.string.save, null)
            .setNegativeButton(R.string.cancel, null)
        if (medicine != null) {
            builder.setNeutralButton(R.string.delete) { _, _ -> reminders.delete(medicine.id) }
        }
        val dialog = builder.show()
        // Set here rather than on the builder so that an empty name doesn't close the dialog.
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
            picker.clearFocus() // commits a time that is still being typed
            val newName = name.text.toString().trim()
            val newNote = note.text.toString().trim()
            val minuteOfDay = picker.hour * 60 + picker.minute
            when {
                newName.isEmpty() -> name.error = getString(R.string.name_required)
                medicine == null -> reminders.add(newName, newNote, minuteOfDay)
                else -> reminders.edit(medicine.id, newName, newNote, minuteOfDay)
            }
            if (newName.isNotEmpty()) dialog.dismiss()
        }
    }

    private fun clock(ms: Long): String = DateFormat.getTimeFormat(this).format(Date(ms))

    private fun clock(time: LocalTime): String =
        clock(java.time.LocalDate.now().atTime(time).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli())

    private fun View.show(visible: Boolean) {
        visibility = if (visible) View.VISIBLE else View.GONE
    }
}
