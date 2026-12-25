# Medicine Reminder

An Android app (8.0+) that does one thing: reminds you to take your medicine.

- At each dose time it rings and shows a notification with **Taken** and **Snooze 15 min**.
- Snoozing keeps the notification in place ("Snoozed until 8:15") and rings again after 15 minutes. Snooze as often as needed.
- The notification only goes away when you press **Taken** (or delete the medicine). If swiped away, it comes straight back.
- Reminders repeat daily and survive restarts. All data stays on the phone.

Build with JDK 17+ and the Android SDK (platform 35):

    ./gradlew testDebugUnitTest assembleDebug

The APK is written to `app/build/outputs/apk/debug/app-debug.apk`.
