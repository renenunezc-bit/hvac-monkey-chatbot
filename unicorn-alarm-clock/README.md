# Unicorn Clock 🦄

A custom kids' alarm clock app for an **Amazon Echo Show 5 (2019, 1st gen, "checkers")** that is running the
unofficial LineageOS 18.1 (Android 11) ROM. It also works on any Android 8+ tablet.

## What it does

- Big, easy-to-read clock with a pink unicorn and tappable squishies (they squish and sparkle).
- **Stay-in-bed / OK-to-wake light:** the screen is dark purple with a sleeping unicorn until wake-up time, then turns
  **green** with "You can get up!". It works every day, even on days with no alarm.
- **Alarm** for each day of the week. When it goes off, a concert stage appears with spotlights, glow sticks and a
  singing unicorn. There's a big **"I'm up!"** button (with a confetti celebration) and a snooze button.
- Gentle fade-in volume. Use the built-in twinkle chime or **any song file you choose**.
- Bedtime warning ("Bedtime in 20 min — pajamas on!") and an automatically dimmed screen at night.
- **Parent lock:** hold the little gear in the top-right corner for 2 seconds, then answer a times-table question.
- Can be set as the Home screen, so the Echo always shows the clock and the back button can't exit it.
- Re-arms the alarm after reboots and time changes.

## 1. Get the APK

Every push to GitHub builds the app automatically:

1. On GitHub, open the repo → **Actions** → **Build Unicorn Clock APK** → the latest green run.
2. Under **Artifacts**, download **UnicornClock-apk** and unzip it. You'll get `UnicornClock.apk`.

## 2. Install on the Echo Show

You'll need a computer with [Android platform-tools (adb)](https://developer.android.com/tools/releases/platform-tools).

1. On the Echo (LineageOS), go to **Settings → About tablet** and tap **Build number** 7 times.
2. Go to **Settings → System → Developer options** and turn on **USB debugging**.
3. Connect the Echo's micro-USB port to your computer, then accept the "Allow USB debugging?" prompt on the Echo.
4. Run:
   ```
   adb install -r UnicornClock.apk
   ```
5. Open **Unicorn Clock**. Press the Echo's home button (or swipe up), pick **Unicorn Clock**, and choose **Always**
   to make it the Home screen.

To update later, run the same `adb install -r` command with a newer APK. Your settings are kept.

## 3. Set it up

Hold the gear (top-right) for 2 seconds and answer the question. Then:

- Type her name.
- For each day, tick **Alarm** to make it ring, and set the **wake-up** time (the light turns green at this time) and
  **bedtime**.
- Pick the snooze length, bedtime warning, volume, fade-in time and screen brightness.
- **Alarm sound → My own song → Choose song…** to pick a song file. First copy the song onto the Echo, for example
  with `adb push song.mp3 /sdcard/Music/`.
- Tap **Test alarm now** to try it, then **Save**.

To get back to normal Android, use **Android settings** inside the parent area. From there you can open
**Apps → Default apps → Home app** to switch the Home screen back.

## Customizing

All the visuals are plain HTML/CSS/JS in `app/src/main/assets/clock/`:

| File | What's in it |
| --- | --- |
| `art.js` | The unicorn and squishy drawings (SVG) |
| `style.css` | Colors, animations, and the stage lights |
| `app.js` | Clock logic, messages (`CHEERS`, `WAKE_TITLES`, `PARTY_TEXT`), and settings |

To preview changes in a desktop browser, open `index.html`. Add `?mode=sleep`, `?mode=morning`, `?ring=1` or
`?settings=1` to the address to see each screen.

The Android code (`app/src/main/java/...`) handles alarm scheduling, sound, brightness and the song picker.
