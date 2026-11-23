package com.family.unicornalarm

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import org.json.JSONObject
import java.util.Calendar

/** Works out the next wake-up time from the saved schedule and hands it to Android's AlarmManager. */
object AlarmScheduler {
    const val ACTION_RING = "com.family.unicornalarm.RING"
    private const val PREFS = "unicorn"
    private const val KEY_SETTINGS = "settings"
    private const val KEY_SNOOZE_UNTIL = "snoozeUntil"
    const val KEY_SOUND_URI = "soundUri"

    fun prefs(ctx: Context): SharedPreferences = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun settingsJson(ctx: Context): String? = prefs(ctx).getString(KEY_SETTINGS, null)

    fun settings(ctx: Context): JSONObject =
        try { JSONObject(settingsJson(ctx) ?: "{}") } catch (e: Exception) { JSONObject() }

    fun saveSettings(ctx: Context, json: String) {
        prefs(ctx).edit().putString(KEY_SETTINGS, json).apply()
        schedule(ctx)
    }

    fun snooze(ctx: Context) {
        val minutes = settings(ctx).optInt("snoozeMin", 5).coerceAtLeast(1)
        prefs(ctx).edit().putLong(KEY_SNOOZE_UNTIL, System.currentTimeMillis() + minutes * 60_000L).apply()
        schedule(ctx)
    }

    fun clearSnooze(ctx: Context) {
        prefs(ctx).edit().remove(KEY_SNOOZE_UNTIL).apply()
    }

    /** Next scheduled wake-up (weekly schedule) strictly after [after], or null if every day is off. */
    private fun nextRegular(ctx: Context, after: Long): Long? {
        val days = settings(ctx).optJSONArray("days") ?: return null
        for (offset in 0..7) {
            val c = Calendar.getInstance().apply {
                timeInMillis = after
                add(Calendar.DAY_OF_YEAR, offset)
            }
            val day = days.optJSONObject(c.get(Calendar.DAY_OF_WEEK) - 1) ?: continue // 0 = Sunday
            if (!day.optBoolean("alarm", false)) continue
            val parts = day.optString("wake", "07:00").split(":")
            c.set(Calendar.HOUR_OF_DAY, parts.getOrNull(0)?.toIntOrNull() ?: 7)
            c.set(Calendar.MINUTE, parts.getOrNull(1)?.toIntOrNull() ?: 0)
            c.set(Calendar.SECOND, 0)
            c.set(Calendar.MILLISECOND, 0)
            if (c.timeInMillis > after) return c.timeInMillis
        }
        return null
    }

    fun nextAlarm(ctx: Context): Long? {
        val now = System.currentTimeMillis()
        val snooze = prefs(ctx).getLong(KEY_SNOOZE_UNTIL, 0L).takeIf { it > now }
        return listOfNotNull(snooze, nextRegular(ctx, now)).minOrNull()
    }

    private fun ringIntent(ctx: Context): PendingIntent {
        val i = Intent(ctx, MainActivity::class.java)
            .setAction(ACTION_RING)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        return PendingIntent.getActivity(ctx, 1, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    fun schedule(ctx: Context) {
        val am = ctx.getSystemService(AlarmManager::class.java) ?: return
        val pi = ringIntent(ctx)
        val next = nextAlarm(ctx)
        if (next == null) {
            am.cancel(pi)
            return
        }
        val show = PendingIntent.getActivity(
            ctx, 2, Intent(ctx, MainActivity::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        // setAlarmClock is exact, fires even in Doze, and is allowed to open our screen.
        am.setAlarmClock(AlarmManager.AlarmClockInfo(next, show), pi)
    }
}
